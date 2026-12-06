"use client";

import { useEffect, useRef, useState } from "react";
import moments from "./pin-boxes.module.css";
import { isMotionEnabled } from "./spring";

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
  const [errorFlash, setErrorFlash] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const cellRefs = useRef<(HTMLDivElement | null)[]>([]);
  const prevShakeRef = useRef(shakeCount);

  useEffect(() => {
    if (shakeCount <= prevShakeRef.current) {
      prevShakeRef.current = shakeCount;
      return;
    }
    prevShakeRef.current = shakeCount;
    const flashShowTimer = window.setTimeout(() => setErrorFlash(true), 0);
    const grid = gridRef.current;
    if (grid && isMotionEnabled() && typeof grid.animate === "function") {
      grid.animate(
        [
          { translate: "0 0" },
          { translate: "-9px 0" },
          { translate: "8px 0" },
          { translate: "-6px 0" },
          { translate: "4px 0" },
          { translate: "0 0" },
        ],
        { duration: 420, easing: "ease-out" },
      );
    }
    const timer = window.setTimeout(() => setErrorFlash(false), 620);
    return () => {
      window.clearTimeout(flashShowTimer);
      window.clearTimeout(timer);
    };
  }, [shakeCount]);

  function handleChange(raw: string) {
    const next = raw.replace(/\D/g, "").slice(0, 4);
    onChange(next);

    if (isMotionEnabled()) {
      if (next.length > value.length && next.length < 4) {
        const targetCell = cellRefs.current[next.length - 1];
        targetCell?.animate?.(
          [{ scale: "0.9" }, { scale: "1.09" }, { scale: "1" }],
          { duration: 240, easing: "cubic-bezier(.3, 1.45, .5, 1)" },
        );
      } else if (next.length === 4 && next !== value) {
        cellRefs.current.forEach((cell, index) => {
          cell?.animate?.(
            [{ scale: "1" }, { scale: "1.1" }, { scale: "1" }],
            { duration: 300, delay: index * 50, easing: "ease-out" },
          );
        });
      }
    }

    if (next.length === 4 && next !== value) {
      onComplete?.(next);
    }
  }

  return (
    <div className={moments.pinWrap}>
      <div
        ref={gridRef}
        className={errorFlash ? `${moments.pinGrid} ${moments.pinShake}` : moments.pinGrid}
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
            <div
              key={index}
              ref={el => {
                cellRefs.current[index] = el;
              }}
              className={cellClass}
              aria-hidden="true"
            >
              {filled ? <span className={moments.pinDot} /> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
