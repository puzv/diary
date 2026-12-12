"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { isMotionEnabled } from "@/components/moments/spring";
import { STUDY_3D, type StudyCamera3D, computeStudyCamera3D } from "@/lib/nook-catalog";

export type NookZoomMode = "closeup" | "overview";
export type NookCameraPreset = "left" | "center" | "right" | "ceiling";

const MOBILE_IMMERSIVE_BREAKPOINT = 760;
const EDGE_SWIPE_GUARD_PX = 18;
const DESKTOP_MAX_YAW = STUDY_3D.desktopMaxYaw;
const MOBILE_MAX_YAW = STUDY_3D.mobileMaxYaw;
const DESKTOP_HOVER_YAW = 7;
const CEILING_PITCH_OFFSET_DEG = -21;

export function useNookCamera({
  disabled,
  immersiveStudy = false,
  arranging = false,
  desktopCuriosOpen = true,
  onBackgroundTap,
  onStageTap,
}: {
  disabled: boolean;
  immersiveStudy?: boolean;
  arranging?: boolean;
  desktopCuriosOpen?: boolean;
  onBackgroundTap: () => void;
  onStageTap?: (clientX: number, clientY: number) => void;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(960);
  const [stageHeight, setStageHeight] = useState(640);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [zoomMode, setZoomMode] = useState<NookZoomMode>("overview");
  const [activePreset, setActivePreset] = useState<NookCameraPreset>("center");
  const [panThumbRatio, setPanThumbRatio] = useState(0.5);
  const [renderYaw, setRenderYaw] = useState(0);
  const [renderPitchOffset, setRenderPitchOffset] = useState(0);

  const baseYawRef = useRef(0);
  const hoverYawRef = useRef(0);
  const liveYawRef = useRef(0);
  const basePitchOffsetRef = useRef(0);
  const livePitchOffsetRef = useRef(0);
  const autoLookCeilingRef = useRef(false);
  const listenersRef = useRef<Set<(cam: StudyCamera3D) => void>>(new Set());
  const panSessionRef = useRef<{
    startX: number;
    startY: number;
    baseYaw: number;
    moved: boolean;
  } | null>(null);
  const [panning, setPanning] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia(`(max-width: ${MOBILE_IMMERSIVE_BREAKPOINT - 1}px)`);
    const syncMq = () => setIsMobileViewport(mq.matches);
    syncMq();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", syncMq);
      return () => mq.removeEventListener("change", syncMq);
    }
    mq.addListener(syncMq);
    return () => mq.removeListener(syncMq);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const syncSize = () => {
      const nextW = el.clientWidth || 960;
      const nextH = el.clientHeight || 640;
      setStageWidth(nextW);
      setStageHeight(nextH);
    };

    syncSize();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isMobileImmersive = immersiveStudy && isMobileViewport;
  const fullBleedActive = immersiveStudy;
  const maxYaw = isMobileImmersive ? MOBILE_MAX_YAW : DESKTOP_MAX_YAW;

  // Layout-level camera snapshot (updates on resize/mode switches; live yaw animates via rAF)
  const layoutCameraParamsRef = useRef({
    stageW: stageWidth,
    stageH: stageHeight,
    arranging,
    desktopCuriosOpen,
    isMobile: isMobileImmersive,
    zoomMode,
  });

  const buildCamAt = useCallback((yawDeg: number, pitchOffsetDeg: number): StudyCamera3D => {
    const p = layoutCameraParamsRef.current;
    return computeStudyCamera3D({
      stageW: p.stageW,
      stageH: p.stageH,
      arranging: p.arranging,
      desktopCuriosOpen: p.desktopCuriosOpen,
      isMobile: p.isMobile,
      yawDeg,
      pitchOffsetDeg,
      zoomMode: p.zoomMode,
    });
  }, []);

  const camera3D = useMemo<StudyCamera3D>(() => {
    return computeStudyCamera3D({
      stageW: stageWidth,
      stageH: stageHeight,
      arranging,
      desktopCuriosOpen,
      isMobile: isMobileImmersive,
      yawDeg: renderYaw,
      pitchOffsetDeg: renderPitchOffset,
      zoomMode,
    });
  }, [arranging, desktopCuriosOpen, isMobileImmersive, renderPitchOffset, renderYaw, stageHeight, stageWidth, zoomMode]);

  const camera3DRef = useRef<StudyCamera3D>(camera3D);

  const flushCameraToSubscribers = useCallback(() => {
    const cam = buildCamAt(liveYawRef.current, livePitchOffsetRef.current);
    camera3DRef.current = cam;
    for (const fn of listenersRef.current) {
      fn(cam);
    }
  }, [buildCamAt]);

  useEffect(() => {
    layoutCameraParamsRef.current = {
      stageW: stageWidth,
      stageH: stageHeight,
      arranging,
      desktopCuriosOpen,
      isMobile: isMobileImmersive,
      zoomMode,
    };
    if (arranging) {
      hoverYawRef.current = 0;
    } else {
      basePitchOffsetRef.current = 0;
    }
    flushCameraToSubscribers();
  }, [arranging, desktopCuriosOpen, flushCameraToSubscribers, isMobileImmersive, stageHeight, stageWidth, zoomMode]);

  const syncPresetFromYaw = useCallback(
    (yaw: number) => {
      if (basePitchOffsetRef.current < -8) {
        setActivePreset("ceiling");
        return;
      }
      const threshold = maxYaw * 0.42;
      const next: NookCameraPreset = yaw <= -threshold ? "left" : yaw >= threshold ? "right" : "center";
      setActivePreset((prev) => (prev === next ? prev : next));
    },
    [maxYaw],
  );

  // Zero-re-render 60fps spring damper driving CSS 3D world + foreground standees
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastThumbPush = 0;

    const tick = (nowTs: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (nowTs - lastTs) / 1000));
      lastTs = nowTs;

      const motionOn = isMotionEnabled();
      const targetYaw = Math.max(
        -maxYaw,
        Math.min(
          maxYaw,
          baseYawRef.current + (arranging || isMobileImmersive || !motionOn ? 0 : hoverYawRef.current),
        ),
      );
      const targetPitchOffset =
        autoLookCeilingRef.current && arranging ? CEILING_PITCH_OFFSET_DEG : basePitchOffsetRef.current;

      const yawDiff = targetYaw - liveYawRef.current;
      const pitchDiff = targetPitchOffset - livePitchOffsetRef.current;

      if (Math.abs(yawDiff) > 0.015 || Math.abs(pitchDiff) > 0.015) {
        if (!motionOn || panSessionRef.current) {
          liveYawRef.current = targetYaw;
          if (!motionOn) livePitchOffsetRef.current = targetPitchOffset;
          else livePitchOffsetRef.current += pitchDiff * (1 - Math.exp(-dt * 11.5));
        } else {
          const factor = 1 - Math.exp(-dt * 11.5);
          liveYawRef.current += yawDiff * factor;
          livePitchOffsetRef.current += pitchDiff * factor;
        }
        const cam = buildCamAt(liveYawRef.current, livePitchOffsetRef.current);
        camera3DRef.current = cam;
        for (const fn of listenersRef.current) {
          fn(cam);
        }
        if (nowTs - lastThumbPush > 60) {
          lastThumbPush = nowTs;
          setPanThumbRatio((liveYawRef.current + maxYaw) / (2 * maxYaw));
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [arranging, buildCamAt, isMobileImmersive, maxYaw]);

  const setAutoLookCeiling = useCallback((active: boolean) => {
    autoLookCeilingRef.current = active;
  }, []);

  const subscribeCamera = useCallback((listener: (cam: StudyCamera3D) => void) => {
    listenersRef.current.add(listener);
    listener(camera3DRef.current);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const selectZoomMode = useCallback((mode: NookZoomMode) => {
    setZoomMode(mode);
    baseYawRef.current = 0;
    basePitchOffsetRef.current = 0;
    setActivePreset("center");
    setRenderYaw(0);
    setRenderPitchOffset(0);
  }, []);

  const selectCameraPreset = useCallback(
    (preset: NookCameraPreset) => {
      if (preset === "ceiling") {
        baseYawRef.current = 0;
        basePitchOffsetRef.current = CEILING_PITCH_OFFSET_DEG;
        hoverYawRef.current = 0;
        setActivePreset("ceiling");
        setRenderYaw(0);
        setRenderPitchOffset(CEILING_PITCH_OFFSET_DEG);
        setPanThumbRatio(0.5);
        return;
      }
      const nextYaw = preset === "left" ? -maxYaw : preset === "right" ? maxYaw : 0;
      baseYawRef.current = nextYaw;
      basePitchOffsetRef.current = 0;
      hoverYawRef.current = 0;
      setActivePreset(preset);
      setRenderYaw(nextYaw);
      setRenderPitchOffset(0);
      setPanThumbRatio((nextYaw + maxYaw) / (2 * maxYaw));
    },
    [maxYaw],
  );

  const nudgeYaw = useCallback(
    (deltaDeg: number) => {
      const next = Math.max(-maxYaw, Math.min(maxYaw, baseYawRef.current + deltaDeg));
      if (next === baseYawRef.current) return;
      baseYawRef.current = next;
      syncPresetFromYaw(next);
    },
    [maxYaw, syncPresetFromYaw],
  );

  const onStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || arranging || isMobileImmersive || panSessionRef.current) return;
      if (e.pointerType !== "mouse" || !isMotionEnabled()) return;
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      hoverYawRef.current = Math.max(-1, Math.min(1, nx)) * DESKTOP_HOVER_YAW;
    },
    [arranging, disabled, isMobileImmersive],
  );

  const onStagePointerLeave = useCallback(() => {
    hoverYawRef.current = 0;
  }, []);

  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (
      isMobileImmersive &&
      typeof window !== "undefined" &&
      (e.clientX < EDGE_SWIPE_GUARD_PX || e.clientX > window.innerWidth - EDGE_SWIPE_GUARD_PX)
    ) {
      return;
    }

    panSessionRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseYaw: baseYawRef.current,
      moved: false,
    };
    hoverYawRef.current = 0;
    setPanning(true);
  };

  useEffect(() => {
    if (!panning) return;

    const sensitivity = isMobileImmersive ? 0.21 : 0.085;

    const onMove = (ev: PointerEvent) => {
      const ps = panSessionRef.current;
      if (!ps) return;
      const dx = ev.clientX - ps.startX;
      const dy = ev.clientY - ps.startY;
      if (Math.hypot(dx, dy) > 6) ps.moved = true;
      // Drag right -> swing view left (natural "pull the room" orbit feel)
      const nextYaw = Math.max(-maxYaw, Math.min(maxYaw, ps.baseYaw - dx * sensitivity));
      baseYawRef.current = nextYaw;
      syncPresetFromYaw(nextYaw);
    };

    const onUp = (ev: PointerEvent) => {
      const ps = panSessionRef.current;
      panSessionRef.current = null;
      setPanning(false);
      setRenderYaw(baseYawRef.current);
      if (ps && !ps.moved) {
        onBackgroundTap();
        onStageTap?.(ev.clientX, ev.clientY);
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
  }, [isMobileImmersive, maxYaw, onBackgroundTap, onStageTap, panning, syncPresetFromYaw]);

  return {
    stageRef,
    isMobileImmersive,
    fullBleedActive,
    zoomMode,
    selectZoomMode,
    camera3D,
    camera3DRef,
    subscribeCamera,
    syncCameraNow: flushCameraToSubscribers,
    activePreset,
    selectCameraPreset,
    setAutoLookCeiling,
    nudgeYaw,
    canPan: true,
    panThumbRatio,
    onStagePointerDown,
    onStagePointerMove,
    onStagePointerLeave,
  };
}
