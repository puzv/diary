"use client";

import type React from "react";
import { useEffect, useRef, useState } from "react";

import { isMotionEnabled } from "@/components/moments/spring";
import styles from "./hachimi.module.css";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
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
