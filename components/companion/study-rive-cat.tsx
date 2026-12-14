"use client";

import React, { useEffect, useRef, useState } from "react";
import type { Rive } from "@rive-app/webgl2";

import type { CatCoatPalette, CatSpriteSpec } from "@/lib/nook-catalog";
import {
  NativeRigPlayer,
  getCachedNativeRigBundle,
  loadNativeRigBundle,
} from "@/lib/nook/native-rig-engine";
import {
  type ResolvedRiveInputBindings,
  type RiveCatConfig,
  isNativeRigSrc,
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

type MountedRigController = {
  kind: "native" | "rive";
  play: () => void;
  pause: () => void;
  cleanup: () => void;
  riveInstance?: Rive;
  nativePlayer?: NativeRigPlayer;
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
 * Study Nook 60fps Cat Rig Renderer.
 *
 * - For first-party `.json` rig bundles (`isNativeRigSrc(config.src)`): mounts our zero-splash
 *   native WebGL2 skinned-mesh & 3-layer state machine renderer (`NativeRigPlayer`) with a single
 *   shared offscreen WebGL2 context (+ Canvas2D fallback) — zero `@rive-app/webgl2` or `rive.wasm`
 *   network overhead and instantaneous Frame 0 rendering.
 * - For external `.riv` files: lazily imports `@rive-app/webgl2` so `/rig-lab` and custom `.riv`
 *   rigs remain 100% supported.
 * - Imperatively consumes 60fps `CatRigFrame` updates via `registerRigHandle` without React re-renders.
 */
export function StudyRiveCat({
  catId,
  templateCode,
  config,
  coat,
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
  coat: CatCoatPalette;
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
  const motionStageRef = useRef<HTMLDivElement | null>(null);
  const awakeWrapRef = useRef<HTMLDivElement | null>(null);
  const sleepWrapRef = useRef<HTMLDivElement | null>(null);
  const teaserWrapRef = useRef<SVGGElement | null>(null);

  const controllerRef = useRef<MountedRigController | null>(null);
  const handlesMapRef = useRef<Map<string, UnifiedRiveInputHandle>>(new Map());
  const bindingsRef = useRef<ResolvedRiveInputBindings | null>(null);
  const pausedForReducedMotionRef = useRef(false);
  const pendingPetTriggerRef = useRef(false);
  const lastReactionKeyRef = useRef<string | null>(null);
  const lastFrameRef = useRef<CatRigFrame>(makeDefaultFrame(initialPose, initialEyeState, initialDir));

  const isDarkRef = useRef(isDark);
  const configRef = useRef(config);
  const coatRef = useRef(coat);

  const nativeMode = isNativeRigSrc(config.src);
  const [riveReady, setRiveReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    coatRef.current = coat;
    const riveInst = controllerRef.current?.riveInstance;
    if (riveInst) {
      void import("@/lib/nook/rive-runtime").then(({ applyCoatToRiveViewModel }) => {
        if (controllerRef.current?.riveInstance === riveInst) {
          applyCoatToRiveViewModel(riveInst, coat, configRef.current.coatBindings);
        }
      });
    }
  }, [coat]);

  // Queue a one-shot pet trigger ONLY when Study Nook records an actual "pet" pulse (never "feed"/teaser!)
  useEffect(() => {
    const key = reactionPulse ? `${reactionPulse.kind}:${reactionPulse.parity}` : null;
    if (key && key !== lastReactionKeyRef.current && reactionPulse?.kind === "pet") {
      pendingPetTriggerRef.current = true;
      applyFrameRef.current(lastFrameRef.current);
    }
    lastReactionKeyRef.current = key;
  }, [reactionPulse]);

  const applyFrameRef = useRef((f: CatRigFrame) => {
    lastFrameRef.current = f;
    const cfg = configRef.current;

    // 1. Motion transform (facing mirror, cushion hopZ, squash & stretch)
    const authoredDir = cfg.defaultFacing ?? 1;
    const flipX = f.dir * authoredDir < 0 ? -1 : 1;
    const scale = cfg.scale ?? 1;
    const sx = clamp(1 + f.squash * 0.18, 0.9, 1.14) * scale * flipX;
    const sy = clamp(1 - f.squash * 0.16, 0.88, 1.12) * scale;
    const tx = cfg.offsetX ?? 0;
    const ty = (cfg.offsetY ?? 0) - Math.max(0, f.hopZ);

    const controller = controllerRef.current;
    if (controller?.kind === "native" && controller.nativePlayer) {
      // Apply scale/flip/offset directly in WebGL2 projection -> zero Chromium CSS scale(0.72) layer blur!
      if (motionStageRef.current) {
        motionStageRef.current.style.transform = "none";
      }
      controller.nativePlayer.setStageTransform(tx, ty, sx, sy);
    } else if (motionStageRef.current) {
      motionStageRef.current.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
    }

    if (teaserWrapRef.current) {
      teaserWrapRef.current.setAttribute("transform", `scale(${f.dir < 0 ? -1 : 1} 1)`);
    }

    const bindings = bindingsRef.current;

    if (!controller || !bindings) {
      const sleeping = f.pose === "sleep";
      if (awakeWrapRef.current) awakeWrapRef.current.style.display = sleeping ? "none" : "block";
      if (sleepWrapRef.current) sleepWrapRef.current.style.display = sleeping ? "block" : "none";
      return;
    }

    // 2. Respect `prefers-reduced-motion` cleanly
    if (f.reducedMotion && !pausedForReducedMotionRef.current) {
      controller.pause();
      pausedForReducedMotionRef.current = true;
    } else if (!f.reducedMotion && pausedForReducedMotionRef.current) {
      controller.play();
      pausedForReducedMotionRef.current = false;
    }

    // 3. Map Study Nook 60fps simulation frame to State Machine / ViewModel inputs
    //    Convert world-space lookX into local artboard space when horizontally mirrored!
    const shouldFirePet = pendingPetTriggerRef.current;
    pendingPetTriggerRef.current = false;

    const cmd = mapCatRigFrameToRive({ ...f, lookX: f.lookX * flipX }, bindings, {
      isDark: isDarkRef.current,
      shouldFirePetTrigger: shouldFirePet,
      fallbackSleepToStatic: cfg.fallbackSleepToStatic ?? true,
    });

    if (awakeWrapRef.current) {
      awakeWrapRef.current.style.display = cmd.useStaticSleepFallback ? "none" : "block";
    }
    if (sleepWrapRef.current) {
      sleepWrapRef.current.style.display = cmd.useStaticSleepFallback ? "block" : "none";
    }

    const handleMap = handlesMapRef.current;
    for (const [name, val] of Object.entries(cmd.booleans)) {
      handleMap.get(name)?.setBoolean?.(val);
    }
    for (const [name, val] of Object.entries(cmd.numbers)) {
      handleMap.get(name)?.setNumber?.(val);
    }
    if (cmd.firePetTrigger && bindings.petTrigger) {
      handleMap.get(bindings.petTrigger)?.fire?.();
    }
  });

  // Mount either our zero-splash native WebGL2 rig (`.json`) or lazily-loaded `@rive-app/webgl2` (`.riv`)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !config.src) {
      return;
    }

    let cancelled = false;
    let activeController: MountedRigController | null = null;

    if (isNativeRigSrc(config.src)) {
      const usePixelFilter = Boolean(
        config.pixelated || sprites?.pixelated || templateCode.startsWith("pixel_"),
      );
      const resolvedStyle =
        config.renderStyle ??
        (usePixelFilter ? "pixel" : templateCode.startsWith("collage_") ? "collage" : "journal");

      // Full 4x HiDPI backing store (`672x656`) for ALL native rig styles:
      // - `pixel`: Pass 1 renders 112x109 logical pixels, Pass 2 upsamples 6x hard-edge into 672x656
      //   so `.standeeAnchor` GPU layer `scale(~1.8)` in `/hachimi` NEVER blurs pixel blocks!
      // - `collage` & `journal`: retina-crisp torn paper fibers and watercolor under room camera zoom.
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
        const map = new Map<string, UnifiedRiveInputHandle>();
        for (const h of inspected.handles) {
          map.set(h.name, h);
        }
        handlesMapRef.current = map;
        bindingsRef.current = resolveRiveInputBindings(inspected.availableInputs, config.inputMap);
        activeController = {
          kind: "native",
          play: () => player.play(),
          pause: () => player.pause(),
          cleanup: () => player.cleanup(),
          nativePlayer: player,
        };
        controllerRef.current = activeController;

        // Push initial pose/gaze inputs, settle if already sleeping/walking, paint Frame 0 BEFORE unhiding!
        applyFrameRef.current(lastFrameRef.current);
        player.settleInitialPose(lastFrameRef.current.pose !== "sit");
        player.renderNow();
        if (!lastFrameRef.current.reducedMotion) {
          player.play();
        } else {
          pausedForReducedMotionRef.current = true;
        }
        setLoadFailed(false);
        setRiveReady(true);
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
            setRiveReady(false);
          });
      }
    } else {
      // Lazy-load `@rive-app/webgl2` only when an external `.riv` file is explicitly configured
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(CANVAS_W * dpr);
      canvas.height = Math.round(CANVAS_H * dpr);

      void Promise.all([import("@rive-app/webgl2"), import("@/lib/nook/rive-runtime")])
        .then(([riveMod, runtimeMod]) => {
          if (cancelled) return;
          if (!runtimeMod.isWebGL2Supported()) {
            setLoadFailed(true);
            return;
          }
          runtimeMod.ensureRiveWasmConfigured();
          let instance: Rive | null = null;
          instance = new riveMod.Rive({
            src: config.src,
            canvas,
            artboard: config.artboard,
            stateMachines: config.stateMachine,
            autoplay: true,
            autoBind: true,
            useOffscreenRenderer: true,
            layout: new riveMod.Layout({
              fit: riveMod.Fit.Contain,
              alignment: riveMod.Alignment.BottomCenter,
            }),
            onLoad: () => {
              if (cancelled || !instance) return;
              if (!config.stateMachine && instance.stateMachineNames.length > 0) {
                instance.play(instance.stateMachineNames[0]);
              }
              instance.resizeDrawingSurfaceToCanvas();
              runtimeMod.applyCoatToRiveViewModel(instance, coatRef.current, config.coatBindings);

              const inspected = runtimeMod.inspectRiveInstance(instance, config.stateMachine);
              const map = new Map<string, UnifiedRiveInputHandle>();
              for (const h of inspected.handles) {
                map.set(h.name, h);
              }
              handlesMapRef.current = map;
              bindingsRef.current = resolveRiveInputBindings(inspected.availableInputs, config.inputMap);
              activeController = {
                kind: "rive",
                play: () => instance?.play(),
                pause: () => instance?.pause(),
                cleanup: () => instance?.cleanup(),
                riveInstance: instance,
              };
              controllerRef.current = activeController;
              setLoadFailed(false);
              setRiveReady(true);
              applyFrameRef.current(lastFrameRef.current);
            },
            onLoadError: () => {
              if (cancelled) return;
              setLoadFailed(true);
              setRiveReady(false);
            },
          });
          activeController = {
            kind: "rive",
            play: () => instance?.play(),
            pause: () => instance?.pause(),
            cleanup: () => instance?.cleanup(),
            riveInstance: instance,
          };
        })
        .catch(() => {
          if (cancelled) return;
          setLoadFailed(true);
          setRiveReady(false);
        });
    }

    return () => {
      cancelled = true;
      setRiveReady(false);
      setLoadFailed(false);
      controllerRef.current = null;
      bindingsRef.current = null;
      handlesMapRef.current = new Map();
      pausedForReducedMotionRef.current = false;
      try {
        activeController?.cleanup();
      } catch {
        // Ignore cleanup errors on already-disposed contexts
      }
    };
  }, [
    config.src,
    config.atlasUrl,
    config.renderStyle,
    config.outlineColor,
    config.artboard,
    config.stateMachine,
    config.inputMap,
    config.coatBindings,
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

  // Push night-mode changes immediately even when idle
  useEffect(() => {
    applyFrameRef.current(lastFrameRef.current);
  }, [isDark, showTeaser, riveReady]);

  const allowStaticSleepFallback = config.fallbackSleepToStatic ?? true;
  const sleepUrl = sprites?.poses?.sleep ?? `/nook/cats/${templateCode}/sleep.webp`;
  const fallbackSitUrl = sprites?.poses?.sit ?? sprites?.spriteUrl ?? `/nook/cats/${templateCode}/sit.webp`;
  const isPixel = Boolean(
    config.renderStyle === "pixel" || config.pixelated || sprites?.pixelated || templateCode.startsWith("pixel_"),
  );
  const isCollage = Boolean(config.renderStyle === "collage" || templateCode.startsWith("collage_"));
  const nightFilter = isDark
    ? (sprites?.nightFilter ?? "brightness(0.84) saturate(0.92)")
    : undefined;
  // For fast native `.json` rigs (~20ms load / 0ms cached), avoid flashing a tiny differently-scaled placeholder;
  // only show the static sprite fallback if loading fails or for slower external `.riv` WASM loads.
  const showStaticFallback = !riveReady && (!nativeMode || loadFailed);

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

      {/* Awake WebGL2 Rig Surface (zero-splash native `.json` or external `.riv`) */}
      <div
        ref={awakeWrapRef}
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          display: initialPose === "sleep" && (config.fallbackSleepToStatic ?? true) ? "none" : "block",
        }}
      >
        <div
          ref={motionStageRef}
          style={{
            position: "absolute",
            inset: 0,
            transformOrigin: `${ORIGIN_X}px ${ORIGIN_Y}px`,
            pointerEvents: "none",
          }}
        >
          <canvas
            key={nativeMode ? "native-canvas" : "rive-canvas"}
            ref={canvasRef}
            width={CANVAS_W * 2}
            height={CANVAS_H * 2}
            style={{
              width: CANVAS_W,
              height: CANVAS_H,
              display: riveReady ? "block" : "none",
              pointerEvents: "none",
              imageRendering: isPixel ? "pixelated" : "auto",
              filter: [
                nightFilter,
                isPixel || isCollage ? undefined : "drop-shadow(0 4px 5px rgb(48 34 20 / 14%))",
              ]
                .filter(Boolean)
                .join(" ") || undefined,
            }}
          />
          {showStaticFallback ? (
            // Seamless static WebP fallback on load error or while external `.riv`/WASM initializes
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
        </div>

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

      {/* Curled-up sleeping fallback (`sleep.webp` + floating `z Z`) only when rig allows static sleep fallback */}
      {allowStaticSleepFallback ? (
        <div
          ref={sleepWrapRef}
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            display: initialPose === "sleep" ? "block" : "none",
          }}
        >
          <svg
            viewBox="-84 -128 168 164"
            width={CANVAS_W}
            height={CANVAS_H}
            style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "visible" }}
          >
            <g transform="translate(0 2)">
              <g className={artStyles.catSleepBreathe}>
                <image
                  href={sleepUrl}
                  x={-28}
                  y={-36}
                  width={56}
                  height={42}
                  preserveAspectRatio="xMidYMax meet"
                  className={isPixel ? `${artStyles.catSpriteImage} ${artStyles.catSpritePixel}` : artStyles.catSpriteImage}
                  style={nightFilter ? { filter: nightFilter } : undefined}
                />
              </g>
              <text
                x="14"
                y="-24"
                fontSize="8.5"
                fontStyle="italic"
                fontWeight="700"
                fill={isDark ? "#d8cbb8" : "#7c6752"}
                className={artStyles.catSleepZ1}
              >
                z
              </text>
              <text
                x="20"
                y="-30"
                fontSize="10"
                fontStyle="italic"
                fontWeight="700"
                fill={isDark ? "#d8cbb8" : "#7c6752"}
                className={artStyles.catSleepZ2}
              >
                Z
              </text>
            </g>
          </svg>
        </div>
      ) : null}
    </div>
  );
}
