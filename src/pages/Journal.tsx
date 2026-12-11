import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Button,
  Image,
  Modal,
  Page,
  SegmentedControl,
  TabNavigation,
  TabNavigationItem,
  TextField,
  useAnnounce,
} from "@walmart/ld-kit";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  createId,
  defaultWaterSettings,
  emptyData,
  emptyDay,
  loadData,
  localDate,
  readPhoto,
  storeData,
  validateData,
  type Day,
  type JournalData,
  type WaterSettings,
} from "../components/storage";
import "./journal.css";
import "./experience.css";
import PhotoPicker from "../components/PhotoPicker";
import WaterTracker, { useWaterReminder } from "../components/WaterTracker";
import QuickNumber from "../components/QuickNumber";
import TodayDashboard from "../components/TodayDashboard";
import BodyMeasurements from "../components/BodyMeasurements";
import { bodyMetrics } from "../components/bodyMetrics";
import OfflineStatus from "../components/OfflineStatus";
import GoalProgress from "../components/GoalProgress";

type View = "Today" | "Progress" | "History" | "Settings";
type Field = "weight" | "steps" | "sleep" | "workout" | "energy";
type Dialog = "checkin" | "meal" | "photos" | "connections" | "restore" | null;
const fields: Field[] = ["weight", "steps", "sleep", "workout", "energy"];
const metricLabels: Record<string, string> = {
  weight: "Weight (kg)",
  steps: "Steps",
  water: "Water (ml)",
  workout: "Activity (minutes)",
  bmi: "BMI",
  waistCm: "Waist (cm)",
  bodyFat: "Body fat (%)",
};
const fieldInfo = {
  weight: {
    title: "What is your weight?",
    label: "Weight (kg)",
    min: 20,
    max: 650,
    step: 0.1,
  },
  steps: {
    title: "How many steps today?",
    label: "Steps walked",
    min: 0,
    max: 200000,
    step: 1,
  },
  sleep: {
    title: "How did you sleep?",
    label: "Sleep (hours)",
    min: 0,
    max: 24,
    step: 0.1,
  },
  workout: {
    title: "Any movement to log?",
    label: "Workout (minutes)",
    min: 0,
    max: 1440,
    step: 1,
  },
};
const prettyDate = (date: string, short = false) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(
    undefined,
    short
      ? { month: "short", day: "numeric" }
      : { weekday: "long", month: "long", day: "numeric" },
  );

export default function Journal() {
  const [data, setData] = useState<JournalData>(emptyData);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("Today");
  const [date, setDate] = useState(localDate);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [queue, setQueue] = useState<Field[]>([]);
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mealName, setMealName] = useState("");
  const [calories, setCalories] = useState("");
  const [mealPhoto, setMealPhoto] = useState<string>();
  const [range, setRange] = useState("30");
  const [metric, setMetric] = useState("weight");
  const [restore, setRestore] = useState<JournalData>();
  const announce = useAnnounce();
  const currentData = useRef(data);
  const processing = useRef(false);
  const energyChoice = useRef<HTMLButtonElement>(null);
  const day = data.days[date] ?? emptyDay(date);
  const field = queue[index];
  const waterSettings = data.waterSettings ?? defaultWaterSettings;
  const waterReminder = useWaterReminder(
    waterSettings,
    data.days[localDate()]?.lastWaterAt,
    ready,
  );
  useEffect(() => {
    if (dialog === "checkin" && field === "energy")
      energyChoice.current?.focus();
  }, [dialog, field]);

  async function saveWaterSettings(settings: WaterSettings) {
    return commit(
      { ...currentData.current, waterSettings: settings },
      "Water preferences saved",
    );
  }
  async function addWater(amount: number, entryDate = date) {
    const latest = currentData.current;
    const entry = latest.days[entryDate] ?? emptyDay(entryDate);
    if (entry.water + amount < 0 || entry.water + amount > 20000) return false;
    return commit(
      {
        ...latest,
        days: {
          ...latest.days,
          [entryDate]: {
            ...entry,
            water: entry.water + amount,
            ...(amount > 0 ? { lastWaterAt: Date.now() } : {}),
          },
        },
      },
      amount > 0 ? `Added ${amount} ml water` : `Undid ${-amount} ml water`,
    );
  }

  useEffect(() => {
    loadData()
      .then((value) => {
        currentData.current = value;
        setData(value);
        setReady(true);
      })
      .catch(() =>
        setNotice(
          "Could not open local storage. Reload to try again; existing data has not been replaced.",
        ),
      );
  }, []);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && view === "Today" && !dialog) setDate(localDate());
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [view, dialog]);

  async function commit(next: JournalData, message = "Saved on this device") {
    if (!ready || processing.current) return false;
    processing.current = true;
    setSaving(true);
    try {
      await storeData(next);
      currentData.current = next;
      setData(next);
      setNotice(message);
      announce.polite(message);
      return true;
    } catch {
      setNotice(
        "Could not save. Storage may be full. Export a backup and try again.",
      );
      announce.assertive("Save failed. Your changes were not saved.");
      return false;
    } finally {
      processing.current = false;
      setSaving(false);
    }
  }
  async function updateDay(patch: Partial<Day>, message?: string) {
    const latest = currentData.current;
    return commit(
      {
        ...latest,
        days: {
          ...latest.days,
          [date]: { ...(latest.days[date] ?? emptyDay(date)), ...patch },
        },
      },
      message,
    );
  }
  function close() {
    setDialog(null);
    setError("");
  }
  function openCheckin(only?: Field) {
    const missing = fields.filter((key) => day[key] === undefined);
    const next = only ? [only] : missing.length ? missing : fields;
    setQueue(next);
    setIndex(0);
    setError("");
    setInput(day[next[0]] === undefined ? "" : String(day[next[0]]));
    setDialog("checkin");
  }
  function advance() {
    if (index + 1 >= queue.length) {
      close();
      return;
    }
    const next = queue[index + 1];
    setIndex(index + 1);
    setError("");
    setInput(
      currentData.current.days[date]?.[next] === undefined
        ? ""
        : String(currentData.current.days[date][next]),
    );
  }
  async function upload(file: File | undefined, progress: boolean) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const image = await readPhoto(file);
      if (progress)
        await updateDay({
          photos: [
            ...(currentData.current.days[date]?.photos ?? []),
            { id: createId(), image },
          ],
        });
      else setMealPhoto(image);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to read photo.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function logMealPhoto(file: File | undefined, name: string) {
    if (!file) return;
    setBusy(true);
    try {
      const photo = await readPhoto(file);
      await updateDay(
        {
          meals: [
            ...(currentData.current.days[date]?.meals ?? []),
            { id: createId(), name, photo },
          ],
        },
        `${name} photo saved`,
      );
    } catch (reason) {
      setNotice(
        reason instanceof Error ? reason.message : "Unable to save photo.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function saveMeal(event: FormEvent) {
    event.preventDefault();
    if (
      !mealName.trim() ||
      mealName.length > 200 ||
      (calories !== "" &&
        (!Number.isFinite(Number(calories)) ||
          Number(calories) < 0 ||
          Number(calories) > 20000))
    ) {
      setError(
        "Add a meal name and, optionally, calories between 0 and 20,000.",
      );
      return;
    }
    if (
      await updateDay(
        {
          meals: [
            ...day.meals,
            {
              id: createId(),
              name: mealName.trim(),
              calories: calories === "" ? undefined : Number(calories),
              photo: mealPhoto,
            },
          ],
        },
        "Meal saved",
      )
    )
      close();
  }
  function exportBackup() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(currentData.current)], {
        type: "application/json",
      }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `fitness-journal-${localDate()}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importBackup(file?: File) {
    if (!file) return;
    try {
      if (file.size > 100_000_000)
        throw new Error("Backup must be smaller than 100 MB.");
      setRestore(validateData(JSON.parse(await file.text())));
      setDialog("restore");
      setError("");
    } catch (reason) {
      setNotice(
        reason instanceof Error ? reason.message : "Unable to open backup.",
      );
    }
  }
  const allDays = Object.values(data.days).sort((left, right) =>
    left.date.localeCompare(right.date),
  );
  const cutoff = new Date(`${localDate()}T12:00:00`);
  cutoff.setDate(cutoff.getDate() - Number(range) + 1);
  const chartDays = allDays.filter(
    (item) => item.date >= localDate(cutoff) && item.date <= localDate(),
  );
  const chartData = chartDays.map((item) => {
    const windowStart = new Date(`${item.date}T12:00:00`);
    windowStart.setDate(windowStart.getDate() - 6);
    const previous = allDays.filter(
      (candidate) =>
        candidate.date <= item.date &&
        candidate.date >= localDate(windowStart) &&
        candidate.weight !== undefined,
    );
    return {
      date: item.date,
      value:
        metric === "bmi"
          ? bodyMetrics(data.profile?.heightCm, item.weight).bmi
          : metric === "waistCm"
            ? item.waistCm
            : metric === "bodyFat"
              ? item.bodyFat
              : metric === "water"
                ? item.water || undefined
                : item[metric as "weight" | "steps" | "workout"],
      average:
        metric === "weight" && previous.length
          ? previous.reduce((total, entry) => total + entry.weight!, 0) /
            previous.length
          : undefined,
    };
  });
  const weights = chartDays.filter((item) => item.weight !== undefined);
  const weightChange =
    weights.length > 1
      ? weights[weights.length - 1].weight! - weights[0].weight!
      : undefined;
  const photoDays = allDays.flatMap((item) =>
    item.photos.map((photo) => ({ ...photo, date: item.date })),
  );
  const logged = fields.filter((key) => day[key] !== undefined).length;
  const mealCalories = day.meals.reduce(
    (total, meal) => total + (meal.calories ?? 0),
    0,
  );

  return (
    <Page title={`Fitness journal - ${view}`} titleVisuallyHidden>
      <div className="journal-shell" aria-busy={!ready}>
        <header className="app-header">
          <div className="wordmark">
            <Image
              src="/icons/icon-192.png"
              alt="Form progress logo"
              UNSAFE_className="brand-mark"
            />
            <span>
              Form<span className="brand-dot"> / </span>
              <span className="brand-subtitle">personal journal</span>
            </span>
          </div>
          <span className="local-label">LOCAL / PRIVATE</span>
        </header>
        <div className="navigation">
          <TabNavigation aria-label="Main views">
            {(["Today", "Progress", "History", "Settings"] as View[]).map(
              (item) => (
                <TabNavigationItem
                  key={item}
                  isCurrent={view === item}
                  onClick={() => {
                    setView(item);
                    if (item === "Today") setDate(localDate());
                  }}
                >
                  {item}
                </TabNavigationItem>
              ),
            )}
          </TabNavigation>
        </div>
        <div className="page-content">
          {waterReminder && (
            <section className="water-reminder" aria-label="Water reminder">
              <div role="status">
                <strong>Time for a water break?</strong>
                <p>A moment to pause and have a drink.</p>
              </div>
              <div className="button-row">
                <Button
                  size="small"
                  disabled={saving}
                  onClick={() => {
                    void addWater(waterSettings.glassMl, localDate());
                  }}
                >
                  Drank a glass ({waterSettings.glassMl} ml)
                </Button>
                <Button
                  size="small"
                  variant="secondary"
                  disabled={saving}
                  onClick={() => {
                    void saveWaterSettings({
                      ...waterSettings,
                      snoozedUntil: Date.now() + 15 * 60000,
                    });
                  }}
                >
                  Snooze 15 min
                </Button>
                <Button
                  size="small"
                  variant="tertiary"
                  disabled={saving}
                  onClick={() => {
                    void saveWaterSettings({
                      ...waterSettings,
                      pausedDate: localDate(),
                    });
                  }}
                >
                  Pause today
                </Button>
              </div>
            </section>
          )}
          <div className="page-heading">
            <div>
              <p className="eyebrow">
                {view === "Today"
                  ? prettyDate(date)
                  : "YOUR PERSONAL FITNESS JOURNAL"}
              </p>
              <h2>
                {view === "Today"
                  ? "Your daily rhythm."
                  : view === "Progress"
                    ? "See the bigger picture."
                    : view === "History"
                      ? "Every day adds up."
                      : "Make it yours."}
              </h2>
              <p className="muted">
                {view === "Today"
                  ? "Your day, at your pace."
                  : view === "Progress"
                    ? "Real entries. Meaningful trends."
                    : view === "History"
                      ? "Revisit a day, or pick up where you left off."
                      : "Your connections, your data, your control."}
              </p>
            </div>
            {view === "Today" && (
              <Button disabled={!ready || saving} onClick={() => openCheckin()}>
                {logged === fields.length
                  ? "Review check-in"
                  : "Guided check-in"}
              </Button>
            )}
          </div>
          <div className="save-status" role="status">
            {!ready
              ? notice || "Opening your journal..."
              : saving
                ? "Saving..."
                : notice}
          </div>
          {view === "Today" && (
            <TodayDashboard
              key={date}
              goal={
                <GoalProgress
                  goal={data.goal}
                  days={allDays}
                  asOf={date}
                  disabled={!ready || saving}
                  onSave={(goal) =>
                    commit(
                      { ...currentData.current, goal },
                      goal ? "Goal saved" : "Goal removed",
                    )
                  }
                  onCompare={() => setView("Progress")}
                />
              }
              measurements={
                <BodyMeasurements
                  profile={data.profile ?? {}}
                  days={allDays}
                  date={date}
                  disabled={!ready || saving}
                  onProfile={(profile) =>
                    commit({ ...currentData.current, profile }, "Height saved")
                  }
                  onMeasurement={(patch) =>
                    updateDay(patch, "Body measurement saved")
                  }
                />
              }
              day={day}
              lastWeight={
                allDays
                  .filter(
                    (item) => item.date < date && item.weight !== undefined,
                  )
                  .at(-1)?.weight
              }
              lastSteps={
                allDays
                  .filter(
                    (item) => item.date < date && item.steps !== undefined,
                  )
                  .at(-1)?.steps
              }
              lastMeal={allDays
                .filter((item) => item.date <= date)
                .flatMap((item) => item.meals)
                .at(-1)}
              disabled={!ready || saving}
              busy={busy}
              onUpdate={updateDay}
              onDate={setDate}
              onMealPhoto={logMealPhoto}
              onRepeat={async (meal) => {
                await updateDay(
                  { meals: [...day.meals, { ...meal, id: createId() }] },
                  "Meal repeated",
                );
              }}
              onRemoveMeal={async (id) => {
                await updateDay(
                  { meals: day.meals.filter((meal) => meal.id !== id) },
                  "Meal removed",
                );
              }}
              onConnect={() => setDialog("connections")}
              onPhotos={() => {
                setError("");
                setDialog("photos");
              }}
              onDetails={() => {
                setMealName("");
                setCalories("");
                setMealPhoto(undefined);
                setError("");
                setDialog("meal");
              }}
              water={
                <WaterTracker
                  key={date}
                  total={day.water}
                  settings={waterSettings}
                  disabled={!ready || saving}
                  onWater={(amount) => addWater(amount)}
                  onSettings={saveWaterSettings}
                />
              }
            />
          )}
          {view === "Progress" && (
            <>
              <GoalProgress
                goal={data.goal}
                days={allDays}
                asOf={localDate()}
                expanded
                disabled={!ready || saving}
                onSave={(goal) =>
                  commit(
                    { ...currentData.current, goal },
                    goal ? "Goal saved" : "Goal removed",
                  )
                }
              />
              <BodyMeasurements
                profile={data.profile ?? {}}
                days={allDays}
                date={localDate()}
                disabled={!ready || saving}
                onProfile={(profile) =>
                  commit({ ...currentData.current, profile }, "Height saved")
                }
                onMeasurement={(patch) => {
                  const today = localDate();
                  const latest = currentData.current;
                  return commit(
                    {
                      ...latest,
                      days: {
                        ...latest.days,
                        [today]: {
                          ...(latest.days[today] ?? emptyDay(today)),
                          ...patch,
                        },
                      },
                    },
                    "Body measurement saved",
                  );
                }}
              />
              <div className="progress-controls">
                <SegmentedControl
                  aria-label="Progress category"
                  value={
                    ["bmi", "waistCm", "bodyFat"].includes(metric)
                      ? "body"
                      : "daily"
                  }
                  onChange={(value) =>
                    setMetric(value === "body" ? "bmi" : "weight")
                  }
                  items={[
                    { value: "daily", label: "Daily habits" },
                    { value: "body", label: "Body metrics" },
                  ]}
                />
                <SegmentedControl
                  aria-label="Progress metric"
                  value={metric}
                  onChange={setMetric}
                  items={
                    ["bmi", "waistCm", "bodyFat"].includes(metric)
                      ? [
                          { value: "bmi", label: "BMI" },
                          { value: "waistCm", label: "Waist" },
                          { value: "bodyFat", label: "Body fat" },
                        ]
                      : [
                          { value: "weight", label: "Weight" },
                          { value: "steps", label: "Steps" },
                          { value: "water", label: "Water" },
                          { value: "workout", label: "Activity" },
                        ]
                  }
                />
                <SegmentedControl
                  aria-label="Date range"
                  value={range}
                  onChange={setRange}
                  items={[
                    { value: "7", label: "7 days" },
                    { value: "30", label: "30 days" },
                    { value: "90", label: "90 days" },
                  ]}
                />
              </div>
              <section className="chart-section">
                <div className="section-heading">
                  <h2>{metricLabels[metric]}</h2>
                  <span className="muted">
                    {
                      chartData.filter((item) => item.value !== undefined)
                        .length
                    }{" "}
                    recorded days
                  </span>
                </div>
                {chartData.some((item) => item.value !== undefined) ? (
                  <>
                    <div
                      className="chart"
                      role="img"
                      aria-label={`${metric} chart for the last ${range} days. Exact values are in the table below.`}
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={chartData}
                          margin={{ left: 0, right: 24, top: 24, bottom: 8 }}
                        >
                          <CartesianGrid
                            vertical={false}
                            stroke="currentColor"
                            strokeOpacity={0.1}
                          />
                          <XAxis
                            dataKey="date"
                            tickFormatter={(value) => prettyDate(value, true)}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            domain={
                              metric === "weight" ||
                              metric === "bmi" ||
                              metric === "waistCm" ||
                              metric === "bodyFat"
                                ? ["auto", "auto"]
                                : [0, "auto"]
                            }
                            tickLine={false}
                            axisLine={false}
                            width={55}
                          />
                          <Tooltip
                            labelFormatter={(value) =>
                              prettyDate(String(value), true)
                            }
                          />
                          <Line
                            name="Recorded"
                            type="linear"
                            dataKey="value"
                            stroke="var(--ld-semantic-color-text-brand)"
                            strokeWidth={2}
                            dot={{ r: 4 }}
                            connectNulls={false}
                          />
                          {metric === "weight" && (
                            <Line
                              name="7-day average (recorded days)"
                              type="monotone"
                              dataKey="average"
                              stroke="var(--ld-semantic-color-text-positive)"
                              strokeWidth={2}
                              strokeDasharray="5 5"
                              dot={false}
                            />
                          )}
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                    {metric === "weight" && (
                      <p className="caption">
                        Dashed line: average of available weigh-ins in each
                        seven-day window.
                      </p>
                    )}
                    {metric === "bmi" && (
                      <p className="caption">
                        Calculated from recorded weights and your current
                        profile height. Changing height recalculates this chart.
                      </p>
                    )}
                    <details>
                      <summary>View recorded values</summary>
                      <table>
                        <thead>
                          <tr>
                            <th scope="col">Date</th>
                            <th scope="col">{metricLabels[metric]}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {chartData
                            .filter((item) => item.value !== undefined)
                            .map((item) => (
                              <tr key={item.date}>
                                <td>{prettyDate(item.date, true)}</td>
                                <td>
                                  {metric === "bmi"
                                    ? item.value?.toFixed(1)
                                    : item.value}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </details>
                  </>
                ) : (
                  <div className="empty-state">
                    <h3>Your next chapter starts with one entry.</h3>
                    <p>No {metric} entries in this period yet.</p>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setView("Today");
                        setDate(localDate());
                      }}
                    >
                      Go to today
                    </Button>
                  </div>
                )}
              </section>
              <div className="insight-row">
                <div>
                  <p className="eyebrow">WEIGHT CHANGE · SELECTED PERIOD</p>
                  <strong>
                    {weightChange === undefined
                      ? "Need two weigh-ins"
                      : `${weightChange > 0 ? "+" : ""}${weightChange.toFixed(1)} kg`}
                  </strong>
                </div>
                <div>
                  <p className="eyebrow">DAYS WITH ENTRIES · SELECTED PERIOD</p>
                  <strong>{chartDays.length} days</strong>
                </div>
              </div>
              <section className="photo-comparison">
                <h2>Progress in pictures</h2>
                {photoDays.length ? (
                  <div className="photo-grid">
                    {photoDays.map((photo) => (
                      <figure key={photo.id}>
                        <Image
                          src={photo.image}
                          alt={`Progress photo from ${prettyDate(photo.date)}`}
                        />
                        <figcaption>{prettyDate(photo.date, true)}</figcaption>
                      </figure>
                    ))}
                  </div>
                ) : (
                  <p className="muted">
                    Your progress photos will appear here, side by side.
                  </p>
                )}
              </section>
            </>
          )}
          {view === "History" && (
            <section>
              <div className="date-picker">
                <TextField
                  label="Open a date"
                  value={date}
                  onChange={(event) => {
                    if (event.target.value) setDate(event.target.value);
                  }}
                  textFieldProps={{ type: "date", max: localDate() }}
                />
                <Button
                  variant="secondary"
                  disabled={!ready || date > localDate()}
                  onClick={() => setView("Today")}
                >
                  Open day
                </Button>
              </div>
              {!allDays.length ? (
                <div className="empty-state">
                  <h3>A fresh start.</h3>
                  <p>Your saved days will appear here.</p>
                </div>
              ) : (
                <div className="history-list">
                  {[...allDays].reverse().map((item) => (
                    <article className="history-row" key={item.date}>
                      <div>
                        <h3>{prettyDate(item.date)}</h3>
                        <p className="muted">
                          {item.weight === undefined
                            ? "No weigh-in"
                            : `${item.weight} kg`}{" "}
                          ·{" "}
                          {item.steps === undefined
                            ? "Steps not recorded"
                            : `${item.steps.toLocaleString()} steps`}{" "}
                          · {item.meals.length} meals · {item.water} ml water
                        </p>
                      </div>
                      <Button
                        size="small"
                        variant="secondary"
                        onClick={() => {
                          setDate(item.date);
                          setView("Today");
                        }}
                      >
                        View / edit
                      </Button>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
          {view === "Settings" && (
            <div className="settings-sections">
              <GoalProgress
                goal={data.goal}
                days={allDays}
                asOf={localDate()}
                disabled={!ready || saving}
                onSave={(goal) =>
                  commit(
                    { ...currentData.current, goal },
                    goal ? "Goal saved" : "Goal removed",
                  )
                }
                onCompare={() => setView("Progress")}
              />
              <OfflineStatus disabled={!ready || saving} />
              <section>
                <h2>Connected sources</h2>
                <p className="muted">
                  Apple Health and Gemini are not connected in this local web
                  version.
                </p>
                <Button
                  variant="secondary"
                  onClick={() => setDialog("connections")}
                >
                  Connection details
                </Button>
              </section>
              <section>
                <h2>Your data stays yours.</h2>
                <p className="muted">
                  Entries and photos are stored in this browser on this device.
                  No account or fitness-data upload. Clearing browser data can
                  remove your journal. Keep backups somewhere private; exports
                  are not encrypted.
                </p>
                <div className="button-row">
                  <Button disabled={!ready} onClick={exportBackup}>
                    Export backup
                  </Button>
                  <label className="file-label">
                    Restore backup
                    <input
                      type="file"
                      accept="application/json,.json"
                      disabled={!ready || saving}
                      onChange={(event) => {
                        void importBackup(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </section>
              <section>
                <h2>About this first version</h2>
                <p className="muted">
                  Weight uses kilograms, water uses milliliters. Food calories
                  are optional manual estimates. Charts show recorded entries,
                  not medical advice. Browser data is not synchronized between
                  devices. An installed, cached production build works offline.
                  Apple Health and Gemini integrations are not enabled.
                </p>
              </section>
            </div>
          )}
        </div>
        <footer className="app-footer">
          <span>Small steps. Your own pace.</span>
          <span>FORM / PERSONAL JOURNAL</span>
        </footer>
      </div>
      <Modal
        isOpen={dialog === "checkin"}
        onClose={close}
        title={
          field === "energy"
            ? "How is your energy?"
            : field
              ? fieldInfo[field].title
              : "Daily check-in"
        }
        size="small"
      >
        <p className="eyebrow">
          {prettyDate(date, true)} · {index + 1} OF {queue.length}
        </p>
        {field === "energy" ? (
          <div className="energy-choices">
            {["Low", "Okay", "Good", "Great"].map((energy) => (
              <Button
                key={energy}
                ref={energy === "Low" ? energyChoice : undefined}
                variant="secondary"
                disabled={saving}
                onClick={async () => {
                  if (await updateDay({ energy })) advance();
                }}
              >
                {energy}
              </Button>
            ))}
          </div>
        ) : (
          field && (
            <QuickNumber
              key={field}
              autoFocus
              label={fieldInfo[field].label}
              unit={
                field === "weight"
                  ? "kg"
                  : field === "sleep"
                    ? "hours"
                    : field === "steps"
                      ? "steps"
                      : "min"
              }
              initial={
                input !== ""
                  ? Number(input)
                  : field === "weight"
                    ? (allDays
                        .filter(
                          (item) =>
                            item.date < date && item.weight !== undefined,
                        )
                        .at(-1)?.weight ?? 75)
                    : field === "sleep"
                      ? 8
                      : field === "steps"
                        ? 5000
                        : 30
              }
              min={fieldInfo[field].min}
              max={fieldInfo[field].max}
              step={fieldInfo[field].step}
              recorded={day[field] !== undefined}
              disabled={saving}
              saveLabel={
                index + 1 === queue.length ? "Save & finish" : "Save & next"
              }
              onSave={async (value) => {
                if (await updateDay({ [field]: value })) advance();
              }}
            />
          )
        )}
        <div className="modal-navigation">
          <Button
            variant="tertiary"
            disabled={!index || saving}
            onClick={() => {
              const previous = queue[index - 1];
              setIndex(index - 1);
              setInput(
                String(currentData.current.days[date]?.[previous] ?? ""),
              );
              setError("");
            }}
          >
            Back
          </Button>
          <Button variant="tertiary" disabled={saving} onClick={advance}>
            Skip
          </Button>
        </div>
      </Modal>
      <Modal
        isOpen={dialog === "meal"}
        onClose={close}
        title="What's on your plate?"
        size="small"
      >
        <form onSubmit={saveMeal} noValidate>
          <div className="modal-fields">
            <PhotoPicker
              label={
                mealPhoto ? "Change meal photo" : "Take or choose a food photo"
              }
              disabled={busy || saving}
              onPhoto={(file) => upload(file, false)}
            />
            {mealPhoto && (
              <Image
                src={mealPhoto}
                alt="Meal photo to save"
                UNSAFE_className="meal-preview"
              />
            )}
            <p className="caption">Gemini analysis is not connected yet.</p>
            <TextField
              label="Meal"
              value={mealName}
              error={error || undefined}
              onChange={(event) => {
                setMealName(event.target.value);
                setError("");
              }}
              textFieldProps={{ maxLength: 200, required: true }}
            />
            <TextField
              label="Calories (optional)"
              value={calories}
              onChange={(event) => setCalories(event.target.value)}
              type="number"
              textFieldProps={{ min: 0, max: 20000, inputMode: "decimal" }}
            />
            <Button type="submit" disabled={saving || busy} isFullWidth>
              {busy ? "Processing photo..." : "Save meal"}
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        isOpen={dialog === "photos"}
        onClose={close}
        title="Your progress, in pictures"
        size="medium"
      >
        <p>{prettyDate(date)}</p>
        <PhotoPicker
          label="Add progress photo"
          disabled={busy || saving}
          onPhoto={(file) => upload(file, true)}
        />
        <p className="caption" role="status">
          {busy
            ? "Processing photo..."
            : error || "Photos remain on this device."}
        </p>
        <div className="photo-grid">
          {day.photos.map((photo) => (
            <figure key={photo.id}>
              <Image
                src={photo.image}
                alt={`Progress photo from ${prettyDate(date)}`}
              />
              <Button
                variant="tertiary"
                size="small"
                disabled={saving}
                onClick={() =>
                  updateDay(
                    {
                      photos: day.photos.filter((item) => item.id !== photo.id),
                    },
                    "Photo removed",
                  )
                }
              >
                Remove
              </Button>
            </figure>
          ))}
        </div>
      </Modal>
      <Modal
        isOpen={dialog === "connections"}
        onClose={close}
        title="Your connected sources"
        size="small"
      >
        <div className="connection-details">
          <div>
            <h3>
              Apple Health <span className="small-label">NOT CONNECTED</span>
            </h3>
            <p>
              Steps, workouts, sleep, and compatible scale readings can be
              imported in a future iOS version. HealthKit cannot be accessed
              from this browser app.
            </p>
          </div>
          <div>
            <h3>
              Gemini food analysis{" "}
              <span className="small-label">NOT CONNECTED</span>
            </h3>
            <p>
              Photo logging works locally. AI estimates require a secure backend
              and your consent to send selected photos to Google. No photo is
              sent for analysis in this version.
            </p>
          </div>
        </div>
        <Button isFullWidth onClick={close}>
          Got it
        </Button>
      </Modal>
      <Modal
        isOpen={dialog === "restore"}
        onClose={() => {
          close();
          setRestore(undefined);
        }}
        title="Replace this journal?"
        size="small"
      >
        <p>
          This backup contains {Object.keys(restore?.days ?? {}).length} days.
          Restoring replaces all current entries and photos on this device.
          Export your current journal first.
        </p>
        <div className="button-row">
          <Button variant="secondary" onClick={exportBackup}>
            Export current
          </Button>
          <Button
            disabled={saving || !restore}
            onClick={async () => {
              if (restore && (await commit(restore, "Backup restored"))) {
                setRestore(undefined);
                close();
              }
            }}
          >
            Replace with backup
          </Button>
        </div>
      </Modal>
    </Page>
  );
}
