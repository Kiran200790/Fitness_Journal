import { useEffect, useRef, useState } from "react";
import { Button, Icon, IconButton, Slider } from "@walmart/ld-kit";

export default function QuickNumber({
  label,
  unit,
  initial,
  min,
  max,
  step,
  disabled,
  onSave,
  saveLabel = "Record",
  recorded = false,
  autoFocus = false,
}: {
  label: string;
  unit: string;
  initial: number;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  recorded?: boolean;
  autoFocus?: boolean;
  saveLabel?: string;
  onSave: (value: number) => void | Promise<void>;
}) {
  const [value, setValue] = useState(initial);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (autoFocus)
      root.current?.querySelector<HTMLElement>('[role="slider"]')?.focus();
  }, [autoFocus]);
  const adjust = (next: number) =>
    setValue(Math.min(max, Math.max(min, Math.round(next * 10) / 10)));
  return (
    <div className="quick-number" ref={root}>
      <div className="number-adjuster">
        <IconButton
          a11yLabel={`Decrease ${label}`}
          title={`Decrease by ${step}`}
          disabled={disabled || value <= min}
          onClick={() => adjust(value - step)}
        >
          <Icon name="ChevronLeft" decorative />
        </IconButton>
        <div className="number-readout">
          <strong>
            {value.toLocaleString(undefined, { maximumFractionDigits: 1 })}
          </strong>
          <span>{unit}</span>
        </div>
        <IconButton
          a11yLabel={`Increase ${label}`}
          title={`Increase by ${step}`}
          disabled={disabled || value >= max}
          onClick={() => adjust(value + step)}
        >
          <Icon name="ChevronRight" decorative />
        </IconButton>
      </div>
      <Slider
        ariaLabel={label}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(values) => adjust(values[0])}
        disabled={disabled}
        ticks
        minLabel={`${min} ${unit}`}
        maxLabel={`${max} ${unit}`}
      />
      <div className="number-save">
        <span className="caption">
          {value !== initial
            ? "Unsaved change"
            : recorded
              ? "Recorded value"
              : "Not recorded yet"}
        </span>
        <Button
          variant="primary"
          disabled={disabled}
          onClick={() => onSave(value)}
        >
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
