import { useState } from "react";
import { Button, Modal } from "@walmart/ld-kit";
import QuickNumber from "./QuickNumber";
import { bodyMetrics } from "./bodyMetrics";
import type { Day, Profile } from "./storage";

type Measurement = "heightCm" | "waistCm" | "bodyFat";
const definitions = {
  heightCm: { title: "Height", unit: "cm", min: 50, max: 250, initial: 170 },
  waistCm: { title: "Waist", unit: "cm", min: 30, max: 300, initial: 80 },
  bodyFat: {
    title: "Measured body fat",
    unit: "%",
    min: 1,
    max: 75,
    initial: 20,
  },
};
const dateLabel = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

export default function BodyMeasurements({
  profile,
  days,
  date,
  disabled,
  onProfile,
  onMeasurement,
}: {
  profile: Profile;
  days: Day[];
  date: string;
  disabled: boolean;
  onProfile: (profile: Profile) => Promise<boolean>;
  onMeasurement: (patch: Partial<Day>) => Promise<boolean>;
}) {
  const [field, setField] = useState<Measurement | null>(null);
  const eligible = days
    .filter((day) => day.date <= date)
    .sort((left, right) => left.date.localeCompare(right.date));
  const weight = eligible.filter((day) => day.weight !== undefined).at(-1);
  const waist = eligible.filter((day) => day.waistCm !== undefined).at(-1);
  const fat = eligible.filter((day) => day.bodyFat !== undefined).at(-1);
  const current = eligible.find((day) => day.date === date);
  const metrics = bodyMetrics(
    profile.heightCm,
    weight?.weight,
    waist?.waistCm,
    fat?.bodyFat,
  );
  const definition = field ? definitions[field] : null;
  const value =
    field === "heightCm"
      ? profile.heightCm
      : field
        ? current?.[field]
        : undefined;
  const previous =
    field === "waistCm"
      ? waist?.waistCm
      : field === "bodyFat"
        ? fat?.bodyFat
        : profile.heightCm;
  return (
    <section className="body-measurements" aria-label="Body measurements">
      <div className="section-heading">
        <div>
          <span className="instrument-index">BODY / MEASUREMENTS</span>
          <h2>Beyond bodyweight</h2>
        </div>
        <span className="caption">As of {dateLabel(date)}</span>
      </div>
      <div className="body-metrics-grid">
        <article>
          <h3>Height</h3>
          <strong>
            {profile.heightCm ?? "--"}
            <span> cm</span>
          </strong>
          <p>Profile measurement</p>
          <Button
            variant="tertiary"
            size="small"
            disabled={disabled}
            onClick={() => setField("heightCm")}
          >
            {profile.heightCm ? "Change height" : "Set height"}
          </Button>
        </article>
        <article>
          <h3>BMI</h3>
          <strong>{metrics.bmi?.toFixed(1) ?? "--"}</strong>
          <p>
            {!profile.heightCm
              ? "Height needed"
              : !weight
                ? "Weight needed"
                : `${weight.weight} kg · ${dateLabel(weight.date)}`}
          </p>
          <span className="caption">Calculated · kg/m²</span>
        </article>
        <article>
          <h3>Waist</h3>
          <strong>
            {waist?.waistCm ?? "--"}
            <span> cm</span>
          </strong>
          <p>
            {waist ? `Measured ${dateLabel(waist.date)}` : "No measurement"}
          </p>
          <Button
            variant="tertiary"
            size="small"
            disabled={disabled}
            onClick={() => setField("waistCm")}
          >
            Measure waist
          </Button>
        </article>
        <article>
          <h3>Waist / height</h3>
          <strong>{metrics.waistToHeight?.toFixed(2) ?? "--"}</strong>
          <p>
            {metrics.waistToHeight === undefined
              ? "Height and waist needed"
              : `Waist from ${dateLabel(waist!.date)}`}
          </p>
          <span className="caption">Calculated ratio</span>
        </article>
        <article>
          <h3>Body fat</h3>
          <strong>
            {fat?.bodyFat ?? "--"}
            <span> %</span>
          </strong>
          <p>{fat ? `Measured ${dateLabel(fat.date)}` : "No measurement"}</p>
          <Button
            variant="tertiary"
            size="small"
            disabled={disabled}
            onClick={() => setField("bodyFat")}
          >
            Record body fat
          </Button>
        </article>
      </div>
      <p className="caption">
        BMI is a screening measure, not a diagnosis, and cannot distinguish
        muscle from fat. Standard adult BMI interpretation is not suitable for
        children or pregnancy. Body-fat readings vary by method and hydration;
        no percentage is inferred from your photos or BMI.
      </p>
      <Modal
        isOpen={field !== null}
        onClose={() => setField(null)}
        title={definition?.title ?? "Body measurement"}
        size="small"
      >
        {field && definition && (
          <>
            <p className="caption">
              {field === "heightCm"
                ? "Profile · applies to BMI and waist-to-height calculations"
                : `Manual measurement · ${dateLabel(date)}`}
            </p>
            {field === "bodyFat" && (
              <p className="caption">
                Use a measured reading from your scale, calipers, or assessment.
                This app does not calculate body-fat percentage from weight
                alone.
              </p>
            )}
            <QuickNumber
              key={field}
              autoFocus
              label={definition.title}
              unit={definition.unit}
              min={definition.min}
              max={definition.max}
              step={0.1}
              initial={value ?? previous ?? definition.initial}
              recorded={value !== undefined}
              disabled={disabled}
              saveLabel="Save measurement"
              onSave={async (amount) => {
                const saved =
                  field === "heightCm"
                    ? await onProfile({ ...profile, heightCm: amount })
                    : await onMeasurement({ [field]: amount });
                if (saved) setField(null);
              }}
            />
            {value !== undefined && (
              <Button
                variant="tertiary"
                disabled={disabled}
                onClick={async () => {
                  const saved =
                    field === "heightCm"
                      ? await onProfile({ ...profile, heightCm: undefined })
                      : await onMeasurement({ [field]: undefined });
                  if (saved) setField(null);
                }}
              >
                Remove this measurement
              </Button>
            )}
          </>
        )}
      </Modal>
    </section>
  );
}
