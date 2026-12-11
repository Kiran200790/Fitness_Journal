import { useRef, useState } from "react";
import {
  Button,
  Checkbox,
  Image,
  Modal,
  SegmentedControl,
} from "@walmart/ld-kit";
import QuickNumber from "./QuickNumber";
import {
  createBaseline,
  goalComparison,
  goalModes,
  validateGoal,
  type FitnessGoal,
  type GoalMode,
} from "./goals";
import { localDate, type Day } from "./storage";

const shortDate = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
const fieldLabels = { weight: "Weight", waistCm: "Waist", bodyFat: "Body fat" };
const units = { weight: "kg", waistCm: "cm", bodyFat: "%" };
const modeFocus = {
  lose: "Weight trend, waist, and training consistency",
  recompose: "Waist, photos, and training; weight can stay steady",
  strength: "Training consistency and body measurements",
};
type Selection = "keep" | "first" | "latest";

export default function GoalProgress({
  goal,
  days,
  asOf,
  disabled,
  expanded = false,
  onSave,
  onCompare,
}: {
  goal?: FitnessGoal;
  days: Day[];
  asOf: string;
  disabled: boolean;
  expanded?: boolean;
  onSave: (goal: FitnessGoal | undefined) => Promise<boolean>;
  onCompare?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [remove, setRemove] = useState(false);
  const [mode, setMode] = useState<GoalMode>("recompose");
  const [selection, setSelection] = useState<Selection>("first");
  const [wantsTarget, setWantsTarget] = useState(false);
  const [target, setTarget] = useState<number>();
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLDivElement>(null);
  const baseline =
    selection === "keep" && goal
      ? goal.baseline
      : createBaseline(
          days,
          selection === "latest" ? "latest" : "first",
          localDate(),
        );
  const comparison = goal ? goalComparison(goal, days, asOf) : undefined;
  const beforePhoto = goal?.baseline.photos[0];
  const afterPhoto = comparison?.latestPhotos.find(
    (photo) =>
      !goal?.baseline.photos.some(
        (baselinePhoto) => baselinePhoto.id === photo.id,
      ),
  );
  function editGoal() {
    setMode(goal?.mode ?? "recompose");
    setSelection(goal ? "keep" : "first");
    setWantsTarget(goal?.targetWeight !== undefined);
    setTarget(goal?.targetWeight);
    setError("");
    setOpen(true);
  }
  async function save() {
    if (wantsTarget && target === undefined) {
      setError(
        "Confirm your target using the slider first, or turn off the weight target.",
      );
      errorRef.current?.focus();
      return;
    }
    try {
      const next = validateGoal(
        { mode, baseline, ...(wantsTarget ? { targetWeight: target } : {}) },
        (image) =>
          typeof image === "string" &&
          /^data:image\/(jpeg|png|webp);base64,/.test(image),
      );
      if (await onSave(next)) setOpen(false);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to save goal.",
      );
      errorRef.current?.focus();
    }
  }
  return (
    <section
      className={`goal-progress ${expanded ? "goal-expanded" : "goal-summary"}`}
      aria-label={expanded ? "Goal and transformation" : "Your fitness goal"}
    >
      <div className="goal-heading">
        <div>
          <span className="instrument-index">YOUR DIRECTION</span>
          <h2>
            {goal ? goalModes[goal.mode] : "What are you working toward?"}
          </h2>
          <p className="caption">
            {goal
              ? modeFocus[goal.mode]
              : "An optional goal, at your own pace."}
          </p>
        </div>
        <div className="button-row">
          {goal && onCompare && (
            <Button variant="secondary" size="small" onClick={onCompare}>
              View transformation
            </Button>
          )}
          <Button
            variant={goal ? "tertiary" : "secondary"}
            size="small"
            disabled={disabled}
            onClick={editGoal}
          >
            {goal ? "Edit goal" : "Set goal"}
          </Button>
        </div>
      </div>
      {goal && comparison && (
        <>
          {goal.targetWeight !== undefined && (
            <div className="goal-target">
              <div>
                <strong>
                  {goal.targetWeight} <span>kg target</span>
                </strong>
                <span className="caption">
                  {comparison.remaining === undefined
                    ? "Record weight to see distance to target"
                    : comparison.remaining === 0
                      ? "Target reached or passed"
                      : `${comparison.remaining.toFixed(1)} kg to target`}
                </span>
              </div>
              {comparison.progress !== undefined ? (
                <div
                  className="goal-track"
                  role="progressbar"
                  aria-label="Weight target progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(comparison.progress)}
                  aria-valuetext={`${Math.round(comparison.progress)} percent from baseline to target`}
                >
                  <span style={{ width: `${comparison.progress}%` }} />
                </div>
              ) : (
                <p className="caption">
                  {goal.baseline.weight
                    ? "Baseline and target weight are equal; no percentage is calculated."
                    : "A starting weight is needed for progress percentage. Edit goal to capture a new baseline after logging it."}
                </p>
              )}
            </div>
          )}
          {!expanded && (
            <p className="goal-quick-change">
              {comparison.metrics[0].change === undefined
                ? "Weight change not available yet"
                : `Weight ${comparison.metrics[0].change > 0 ? "+" : ""}${comparison.metrics[0].change.toFixed(1)} kg from baseline`}
              {comparison.metrics[1].change !== undefined
                ? ` · Waist ${comparison.metrics[1].change > 0 ? "+" : ""}${comparison.metrics[1].change.toFixed(1)} cm`
                : ""}
            </p>
          )}
          {expanded && (
            <>
              <div className="goal-comparison-grid">
                {comparison.metrics.map((metric) => (
                  <article key={metric.field}>
                    <h3>{fieldLabels[metric.field]}</h3>
                    <strong>
                      {metric.change === undefined
                        ? "--"
                        : `${metric.change > 0 ? "+" : ""}${metric.change.toFixed(1)}`}{" "}
                      <span>
                        {metric.field === "bodyFat"
                          ? "percentage points"
                          : units[metric.field]}
                      </span>
                    </strong>
                    <p className="caption">
                      Start:{" "}
                      {metric.baseline
                        ? `${metric.baseline.value}${units[metric.field]} · ${shortDate(metric.baseline.date)}`
                        : "Not recorded in baseline"}
                    </p>
                    <p className="caption">
                      Latest:{" "}
                      {metric.latest
                        ? `${metric.latest.value}${units[metric.field]} · ${shortDate(metric.latest.date)}`
                        : "Not recorded"}
                    </p>
                  </article>
                ))}
                <article>
                  <h3>Training days</h3>
                  <strong>{comparison.trainingDays}</strong>
                  <p className="caption">
                    Days with logged activity since{" "}
                    {shortDate(goal.baseline.date)}
                  </p>
                  <p className="caption">
                    Duration logs are not strength measurements.
                  </p>
                </article>
              </div>
              <div
                className="goal-photo-comparison"
                aria-label="Baseline and latest progress photos"
              >
                <figure>
                  <figcaption>
                    Starting photo{" "}
                    {beforePhoto ? `· ${shortDate(beforePhoto.date)}` : ""}
                  </figcaption>
                  {beforePhoto ? (
                    <Image
                      src={beforePhoto.image}
                      alt={`Baseline progress photo from ${shortDate(beforePhoto.date)}`}
                    />
                  ) : (
                    <div className="goal-photo-empty">No baseline photo</div>
                  )}
                </figure>
                <figure>
                  <figcaption>
                    Latest photo{" "}
                    {afterPhoto ? `· ${shortDate(afterPhoto.date)}` : ""}
                  </figcaption>
                  {afterPhoto ? (
                    <Image
                      src={afterPhoto.image}
                      alt={`Latest progress photo from ${shortDate(afterPhoto.date)}`}
                    />
                  ) : (
                    <div className="goal-photo-empty">No newer photo</div>
                  )}
                </figure>
              </div>
              <p className="caption">
                Comparison through {shortDate(asOf)}. Measurements keep their
                own dates. Weight alone does not describe body recomposition,
                and photos do not establish fat loss or muscle gain.
              </p>
              <Button
                variant="tertiary"
                size="small"
                disabled={disabled}
                onClick={() => setRemove(true)}
              >
                Remove goal
              </Button>
            </>
          )}
        </>
      )}
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Your fitness goal"
        size="small"
      >
        <div className="modal-fields goal-setup-fields">
          <SegmentedControl
            aria-label="Goal mode"
            value={mode}
            onChange={(value) => {
              setMode(value as GoalMode);
              setError("");
            }}
            disabled={disabled}
            isFullWidth
            items={[
              { value: "lose", label: "Lose weight" },
              { value: "recompose", label: "Recompose" },
              { value: "strength", label: "Strength" },
            ]}
          />
          <p className="caption">{modeFocus[mode]}</p>
          <div>
            <h3 className="water-setting-label">Starting snapshot</h3>
            <SegmentedControl
              aria-label="Baseline selection"
              value={selection}
              onChange={(value) => {
                setSelection(value as Selection);
                setError("");
              }}
              disabled={disabled}
              isFullWidth
              items={[
                ...(goal ? [{ value: "keep", label: "Keep" }] : []),
                { value: "first", label: "First entries" },
                { value: "latest", label: "Latest entries" },
              ]}
            />
            <p className="caption">
              {selection === "keep"
                ? "Original snapshot preserved"
                : selection === "first"
                  ? "First recorded measurement for each metric"
                  : "Latest recorded measurement for each metric"}
            </p>
            <dl className="baseline-preview">
              {(["weight", "waistCm", "bodyFat"] as const).map((field) => (
                <div key={field}>
                  <dt>{fieldLabels[field]}</dt>
                  <dd>
                    {baseline[field]
                      ? `${baseline[field]!.value} ${units[field]} · ${shortDate(baseline[field]!.date)}`
                      : "Not recorded"}
                  </dd>
                </div>
              ))}
              <div>
                <dt>Photos</dt>
                <dd>{baseline.photos.length} photos</dd>
              </div>
            </dl>
          </div>
          <Checkbox
            label="Include a target weight (optional)"
            checked={wantsTarget}
            disabled={disabled}
            onChange={(event) => {
              setWantsTarget(event.target.checked);
              setError("");
            }}
          />
          {wantsTarget && (
            <>
              <QuickNumber
                key={`${selection}-${target ?? "new"}`}
                label="Target weight"
                unit="kg"
                min={20}
                max={650}
                step={0.1}
                initial={target ?? baseline.weight?.value ?? 75}
                recorded={target !== undefined}
                disabled={disabled}
                saveLabel="Use this target"
                onSave={(value) => {
                  setTarget(value);
                  setError("");
                }}
              />
              <p className="caption">
                {target === undefined
                  ? "Target not selected"
                  : `Selected target: ${target} kg`}
                . No deadline or target is chosen from BMI.
              </p>
            </>
          )}
          <div ref={errorRef} role="alert" tabIndex={-1}>
            {error}
          </div>
          <Button
            disabled={disabled}
            isFullWidth
            onClick={() => {
              void save();
            }}
          >
            Save goal
          </Button>
          <p className="caption">
            Missing baseline values stay blank. Recording a missing measurement
            later does not silently change this snapshot; you can capture a new
            one in Edit goal.
          </p>
        </div>
      </Modal>
      <Modal
        isOpen={remove}
        onClose={() => setRemove(false)}
        title="Remove your goal?"
        size="small"
      >
        <p>
          The goal and its saved baseline will be removed. Your daily entries
          and photos will stay in your journal.
        </p>
        <Button
          disabled={disabled}
          onClick={async () => {
            if (await onSave(undefined)) setRemove(false);
          }}
        >
          Remove goal and baseline
        </Button>
      </Modal>
    </section>
  );
}
