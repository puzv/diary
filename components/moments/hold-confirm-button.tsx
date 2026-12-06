"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import moments from "./hold-confirm-button.module.css";
import { createSpring, isMotionEnabled, type SpringController } from "./spring";

type HoldConfirmButtonProps = {
  onConfirm: () => void;
  holdMs?: number;
  holdingLabel?: string;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
};

export function HoldConfirmButton({
  onConfirm,
  holdMs = 950,
  holdingLabel = "继续按住确认…",
  disabled = false,
  className,
  children,
}: HoldConfirmButtonProps) {
  const fillRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const springRef = useRef<SpringController | null>(null);
  const fillAnimRef = useRef<Animation | null>(null);
  const trembleAnimRef = useRef<Animation | null>(null);
  const timerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);
  const startedRef = useRef(0);
  const holdingRef = useRef(false);
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);
  const [nudge, setNudge] = useState(false);

  useEffect(() => {
    const spring = createSpring([0], ([value]) => {
      const fill = fillRef.current;
      if (fill) {
        const clamped = Math.max(0, Math.min(1, value));
        fill.style.transform = `scaleX(${clamped.toFixed(4)})`;
      }
    });
    springRef.current = spring;

    return () => {
      spring.stop();
      fillAnimRef.current?.cancel();
      trembleAnimRef.current?.cancel();
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
      if (doneTimerRef.current) window.clearTimeout(doneTimerRef.current);
    };
  }, []);

  function clearAnims() {
    fillAnimRef.current?.cancel();
    fillAnimRef.current = null;
    trembleAnimRef.current?.cancel();
    trembleAnimRef.current = null;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function releaseHold() {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setHolding(false);

    const elapsed = performance.now() - startedRef.current;
    const pct = Math.max(0, Math.min(1, elapsed / holdMs));
    clearAnims();

    if (elapsed < 240) {
      setNudge(true);
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = window.setTimeout(() => setNudge(false), 1100);
    }

    const spring = springRef.current;
    if (spring) {
      spring.set([pct]);
      spring.to([0]);
    } else if (fillRef.current) {
      fillRef.current.style.transform = "scaleX(0)";
    }
  }

  function finishHold() {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    clearAnims();
    springRef.current?.set([1]);
    setHolding(false);
    setNudge(false);
    setDone(true);

    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(12);
      } catch {
        // Ignore vibrate permission denials.
      }
    }

    if (doneTimerRef.current) window.clearTimeout(doneTimerRef.current);
    doneTimerRef.current = window.setTimeout(() => {
      setDone(false);
      springRef.current?.to([0]);
    }, 1100);

    onConfirm();
  }

  function startHold() {
    if (disabled || done || holdingRef.current) return;
    holdingRef.current = true;
    startedRef.current = performance.now();
    setHolding(true);
    setNudge(false);
    springRef.current?.stop();

    const fill = fillRef.current;
    const label = labelRef.current;

    if (fill && isMotionEnabled() && typeof fill.animate === "function") {
      const currentScale = springRef.current?.value[0] ?? 0;
      fillAnimRef.current = fill.animate(
        [
          { transform: `scaleX(${currentScale.toFixed(4)})` },
          { transform: "scaleX(1)" },
        ],
        { duration: holdMs, easing: "cubic-bezier(.45, 0, .6, 1)", fill: "forwards" },
      );
      if (label && typeof label.animate === "function") {
        trembleAnimRef.current = label.animate(
          [
            { translate: "0 0" },
            { translate: "-0.7px 0" },
            { translate: "0.7px 0" },
            { translate: "0 0" },
          ],
          { duration: 105, iterations: Infinity, delay: holdMs * 0.52 },
        );
      }
    } else {
      springRef.current?.set([1]);
    }

    timerRef.current = window.setTimeout(finishHold, holdMs);
  }

  const rootClass = [
    moments.holdBtn,
    done ? moments.holdDone : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      data-moment-control=""
      data-holding={holding ? "" : undefined}
      data-done={done ? "" : undefined}
      className={rootClass}
      disabled={disabled}
      onContextMenu={event => event.preventDefault()}
      onPointerDown={event => {
        if (event.button !== 0 && event.pointerType === "mouse") return;
        startHold();
      }}
      onPointerUp={releaseHold}
      onPointerLeave={releaseHold}
      onPointerCancel={releaseHold}
      onBlur={releaseHold}
      onKeyDown={event => {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) {
          event.preventDefault();
          startHold();
        }
      }}
      onKeyUp={event => {
        if (event.key === " " || event.key === "Enter") {
          releaseHold();
        }
      }}
    >
      <span ref={fillRef} className={moments.holdFill} aria-hidden="true" />
      <span ref={labelRef} className={moments.holdLabel}>
        {done ? (
          <svg className={moments.holdCheck} viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M3.2 8.4L6.4 11.6L12.8 4.8" />
          </svg>
        ) : nudge ? (
          "请按住不放"
        ) : holding ? (
          holdingLabel
        ) : (
          children
        )}
      </span>
    </button>
  );
}
