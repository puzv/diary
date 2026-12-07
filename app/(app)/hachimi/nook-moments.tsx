"use client";

import React, { useEffect, useId, useRef, useState } from "react";

import { createSpring, isMotionEnabled, type SpringController } from "@/components/moments/spring";
import styles from "./hachimi.module.css";

/**
 * Strips leading decorative emoji from centralized `lib/copy/hachimi.ts` strings
 * so we keep referencing every dictionary key while rendering refined monochrome icons.
 */
export function cleanCopy(raw: string): string {
  const stripped = raw
    .replace(/^[\s\uFE0F\u200D✓✕✨★🔴🐾🐟🎁🃏🛋️📮🍵🏡☕🪶💡↔📥✏️🔒🧪⏳🍯🛎️🎨🪟🧶🪑📖📝]+/u, "")
    .trim();
  return stripped || raw;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function rubberBand(value: number, min: number, max: number, limit = 20): number {
  const edge = clamp(value, min, max);
  const excess = (value - edge) * 0.35;
  return edge + excess / (1 + Math.abs(excess) / limit);
}

export type NookIconName =
  | "book"
  | "atelier"
  | "letter"
  | "stamp"
  | "fish"
  | "pack"
  | "bowl"
  | "feather"
  | "lamp"
  | "flip"
  | "stash"
  | "close"
  | "flask"
  | "plus"
  | "check"
  | "bell"
  | "seal"
  | "sparkle"
  | "study"
  | "cafe"
  | "rest"
  | "chevronLeft"
  | "chevronRight";

export function NookIcon({
  name,
  size = 16,
  className,
}: {
  name: NookIconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.55}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {name === "book" ? (
        <>
          <path d="M10 4.5C8.2 3.6 5.6 3.5 3.2 4.2V15.6C5.6 14.9 8.2 15 10 16M10 4.5C11.8 3.6 14.4 3.5 16.8 4.2V15.6C14.4 14.9 11.8 15 10 16M10 4.5V16" />
          <path d="M5.5 7.5H7.8M12.2 7.5H14.5" opacity={0.65} />
        </>
      ) : name === "atelier" ? (
        <>
          <rect x="3.2" y="3.5" width="5.8" height="5.8" rx="1.4" />
          <rect x="11" y="3.5" width="5.8" height="5.8" rx="1.4" />
          <rect x="3.2" y="11" width="5.8" height="5.8" rx="1.4" />
          <path d="M13.9 11.2V16.6M11.2 13.9H16.6" />
        </>
      ) : name === "letter" ? (
        <>
          <rect x="2.8" y="4.5" width="14.4" height="11" rx="2" />
          <path d="M3.4 5.4L10 10.4L16.6 5.4" />
        </>
      ) : name === "stamp" ? (
        <>
          <circle cx="10" cy="11.6" r="2.7" />
          <circle cx="6.2" cy="8" r="1.25" />
          <circle cx="8.8" cy="6.2" r="1.25" />
          <circle cx="11.6" cy="6.2" r="1.25" />
          <circle cx="14" cy="8" r="1.25" />
        </>
      ) : name === "fish" ? (
        <>
          <path d="M3.2 10C5.4 6.7 9.8 6.4 13.4 10C9.8 13.6 5.4 13.3 3.2 10Z" />
          <path d="M13.4 10L16.8 7.3V12.7L13.4 10Z" />
          <circle cx="6.6" cy="9.5" r="0.7" fill="currentColor" stroke="none" />
        </>
      ) : name === "pack" ? (
        <>
          <rect x="4.5" y="3.2" width="11" height="13.6" rx="2" />
          <path d="M4.8 6.4H15.2" strokeDasharray="1.8 1.8" />
          <circle cx="10" cy="11.3" r="2.1" />
        </>
      ) : name === "bowl" ? (
        <>
          <path d="M3.5 9.8H16.5L15.1 14.5C14.8 15.3 14 15.8 13.1 15.8H6.9C6 15.8 5.2 15.3 4.9 14.5L3.5 9.8Z" />
          <path d="M6.8 7.2C7.6 5.8 9.2 5.8 10 7.2C10.8 5.8 12.4 5.8 13.2 7.2" />
        </>
      ) : name === "feather" ? (
        <>
          <path d="M15.8 4.2C11.8 4.2 7.8 7.3 6.2 12.4L4.2 15.8" />
          <path d="M15.8 4.2C15.8 8.2 12.7 12.2 7.6 13.8" />
          <path d="M9.8 8.4L12.8 8.4M7.8 11.1L10.9 11.1" />
        </>
      ) : name === "lamp" ? (
        <>
          <path d="M6.2 4.5H13.8L15.6 10.2H4.4L6.2 4.5Z" />
          <path d="M10 10.2V15.8M7.2 15.8H12.8" />
        </>
      ) : name === "flip" ? (
        <>
          <path d="M4 7.5H15.5L12.7 4.8M16 12.5H4.5L7.3 15.2" />
        </>
      ) : name === "stash" ? (
        <>
          <path d="M4 11.8V14.8C4 15.5 4.5 16 5.2 16H14.8C15.5 16 16 15.5 16 14.8V11.8" />
          <path d="M10 4V12.2M6.8 9.2L10 12.4L13.2 9.2" />
        </>
      ) : name === "close" ? (
        <path d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5" />
      ) : name === "flask" ? (
        <>
          <path d="M8 3.8H12M9 3.8V7.6L5.2 14.2C4.7 15.1 5.3 16.2 6.4 16.2H13.6C14.7 16.2 15.3 15.1 14.8 14.2L11 7.6V3.8" />
          <path d="M6.8 12.4H13.2" />
        </>
      ) : name === "plus" ? (
        <path d="M10 4.8V15.2M4.8 10H15.2" />
      ) : name === "check" ? (
        <path d="M4.5 10.4L8.2 14L15.5 6.2" />
      ) : name === "bell" ? (
        <>
          <path d="M6 8.6C6 6.2 7.8 4.4 10 4.4C12.2 4.4 14 6.2 14 8.6V12.2L15.4 13.8H4.6L6 12.2V8.6Z" />
          <path d="M8.6 15.6C9 16.3 9.5 16.6 10 16.6C10.5 16.6 11 16.3 11.4 15.6" />
        </>
      ) : name === "seal" ? (
        <>
          <circle cx="10" cy="10" r="6.4" />
          <circle cx="10" cy="10" r="3.6" strokeDasharray="2 1.6" />
        </>
      ) : name === "sparkle" ? (
        <path d="M10 3.2L11.6 8.4L16.8 10L11.6 11.6L10 16.8L8.4 11.6L3.2 10L8.4 8.4L10 3.2Z" />
      ) : name === "study" ? (
        <>
          <path d="M3.6 9.4L10 4.2L16.4 9.4" />
          <path d="M5.4 8.4V15.6H14.6V8.4" />
        </>
      ) : name === "cafe" ? (
        <>
          <path d="M4.4 7.5H13.4V11.8C13.4 14 11.6 15.6 8.9 15.6C6.2 15.6 4.4 14 4.4 11.8V7.5Z" />
          <path d="M13.4 8.5H15C16 8.5 16.7 9.2 16.7 10.2C16.7 11.2 16 11.9 15 11.9H13.4" />
          <path d="M7.2 4.4V5.6M10.6 4.4V5.6" />
        </>
      ) : name === "rest" ? (
        <path d="M13.8 13.8C10.4 13.8 7.8 11.2 7.8 7.8C7.8 6.4 8.3 5.1 9.1 4.1C6.1 4.6 3.9 7.2 3.9 10.4C3.9 13.9 6.8 16.8 10.3 16.8C13 16.8 15.3 15.1 16.2 12.7C15.5 13.4 14.7 13.8 13.8 13.8Z" />
      ) : name === "chevronLeft" ? (
        <path d="M12.5 5.5L7.5 10L12.5 14.5" />
      ) : (
        <path d="M7.5 5.5L12.5 10L7.5 14.5" />
      )}
    </svg>
  );
}

/* ============================================================================
   1. ODOMETER NUMBER (ui-moments Odometer Stepper Digit Reels)
   ============================================================================ */
export function OdometerNumber({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const safe = Math.max(0, Math.round(value));
  const chars = String(safe).split("");

  return (
    <span className={`${styles.odoWrap} ${className ?? ""}`} aria-label={String(safe)}>
      {chars.map((ch, idx) => {
        const digit = Number(ch);
        const keyFromRight = chars.length - 1 - idx;
        return (
          <span key={keyFromRight} className={styles.odoReel} aria-hidden="true">
            <span
              className={styles.odoStrip}
              style={{ transform: `translateY(${-digit * 10}%)` }}
            >
              <span>0</span>
              <span>1</span>
              <span>2</span>
              <span>3</span>
              <span>4</span>
              <span>5</span>
              <span>6</span>
              <span>7</span>
              <span>8</span>
              <span>9</span>
            </span>
          </span>
        );
      })}
    </span>
  );
}

/* ============================================================================
   2. 3D SCENE ROCKER SWITCH (ui-moments Rocker Switch: 伴读书房 | 街角猫咖)
   ============================================================================ */
export function SceneRockerSwitch({
  scene,
  studyLabel,
  cafeLabel,
  cafeJarFish,
  onChange,
}: {
  scene: "study" | "cafe";
  studyLabel: string;
  cafeLabel: string;
  cafeJarFish: number;
  onChange: (next: "study" | "cafe") => void;
}) {
  const faceRef = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<Animation | null>(null);
  const [pressing, setPressing] = useState<"study" | "cafe" | null>(null);

  useEffect(() => {
    return () => animRef.current?.cancel();
  }, []);

  function flipTo(next: "study" | "cafe") {
    setPressing(null);
    const face = faceRef.current;
    if (next === scene) {
      if (face && isMotionEnabled() && typeof face.animate === "function") {
        const rest = scene === "cafe" ? 12 : -12;
        const nudge = scene === "cafe" ? 15 : -15;
        animRef.current?.cancel();
        animRef.current = face.animate(
          [
            { transform: `rotateY(${rest}deg)` },
            { transform: `rotateY(${nudge}deg)` },
            { transform: `rotateY(${rest}deg)` },
          ],
          { duration: 220, easing: "cubic-bezier(.22, 1.25, .36, 1)" },
        );
      }
      return;
    }

    const fromDeg = scene === "cafe" ? 12 : -12;
    const toDeg = next === "cafe" ? 12 : -12;
    const overDeg = next === "cafe" ? 15.5 : -15.5;
    onChange(next);

    if (face && isMotionEnabled() && typeof face.animate === "function") {
      animRef.current?.cancel();
      animRef.current = face.animate(
        [
          { transform: `rotateY(${fromDeg}deg)` },
          { transform: `rotateY(${overDeg}deg)`, offset: 0.56 },
          { transform: `rotateY(${toDeg}deg)` },
        ],
        { duration: 420, easing: "cubic-bezier(.22, 1.25, .36, 1)" },
      );
    }
  }

  return (
    <div
      className={styles.sceneRocker}
      data-scene={scene}
      data-pressing={pressing ?? undefined}
      role="group"
      aria-label="伴读书房与街角猫咖切换"
    >
      <div ref={faceRef} className={styles.sceneRockerFace}>
        <button
          type="button"
          className={styles.sceneRockerHalf}
          aria-pressed={scene === "study"}
          onPointerDown={() => setPressing("study")}
          onPointerUp={() => setPressing(null)}
          onPointerLeave={() => setPressing(null)}
          onClick={() => flipTo("study")}
        >
          <span className={styles.sceneRockerDot} aria-hidden="true" />
          <span>{studyLabel}</span>
        </button>
        <button
          type="button"
          className={styles.sceneRockerHalf}
          aria-pressed={scene === "cafe"}
          onPointerDown={() => setPressing("cafe")}
          onPointerUp={() => setPressing(null)}
          onPointerLeave={() => setPressing(null)}
          onClick={() => flipTo("cafe")}
        >
          <span className={styles.sceneRockerDot} aria-hidden="true" />
          <span>{cafeLabel}</span>
          {cafeJarFish > 0 ? <span className={styles.sceneRockerBadge}>+{cafeJarFish}</span> : null}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
   3. 3D LEAF TABS (ui-moments Leaf Tabs: Page-Flipping Selection Indicator)
   ============================================================================ */
export function LeafTabsBar<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  items: ReadonlyArray<{ id: T; label: string; count?: number }>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  const leafRef = useRef<HTMLSpanElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const flipAnimRef = useRef<Animation | null>(null);
  const activeIdx = Math.max(0, items.findIndex((it) => it.id === value));

  useEffect(() => {
    const syncLeaf = () => {
      const btn = btnRefs.current[activeIdx];
      const leaf = leafRef.current;
      if (!btn || !leaf) return;
      leaf.style.width = `${btn.offsetWidth}px`;
      leaf.style.transform = `translateX(${btn.offsetLeft - 3}px)`;
    };
    syncLeaf();
    window.addEventListener("resize", syncLeaf);
    return () => window.removeEventListener("resize", syncLeaf);
  }, [activeIdx, items]);

  useEffect(() => {
    return () => flipAnimRef.current?.cancel();
  }, []);

  function selectIdx(nextIdx: number) {
    const target = items[nextIdx];
    if (!target || nextIdx === activeIdx) return;
    const fromBtn = btnRefs.current[activeIdx];
    const toBtn = btnRefs.current[nextIdx];
    const leaf = leafRef.current;

    if (fromBtn && toBtn && leaf) {
      const fromX = fromBtn.offsetLeft - 3;
      const toX = toBtn.offsetLeft - 3;
      const fromW = Math.max(1, fromBtn.offsetWidth);
      const toW = Math.max(1, toBtn.offsetWidth);
      const turn = nextIdx > activeIdx ? -180 : 180;
      const startScaleX = fromW / toW;
      const startTx = fromX - (toW - fromW) / 2;
      const midTx = (startTx + toX) / 2;
      const midScaleX = (startScaleX + 1) / 2;

      leaf.style.width = `${toW}px`;
      leaf.style.transform = `translateX(${toX}px)`;

      flipAnimRef.current?.cancel();
      if (isMotionEnabled() && typeof leaf.animate === "function") {
        flipAnimRef.current = leaf.animate(
          [
            {
              transform: `translateX(${startTx}px) scaleX(${startScaleX.toFixed(4)}) rotateY(0deg)`,
              opacity: 1,
            },
            {
              transform: `translateX(${midTx}px) translateZ(12px) scaleX(${midScaleX.toFixed(4)}) rotateY(${turn / 2}deg) scaleY(1.06)`,
              opacity: 0.86,
              offset: 0.5,
            },
            {
              transform: `translateX(${toX}px) scaleX(1) rotateY(${turn}deg)`,
              opacity: 1,
            },
          ],
          { duration: 390, easing: "cubic-bezier(.42, .05, .24, 1)" },
        );
      }
    }
    onChange(target.id);
  }

  return (
    <div className={`${styles.leafTabs} ${className ?? ""}`} role="tablist" aria-label={ariaLabel}>
      <span ref={leafRef} className={styles.leafIndicator} aria-hidden="true" />
      {items.map((item, idx) => {
        const selected = idx === activeIdx;
        return (
          <button
            key={item.id}
            ref={(node) => {
              btnRefs.current[idx] = node;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            className={styles.leafTabBtn}
            onClick={() => selectIdx(idx)}
          >
            <span>{item.label}</span>
            {typeof item.count === "number" ? (
              <span className={styles.leafTabCount}>{item.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
   4. NOTCH ZOOM SLIDER (ui-moments Notch Slider: 全景 ↔ 近景)
   ============================================================================ */
export function NotchZoomSlider({
  value,
  overviewLabel,
  closeupLabel,
  ariaLabel,
  onChange,
}: {
  value: "overview" | "closeup";
  overviewLabel: string;
  closeupLabel: string;
  ariaLabel: string;
  onChange: (next: "overview" | "closeup") => void;
}) {
  const [pressing, setPressing] = useState(false);

  return (
    <div
      className={styles.notchSlider}
      data-value={value}
      data-pressing={pressing ? "true" : undefined}
      role="group"
      aria-label={ariaLabel}
      onPointerDown={() => setPressing(true)}
      onPointerUp={() => setPressing(false)}
      onPointerLeave={() => setPressing(false)}
    >
      <span className={styles.notchThumb} aria-hidden="true" />
      <button
        type="button"
        className={styles.notchOpt}
        aria-pressed={value === "overview"}
        onClick={() => onChange("overview")}
      >
        {overviewLabel}
      </button>
      <button
        type="button"
        className={styles.notchOpt}
        aria-pressed={value === "closeup"}
        onClick={() => onChange("closeup")}
      >
        {closeupLabel}
      </button>
    </div>
  );
}

/* ============================================================================
   5. STEP TRACK BAR (ui-moments Step Track: Extending Line + Popping Nodes)
   ============================================================================ */
export function StepTrackBar({
  total,
  completed,
  currentIdx,
  labels,
  ariaLabel,
  tone = "ink",
}: {
  total: number;
  completed: number;
  currentIdx?: number;
  labels?: readonly string[];
  ariaLabel: string;
  tone?: "ink" | "gold" | "vermilion";
}) {
  const safeTotal = Math.max(2, total);
  const ratio = clamp((completed - (labels ? 0 : 0)) / (labels ? safeTotal - 1 : safeTotal), 0, 1);
  const lineRatio = labels
    ? clamp((currentIdx ?? 0) / Math.max(1, safeTotal - 1), 0, 1)
    : clamp(completed / safeTotal, 0, 1);

  return (
    <div
      className={styles.stepTrackWrap}
      data-tone={tone}
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={safeTotal}
      aria-valuenow={Math.round(ratio * safeTotal)}
    >
      <div
        className={styles.stepTrack}
        style={{ "--step-fill": lineRatio.toFixed(3) } as React.CSSProperties}
      >
        <span className={styles.stepTrackLine} aria-hidden="true" />
        {Array.from({ length: safeTotal }, (_, idx) => {
          const isOn = labels ? idx <= (currentIdx ?? 0) : idx < completed;
          const isCur = labels ? idx === (currentIdx ?? 0) : idx === completed - 1;
          return (
            <span
              key={idx}
              className={styles.stepNode}
              data-on={isOn ? "true" : undefined}
              data-current={isCur ? "true" : undefined}
            >
              <i className={styles.stepDot} aria-hidden="true" />
              {labels?.[idx] ? <span className={styles.stepLabel}>{labels[idx]}</span> : null}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   6. TIDE BOND METER (ui-moments Tide Progress: Spring-Sloshing Waterline)
   ============================================================================ */
export function TideBondMeter({
  current,
  target,
  maxed = false,
}: {
  current: number;
  target: number;
  maxed?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ratio = maxed ? 1 : clamp(current / Math.max(1, target), 0, 1);
  const targetRef = useRef(ratio);
  const wakeRef = useRef<(() => void) | null>(null);
  const stateRef = useRef({
    level: ratio,
    velocity: 0,
    slosh: 0.03,
    phase: 0,
  });

  useEffect(() => {
    const prevTarget = targetRef.current;
    targetRef.current = ratio;
    if (Math.abs(ratio - prevTarget) > 0.001) {
      stateRef.current.slosh = Math.min(0.088, stateRef.current.slosh + 0.036);
      wakeRef.current?.();
    }
  }, [ratio]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let frame = 0;
    let last = performance.now();
    let width = 64;
    let height = 64;
    let dpr = 1;

    function draw() {
      if (!ctx || !width || !height) return;
      const isDark = document.documentElement.dataset.theme === "dark";
      const accent = isDark ? "#d9981e" : "#c84b38";
      const accentSoft = isDark ? "rgba(217, 152, 30, 0.24)" : "rgba(200, 75, 56, 0.16)";
      const ink = isDark ? "#f2efe8" : "#1c1c1a";
      const onAccent = "#fffaf2";

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const { level, velocity, slosh, phase } = stateRef.current;
      const amp = level <= 0.004 || level >= 0.996 ? 0 : slosh;
      const tilt = clamp(velocity * 0.45, -0.22, 0.22);

      const traceWave = (offset: number, waveAmp: number, waveTilt: number) => {
        const base = height * (1 - level);
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += 2) {
          const t = x / width;
          const y =
            base +
            Math.sin(t * Math.PI * 2.2 + phase + offset) * waveAmp * height +
            (t - 0.5) * waveTilt * height;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
      };

      const drawText = (color: string) => {
        ctx.fillStyle = color;
        ctx.font = `650 ${Math.round(height * 0.23)}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${Math.round(level * 100)}%`, width / 2, height / 2 + 1);
      };

      traceWave(1.6, amp * 0.8, -tilt * 0.6);
      ctx.fillStyle = accentSoft;
      ctx.fill();
      drawText(ink);

      ctx.save();
      traceWave(0, amp, tilt);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.clip();
      drawText(onAccent);
      ctx.restore();
    }

    function stopLoop() {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    }

    function tick(now: number) {
      frame = 0;
      if (document.hidden) return;
      const dt = Math.min(0.034, (now - last) / 1000 || 0.016);
      last = now;
      const s = stateRef.current;
      const tgt = targetRef.current;

      if (!isMotionEnabled()) {
        s.level = tgt;
        s.velocity = 0;
        s.slosh = 0;
        draw();
        return;
      }

      const acc = 44 * (tgt - s.level) - 10.5 * s.velocity;
      s.velocity += acc * dt;
      s.level = clamp(s.level + s.velocity * dt, 0, 1);
      const targetSlosh = Math.min(0.08, Math.abs(s.velocity) * 0.24);
      s.slosh += (targetSlosh - s.slosh) * Math.min(1, dt * 2.6);
      s.phase += dt * (2.2 + Math.abs(s.velocity) * 5.5);

      const settled =
        Math.abs(tgt - s.level) < 0.001 &&
        Math.abs(s.velocity) < 0.003 &&
        s.slosh < 0.005;

      if (settled) {
        s.level = tgt;
        s.velocity = 0;
        s.slosh = 0.006;
        draw();
        return;
      }

      draw();
      frame = requestAnimationFrame(tick);
    }

    function wake() {
      if (document.hidden) return;
      if (!isMotionEnabled()) {
        const s = stateRef.current;
        s.level = targetRef.current;
        s.velocity = 0;
        s.slosh = 0;
        draw();
        return;
      }
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    function resize() {
      if (!wrap || !canvas) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = wrap.clientWidth || 60;
      height = wrap.clientHeight || 60;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      draw();
    }

    wakeRef.current = wake;
    resize();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro?.observe(wrap);

    const mo =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            draw();
          })
        : null;
    mo?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const onVisChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        draw();
        const s = stateRef.current;
        if (Math.abs(targetRef.current - s.level) >= 0.001 || s.slosh >= 0.007) {
          wake();
        }
      }
    };
    document.addEventListener("visibilitychange", onVisChange);

    wake();

    return () => {
      wakeRef.current = null;
      stopLoop();
      ro?.disconnect();
      mo?.disconnect();
      document.removeEventListener("visibilitychange", onVisChange);
    };
  }, []);

  return (
    <div ref={wrapRef} className={styles.tideOrb} aria-label={`好感进度 ${Math.round(ratio * 100)}%`}>
      <canvas ref={canvasRef} className={styles.tideCanvas} />
    </div>
  );
}

/* ============================================================================
   7. PULL CORD LAMP SWITCH (ui-moments Pull Cord Lamp)
   ============================================================================ */
export function PullCordSwitch({
  lit,
  onLabel,
  offLabel,
  onToggle,
}: {
  lit: boolean;
  onLabel: string;
  offLabel: string;
  onToggle: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const springRef = useRef<SpringController | null>(null);
  const dragRef = useRef<{ startY: number; moved: boolean } | null>(null);

  useEffect(() => {
    const spring = createSpring([0], ([px]) => {
      const el = wrapRef.current;
      if (!el) return;
      el.style.setProperty("--cord-pull", `${px.toFixed(1)}px`);
      el.style.setProperty("--cord-scale", ((22 + px) / 22).toFixed(3));
    });
    springRef.current = spring;
    return () => spring.stop();
  }, []);

  function triggerPull() {
    onToggle();
    if (isMotionEnabled()) {
      springRef.current?.set([14]);
      springRef.current?.to([0]);
    }
  }

  return (
    <div
      ref={wrapRef}
      className={styles.pullCordWidget}
      data-lit={lit ? "true" : "false"}
    >
      <div className={styles.pullCordLampVisual} aria-hidden="true">
        <span className={styles.pullCordShade} />
        <span className={styles.pullCordGlow} />
        <span className={styles.pullCordLine} />
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={lit}
        className={styles.pullCordBeadBtn}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          springRef.current?.stop();
          dragRef.current = { startY: e.clientY, moved: false };
        }}
        onPointerMove={(e) => {
          const ds = dragRef.current;
          if (!ds) return;
          const dy = e.clientY - ds.startY;
          if (Math.abs(dy) > 3) ds.moved = true;
          springRef.current?.set([rubberBand(Math.max(0, dy), 0, 22, 10)]);
        }}
        onPointerUp={(e) => {
          const ds = dragRef.current;
          dragRef.current = null;
          if (!ds) return;
          const dy = e.clientY - ds.startY;
          if (!ds.moved || dy > 9) {
            onToggle();
          }
          springRef.current?.to([0]);
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          springRef.current?.to([0]);
        }}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            triggerPull();
          }
        }}
      >
        <span className={styles.pullCordBead} aria-hidden="true" />
        <span className={styles.pullCordText}>
          {lit ? `拉绳${offLabel}` : `拉绳${onLabel}`}
        </span>
      </button>
    </div>
  );
}

/* ============================================================================
   8. SWIPE TO TEAR GIFT VOUCHER (ui-moments Swipe to Confirm)
   ============================================================================ */
const VOUCHER_BURST_FLECKS = [
  { dx: -42, dy: -22, rot: -32, delay: 0, tone: "gold" },
  { dx: -26, dy: -34, rot: 22, delay: 25, tone: "mark" },
  { dx: -10, dy: -38, rot: -18, delay: 15, tone: "gold" },
  { dx: 12, dy: -36, rot: 36, delay: 30, tone: "sage" },
  { dx: 30, dy: -28, rot: -24, delay: 10, tone: "gold" },
  { dx: 46, dy: -16, rot: 40, delay: 35, tone: "mark" },
  { dx: -36, dy: 14, rot: 28, delay: 20, tone: "sage" },
  { dx: 24, dy: 18, rot: -30, delay: 40, tone: "gold" },
  { dx: 52, dy: 8, rot: 16, delay: 18, tone: "gold" },
  { dx: -16, dy: -16, rot: -45, delay: 45, tone: "mark" },
] as const;

export function SwipeGiftVoucher({
  claimed,
  busy,
  claimLabel,
  claimedLabel,
  busyLabel,
  onConfirm,
}: {
  claimed: boolean;
  busy: boolean;
  claimLabel: string;
  claimedLabel: string;
  busyLabel: string;
  onConfirm: () => void;
}) {
  const labelId = useId();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const springRef = useRef<SpringController | null>(null);
  const tearTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseX: number;
    lastX: number;
    lastT: number;
    axis: "undecided" | "x" | "y";
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [thresholdReady, setThresholdReady] = useState(false);
  const [tearing, setTearing] = useState(false);
  const [awaitingClaim, setAwaitingClaim] = useState(false);
  const [freshClaim, setFreshClaim] = useState(false);
  const [prevClaimed, setPrevClaimed] = useState(claimed);
  const [prevBusy, setPrevBusy] = useState(busy);

  if (claimed !== prevClaimed) {
    setPrevClaimed(claimed);
    if (claimed) {
      setAwaitingClaim(false);
      setTearing(false);
      setThresholdReady(false);
      if (!prevClaimed) {
        setFreshClaim(true);
      }
    }
  }

  if (busy !== prevBusy) {
    setPrevBusy(busy);
    if (prevBusy && !busy && !claimed && awaitingClaim) {
      setAwaitingClaim(false);
      setThresholdReady(false);
    }
  }

  const getMaxX = () => {
    const w = trackRef.current?.offsetWidth ?? 240;
    return Math.max(80, w - 44);
  };

  useEffect(() => {
    const spring = createSpring([0], ([x]) => {
      const track = trackRef.current;
      if (!track) return;
      const max = Math.max(80, track.offsetWidth - 44);
      const p = clamp(x / max, 0, 1);
      track.style.setProperty("--swipe-x", `${x.toFixed(1)}px`);
      track.style.setProperty("--swipe-p", p.toFixed(3));
    });
    springRef.current = spring;
    return () => {
      spring.stop();
      if (tearTimerRef.current) window.clearTimeout(tearTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (claimed) {
      springRef.current?.set([getMaxX()]);
    } else if (!awaitingClaim && !tearing) {
      springRef.current?.to([0]);
    }
  }, [awaitingClaim, claimed, tearing]);

  useEffect(() => {
    if (!freshClaim) return;
    const timer = window.setTimeout(() => {
      setFreshClaim(false);
    }, isMotionEnabled() ? 820 : 0);
    return () => window.clearTimeout(timer);
  }, [freshClaim]);

  function triggerTearConfirm() {
    if (tearing || busy || awaitingClaim) return;
    setThresholdReady(true);
    setAwaitingClaim(true);
    springRef.current?.to([getMaxX()]);
    if (!isMotionEnabled()) {
      onConfirm();
      return;
    }
    setTearing(true);
    if (tearTimerRef.current) window.clearTimeout(tearTimerRef.current);
    tearTimerRef.current = window.setTimeout(() => {
      setTearing(false);
      onConfirm();
    }, 300);
  }

  if (claimed) {
    return (
      <div className={styles.voucherClaimedWrap}>
        <div
          className={styles.voucherClaimedStamp}
          data-fresh={freshClaim ? "true" : "false"}
          role="status"
        >
          <NookIcon name="check" size={14} />
          <span>{cleanCopy(claimedLabel)}</span>
        </div>
        {freshClaim ? (
          <div className={styles.voucherBurstLayer} aria-hidden="true">
            {VOUCHER_BURST_FLECKS.map((f, idx) => (
              <span
                key={idx}
                className={styles.voucherBurstFleck}
                data-tone={f.tone}
                style={
                  {
                    "--vx": `${f.dx}px`,
                    "--vy": `${f.dy}px`,
                    "--vrot": `${f.rot}deg`,
                    "--vdelay": `${f.delay}ms`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  const lockedAtEdge = awaitingClaim || busy;

  return (
    <div
      ref={trackRef}
      className={styles.swipeVoucher}
      data-dragging={dragging ? "true" : undefined}
      data-ready={thresholdReady ? "true" : undefined}
      data-tearing={tearing ? "true" : undefined}
      data-busy={lockedAtEdge ? "true" : undefined}
    >
      <span id={labelId} className={styles.swipeVoucherHint}>
        <span>
          {lockedAtEdge ? cleanCopy(busyLabel) : `向右划开撕下 · ${cleanCopy(claimLabel)}`}
        </span>
        {!lockedAtEdge ? (
          <>
            <i style={{ "--n": 0 } as React.CSSProperties} aria-hidden="true" />
            <i style={{ "--n": 1 } as React.CSSProperties} aria-hidden="true" />
            <i style={{ "--n": 2 } as React.CSSProperties} aria-hidden="true" />
          </>
        ) : null}
      </span>

      <button
        type="button"
        className={styles.swipeVoucherKnob}
        disabled={lockedAtEdge}
        aria-labelledby={labelId}
        onPointerDown={(e) => {
          if (lockedAtEdge) return;
          springRef.current?.stop();
          const cur = springRef.current?.value[0] ?? 0;
          dragRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            baseX: cur,
            lastX: e.clientX,
            lastT: e.timeStamp,
            axis: e.pointerType === "mouse" ? "x" : "undecided",
          };
          if (e.pointerType === "mouse") {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
          }
        }}
        onPointerMove={(e) => {
          const ds = dragRef.current;
          if (!ds || ds.pointerId !== e.pointerId) return;
          const dx = e.clientX - ds.startX;
          const dy = e.clientY - ds.startY;
          if (ds.axis === "undecided") {
            if (Math.abs(dy) > 6 && Math.abs(dy) > Math.abs(dx)) {
              ds.axis = "y";
              dragRef.current = null;
              return;
            }
            if (Math.abs(dx) > 5 && Math.abs(dx) >= Math.abs(dy)) {
              ds.axis = "x";
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(true);
            } else {
              return;
            }
          }
          if (ds.axis !== "x") return;
          const max = getMaxX();
          const raw = ds.baseX + dx;
          ds.lastX = e.clientX;
          ds.lastT = e.timeStamp;
          const nextX = rubberBand(raw, 0, max, 16);
          springRef.current?.set([nextX]);
          setThresholdReady(nextX >= max * 0.84);
        }}
        onPointerUp={(e) => {
          const ds = dragRef.current;
          dragRef.current = null;
          setDragging(false);
          if (!ds || ds.axis !== "x") {
            setThresholdReady(false);
            return;
          }
          const max = getMaxX();
          const cur = springRef.current?.value[0] ?? 0;
          const dt = Math.max(0.012, (e.timeStamp - ds.lastT) / 1000);
          const vx = (e.clientX - ds.lastX) / dt;
          if (cur >= max * 0.84 || (cur > max * 0.35 && vx > 420)) {
            triggerTearConfirm();
          } else {
            setThresholdReady(false);
            springRef.current?.to([0], [vx * 0.3]);
          }
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          setDragging(false);
          setThresholdReady(false);
          if (!lockedAtEdge) {
            springRef.current?.to([0]);
          }
        }}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !lockedAtEdge) {
            e.preventDefault();
            triggerTearConfirm();
          }
        }}
      >
        <NookIcon name="stamp" size={16} />
      </button>
    </div>
  );
}
