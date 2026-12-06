"use client";

import { useEffect, useRef, useState } from "react";
import moments from "./action-feedback.module.css";
import { isMotionEnabled } from "./spring";

const RING_CIRCUMFERENCE = 69.12;
const SPARK_ANGLES = [0, 1, 2, 3, 4, 5];

export function DownloadRingLink({
  href,
  onDownload,
  label = "下载",
}: {
  href: string;
  onDownload?: () => void;
  label?: string;
  doneLabel?: string;
}) {
  const [phase, setPhase] = useState<"idle" | "loading" | "done">("idle");
  const barRef = useRef<SVGCircleElement>(null);
  const rafRef = useRef(0);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  function handleClick() {
    if (phase === "loading") return;
    cancelAnimationFrame(rafRef.current);
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    onDownload?.();

    let progress = 0;
    setPhase("loading");
    if (barRef.current) {
      barRef.current.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
    }

    if (!isMotionEnabled()) {
      resetTimerRef.current = window.setTimeout(() => {
        setPhase("done");
        resetTimerRef.current = window.setTimeout(() => setPhase("idle"), 1400);
      }, 180);
      return;
    }

    const tick = () => {
      progress = Math.min(1, progress + (progress > 0.78 ? 0.024 : 0.02 + Math.random() * 0.032));
      if (barRef.current) {
        barRef.current.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - progress)).toFixed(2);
      }
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      setPhase("done");
      resetTimerRef.current = window.setTimeout(() => {
        setPhase("idle");
        if (barRef.current) {
          barRef.current.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
        }
      }, 1500);
    };

    rafRef.current = requestAnimationFrame(tick);
  }

  return (
    <a
      href={href}
      download
      data-moment-control=""
      data-state={phase}
      className={moments.dlPill}
      aria-label={
        phase === "loading"
          ? `${label}中`
          : phase === "done"
            ? `${label}已导出`
            : label
      }
      onClick={handleClick}
    >
      <span className={moments.dlLabel}>
        <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M10 3v10m0 0-4-4m4 4 4-4M4 16.5h12"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>{label}</span>
      </span>
      <svg className={moments.dlRing} viewBox="0 0 28 28" aria-hidden="true">
        <circle className={moments.dlTrack} cx="14" cy="14" r="11" />
        <circle ref={barRef} className={moments.dlBar} cx="14" cy="14" r="11" />
      </svg>
      <svg className={moments.dlCheck} viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d="M4.5 10.5l3.5 3.5 7.5-8"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </a>
  );
}

export function CopyMorphButton({
  getText,
  label = "复制全文",
  copiedLabel = "已复制",
  variant = "pill",
}: {
  getText: () => string;
  label?: string;
  copiedLabel?: string;
  variant?: "pill" | "inline";
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    const text = getText();
    let copiedOk = false;
    try {
      await navigator.clipboard.writeText(text);
      copiedOk = true;
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        copiedOk = document.execCommand("copy");
      } finally {
        area.remove();
      }
    }
    if (copiedOk) {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      setCopied(true);
      timerRef.current = window.setTimeout(() => setCopied(false), 1700);
    }
  }

  if (variant === "inline") {
    return (
      <button
        type="button"
        data-done={copied ? "" : undefined}
        className={moments.copyInlineBtn}
        onClick={() => void handleCopy()}
      >
        <span className={moments.copyInlineInner}>
          <span className={moments.labelSwap}>
            <span>{label}</span>
            <span aria-hidden="true">✓ {copiedLabel}</span>
          </span>
        </span>
        <span className="sr-only" aria-live="polite">
          {copied ? copiedLabel : ""}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      data-moment-control=""
      data-done={copied ? "" : undefined}
      className={moments.copyBtn}
      onClick={() => void handleCopy()}
    >
      <span className={moments.copyIcon} aria-hidden="true">
        <svg className={moments.copyClip} viewBox="0 0 20 20" fill="none">
          <rect x="6.5" y="6.5" width="10" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M13.5 6.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v7A1.5 1.5 0 0 0 5 13.5h1.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        <svg className={moments.copyCheck} viewBox="0 0 20 20" fill="none">
          <path
            d="M4.5 10.5l3.5 3.5 7.5-8"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className={moments.labelSwap}>
        <span>{label}</span>
        <span aria-hidden="true">{copiedLabel}</span>
      </span>
      <span className="sr-only" aria-live="polite">
        {copied ? copiedLabel : ""}
      </span>
    </button>
  );
}

export function BookmarkBurstButton({
  active,
  disabled = false,
  className,
  onToggle,
}: {
  active: boolean;
  disabled?: boolean;
  className?: string;
  onToggle: () => void;
}) {
  const [optimistic, setOptimistic] = useState<{ base: boolean; value: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  const sparkRefs = useRef<(HTMLElement | null)[]>([]);
  const visualActive = optimistic && optimistic.base === active ? optimistic.value : active;

  function handleClick() {
    if (disabled) return;
    const next = !visualActive;
    setOptimistic({ base: active, value: next });

    if (isMotionEnabled()) {
      const icon = svgRef.current;
      icon?.animate?.(
        next
          ? [{ scale: "1" }, { scale: "0.7" }, { scale: "1.28" }, { scale: "0.95" }, { scale: "1" }]
          : [{ scale: "1" }, { scale: "0.84" }, { scale: "1" }],
        { duration: next ? 500 : 240, easing: "ease-out" },
      );

      if (next) {
        ringRef.current?.animate?.(
          [
            { scale: "0.4", opacity: 0.9 },
            { scale: "1.65", opacity: 0 },
          ],
          { duration: 500, easing: "cubic-bezier(.2, .7, .3, 1)" },
        );

        sparkRefs.current.forEach((spark, index) => {
          if (!spark) return;
          const angle = (index / SPARK_ANGLES.length) * Math.PI * 2 + 0.25;
          const dist = index % 2 ? 15 : 19;
          spark.animate?.(
            [
              { transform: "translate(0, 0) scale(1)", opacity: 1 },
              {
                transform: `translate(${(Math.cos(angle) * dist).toFixed(1)}px, ${(Math.sin(angle) * dist).toFixed(1)}px) scale(0.2)`,
                opacity: 0,
              },
            ],
            { duration: 520, delay: 45, easing: "cubic-bezier(.15, .75, .3, 1)" },
          );
        });
      }
    }

    onToggle();
  }

  const rootClass = className ? `${moments.burstBtn} ${className}` : moments.burstBtn;

  return (
    <button
      type="button"
      data-moment-control=""
      data-notebook-bookmark=""
      data-done={visualActive ? "" : undefined}
      className={rootClass}
      disabled={disabled}
      aria-pressed={visualActive}
      onClick={handleClick}
    >
      <span className={moments.burstGlyph} aria-hidden="true">
        <span ref={ringRef} className={moments.burstRing} />
        <span className={moments.burstSparks}>
          {SPARK_ANGLES.map(index => (
            <i
              key={index}
              ref={el => {
                sparkRefs.current[index] = el;
              }}
            />
          ))}
        </span>
        <svg ref={svgRef} className={moments.burstSvg} viewBox="0 0 18 18">
          <path d="M4.5 2.8h9a1 1 0 0 1 1 1v11.4L9 11.8l-5.5 3.4V3.8a1 1 0 0 1 1-1Z" />
        </svg>
      </span>
      <span className={moments.labelSwap}>
        <span>收藏</span>
        <span aria-hidden="true">已收藏</span>
      </span>
    </button>
  );
}

export function PaperPlaneSubmitButton({
  pending,
  disabled,
  label,
  className = "button-primary",
}: {
  pending: boolean;
  disabled: boolean;
  label: string;
  className?: string;
}) {
  const planeRef = useRef<SVGSVGElement>(null);
  const animRef = useRef<Animation | null>(null);
  const wasPendingRef = useRef(false);

  useEffect(() => {
    const plane = planeRef.current;
    if (!plane || !isMotionEnabled() || typeof plane.animate !== "function") {
      wasPendingRef.current = pending;
      return;
    }

    if (pending && !wasPendingRef.current) {
      animRef.current?.cancel();
      animRef.current = plane.animate(
        [
          { transform: "none", opacity: 1 },
          { transform: "translate(-3px, 2px) rotate(8deg)", opacity: 1, offset: 0.2 },
          { transform: "translate(52px, -34px) rotate(-14deg) scale(0.45)", opacity: 0 },
        ],
        { duration: 480, easing: "cubic-bezier(.5, 0, .75, 0)", fill: "forwards" },
      );
    } else if (!pending && wasPendingRef.current) {
      animRef.current?.cancel();
      animRef.current = plane.animate(
        [
          { transform: "translate(-40px, 14px) rotate(10deg) scale(0.6)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 420, easing: "cubic-bezier(.2, .8, .3, 1.15)", fill: "forwards" },
      );
    }

    wasPendingRef.current = pending;
  }, [pending]);

  useEffect(() => {
    return () => animRef.current?.cancel();
  }, []);

  return (
    <button
      type="submit"
      data-moment-control=""
      className={`${className} ${moments.planeSubmitBtn}`}
      disabled={disabled}
    >
      <svg
        ref={planeRef}
        className={moments.planeSvg}
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M22 2L11 13" />
        <path d="M22 2L15 22L11 13L2 9L22 2Z" />
      </svg>
      <span>{label}</span>
    </button>
  );
}
