import { validateGoal, type FitnessGoal } from "./goals";

export type Meal = {
  id: string;
  name: string;
  calories?: number;
  photo?: string;
};
export type Photo = { id: string; image: string };
export type Profile = { heightCm?: number };
export type WaterSettings = {
  glassMl: number;
  targetMl: number;
  reminders: boolean;
  intervalMinutes: number;
  startHour: number;
  endHour: number;
  reminderAnchor: number;
  snoozedUntil: number;
  pausedDate?: string;
};
export const defaultWaterSettings: WaterSettings = {
  glassMl: 250,
  targetMl: 2000,
  reminders: false,
  intervalMinutes: 90,
  startHour: 8,
  endHour: 22,
  reminderAnchor: 0,
  snoozedUntil: 0,
};
export type Day = {
  date: string;
  weight?: number;
  waistCm?: number;
  bodyFat?: number;
  steps?: number;
  sleep?: number;
  energy?: string;
  workout?: number;
  water: number;
  lastWaterAt?: number;
  meals: Meal[];
  photos: Photo[];
};
export type JournalData = {
  version: 1;
  days: Record<string, Day>;
  waterSettings?: WaterSettings;
  profile?: Profile;
  goal?: FitnessGoal;
};
export const emptyData = (): JournalData => ({ version: 1, days: {} });
export function createId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
export const emptyDay = (date: string): Day => ({
  date,
  water: 0,
  meals: [],
  photos: [],
});
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("fitness-journal", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("journal");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function loadData(): Promise<JournalData> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const request = db
        .transaction("journal")
        .objectStore("journal")
        .get("data");
      request.onsuccess = () => {
        try {
          resolve(request.result ? validateData(request.result) : emptyData());
        } catch (error) {
          reject(error);
        }
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
export async function storeData(data: JournalData): Promise<void> {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("journal", "readwrite");
      transaction.objectStore("journal").put(data, "data");
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function validImage(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) &&
    value.length < 8_000_000
  );
}
export function validateData(value: unknown): JournalData {
  if (!record(value) || value.version !== 1 || !record(value.days))
    throw new Error("Unsupported backup format.");
  const days: Record<string, Day> = {};
  const goal =
    value.goal === undefined ? undefined : validateGoal(value.goal, validImage);
  let profile: Profile | undefined;
  if (value.profile !== undefined) {
    if (!record(value.profile)) throw new Error("Invalid profile in backup.");
    const height = value.profile.heightCm;
    if (
      height !== undefined &&
      (typeof height !== "number" ||
        !Number.isFinite(height) ||
        height < 50 ||
        height > 250)
    )
      throw new Error("Height must be between 50 and 250 cm.");
    profile = height === undefined ? {} : { heightCm: height };
  }
  let waterSettings: WaterSettings | undefined;
  if (value.waterSettings !== undefined) {
    const settings = value.waterSettings;
    if (!record(settings) || typeof settings.reminders !== "boolean")
      throw new Error("Invalid water settings.");
    for (const [field, minimum, maximum] of [
      ["glassMl", 50, 2000],
      ["targetMl", 250, 10000],
      ["intervalMinutes", 30, 240],
      ["startHour", 0, 23],
      ["endHour", 1, 24],
      ["reminderAnchor", 0, 8640000000000000],
      ["snoozedUntil", 0, 8640000000000000],
    ] as const) {
      const amount = settings[field];
      if (
        typeof amount !== "number" ||
        !Number.isSafeInteger(amount) ||
        amount < minimum ||
        amount > maximum
      )
        throw new Error("Invalid water settings.");
    }
    if (
      Number(settings.startHour) >= Number(settings.endHour) ||
      (settings.pausedDate !== undefined &&
        (typeof settings.pausedDate !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(settings.pausedDate)))
    )
      throw new Error("Invalid reminder hours or pause date.");
    waterSettings = {
      glassMl: Number(settings.glassMl),
      targetMl: Number(settings.targetMl),
      reminders: settings.reminders,
      intervalMinutes: Number(settings.intervalMinutes),
      startHour: Number(settings.startHour),
      endHour: Number(settings.endHour),
      reminderAnchor: Number(settings.reminderAnchor),
      snoozedUntil: Number(settings.snoozedUntil),
      pausedDate: settings.pausedDate as string | undefined,
    };
  }
  for (const [key, item] of Object.entries(value.days)) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(key) ||
      !record(item) ||
      item.date !== key ||
      localDate(new Date(`${key}T12:00:00`)) !== key
    )
      throw new Error("Invalid date in backup.");
    const day = emptyDay(key);
    for (const [field, maximum] of Object.entries({
      weight: 650,
      waistCm: 300,
      bodyFat: 75,
      steps: 200000,
      sleep: 24,
      workout: 1440,
      water: 20000,
      lastWaterAt: 8640000000000000,
    })) {
      const amount = item[field];
      if (
        amount !== undefined &&
        (typeof amount !== "number" ||
          !Number.isFinite(amount) ||
          amount < 0 ||
          amount > maximum ||
          (field === "waistCm" && amount < 30) ||
          (field === "bodyFat" && amount < 1) ||
          (field === "weight" && amount < 20))
      )
        throw new Error(`Invalid ${field} in backup.`);
      if (amount !== undefined) Object.assign(day, { [field]: amount });
    }
    if (item.energy !== undefined) {
      if (!["Low", "Okay", "Good", "Great"].includes(String(item.energy)))
        throw new Error("Invalid energy in backup.");
      day.energy = String(item.energy);
    }
    if (!Array.isArray(item.meals) || !Array.isArray(item.photos))
      throw new Error("Missing meal or photo records.");
    day.meals = item.meals.map((meal) => {
      if (
        !record(meal) ||
        typeof meal.id !== "string" ||
        typeof meal.name !== "string" ||
        !meal.name.trim() ||
        meal.name.length > 200 ||
        (meal.calories !== undefined &&
          (typeof meal.calories !== "number" ||
            !Number.isFinite(meal.calories) ||
            meal.calories < 0 ||
            meal.calories > 20000)) ||
        (meal.photo !== undefined && !validImage(meal.photo))
      )
        throw new Error("Invalid meal in backup.");
      return {
        id: meal.id,
        name: meal.name,
        calories: meal.calories as number | undefined,
        photo: meal.photo as string | undefined,
      };
    });
    day.photos = item.photos.map((photo) => {
      if (
        !record(photo) ||
        typeof photo.id !== "string" ||
        !validImage(photo.image)
      )
        throw new Error("Invalid progress photo.");
      return { id: photo.id, image: photo.image };
    });
    days[key] = day;
  }
  return {
    version: 1,
    days,
    ...(waterSettings ? { waterSettings } : {}),
    ...(profile ? { profile } : {}),
    ...(goal ? { goal } : {}),
  };
}
export async function readPhoto(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choose a JPEG, PNG, or WebP photo.");
  if (file.size > 20_000_000)
    throw new Error("Choose a photo smaller than 20 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo processing is unavailable.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    bitmap.close();
  }
}
