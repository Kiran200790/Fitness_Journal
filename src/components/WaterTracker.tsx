import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Button,
  Modal,
  SegmentedControl,
  Switch,
  TextField,
} from "@walmart/ld-kit";
import { localDate, type WaterSettings } from "./storage";

const portions = [
  { label: "Quarter", fraction: 0.25, fill: "quarter" },
  { label: "Half", fraction: 0.5, fill: "half" },
  { label: "Full", fraction: 1, fill: "full" },
];
const windows = {
  early: { startHour: 7, endHour: 21, label: "7 am - 9 pm" },
  day: { startHour: 8, endHour: 22, label: "8 am - 10 pm" },
  late: { startHour: 10, endHour: 23, label: "10 am - 11 pm" },
};

export function useWaterReminder(
  settings: WaterSettings,
  lastWaterAt: number | undefined,
  enabled: boolean,
) {
  const [now, setNow] = useState(Date.now);
  const [visible, setVisible] = useState(() => !document.hidden);
  const openedAt = useRef(Date.now());
  useEffect(() => {
    const tick = () => {
      setNow(Date.now());
      setVisible(!document.hidden);
    };
    const timer = window.setInterval(tick, 15000);
    document.addEventListener("visibilitychange", tick);
    tick();
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const hour = new Date(now).getHours();
  const anchor = Math.max(
    lastWaterAt ?? 0,
    settings.reminderAnchor || openedAt.current,
  );
  return (
    enabled &&
    visible &&
    settings.reminders &&
    settings.pausedDate !== localDate(new Date(now)) &&
    hour >= settings.startHour &&
    hour < settings.endHour &&
    now >=
      Math.max(anchor + settings.intervalMinutes * 60000, settings.snoozedUntil)
  );
}

export default function WaterTracker({
  total,
  settings,
  disabled,
  onWater,
  onSettings,
}: {
  total: number;
  settings: WaterSettings;
  disabled: boolean;
  onWater: (amount: number) => Promise<boolean>;
  onSettings: (settings: WaterSettings) => Promise<boolean>;
}) {
  const [dialog, setDialog] = useState<"glass" | "reminders" | null>(null);
  const [glass, setGlass] = useState(String(settings.glassMl));
  const [target, setTarget] = useState(String(settings.targetMl));
  const [error, setError] = useState("");
  const [undoAmount, setUndoAmount] = useState(0);
  const glassRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<HTMLInputElement>(null);
  async function saveGlass(event: FormEvent) {
    event.preventDefault();
    if (
      !Number.isInteger(Number(glass)) ||
      Number(glass) < 50 ||
      Number(glass) > 2000
    ) {
      setError("Choose a whole number between 50 and 2,000 ml.");
      glassRef.current?.focus();
      return;
    }
    if (
      !Number.isInteger(Number(target)) ||
      Number(target) < 250 ||
      Number(target) > 10000
    ) {
      setError("Choose a daily reference between 250 and 10,000 ml.");
      targetRef.current?.focus();
      return;
    }
    if (
      await onSettings({
        ...settings,
        glassMl: Number(glass),
        targetMl: Number(target),
      })
    ) {
      setDialog(null);
      setError("");
    }
  }
  async function logWater(amount: number) {
    if (await onWater(amount)) setUndoAmount(amount);
  }
  return (
    <section className="water-section" aria-label="Water intake">
      <div className="section-heading">
        <h2>Stay hydrated</h2>
        <Button
          size="small"
          variant="tertiary"
          disabled={disabled}
          onClick={() => {
            setGlass(String(settings.glassMl));
            setTarget(String(settings.targetMl));
            setError("");
            setDialog("glass");
          }}
        >
          Glass size
        </Button>
      </div>
      <div className="water-total">
        <p className="water-number">
          {(total / 1000).toFixed(2)} <span>L</span>
        </p>
        <span className="caption">{total.toLocaleString()} ml recorded</span>
      </div>
      <div
        className="water-track"
        role="progressbar"
        aria-label="Daily water reference"
        aria-valuemin={0}
        aria-valuemax={settings.targetMl}
        aria-valuenow={Math.min(total, settings.targetMl)}
        aria-valuetext={`${total} of ${settings.targetMl} ml`}
      >
        <div
          style={{
            width: `${Math.min((total / settings.targetMl) * 100, 100)}%`,
          }}
        />
      </div>
      <p className="caption">
        Daily reference: {settings.targetMl.toLocaleString()} ml
      </p>
      <div
        className="glass-choices"
        role="group"
        aria-label={`Log a portion of your ${settings.glassMl} ml glass`}
      >
        {portions.map((portion) => {
          const amount = Math.round(settings.glassMl * portion.fraction);
          return (
            <Button
              key={portion.label}
              variant="secondary"
              shape="square"
              UNSAFE_className="glass-choice"
              disabled={disabled || total + amount > 20000}
              aria-label={`${portion.label} glass, add ${amount} ml`}
              onClick={() => logWater(amount)}
            >
              <span className="glass-choice-content">
                <span
                  className={`glass-illustration ${portion.fill}`}
                  aria-hidden="true"
                >
                  <span className="glass-inside">
                    <span className="glass-water" />
                  </span>
                </span>
                <strong>{portion.label}</strong>
                <span className="glass-amount">{amount} ml</span>
              </span>
            </Button>
          );
        })}
      </div>
      <div className="water-control-row">
        <span className="caption">Full glass: {settings.glassMl} ml</span>
        <Button
          variant="tertiary"
          size="small"
          disabled={disabled || !undoAmount || total < undoAmount}
          onClick={async () => {
            if (await onWater(-undoAmount)) setUndoAmount(0);
          }}
        >
          {undoAmount ? `Undo ${undoAmount} ml` : "Undo"}
        </Button>
      </div>
      <div className="water-control-row">
        <span className="caption">
          Reminders {settings.reminders ? "on" : "off"}
        </span>
        <Button
          variant="tertiary"
          size="small"
          disabled={disabled}
          onClick={() => setDialog("reminders")}
        >
          Reminders
        </Button>
      </div>
      <Modal
        isOpen={dialog === "glass"}
        onClose={() => setDialog(null)}
        title="Your everyday glass"
        size="small"
      >
        <form onSubmit={saveGlass} noValidate>
          <div className="modal-fields">
            <TextField
              ref={glassRef}
              label="Full glass (ml)"
              type="number"
              value={glass}
              error={error.startsWith("Choose a whole") ? error : undefined}
              onChange={(event) => {
                setGlass(event.target.value);
                setError("");
              }}
              textFieldProps={{
                min: 50,
                max: 2000,
                step: 1,
                inputMode: "numeric",
              }}
            />
            <TextField
              ref={targetRef}
              label="Daily water reference (ml)"
              type="number"
              value={target}
              error={error.startsWith("Choose a daily") ? error : undefined}
              onChange={(event) => {
                setTarget(event.target.value);
                setError("");
              }}
              textFieldProps={{
                min: 250,
                max: 10000,
                step: 1,
                inputMode: "numeric",
              }}
            />
            <p className="caption">
              A personal reference, not a medical recommendation. Portion
              amounts are rounded to the nearest ml.
            </p>
            <Button type="submit" disabled={disabled} isFullWidth>
              Save glass settings
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        isOpen={dialog === "reminders"}
        onClose={() => setDialog(null)}
        title="A gentle water reminder"
        size="small"
      >
        <div className="modal-fields">
          <Switch
            label="Remind me to drink water"
            isOn={settings.reminders}
            disabled={disabled}
            onClick={() => {
              void onSettings({
                ...settings,
                reminders: !settings.reminders,
                reminderAnchor: Date.now(),
                snoozedUntil: 0,
                pausedDate: undefined,
              });
            }}
          />
          <p className="caption">
            Reminders appear here only while this app is open and visible. No
            notifications when it is closed or your phone is locked.
          </p>
          {settings.reminders && (
            <>
              <div>
                <h3 className="water-setting-label">Remind me every</h3>
                <SegmentedControl
                  aria-label="Water reminder interval"
                  isFullWidth
                  value={String(settings.intervalMinutes)}
                  disabled={disabled}
                  onChange={(value) => {
                    void onSettings({
                      ...settings,
                      intervalMinutes: Number(value),
                      reminderAnchor: Date.now(),
                      snoozedUntil: 0,
                    });
                  }}
                  items={[
                    { value: "60", label: "1 hour" },
                    { value: "90", label: "90 min" },
                    { value: "120", label: "2 hours" },
                  ]}
                />
              </div>
              <div>
                <h3 className="water-setting-label">Active hours</h3>
                <SegmentedControl
                  aria-label="Water reminder active hours"
                  isFullWidth
                  value={
                    Object.entries(windows).find(
                      ([, window]) =>
                        window.startHour === settings.startHour &&
                        window.endHour === settings.endHour,
                    )?.[0] ?? "day"
                  }
                  disabled={disabled}
                  onChange={(value) => {
                    const window = windows[value as keyof typeof windows];
                    void onSettings({
                      ...settings,
                      startHour: window.startHour,
                      endHour: window.endHour,
                    });
                  }}
                  items={Object.keys(windows).map((value) => ({
                    value,
                    label: value === "early" ? "Early" : value === "late" ? "Late" : "Daytime",
                  }))}
                />
                <p className="caption">{Object.values(windows).find(window => window.startHour === settings.startHour && window.endHour === settings.endHour)?.label ?? `${settings.startHour}:00 - ${settings.endHour}:00`}</p>
              </div>
              <p className="caption">
                Logging water postpones the next reminder. You can snooze a
                reminder or pause it for the day.
              </p>
              {settings.pausedDate === localDate() && (
                <Button
                  variant="secondary"
                  disabled={disabled}
                  onClick={() => {
                    void onSettings({
                      ...settings,
                      pausedDate: undefined,
                      reminderAnchor: Date.now(),
                    });
                  }}
                >
                  Resume today
                </Button>
              )}
            </>
          )}
          <Button
            variant="secondary"
            isFullWidth
            onClick={() => setDialog(null)}
          >
            Done
          </Button>
        </div>
      </Modal>
    </section>
  );
}
