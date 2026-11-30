"use client";

import { useEffect, useRef, useState } from "react";

import { useEdition } from "@/components/edition/edition";
import { MOOD_OPTIONS, moodLabel } from "@/lib/entries";
import { useDesktopWidth } from "./use-desktop-width";
import styles from "./mood-picker.module.css";

const choices = [{ value: "", label: "不标注" }, ...MOOD_OPTIONS];

type MoodPickerProps = {
  value: string;
  disabled: boolean;
  error?: string;
  onChange: (value: string) => void;
};

export function MoodPicker({ value, disabled, error, onChange }: MoodPickerProps) {
  const { edition } = useEdition();
  const desktopWidth = useDesktopWidth();
  const compact = edition === "shanjian" && desktopWidth;
  const [open, setOpen] = useState(false);
  const fieldsetRef = useRef<HTMLFieldSetElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const shouldFocusChoice = useRef(false);

  useEffect(() => {
    if (!compact || !open) return;

    if (shouldFocusChoice.current) {
      shouldFocusChoice.current = false;
      fieldsetRef.current?.querySelector<HTMLInputElement>("input:checked, input")?.focus({ preventScroll: true });
    }

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !fieldsetRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [compact, open]);

  if (compact) {
    const activeLabel = value ? moodLabel(Number(value)) : null;
    return (
      <fieldset
        ref={fieldsetRef}
        id="entry-mood"
        className={`${styles.field} ${styles.compactField}`}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "entry-mood-error" : undefined}
        onBlur={event => {
          if (open && event.relatedTarget instanceof Node && !fieldsetRef.current?.contains(event.relatedTarget)) {
            setOpen(false);
          }
        }}
      >
        <legend className="sr-only">情绪</legend>
        {!open && (
          <button
            ref={triggerRef}
            type="button"
            className={styles.compactTrigger}
            data-active={activeLabel ? "" : undefined}
            aria-expanded="false"
            aria-controls="entry-mood-choices"
            disabled={disabled}
            onClick={() => {
              shouldFocusChoice.current = true;
              setOpen(true);
            }}
          >
            {activeLabel ? `心情 · ${activeLabel}` : "记心情"}
          </button>
        )}
        <div id="entry-mood-choices" className={styles.choices} hidden={!open}>
          {choices.map(option => (
            <label
              key={option.value}
              className={styles.choice}
              onClick={event => {
                if (event.detail > 0) setOpen(false);
              }}
            >
              <input
                type="radio"
                name="mood"
                value={option.value}
                checked={value === String(option.value)}
                onChange={event => onChange(event.currentTarget.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
        {error && <p className="field-error" id="entry-mood-error">{error}</p>}
      </fieldset>
    );
  }

  return (
    <fieldset id="entry-mood" className={styles.field} disabled={disabled}
      aria-invalid={Boolean(error)} aria-describedby={error ? "entry-mood-error" : undefined}>
      <legend className={`field-label ${styles.legend}`}>情绪</legend>
      <div className={styles.choices}>
        {choices.map(option => (
          <label key={option.value} className={styles.choice}>
            <input type="radio" name="mood" value={option.value} checked={value === String(option.value)}
              onChange={event => onChange(event.currentTarget.value)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {error && <p className="field-error" id="entry-mood-error">{error}</p>}
    </fieldset>
  );
}
