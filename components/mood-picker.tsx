"use client";

import { useRef, useState } from "react";

import { isMotionEnabled } from "@/components/moments/spring";
import { MOOD_OPTIONS } from "@/lib/entries";
import styles from "./mood-picker.module.css";

const PEBBLE_COLORS = [
  "#7B8A9C", // 1: 低落
  "#C87D55", // 2: 烦乱
  "#5CA87C", // 3: 平静
  "#E3AA54", // 4: 轻快
  "var(--m-mark, #C84B38)", // 5: 满足
] as const;

type MoodPickerProps = {
  value: string;
  disabled: boolean;
  error?: string;
  onChange: (value: string) => void;
};

export function MoodPicker({ value, disabled, error, onChange }: MoodPickerProps) {
  const [hoverIndex, setHoverIndex] = useState(-1);
  const stoneRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const selectedIndex = MOOD_OPTIONS.findIndex((option) => String(option.value) === value);
  const displayIndex = hoverIndex >= 0 ? hoverIndex : selectedIndex;
  const activeMood = displayIndex >= 0 ? MOOD_OPTIONS[displayIndex] : null;
  const activeColor = displayIndex >= 0 ? PEBBLE_COLORS[displayIndex] : undefined;

  function handleSelect(index: number) {
    const option = MOOD_OPTIONS[index];
    if (!option) return;
    const nextValue = value === String(option.value) ? "" : String(option.value);
    onChange(nextValue);

    if (nextValue !== "" && isMotionEnabled()) {
      stoneRefs.current.forEach((stone, stoneIdx) => {
        if (!stone || stoneIdx > index || typeof stone.animate !== "function") return;
        stone.animate(
          [
            { transform: "translateY(0) scale(1)" },
            { transform: "translateY(-7px) scale(1.16, 0.86)" },
            { transform: "none" },
          ],
          {
            duration: 360,
            delay: stoneIdx * 40,
            easing: "cubic-bezier(.3, .7, .4, 1.4)",
          },
        );
      });
    }
  }

  return (
    <fieldset
      id="entry-mood"
      className={styles.field}
      disabled={disabled}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? "entry-mood-error" : undefined}
    >
      <legend className={`field-label ${styles.legend}`}>情绪</legend>
      <input type="hidden" name="mood" value={value} />

      <div className={styles.pebbleMeter}>
        <span className={styles.prefix} aria-hidden="true">心境</span>

        <div
          className={styles.stonesRow}
          role="radiogroup"
          aria-label="心境鹅卵石选择"
          onPointerLeave={() => setHoverIndex(-1)}
        >
          {MOOD_OPTIONS.map((option, index) => {
            const lit = displayIndex >= 0 && index <= displayIndex;
            const checked = value === String(option.value);
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={option.label}
                title={option.label}
                data-lit={lit ? "true" : "false"}
                className={styles.stoneBtn}
                onPointerEnter={() => setHoverIndex(index)}
                onFocus={() => setHoverIndex(index)}
                onBlur={() => setHoverIndex(-1)}
                onClick={() => handleSelect(index)}
              >
                <span
                  ref={(el) => {
                    stoneRefs.current[index] = el;
                  }}
                  className={styles.stone}
                  data-shape={index}
                  style={{
                    background: lit && activeColor ? activeColor : undefined,
                  }}
                />
              </button>
            );
          })}
        </div>

        <span
          className={styles.readout}
          style={{ color: activeColor ?? undefined }}
        >
          {activeMood ? activeMood.label : "不标注"}
        </span>

        {value !== "" && !disabled && (
          <button
            type="button"
            className={styles.clearBtn}
            aria-label="清除心情标注"
            title="清除心情标注"
            onClick={() => onChange("")}
          >
            ×
          </button>
        )}
      </div>

      {error && <p className="field-error" id="entry-mood-error">{error}</p>}
    </fieldset>
  );
}
