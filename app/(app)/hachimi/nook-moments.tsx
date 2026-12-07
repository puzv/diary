"use client";

import { useEffect, useRef } from "react";

import { createSpring, isMotionEnabled, type SpringController } from "@/components/moments/spring";
import { cleanCopy } from "@/lib/nook/clean-copy";
import styles from "./hachimi.module.css";
import { SwipeGiftVoucher } from "./nook-gift-voucher";
import { NookIcon, type NookIconName, OdometerNumber } from "./nook-icons";
import {
  LeafTabsBar,
  NotchZoomSlider,
  SceneRockerSwitch,
  StepTrackBar,
} from "./nook-tactile-controls";

export {
  cleanCopy,
  LeafTabsBar,
  NookIcon,
  type NookIconName,
  NotchZoomSlider,
  OdometerNumber,
  SceneRockerSwitch,
  StepTrackBar,
  SwipeGiftVoucher,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function rubberBand(value: number, min: number, max: number, limit = 20): number {
  const edge = clamp(value, min, max);
  const excess = (value - edge) * 0.35;
  return edge + excess / (1 + Math.abs(excess) / limit);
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
