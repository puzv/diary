"use client";

import React, { useEffect, useRef, useState } from "react";

import type { CatSpriteSpec } from "@/lib/nook-catalog";
import {
  NativeRigPlayer,
  getCachedNativeRigBundle,
  loadNativeRigBundle,
} from "@/lib/nook/native-rig-engine";
import {
  type ResolvedRiveInputBindings,
  type RiveCatConfig,
  mapCatRigFrameToRive,
  resolveRiveInputBindings,
} from "@/lib/nook/rive-manifest";
import type { UnifiedRiveInputHandle } from "@/lib/nook/rive-runtime";
import type { CatEyeState, CatPose, CatReactionPulse, CatRigFrame, CatRigHandle } from "./cat-rig-types";
import artStyles from "./nook-art.module.css";

const CANVAS_W = 168;
const CANVAS_H = 164;
const ORIGIN_X = 84;
const ORIGIN_Y = 128;

type ActiveRigRuntime = {
  player: NativeRigPlayer;
  handles: Map<string, UnifiedRiveInputHandle>;
  bindings: ResolvedRiveInputBindings;
  pausedForReducedMotion: boolean;
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function makeDefaultFrame(pose: CatPose, eyeState: CatEyeState, dir: 1 | -1): CatRigFrame {
  return {
    time: 0,
    pose,
    eyeState,
    dir,
    speedNorm: pose === "walk" ? 0.65 : 0,
    walkBlend: pose === "walk" ? 1 : 0,
    walkCycle: 0,
    hopZ: 0,
    squash: 0,
    blinkAmt: eyeState === "blink" ? 1 : 0,
    earTwitchL: 0,
    earTwitchR: 0,
    lookX: 0,
    lookY: 0,
    posePhase: 0,
    onCushion: pose === "sleep",
    reducedMotion: false,
  };
}

/**
 * Study Nook 60fps Native WebGL2 Skeletal Cat Rig Renderer.
 *
 * Mounts our zero-splash first-party `.json` rig bundle (`NativeRigPlayer`) on a shared
 * offscreen WebGL2 context (+ Canvas2D fallback), keeping `@rive-app/webgl2` and `rive.wasm`
 * completely out of the production `/hachimi` bundle while driving 60fps frames imperatively
 * via `registerRigHandle` with zero React re-renders.
 */
export function StudyRiveCat({
  catId,
  templateCode,
  config,
  initialPose,
  initialEyeState,
  initialDir,
  isDark,
  showTeaser,
  sprites,
  reactionPulse,
  arranging,
  onPetCat,
  registerRigHandle,
}: {
  catId: string;
  templateCode: string;
  config: RiveCatConfig;
  initialPose: CatPose;
  initialEyeState: CatEyeState;
  initialDir: 1 | -1;
  isDark: boolean;
  showTeaser: boolean;
  sprites?: CatSpriteSpec;
  reactionPulse?: CatReactionPulse | null;
  arranging: boolean;
  onPetCat: (catId: string) => void;
  registerRigHandle?: (catId: string, handle: CatRigHandle | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const teaserWrapRef = useRef<SVGGElement | null>(null);
  const runtimeRef = useRef<ActiveRigRuntime | null>(null);
  const pendingPetTriggerRef = useRef(false);
  const lastReactionKeyRef = useRef<string | null>(null);
  const lastFrameRef = useRef<CatRigFrame>(makeDefaultFrame(initialPose, initialEyeState, initialDir));
  const latestPropsRef = useRef({ isDark, config });

  const [rigReady, setRigReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const applyFrameRef = useRef((f: CatRigFrame) => {
    lastFrameRef.current = f;
    const { isDark: darkNow, config: cfg } = latestPropsRef.current;

    // 1. Motion transform (facing mirror, cushion hopZ, squash & stretch)
    const authoredDir = cfg.defaultFacing ?? 1;
    const flipX = f.dir * authoredDir < 0 ? -1 : 1;
    const scale = cfg.scale ?? 1;
    const sx = clamp(1 + f.squash * 0.18, 0.9, 1.14) * scale * flipX;
    const sy = clamp(1 - f.squash * 0.16, 0.88, 1.12) * scale;
    const tx = cfg.offsetX ?? 0;
    const baseTy = cfg.offsetY ?? 0;
    const hopOffset = Math.max(0, f.hopZ);

    if (teaserWrapRef.current) {
      teaserWrapRef.current.setAttribute("transform", `scale(${f.dir < 0 ? -1 : 1} 1)`);
    }

    const rt = runtimeRef.current;
    if (!rt) return;

    // Apply scale/flip/offset directly in WebGL2 projection -> zero Chromium CSS scale blur,
    // and keep ground shadows pinned to the floor while the cat body lifts by `hopOffset`.
    rt.player.setStageTransform(tx, baseTy, sx, sy, hopOffset);

    // 2. Respect `prefers-reduced-motion` cleanly
    if (f.reducedMotion && !rt.pausedForReducedMotion) {
      rt.player.pause();
      rt.pausedForReducedMotion = true;
    } else if (!f.reducedMotion && rt.pausedForReducedMotion) {
      rt.player.play();
      rt.pausedForReducedMotion = false;
    }

    // 3. Map Study Nook 60fps simulation frame into State Machine / ViewModel inputs
    const shouldFirePet = pendingPetTriggerRef.current;
    pendingPetTriggerRef.current = false;

    const cmd = mapCatRigFrameToRive({ ...f, lookX: f.lookX * flipX }, rt.bindings, {
      isDark: darkNow,
      shouldFirePetTrigger: shouldFirePet,
      fallbackSleepToStatic: false,
    });

    for (const [name, val] of Object.entries(cmd.booleans)) {
      rt.handles.get(name)?.setBoolean?.(val);
    }
    for (const [name, val] of Object.entries(cmd.numbers)) {
      rt.handles.get(name)?.setNumber?.(val);
    }
    if (cmd.firePetTrigger && rt.bindings.petTrigger) {
      rt.handles.get(rt.bindings.petTrigger)?.fire?.();
    }
  });

  // Sync mutable props & fire one-shot pet triggers when reaction pulses occur
  useEffect(() => {
    latestPropsRef.current = { isDark, config };
    const key = reactionPulse ? `${reactionPulse.kind}:${reactionPulse.parity}` : null;
    if (key && key !== lastReactionKeyRef.current && reactionPulse?.kind === "pet") {
      pendingPetTriggerRef.current = true;
    }
    lastReactionKeyRef.current = key;
    applyFrameRef.current(lastFrameRef.current);
  }, [isDark, config, reactionPulse, showTeaser, rigReady]);

  // Mount native WebGL2 rig bundle (`.json` + per-cat WebP atlas)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !config.src) return;

    let cancelled = false;
    let mountedPlayer: NativeRigPlayer | null = null;

    const usePixelFilter = Boolean(
      config.pixelated || sprites?.pixelated || templateCode.startsWith("pixel_"),
    );
    const resolvedStyle = config.renderStyle ?? (usePixelFilter ? "pixel" : "journal");

    // Full 4x HiDPI backing store (`672x656`) for crisp watercolor & 6x hard-edge pixel upsample
    canvas.width = CANVAS_W * 4;
    canvas.height = CANVAS_H * 4;

    const mountNativeBundle = (bundle: NonNullable<ReturnType<typeof getCachedNativeRigBundle>>) => {
      if (cancelled) return;
      const player = new NativeRigPlayer(canvas, bundle, {
        renderStyle: resolvedStyle,
        pixelated: usePixelFilter,
        outlineColor: config.outlineColor,
      });
      const inspected = player.inspect();
      const handles = new Map<string, UnifiedRiveInputHandle>();
      for (const h of inspected.handles) {
        handles.set(h.name, h);
      }
      const bindings = resolveRiveInputBindings(inspected.availableInputs, config.inputMap);
      mountedPlayer = player;
      runtimeRef.current = {
        player,
        handles,
        bindings,
        pausedForReducedMotion: lastFrameRef.current.reducedMotion,
      };

      // Push initial pose/gaze inputs, settle if already sleeping/walking, paint Frame 0 BEFORE unhiding
      applyFrameRef.current(lastFrameRef.current);
      player.settleInitialPose(lastFrameRef.current.pose !== "sit");
      player.renderNow();
      if (!lastFrameRef.current.reducedMotion) {
        player.play();
      }
      setLoadFailed(false);
      setRigReady(true);
    };

    const cached = getCachedNativeRigBundle(config.src, config.atlasUrl);
    if (cached) {
      mountNativeBundle(cached);
    } else {
      void loadNativeRigBundle(config.src, config.atlasUrl)
        .then((bundle) => {
          mountNativeBundle(bundle);
        })
        .catch(() => {
          if (cancelled) return;
          setLoadFailed(true);
          setRigReady(false);
        });
    }

    return () => {
      cancelled = true;
      setRigReady(false);
      setLoadFailed(false);
      runtimeRef.current = null;
      try {
        mountedPlayer?.cleanup();
      } catch {
        // Ignore cleanup errors on already-disposed contexts
      }
    };
  }, [
    config.src,
    config.atlasUrl,
    config.renderStyle,
    config.outlineColor,
    config.inputMap,
    config.pixelated,
    sprites?.pixelated,
    templateCode,
  ]);

  // Register imperative 60fps rig handle once per mounted cat
  useEffect(() => {
    applyFrameRef.current(makeDefaultFrame(initialPose, initialEyeState, initialDir));
    if (!registerRigHandle) return;
    const handle: CatRigHandle = { apply: (frame) => applyFrameRef.current(frame) };
    registerRigHandle(catId, handle);
    return () => registerRigHandle(catId, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catId, registerRigHandle]);

  const fallbackSitUrl = sprites?.spriteUrl ?? `/nook/cats/${templateCode}/sit.webp`;
  const isPixel = Boolean(
    config.renderStyle === "pixel" || config.pixelated || sprites?.pixelated || templateCode.startsWith("pixel_"),
  );
  const nightFilter = isDark
    ? (sprites?.nightFilter ?? "brightness(0.84) saturate(0.92)")
    : undefined;
  const showStaticFallback = !rigReady && loadFailed;

  return (
    <div
      style={{
        position: "absolute",
        left: -ORIGIN_X,
        top: -ORIGIN_Y,
        width: CANVAS_W,
        height: CANVAS_H,
        pointerEvents: "none",
      }}
    >
      {/* Interactive petting hit-target centered over the cat silhouette */}
      <button
        type="button"
        aria-label="抚摸小猫"
        onPointerDown={(e) => {
          if (arranging) return;
          e.stopPropagation();
          onPetCat(catId);
        }}
        style={{
          position: "absolute",
          left: 44,
          top: 64,
          width: 80,
          height: 74,
          background: "transparent",
          border: "none",
          padding: 0,
          cursor: arranging ? "default" : "pointer",
          pointerEvents: arranging ? "none" : "auto",
        }}
      />

      <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <canvas
          ref={canvasRef}
          width={CANVAS_W * 2}
          height={CANVAS_H * 2}
          style={{
            width: CANVAS_W,
            height: CANVAS_H,
            display: rigReady ? "block" : "none",
            pointerEvents: "none",
            imageRendering: isPixel ? "pixelated" : "auto",
            filter:
              [
                nightFilter,
                isPixel ? undefined : "drop-shadow(0 4px 5px rgb(48 34 20 / 14%))",
              ]
                .filter(Boolean)
                .join(" ") || undefined,
          }}
        />
        {showStaticFallback ? (
          // Static WebP fallback only when WebGL2 / rig JSON fetch fails
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={fallbackSitUrl}
            alt=""
            style={{
              position: "absolute",
              left: 55,
              top: 70,
              width: 58,
              height: 58,
              objectFit: "contain",
              imageRendering: isPixel ? "pixelated" : "auto",
              filter: nightFilter,
              pointerEvents: "none",
            }}
          />
        ) : null}

        {showTeaser ? (
          <svg
            viewBox="-84 -128 168 164"
            width={CANVAS_W}
            height={CANVAS_H}
            style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "visible" }}
          >
            <g ref={teaserWrapRef}>
              <g transform="translate(22 -48)" className={artStyles.teaserSwing}>
                <path d="M22-18L0 0" stroke="#8c6a4a" strokeWidth={1.3} />
                <path d="M0 0q-6 6-10 3 2-6 8-7Z" fill="#d97f5c" />
                <path d="M-2 2q-4 8-8 6 1-5 6-7Z" fill="#e9b86b" />
              </g>
            </g>
          </svg>
        ) : null}
      </div>
    </div>
  );
}
