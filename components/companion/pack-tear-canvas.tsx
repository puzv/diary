"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { isMotionEnabled } from "@/components/moments/spring";
import type { CatCraft } from "@/lib/nook-catalog";
import { playFoilTearSnap, playFoilTearTick, unlockGachaAudio } from "./gacha-sound";
import styles from "./gacha-stage.module.css";
import { NookBoosterPackSvg } from "./nook-cat-art";
import {
  CRAFT_RGB,
  TEAR_V,
  buildMatrices,
  buildSubdividedSheet,
  disposeGlHandles,
  drawMesh,
  initGlHandles,
} from "./pack-tear-webgl";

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

  const mutedRef = useRef(muted);
  const craftRef = useRef(craft);
  const isShowcaseRef = useRef(isShowcase);
  const onDetachRef = useRef(onDetachStart);
  const onCompleteRef = useRef(onTearComplete);
  const onShowcaseClickRef = useRef(onShowcaseClick);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    craftRef.current = craft;
  }, [craft]);
  useEffect(() => {
    isShowcaseRef.current = isShowcase;
  }, [isShowcase]);
  useEffect(() => {
    onDetachRef.current = onDetachStart;
  }, [onDetachStart]);
  useEffect(() => {
    onCompleteRef.current = onTearComplete;
  }, [onTearComplete]);
  useEffect(() => {
    onShowcaseClickRef.current = onShowcaseClick;
  }, [onShowcaseClick]);

  const simRef = useRef({
    rotX: 0.08,
    rotY: -0.22,
    targetRotX: 0.08,
    targetRotY: -0.22,
    tearP: 0,
    targetTearP: 0,
    lastTickP: 0,
    detached: false,
    detachTime: 0,
    dragMode: null as "tear" | "rotate" | null,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
    baseRotX: 0.08,
    baseRotY: -0.22,
  });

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
    playFoilTearSnap(mutedRef.current);
    onDetachRef.current?.();
    scheduleTimer(() => {
      onCompleteRef.current?.();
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

      const tSec = nowMs * 0.001;
      s.rotX += (s.targetRotX - s.rotX) * 0.14;
      s.rotY += (s.targetRotY - s.rotY) * 0.14;
      s.tearP += (s.targetTearP - s.tearP) * 0.24;

      const motionOn = isMotionEnabled();
      const idleY = !motionOn || s.dragMode ? 0 : Math.sin(tSec * 2.1) * 0.035;
      const idleRY =
        !motionOn || s.dragMode
          ? 0
          : Math.sin(tSec * (isShowcaseRef.current ? 0.95 : 1.15)) *
            (isShowcaseRef.current ? 0.14 : 0.06);

      let bodyTy = idleY - (isShowcaseRef.current ? 0.02 : 0.12);
      let bodyAlpha = 1.0;
      let capExtraX = 0;
      let capExtraY = 0;
      let capExtraZ = 0;
      let capAlpha = 1.0;

      if (s.detached) {
        const dt = (nowMs - s.detachTime) / 1000;
        capExtraX = dt * 3.1;
        capExtraY = dt * 1.6 - dt * dt * 1.2;
        capExtraZ = dt * 1.4;
        capAlpha = Math.max(0, 1 - dt * 2.1);

        const dropT = Math.max(0, dt - 0.14);
        bodyTy = idleY - 0.12 - dropT * dropT * 6.5;
        bodyAlpha = Math.max(0, 1 - dropT * 2.2);
      }

      const { gl } = handles;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      const aspect = cw / ch;
      const { mvp, normMat } = buildMatrices(aspect, s.rotX, s.rotY + idleRY, bodyTy, 1.02);
      const glowRgb = CRAFT_RGB[craftRef.current] ?? CRAFT_RGB.gold;
      const tp = s.tearP;

      const innerCard = buildSubdividedSheet(
        4,
        4,
        (uc, vr) => {
          const x = (uc - 0.5) * 1.66;
          const lift = s.detached ? Math.min(0.32, (nowMs - s.detachTime) * 0.0007) : 0;
          const y = (0.5 - vr) * 2.28 - 0.05 + lift;
          return [x, y, 0.0, uc, vr];
        },
        false,
      );
      drawMesh(handles, innerCard, handles.cardTex, 1, bodyAlpha, mvp, normMat, glowRgb, tSec);

      const evalLower =
        (sign: number) =>
        (uc: number, vr: number): [number, number, number, number, number] => {
          const v = TEAR_V + vr * (1.0 - TEAR_V);
          const x = (uc - 0.5) * 2.02;
          let y = (0.5 - v) * 2.86;
          if (vr === 0 && uc < tp) {
            y += Math.sin(uc * 125.0) * 0.014;
          }
          if (vr === 1) {
            const tooth = 1 - Math.abs(((uc * 22) % 1) * 2 - 1);
            y -= tooth * 0.044;
          }
          let halfZ: number;
          if (v > 0.895) {
            halfZ = 0.015 + 0.014 * Math.sin(uc * 175.0);
          } else {
            const hEnv = Math.pow(Math.sin(Math.PI * uc), 0.46);
            const vNorm = (v - TEAR_V) / (0.895 - TEAR_V);
            const vEnv = Math.pow(Math.sin(Math.PI * vNorm), 0.36);
            halfZ = 0.016 + 0.24 * hEnv * vEnv;
            if (tp > 0.02 && uc < tp) {
              const mouthSpan = Math.sin((Math.PI * uc) / tp);
              const nearTop = Math.exp(-(v - TEAR_V) * 12.0);
              halfZ += (sign > 0 ? 0.16 : 0.11) * mouthSpan * nearTop;
            }
          }
          return [x, y, sign * halfZ, uc, v];
        };

      const lowerFront = buildSubdividedSheet(40, 28, evalLower(1), false);
      const lowerBack = buildSubdividedSheet(40, 28, evalLower(-1), true);
      drawMesh(handles, lowerFront, handles.packTex, 0, bodyAlpha, mvp, normMat, glowRgb, tSec);
      drawMesh(handles, lowerBack, handles.packTex, 0, bodyAlpha, mvp, normMat, glowRgb, tSec);

      if (capAlpha > 0.01) {
        const capMat = s.detached
          ? buildMatrices(aspect, s.rotX - 0.25, s.rotY + 0.35, bodyTy, 1.02)
          : { mvp, normMat };

        const evalCap = (uc: number, vr: number): [number, number, number, number, number] => {
          const v = vr * TEAR_V;
          let x = (uc - 0.5) * 2.02;
          const seamY = (0.5 - TEAR_V) * 2.86;
          const localUp = (TEAR_V - v) * 2.86;
          let y = seamY + localUp;
          let z = 0.022 + 0.014 * Math.sin(uc * 175.0);

          if (vr === 0) {
            const tooth = 1 - Math.abs(((uc * 22) % 1) * 2 - 1);
            y += tooth * 0.044;
          }

          if (uc < tp) {
            const d = tp - uc;
            const peelAngle = Math.min(d * 2.75, 2.38);
            const liftY = 0.64 * Math.pow(d, 0.86);
            const curlForwardZ = 0.62 * Math.sin(Math.min(d * 2.35, 1.95));
            const pullRightX = 0.28 * Math.pow(d, 1.32);

            x += pullRightX;
            y = seamY + liftY + localUp * Math.cos(peelAngle * 0.78) + 0.11 * Math.sin(peelAngle);
            z = 0.026 + curlForwardZ + localUp * Math.sin(peelAngle * 0.82);

            if (vr === 1) y += Math.sin(uc * 125.0) * 0.014;
          }

          return [x + capExtraX, y + capExtraY, z + capExtraZ, uc, v];
        };

        const capMesh = buildSubdividedSheet(42, 7, evalCap, false);
        drawMesh(handles, capMesh, handles.packTex, 0, capAlpha, capMat.mvp, capMat.normMat, glowRgb, tSec);
      }

      if (tp > 0.04 && bodyAlpha > 0.05) {
        gl.depthMask(false);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        const beamHeight = 0.25 + tp * 0.72;
        const seamY = (0.5 - TEAR_V) * 2.86;
        const beamMesh = buildSubdividedSheet(
          16,
          4,
          (uc, vr) => {
            const uSpan = 0.03 + uc * Math.max(0.02, tp - 0.05);
            const x = (uSpan - 0.5) * 2.02;
            const y = seamY - 0.04 + vr * beamHeight;
            const z = 0.02 + vr * 0.16;
            return [x, y, z, uc, vr];
          },
          false,
        );
        drawMesh(
          handles,
          beamMesh,
          handles.packTex,
          2,
          Math.min(0.85, tp * 0.95) * bodyAlpha,
          mvp,
          normMat,
          glowRgb,
          tSec,
        );
        gl.depthMask(true);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }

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
            playFoilTearTick(s.targetTearP, mutedRef.current);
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
        if (isShowcaseRef.current) {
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
      const wasShowcaseRotate = isShowcaseRef.current && s.dragMode === "rotate";
      const didMove = s.dragMoved;
      s.dragMode = null;
      s.dragMoved = false;
      if (wasShowcaseRotate && !didMove) {
        onShowcaseClickRef.current?.();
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
    unlockGachaAudio(mutedRef.current);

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
    unlockGachaAudio(mutedRef.current);
    if (webglUnavailable) {
      setFallbackPct(100);
      finishTear();
      return;
    }
    const stepSweep = () => {
      const s = simRef.current;
      if (s.detached) return;
      s.targetTearP = Math.min(1, s.targetTearP + 0.08);
      playFoilTearTick(s.targetTearP, mutedRef.current);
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
              playFoilTearTick(next / 100, mutedRef.current);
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
