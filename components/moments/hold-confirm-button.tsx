"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import moments from "./moments.module.css";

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
  holdMs = 900,
  holdingLabel = "继续按住确认…",
  disabled = false,
  className,
  children,
}: HoldConfirmButtonProps) {
  const fillRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef(0);
  const startRef = useRef(0);
  const holdingRef = useRef(false);
  const [holding, setHolding] = useState(false);

  useEffect(() => {
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  function stopHold(rewind = true) {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    cancelAnimationFrame(rafRef.current);
    setHolding(false);
    const fill = fillRef.current;
    const label = labelRef.current;
    if (fill && rewind) {
      fill.style.transition = "width 220ms cubic-bezier(.2, .9, .34, 1.16)";
      fill.style.width = "0%";
    }
    if (label) label.style.color = "";
  }

  function startHold() {
    if (disabled || holdingRef.current) return;
    holdingRef.current = true;
    startRef.current = performance.now();
    setHolding(true);

    const tick = (now: number) => {
      if (!holdingRef.current) return;
      const pct = Math.min(1, (now - startRef.current) / holdMs);
      const fill = fillRef.current;
      const label = labelRef.current;
      if (fill) {
        fill.style.transition = "none";
        fill.style.width = `${(pct * 100).toFixed(1)}%`;
      }
      if (label) {
        label.style.color = pct > 0.36 ? "#ffffff" : "";
      }
      if (pct >= 1) {
        stopHold(true);
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }

  const rootClass = className ? `${moments.holdBtn} ${className}` : moments.holdBtn;

  return (
    <button
      type="button"
      data-moment-control=""
      className={rootClass}
      disabled={disabled}
      onPointerDown={(event) => {
        if (event.button !== 0 && event.pointerType === "mouse") return;
        startHold();
      }}
      onPointerUp={() => stopHold(true)}
      onPointerLeave={() => stopHold(true)}
      onPointerCancel={() => stopHold(true)}
      onKeyDown={(event) => {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) {
          event.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") {
          stopHold(true);
        }
      }}
    >
      <span ref={fillRef} className={moments.holdFill} aria-hidden="true" />
      <span ref={labelRef} className={moments.holdLabel}>
        {holding ? holdingLabel : children}
      </span>
    </button>
  );
}
