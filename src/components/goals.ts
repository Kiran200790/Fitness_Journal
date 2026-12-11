import type { Day } from "./storage";

export type GoalMode = "lose" | "recompose" | "strength";
export type BaselineValue = { value: number; date: string };
export type FitnessGoal = {
  mode: GoalMode;
  targetWeight?: number;
  baseline: {
    date: string;
    weight?: BaselineValue;
    waistCm?: BaselineValue;
    bodyFat?: BaselineValue;
    photos: { id: string; image: string; date: string }[];
  };
};
export const goalModes = {
  lose: "Lose weight",
  recompose: "Body recomposition",
  strength: "Build strength",
};

export function createBaseline(
  days: Day[],
  selection: "first" | "latest",
  asOf: string,
): FitnessGoal["baseline"] {
  const ordered = days
    .filter((day) => day.date <= asOf)
    .sort((left, right) => left.date.localeCompare(right.date));
  const baseline: FitnessGoal["baseline"] = {
    date: selection === "first" ? (ordered[0]?.date ?? asOf) : asOf,
    photos: [],
  };
  for (const field of ["weight", "waistCm", "bodyFat"] as const) {
    const measured = ordered.filter((day) => day[field] !== undefined);
    const entry = selection === "first" ? measured[0] : measured.at(-1);
    if (entry) baseline[field] = { value: entry[field]!, date: entry.date };
  }
  const photographed = ordered.filter((day) => day.photos.length > 0);
  const photoDay =
    selection === "first" ? photographed[0] : photographed.at(-1);
  if (photoDay)
    baseline.photos = photoDay.photos.map((photo) => ({
      ...photo,
      date: photoDay.date,
    }));
  return baseline;
}

export function goalComparison(goal: FitnessGoal, days: Day[], asOf: string) {
  const ordered = days
    .filter((day) => day.date <= asOf)
    .sort((left, right) => left.date.localeCompare(right.date));
  const metrics = (["weight", "waistCm", "bodyFat"] as const).map((field) => {
    const baseline = goal.baseline[field];
    const latest = ordered
      .filter(
        (day) =>
          day[field] !== undefined && (!baseline || day.date >= baseline.date),
      )
      .at(-1);
    return {
      field,
      baseline,
      latest: latest ? { value: latest[field]!, date: latest.date } : undefined,
      change: baseline && latest ? latest[field]! - baseline.value : undefined,
    };
  });
  const start = goal.baseline.weight?.value;
  const latest = metrics[0].latest?.value;
  const target = goal.targetWeight;
  const direction =
    start !== undefined && target !== undefined ? target - start : undefined;
  const progress =
    start !== undefined &&
    latest !== undefined &&
    direction !== undefined &&
    direction !== 0
      ? Math.min(100, Math.max(0, ((latest - start) / direction) * 100))
      : undefined;
  const remaining =
    latest !== undefined && target !== undefined
      ? direction !== undefined && direction !== 0
        ? Math.max(0, (target - latest) * Math.sign(direction))
        : Math.abs(target - latest)
      : undefined;
  const trainingDays = ordered.filter(
    (day) => day.date >= goal.baseline.date && (day.workout ?? 0) > 0,
  ).length;
  const photoDay = ordered
    .filter(
      (day) =>
        day.photos.length > 0 &&
        day.date >= (goal.baseline.photos[0]?.date ?? goal.baseline.date),
    )
    .at(-1);
  return {
    metrics,
    progress,
    remaining,
    trainingDays,
    latestPhotos:
      photoDay?.photos.map((photo) => ({ ...photo, date: photoDay.date })) ??
      [],
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(`${value}T12:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}
export function validateGoal(
  value: unknown,
  validImage: (image: unknown) => boolean,
): FitnessGoal {
  if (
    !record(value) ||
    !["lose", "recompose", "strength"].includes(String(value.mode)) ||
    !record(value.baseline) ||
    !validDate(value.baseline.date) ||
    !Array.isArray(value.baseline.photos)
  )
    throw new Error("Invalid fitness goal in backup.");
  const goal: FitnessGoal = {
    mode: value.mode as GoalMode,
    baseline: { date: value.baseline.date, photos: [] },
  };
  for (const [field, min, max] of [
    ["weight", 20, 650],
    ["waistCm", 30, 300],
    ["bodyFat", 1, 75],
  ] as const) {
    const measurement = value.baseline[field];
    if (measurement === undefined) continue;
    if (
      !record(measurement) ||
      !validDate(measurement.date) ||
      typeof measurement.value !== "number" ||
      !Number.isFinite(measurement.value) ||
      measurement.value < min ||
      measurement.value > max
    )
      throw new Error("Invalid goal baseline measurement.");
    goal.baseline[field] = { value: measurement.value, date: measurement.date };
  }
  if (value.targetWeight !== undefined) {
    if (
      typeof value.targetWeight !== "number" ||
      !Number.isFinite(value.targetWeight) ||
      value.targetWeight < 20 ||
      value.targetWeight > 650
    )
      throw new Error("Invalid target weight.");
    if (
      goal.mode === "lose" &&
      goal.baseline.weight &&
      value.targetWeight >= goal.baseline.weight.value
    )
      throw new Error(
        "A weight-loss target must be below the baseline weight.",
      );
    goal.targetWeight = value.targetWeight;
  }
  goal.baseline.photos = value.baseline.photos.map((photo) => {
    if (
      !record(photo) ||
      typeof photo.id !== "string" ||
      !validDate(photo.date) ||
      !validImage(photo.image)
    )
      throw new Error("Invalid baseline photo.");
    return { id: photo.id, date: photo.date, image: photo.image as string };
  });
  return goal;
}
