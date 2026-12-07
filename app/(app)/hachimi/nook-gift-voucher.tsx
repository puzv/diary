"use client";

import type React from "react";
import { useEffect, useId, useRef, useState } from "react";

import { createSpring, isMotionEnabled, type SpringController } from "@/components/moments/spring";
import { cleanCopy } from "@/lib/nook/clean-copy";
import styles from "./hachimi.module.css";
import { NookIcon } from "./nook-icons";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function rubberBand(value: number, min: number, max: number, limit = 20): number {
  const edge = clamp(value, min, max);
  const excess = (value - edge) * 0.35;
  return edge + excess / (1 + Math.abs(excess) / limit);
}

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
