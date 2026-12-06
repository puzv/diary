"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { OBLIQUE_GRID } from "@/lib/nook-catalog";

export type NookZoomMode = "closeup" | "overview";

const PHONE_CLOSEUP_BREAKPOINT = 460;

export function useNookCamera({
  disabled,
  onBackgroundTap,
}: {
  disabled: boolean;
  onBackgroundTap: () => void;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(560);
  const [zoomMode, setZoomMode] = useState<NookZoomMode>("overview");
  const [camX, setCamX] = useState(0);
  const [animating, setAnimating] = useState(true);
  const initializedRef = useRef(false);

  const panSessionRef = useRef<{ startX: number; baseX: number; moved: boolean } | null>(null);
  const [panning, setPanning] = useState(false);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const syncWidth = () => {
      const nextW = el.clientWidth || 560;
      setStageWidth(nextW);
      if (!initializedRef.current) {
        initializedRef.current = true;
        setZoomMode(nextW < PHONE_CLOSEUP_BREAKPOINT ? "closeup" : "overview");
      }
    };

    syncWidth();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const metrics = useMemo(() => {
    const isPhone = stageWidth < PHONE_CLOSEUP_BREAKPOINT;
    const baseW = isPhone ? stageWidth : Math.min(stageWidth - 16, 640);
    const baseH = baseW * (OBLIQUE_GRID.worldH / OBLIQUE_GRID.worldW);
    const scale = isPhone
      ? zoomMode === "closeup"
        ? 1.56
        : 0.96
      : zoomMode === "closeup"
        ? 1.24
        : 1.0;
    const maxPanX = baseW * scale > stageWidth + 6 ? (baseW * scale - stageWidth) / 2 + 12 : 0;
    return { baseW, baseH, scale, maxPanX };
  }, [stageWidth, zoomMode]);

  const clampedCamX = useMemo(
    () => Math.max(-metrics.maxPanX, Math.min(metrics.maxPanX, camX)),
    [camX, metrics.maxPanX],
  );

  const selectZoomMode = useCallback((mode: NookZoomMode) => {
    setAnimating(true);
    setZoomMode(mode);
    setCamX(0);
  }, []);

  const panBy = useCallback(
    (dx: number) => {
      if (metrics.maxPanX <= 0) return;
      setAnimating(false);
      setCamX((prev) => Math.max(-metrics.maxPanX, Math.min(metrics.maxPanX, prev + dx)));
    },
    [metrics.maxPanX],
  );

  const onStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled) return;
      if (metrics.maxPanX <= 2) {
        onBackgroundTap();
        return;
      }
      panSessionRef.current = { startX: e.clientX, baseX: clampedCamX, moved: false };
      setAnimating(false);
      setPanning(true);
    },
    [clampedCamX, disabled, metrics.maxPanX, onBackgroundTap],
  );

  useEffect(() => {
    if (!panning) return;

    const onMove = (ev: PointerEvent) => {
      const ps = panSessionRef.current;
      if (!ps) return;
      const dx = ev.clientX - ps.startX;
      if (Math.abs(dx) > 6) ps.moved = true;
      const nextX = Math.max(-metrics.maxPanX, Math.min(metrics.maxPanX, ps.baseX + dx));
      setCamX(nextX);
    };

    const onUp = () => {
      const ps = panSessionRef.current;
      panSessionRef.current = null;
      setPanning(false);
      setAnimating(true);
      if (ps && !ps.moved) {
        onBackgroundTap();
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [metrics.maxPanX, onBackgroundTap, panning]);

  const worldStyle = useMemo<React.CSSProperties>(
    () => ({
      width: `${metrics.baseW}px`,
      height: `${metrics.baseH}px`,
      transform: `translate(calc(-50% + ${clampedCamX}px), -50%) scale(${metrics.scale})`,
    }),
    [clampedCamX, metrics.baseH, metrics.baseW, metrics.scale],
  );

  const canPan = metrics.maxPanX > 4;
  const panThumbRatio = canPan ? (metrics.maxPanX - clampedCamX) / (2 * metrics.maxPanX) : 0.5;

  return {
    stageRef,
    zoomMode,
    selectZoomMode,
    worldStyle,
    animating,
    canPan,
    panThumbRatio,
    onStagePointerDown,
    panBy,
  };
}
