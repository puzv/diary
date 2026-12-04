"use client";

import { useState } from "react";
import moments from "./moments.module.css";

type PinBoxesProps = {
  id?: string;
  name?: string;
  value: string;
  onChange: (next: string) => void;
  onComplete?: (completedPin: string) => void;
  shakeCount?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  required?: boolean;
  ariaLabel?: string;
};

export function PinBoxes({
  id,
  name,
  value,
  onChange,
  onComplete,
  shakeCount = 0,
  autoFocus = false,
  disabled = false,
  required = false,
  ariaLabel = "4 位数字密码",
}: PinBoxesProps) {
  const [focused, setFocused] = useState(false);

  function handleChange(raw: string) {
    const next = raw.replace(/\D/g, "").slice(0, 4);
    onChange(next);
    if (next.length === 4 && next !== value) {
      onComplete?.(next);
    }
  }

  return (
    <div className={moments.pinWrap}>
      <div
        key={shakeCount}
        className={shakeCount > 0 ? `${moments.pinGrid} ${moments.pinShake}` : moments.pinGrid}
      >
        <input
          id={id}
          name={name}
          type="password"
          inputMode="numeric"
          pattern="[0-9]{4}"
          maxLength={4}
          autoComplete="one-time-code"
          autoFocus={autoFocus}
          disabled={disabled}
          required={required}
          aria-label={ariaLabel}
          className={moments.pinInput}
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={event => handleChange(event.target.value)}
        />
        {[0, 1, 2, 3].map(index => {
          const filled = index < value.length;
          const active = focused && index === Math.min(value.length, 3);
          const cellClass = [
            moments.pinCell,
            filled ? moments.pinCellFilled : "",
            active ? moments.pinCellActive : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <div key={index} className={cellClass} aria-hidden="true">
              {filled ? <span className={moments.pinDot} /> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
