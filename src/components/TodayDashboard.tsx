import { useRef, useState, type ReactNode } from "react";
import { Button, Icon, Image, SegmentedControl } from "@walmart/ld-kit";
import { localDate, type Day, type Meal } from "./storage";
import QuickNumber from "./QuickNumber";
import PhotoPicker from "./PhotoPicker";

export default function TodayDashboard({
  day,
  lastWeight,
  lastSteps,
  lastMeal,
  disabled,
  busy,
  onUpdate,
  onDate,
  onMealPhoto,
  onRepeat,
  onRemoveMeal,
  onConnect,
  onPhotos,
  onDetails,
  water,
  measurements,
  goal,
}: {
  day: Day;
  lastWeight?: number;
  lastSteps?: number;
  lastMeal?: Meal;
  disabled: boolean;
  busy: boolean;
  onUpdate: (patch: Partial<Day>, message?: string) => Promise<boolean>;
  onDate: (date: string) => void;
  onMealPhoto: (file: File | undefined, name: string) => Promise<void>;
  onRepeat: (meal: Meal) => Promise<void>;
  onRemoveMeal: (id: string) => Promise<void>;
  onConnect: () => void;
  onPhotos: () => void;
  onDetails: () => void;
  water: ReactNode;
  measurements?: ReactNode;
  goal?: ReactNode;
}) {
  const hour = new Date().getHours();
  const mealUpload = useRef<HTMLDivElement>(null);
  const [mealType, setMealType] = useState(
    hour < 11 ? "Breakfast" : hour < 16 ? "Lunch" : "Dinner",
  );
  const today = localDate();
  const ending = new Date(`${today}T12:00:00`);
  const oldest = new Date(ending);
  oldest.setDate(oldest.getDate() - 4);
  if (day.date < localDate(oldest))
    ending.setTime(new Date(`${day.date}T12:00:00`).getTime());
  const dates = Array.from({ length: 5 }, (_, index) => {
    const date = new Date(ending);
    date.setDate(date.getDate() - 4 + index);
    return {
      value: localDate(date),
      label: `${date.toLocaleDateString(undefined, { weekday: "short" })} ${date.getDate()}`,
    };
  });
  return (
    <div className="today-experience">
      <div className="day-switcher">
        <SegmentedControl
          aria-label="Journal day"
          value={day.date}
          onChange={onDate}
          items={dates}
          isFullWidth
        />
        <span className="journal-mode">
          {day.date === today ? "TODAY / LIVE JOURNAL" : "PAST ENTRY / EDITING"}
        </span>
      </div>
      <div className="daily-shortcuts" role="group" aria-label="Quick actions">
        <Button
          variant="secondary"
          leading={<Icon name="Camera" decorative />}
          disabled={disabled || busy}
          onClick={() =>
            mealUpload.current
              ?.querySelector<HTMLInputElement>('input[type="file"]')
              ?.click()
          }
        >
          Meal photo
        </Button>
        <Button
          variant="secondary"
          href="#water-station"
          leading={<Icon name="ChevronDown" decorative />}
        >
          Water
        </Button>
        <Button
          variant="secondary"
          href="#workout-station"
          leading={<Icon name="Heart" decorative />}
        >
          Workout
        </Button>
      </div>
      {goal}
      <div className="instrument-grid">
        <section className="weight-station" aria-label="Bodyweight">
          <div className="instrument-heading">
            <div>
              <span className="instrument-index">01 / BODY</span>
              <h2>Find your balance.</h2>
            </div>
            <span className="instrument-badge">
              {day.weight === undefined ? "AWAITING ENTRY" : "RECORDED"}
            </span>
          </div>
          <QuickNumber
            key={`${day.date}-${day.weight ?? "new"}`}
            label="Weight"
            unit="kg"
            initial={day.weight ?? lastWeight ?? 75}
            min={20}
            max={Math.max(250, day.weight ?? 0, lastWeight ?? 0)}
            step={0.1}
            recorded={day.weight !== undefined}
            disabled={disabled}
            saveLabel={
              day.weight === undefined ? "Record weight" : "Save weight"
            }
            onSave={async (weight) => {
              await onUpdate({ weight }, "Weight recorded");
            }}
          />
          <div className="weight-station-foot">
            <span>
              {lastWeight !== undefined
                ? `Previous weigh-in: ${lastWeight} kg`
                : "Your first weigh-in"}
            </span>
            <Icon name="Heart" decorative />
          </div>
        </section>
        <section className="steps-station" aria-label="Daily steps">
          <div className="instrument-heading">
            <div>
              <span className="instrument-index">02 / MOVE</span>
              <h2>Every step counts.</h2>
            </div>
            <span className="status-dot" aria-hidden="true" />
          </div>
          <QuickNumber
            key={`${day.date}-${day.steps ?? "new"}`}
            label="Steps"
            unit="steps"
            initial={day.steps ?? lastSteps ?? 5000}
            min={0}
            max={Math.max(30000, day.steps ?? 0, lastSteps ?? 0)}
            step={100}
            recorded={day.steps !== undefined}
            disabled={disabled}
            saveLabel={day.steps === undefined ? "Record steps" : "Save steps"}
            onSave={async (steps) => {
              await onUpdate({ steps }, "Steps recorded");
            }}
          />
          <div className="steps-station-foot">
            <span>Manual entry</span>
            <Button variant="tertiary" size="small" onClick={onConnect}>
              Apple Health not connected
            </Button>
          </div>
        </section>
      </div>
      <div className="daily-pulse" aria-label="Daily check-in shortcuts">
        <section>
          <div className="pulse-label">
            <span className="instrument-index">03 / REST</span>
            <h2>Sleep</h2>
            <strong>
              {day.sleep === undefined ? "Not recorded" : `${day.sleep} hours`}
            </strong>
          </div>
          <div className="tap-options" role="group" aria-label="Record sleep">
            {[6, 7, 8, 9].map((sleep) => (
              <Button
                key={sleep}
                variant="secondary"
                disabled={disabled}
                aria-label={`Record ${sleep} hours sleep`}
                onClick={() => {
                  void onUpdate({ sleep }, `${sleep} hours sleep recorded`);
                }}
              >
                {sleep} h
              </Button>
            ))}
          </div>
        </section>
        <section id="workout-station">
          <div className="pulse-label">
            <span className="instrument-index">04 / TRAIN</span>
            <h2>Workout</h2>
            <strong>
              {day.workout === undefined
                ? "Not recorded"
                : `${day.workout} min today`}
            </strong>
          </div>
          <div
            className="tap-options"
            role="group"
            aria-label="Add workout minutes"
          >
            {[15, 30, 45].map((minutes) => (
              <Button
                key={minutes}
                variant="secondary"
                disabled={disabled || (day.workout ?? 0) + minutes > 1440}
                aria-label={`Add ${minutes} workout minutes`}
                onClick={() => {
                  void onUpdate(
                    { workout: (day.workout ?? 0) + minutes },
                    `Added ${minutes} workout minutes`,
                  );
                }}
              >
                + {minutes} min
              </Button>
            ))}
          </div>
        </section>
        <section>
          <div className="pulse-label">
            <span className="instrument-index">05 / FEEL</span>
            <h2>Energy</h2>
            <strong>{day.energy ?? "Not recorded"}</strong>
          </div>
          <div
            className="tap-options energy-taps"
            role="group"
            aria-label="Record energy"
          >
            {["Low", "Okay", "Good", "Great"].map((energy) => (
              <Button
                key={energy}
                variant="secondary"
                disabled={disabled}
                aria-label={`Record ${energy.toLowerCase()} energy`}
                onClick={() => {
                  void onUpdate({ energy }, `Energy: ${energy}`);
                }}
              >
                {energy}
              </Button>
            ))}
          </div>
        </section>
      </div>
      {measurements}
      <div className="nourish-grid">
        <section className="nutrition-station">
          <div className="instrument-heading">
            <div>
              <span className="instrument-index">06 / NOURISH</span>
              <h2>What's on your plate?</h2>
            </div>
            <span className="meal-count">
              {day.meals.length.toString().padStart(2, "0")} <span>MEALS</span>
            </span>
          </div>
          <SegmentedControl
            aria-label="Meal category"
            value={mealType}
            onChange={setMealType}
            items={["Breakfast", "Lunch", "Dinner", "Snack"].map((label) => ({
              value: label,
              label,
            }))}
            isFullWidth
          />
          <div className="direct-photo" ref={mealUpload}>
            <PhotoPicker
              label={`Photograph ${mealType.toLowerCase()}`}
              disabled={disabled || busy}
              onPhoto={(file) => onMealPhoto(file, mealType)}
            />
          </div>
          <div className="nutrition-status">
            <span>
              {busy
                ? "Saving photo..."
                : "Photo journal / calories not auto-estimated"}
            </span>
            <Icon name="Camera" decorative />
          </div>
          {lastMeal && (
            <Button
              variant="secondary"
              disabled={disabled || busy}
              onClick={() => {
                void onRepeat(lastMeal);
              }}
            >
              Repeat {lastMeal.name}
            </Button>
          )}
          <div className="meal-list">
            {day.meals.map((meal) => (
              <article className="meal-row" key={meal.id}>
                {meal.photo && (
                  <Image
                    src={meal.photo}
                    alt={meal.name}
                    UNSAFE_className="meal-thumbnail"
                  />
                )}
                <div>
                  <h3>{meal.name}</h3>
                  <p className="muted">
                    {meal.calories === undefined
                      ? "Calories not recorded"
                      : `${meal.calories} kcal · manual estimate`}
                  </p>
                </div>
                <Button
                  size="small"
                  variant="tertiary"
                  disabled={disabled}
                  onClick={() => {
                    void onRemoveMeal(meal.id);
                  }}
                >
                  Remove
                </Button>
              </article>
            ))}
          </div>
          <details className="optional-details">
            <summary>Optional meal details</summary>
            <Button variant="tertiary" disabled={disabled} onClick={onDetails}>
              Enter a meal or calories manually
            </Button>
          </details>
        </section>
        <div className="hydration-station" id="water-station">
          {water}
        </div>
      </div>
      <section className="progress-capture">
        <div>
          <span className="instrument-index">07 / REFLECT</span>
          <h2>A different kind of progress.</h2>
          <p>
            {day.photos.length
              ? `${day.photos.length} progress photos on this day`
              : "Your next progress photo"}
          </p>
        </div>
        <div className="progress-photo-stack">
          {day.photos.slice(-2).map((photo) => (
            <Image
              key={photo.id}
              src={photo.image}
              alt="Saved progress photo"
            />
          ))}
          <Button
            variant="secondary"
            leading={<Icon name="Camera" decorative />}
            disabled={disabled}
            onClick={onPhotos}
          >
            {day.photos.length ? "View / add photo" : "Progress photo"}
          </Button>
        </div>
      </section>
    </div>
  );
}
