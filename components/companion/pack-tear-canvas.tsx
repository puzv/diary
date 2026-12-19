"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { isMotionEnabled } from "@/components/moments/spring";
import type { CatCraft } from "@/lib/nook-catalog";
import { playFoilTearSnap, playFoilTearTick, unlockGachaAudio } from "./gacha-sound";
import styles from "./gacha-stage.module.css";
import { NookBoosterPackSvg } from "./nook-cat-art";
import {
  type PackSimState,
  createInitialPackSim,
  renderPackWebGLFrame,
} from "./pack-tear-scene";
import { disposeGlHandles, initGlHandles } from "./pack-tear-webgl";

type PackTearCanvasProps = {
  craft: CatCraft;
  muted: boolean;
  /** `"tear"` (default) = interactive foil tearing stage; `"showcase"` = 360° inspectable 3D foil pack on the Pack Altar. */
  mode?: "tear" | "showcase";
  canTriggerOpen?: boolean;
  showcaseClassName?: string;
  onDetachStart?: () => void;
  onTearComplete?: () => void;
  onShowcaseClick?: () => void;
};

export function PackTearCanvas({
  craft,
  muted,
  mode = "tear",
  canTriggerOpen = false,
  showcaseClassName,
  onDetachStart,
  onTearComplete,
  onShowcaseClick,
}: PackTearCanvasProps) {
  const isShowcase = mode === "showcase";
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const pctRef = useRef<HTMLSpanElement | null>(null);

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [fallbackPct, setFallbackPct] = useState(0);

  const latestPropsRef = useRef({
    muted,
    craft,
    isShowcase,
    onDetachStart,
    onTearComplete,
    onShowcaseClick,
  });

  useEffect(() => {
    latestPropsRef.current = {
      muted,
      craft,
      isShowcase,
      onDetachStart,
      onTearComplete,
      onShowcaseClick,
    };
  }, [muted, craft, isShowcase, onDetachStart, onTearComplete, onShowcaseClick]);

  const simRef = useRef<PackSimState>(createInitialPackSim());
  const timersRef = useRef<number[]>([]);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const finishTear = useCallback(() => {
    const s = simRef.current;
    if (s.detached) return;
    s.detached = true;
    s.dragMode = null;
    s.targetTearP = 1.0;
    s.detachTime = performance.now();
    playFoilTearSnap(latestPropsRef.current.muted);
    latestPropsRef.current.onDetachStart?.();
    scheduleTimer(() => {
      latestPropsRef.current.onTearComplete?.();
    }, 640);
  }, [scheduleTimer]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const handles = initGlHandles(canvas);
    if (!handles) {
      const rafId = window.requestAnimationFrame(() => setWebglUnavailable(true));
      return () => window.cancelAnimationFrame(rafId);
    }

    let rafId = 0;
    let alive = true;

    const renderFrame = (nowMs: number) => {
      if (!alive) return;
      const s = simRef.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = wrap.clientWidth || 390;
      const ch = wrap.clientHeight || 455;
      const targetW = Math.max(1, Math.round(cw * dpr));
      const targetH = Math.max(1, Math.round(ch * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      renderPackWebGLFrame({
        handles,
        canvas,
        cw,
        ch,
        nowMs,
        motionOn: isMotionEnabled(),
        isShowcase: latestPropsRef.current.isShowcase,
        craft: latestPropsRef.current.craft,
        sim: s,
      });

      const tp = s.tearP;
      if (handleRef.current) {
        if (!s.detached) {
          const handlePctX = 16 + tp * 68;
          handleRef.current.style.left = `${handlePctX.toFixed(1)}%`;
          handleRef.current.style.top = "21.5%";
          handleRef.current.style.opacity = tp > 0.8 ? "0" : "1";
          handleRef.current.textContent =
            tp > 0.05 ? `↔ 继续向右 (${Math.round(tp * 100)}%)` : "↔ 按住向右撕";
        } else {
          handleRef.current.style.opacity = "0";
        }
      }
      if (fillRef.current) {
        fillRef.current.style.width = `${Math.round(tp * 100)}%`;
      }
      if (pctRef.current) {
        pctRef.current.textContent = `${Math.round(tp * 100)}%`;
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    const onPointerMove = (e: PointerEvent) => {
      const s = simRef.current;
      if (s.detached || !s.dragMode) return;
      if (s.dragMode === "tear") {
        const rect = wrap.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
        const uPos = Math.max(0, Math.min(1, (relX - 0.14) / 0.72));
        if (uPos > s.targetTearP) {
          s.targetTearP = uPos;
          if (s.targetTearP - s.lastTickP >= 0.028) {
            s.lastTickP = s.targetTearP;
            playFoilTearTick(s.targetTearP, latestPropsRef.current.muted);
          }
        }
        s.targetRotY = -0.12 + s.targetTearP * 0.22;
        if (s.targetTearP >= 0.84) {
          finishTear();
        }
      } else if (s.dragMode === "rotate") {
        const dx = e.clientX - s.dragStartX;
        const dy = e.clientY - s.dragStartY;
        if (Math.hypot(dx, dy) > 6) {
          s.dragMoved = true;
        }
        if (latestPropsRef.current.isShowcase) {
          s.targetRotY = s.baseRotY + dx * 0.011;
          s.targetRotX = Math.max(-0.55, Math.min(0.55, s.baseRotX + dy * 0.008));
        } else {
          s.targetRotY = Math.max(-0.98, Math.min(0.98, s.baseRotY + dx * 0.009));
          s.targetRotX = Math.max(-0.46, Math.min(0.46, s.baseRotX + dy * 0.007));
        }
      }
    };

    const onPointerUp = () => {
      const s = simRef.current;
      const wasShowcaseRotate = latestPropsRef.current.isShowcase && s.dragMode === "rotate";
      const didMove = s.dragMoved;
      s.dragMode = null;
      s.dragMoved = false;
      if (wasShowcaseRotate && !didMove) {
        latestPropsRef.current.onShowcaseClick?.();
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    const activeTimers = timersRef.current;
    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      for (const tid of activeTimers) window.clearTimeout(tid);
      activeTimers.length = 0;
      disposeGlHandles(handles);
    };
  }, [finishTear]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const s = simRef.current;
    if (s.detached || !wrapRef.current) return;
    unlockGachaAudio(latestPropsRef.current.muted);

    const rect = wrapRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const relY = (e.clientY - rect.top) / Math.max(1, rect.height);

    s.dragStartX = e.clientX;
    s.dragStartY = e.clientY;
    s.dragMoved = false;
    s.baseRotX = s.targetRotX;
    s.baseRotY = s.targetRotY;

    if (isShowcase) {
      s.dragMode = "rotate";
    } else if (relY <= 0.34) {
      s.dragMode = "tear";
      s.targetRotX = 0.14;
      s.targetRotY = -0.1;
      const uTarget = (relX - 0.14) / 0.72;
      if (uTarget > s.targetTearP) {
        s.targetTearP = Math.max(s.targetTearP, Math.min(1, uTarget));
      }
    } else {
      s.dragMode = "rotate";
    }
    try {
      wrapRef.current.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture optional on synthetic events.
    }
  }

  function handleQuickTear() {
    unlockGachaAudio(latestPropsRef.current.muted);
    if (webglUnavailable) {
      setFallbackPct(100);
      finishTear();
      return;
    }
    const stepSweep = () => {
      const s = simRef.current;
      if (s.detached) return;
      s.targetTearP = Math.min(1, s.targetTearP + 0.08);
      playFoilTearTick(s.targetTearP, latestPropsRef.current.muted);
      if (s.targetTearP >= 0.86) {
        finishTear();
      } else {
        scheduleTimer(stepSweep, 36);
      }
    };
    stepSweep();
  }

  function handleShowcaseHoverMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isShowcase || e.pointerType === "touch" || !isMotionEnabled()) return;
    const s = simRef.current;
    if (s.dragMode || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    s.targetRotY = -0.18 + nx * 0.42;
    s.targetRotX = 0.06 + ny * 0.22;
  }

  function handleShowcaseHoverLeave() {
    if (!isShowcase) return;
    const s = simRef.current;
    if (s.dragMode) return;
    s.targetRotX = 0.08;
    s.targetRotY = -0.22;
  }

  if (webglUnavailable) {
    if (isShowcase) {
      return (
        <button
          type="button"
          className={showcaseClassName}
          style={{ border: 0, background: "transparent", cursor: canTriggerOpen ? "pointer" : "default" }}
          onClick={() => onShowcaseClick?.()}
          aria-label="哈基米伴读猫包"
        >
          <NookBoosterPackSvg />
        </button>
      );
    }
    return (
      <div className={styles.packStage}>
        <div className={styles.fallbackPackBox}>
          <strong>今日哈基米 · 伴读猫包</strong>
          <input
            type="range"
            min={0}
            max={100}
            value={fallbackPct}
            className={styles.fallbackRange}
            aria-label="向右滑动撕开猫包"
            onChange={(e) => {
              const next = Math.max(fallbackPct, Number(e.target.value));
              setFallbackPct(next);
              playFoilTearTick(next / 100, latestPropsRef.current.muted);
              if (next >= 84) finishTear();
            }}
          />
          <button type="button" className={styles.overlayChip} onClick={handleQuickTear}>
            直接拆开 ✨
          </button>
        </div>
      </div>
    );
  }

  if (isShowcase) {
    return (
      <div
        ref={wrapRef}
        className={showcaseClassName ?? styles.packCanvasWrap}
        onPointerDown={handlePointerDown}
        onPointerMove={handleShowcaseHoverMove}
        onPointerLeave={handleShowcaseHoverLeave}
        role={canTriggerOpen ? "button" : undefined}
        tabIndex={canTriggerOpen ? 0 : undefined}
        aria-label={
          canTriggerOpen
            ? "3D 哈基米伴读猫包（拖拽可 360° 翻转，轻点撕封拆包）"
            : "3D 哈基米伴读猫包（拖拽可 360° 翻转赏玩）"
        }
        onKeyDown={(e) => {
          if (canTriggerOpen && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onShowcaseClick?.();
          }
        }}
      >
        <canvas ref={canvasRef} className={styles.packCanvas} />
      </div>
    );
  }

  return (
    <div className={styles.packStage}>
      <div ref={wrapRef} className={styles.packCanvasWrap} onPointerDown={handlePointerDown}>
        <canvas ref={canvasRef} className={styles.packCanvas} aria-label="哈基米伴读猫包，沿顶部虚线向右划开" />
        <div ref={handleRef} className={styles.tearHandle}>
          ↔ 按住向右撕
        </div>
      </div>

      <div className={styles.tearProgressBar}>
        <div className={styles.tearMetaRow}>
          <span>封口撕开进度</span>
          <span ref={pctRef}>0%</span>
        </div>
        <div className={styles.tearTrack}>
          <div ref={fillRef} className={styles.tearFill} />
        </div>
        <div className={styles.tearControlsRow}>
          <button type="button" className={styles.overlayChip} onClick={handleQuickTear}>
            直接拆开 ✨
          </button>
        </div>
      </div>
    </div>
  );
}
