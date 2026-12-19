"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Rive } from "@rive-app/webgl2";

import { getCatTemplate } from "@/lib/nook-catalog";
import {
  NativeRigPlayer,
  getCachedNativeRigBundle,
  loadNativeRigBundle,
} from "@/lib/nook/native-rig-engine";
import { isWebGL2Supported } from "@/lib/nook/native-rig-webgl2";
import {
  type RiveCatConfig,
  type RiveInputMap,
  STUDY_RIVE_CAT_MANIFEST,
  isNativeRigSrc,
  mapCatRigFrameToRive,
  resolveRiveInputBindings,
  serializeRiveConfigSnippet,
} from "@/lib/nook/rive-manifest";
import type { InspectedRiveFile, UnifiedRiveInputHandle } from "@/lib/nook/rive-runtime";
import type { CatEyeState, CatPose } from "./cat-rig-types";

function syncWorkbenchCanvasSize(
  canvas: HTMLCanvasElement,
  style: "journal" | "pixel",
  stageZoom: number,
): void {
  if (style === "pixel") {
    canvas.width = 672;
    canvas.height = 656;
  } else {
    const renderScale = Math.min(Math.max(window.devicePixelRatio || 1, 1.5) * stageZoom, 3.5);
    canvas.width = Math.round(168 * renderScale);
    canvas.height = Math.round(164 * renderScale);
  }
}

export type LoadedSource =
  | { kind: "none" }
  | { kind: "file"; name: string; buffer: ArrayBuffer }
  | { kind: "url"; url: string };

export type WorkbenchSimState = {
  pose: CatPose;
  eye: CatEyeState;
  dir: 1 | -1;
  speed: number;
  lookX: number;
  lookY: number;
  isDark: boolean;
  stageZoom: 1 | 2 | 3;
  showGuides: boolean;
};

export type WorkbenchAlignState = {
  previewTemplateCode: string;
  exportSlot: string;
  scale: number;
  offsetX: number;
  offsetY: number;
  defaultFacing: 1 | -1;
  pixelated: boolean;
  fallbackSleepToStatic: boolean;
  inputMap: RiveInputMap;
};

export function useRiveWorkbench() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const riveRef = useRef<Rive | null>(null);
  const nativePlayerRef = useRef<NativeRigPlayer | null>(null);
  const handlesMapRef = useRef<Map<string, UnifiedRiveInputHandle>>(new Map());
  const petTimerRef = useRef<number | null>(null);

  const defaultManifestSrc =
    STUDY_RIVE_CAT_MANIFEST.defaultCat?.src ??
    Object.values(STUDY_RIVE_CAT_MANIFEST.byTemplate)[0]?.src ??
    Object.values(STUDY_RIVE_CAT_MANIFEST.byStyle)[0]?.src ??
    "/nook/rig/study-cat-rig.json";

  const [webgl2Ok] = useState<boolean>(() =>
    typeof document === "undefined" ? true : isWebGL2Supported(),
  );
  const [source, setSource] = useState<LoadedSource>(() =>
    defaultManifestSrc ? { kind: "url", url: defaultManifestSrc } : { kind: "none" },
  );
  const [urlDraft, setUrlDraft] = useState<string>(defaultManifestSrc);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [inspected, setInspected] = useState<InspectedRiveFile | null>(null);
  const [rawInputRevision, setRawInputRevision] = useState(0);
  const [requestedSelection, setRequestedSelection] = useState({ artboard: "", stateMachine: "" });
  const [activeAnimation, setActiveAnimation] = useState("");

  const [sim, setSim] = useState<WorkbenchSimState>({
    pose: "walk",
    eye: "open",
    dir: 1,
    speed: 0.7,
    lookX: 0,
    lookY: 0,
    isDark: false,
    stageZoom: 2,
    showGuides: true,
  });

  const [align, setAlign] = useState<WorkbenchAlignState>(() => ({
    previewTemplateCode: "journal_nuomi",
    exportSlot: "defaultCat",
    scale: STUDY_RIVE_CAT_MANIFEST.byTemplate.journal_nuomi?.scale ?? 0.72,
    offsetX: 0,
    offsetY: 0,
    defaultFacing: 1,
    pixelated: false,
    fallbackSleepToStatic: false,
    inputMap: {},
  }));

  const isNativeSource = source.kind === "url" && isNativeRigSrc(source.url);
  const previewCoat = useMemo(
    () => getCatTemplate(align.previewTemplateCode).coat,
    [align.previewTemplateCode],
  );
  const previewTplConfig = useMemo(
    () => STUDY_RIVE_CAT_MANIFEST.byTemplate[align.previewTemplateCode] ?? null,
    [align.previewTemplateCode],
  );
  const resolvedBindings = useMemo(
    () => resolveRiveInputBindings(inspected?.availableInputs ?? [], align.inputMap),
    [inspected, align.inputMap],
  );

  const selection = useMemo(
    () => ({
      artboard: requestedSelection.artboard || inspected?.activeArtboard || "",
      stateMachine: requestedSelection.stateMachine || inspected?.activeStateMachine || "",
      animation: activeAnimation,
    }),
    [requestedSelection.artboard, requestedSelection.stateMachine, inspected, activeAnimation],
  );

  const latestMountConfigRef = useRef({ align, sim, previewCoat });
  useEffect(() => {
    latestMountConfigRef.current = { align, sim, previewCoat };
  }, [align, sim, previewCoat]);

  const handleChangeArtboard = useCallback((artboard: string) => {
    setRequestedSelection({ artboard, stateMachine: "" });
    setActiveAnimation("");
  }, []);

  const handleChangeStateMachine = useCallback((stateMachine: string) => {
    setRequestedSelection((prev) => ({ ...prev, stateMachine }));
    setActiveAnimation("");
  }, []);

  const previewCommand = useMemo(
    () =>
      mapCatRigFrameToRive(
        {
          pose: sim.pose,
          eyeState: sim.eye,
          speedNorm: sim.pose === "walk" ? sim.speed : 0,
          walkBlend: sim.pose === "walk" ? sim.speed : 0,
          lookX: sim.lookX,
          lookY: sim.lookY,
        },
        resolvedBindings,
        {
          isDark: sim.isDark,
          fallbackSleepToStatic: align.fallbackSleepToStatic,
        },
      ),
    [sim, resolvedBindings, align.fallbackSleepToStatic],
  );

  const pushSimulatorFrame = useCallback(
    (firePet = false) => {
      if ((!riveRef.current && !nativePlayerRef.current) || !inspected) return;

      const cmd = mapCatRigFrameToRive(
        {
          pose: sim.pose,
          eyeState: firePet ? "happy" : sim.eye,
          speedNorm: sim.pose === "walk" ? sim.speed : 0,
          walkBlend: sim.pose === "walk" ? sim.speed : 0,
          lookX: sim.lookX,
          lookY: sim.lookY,
        },
        resolvedBindings,
        {
          isDark: sim.isDark,
          shouldFirePetTrigger: firePet,
          fallbackSleepToStatic: align.fallbackSleepToStatic,
        },
      );

      const map = handlesMapRef.current;
      for (const [name, val] of Object.entries(cmd.booleans)) {
        map.get(name)?.setBoolean?.(val);
      }
      for (const [name, val] of Object.entries(cmd.numbers)) {
        map.get(name)?.setNumber?.(val);
      }
      if (cmd.firePetTrigger && resolvedBindings.petTrigger) {
        map.get(resolvedBindings.petTrigger)?.fire?.();
      }
      queueMicrotask(() => setRawInputRevision((n) => n + 1));
    },
    [inspected, sim, resolvedBindings, align.fallbackSleepToStatic],
  );

  useEffect(() => {
    pushSimulatorFrame(false);
  }, [pushSimulatorFrame]);

  const handleSelectPreviewTemplate = useCallback(
    (nextCode: string) => {
      const nextCfg = STUDY_RIVE_CAT_MANIFEST.byTemplate[nextCode];
      setAlign((prev) => {
        if (!nextCfg || source.kind !== "url" || !isNativeRigSrc(source.url)) {
          return { ...prev, previewTemplateCode: nextCode };
        }
        return {
          ...prev,
          previewTemplateCode: nextCode,
          pixelated: Boolean(nextCfg.pixelated || nextCfg.renderStyle === "pixel"),
          scale: nextCfg.scale ?? 1,
          offsetX: nextCfg.offsetX ?? 0,
          offsetY: nextCfg.offsetY ?? 0,
        };
      });
      if (nextCfg && source.kind === "url" && isNativeRigSrc(source.url) && nextCfg.src !== source.url) {
        setUrlDraft(nextCfg.src);
        setSource({ kind: "url", url: nextCfg.src });
      }
    },
    [source],
  );

  useEffect(() => {
    const riveInst = riveRef.current;
    if (riveInst) {
      void import("@/lib/nook/rive-runtime").then(({ applyCoatToRiveViewModel }) => {
        if (riveRef.current === riveInst) {
          applyCoatToRiveViewModel(riveInst, previewCoat);
        }
      });
    }
    const nativePlayer = nativePlayerRef.current;
    if (nativePlayer && source.kind === "url" && isNativeRigSrc(source.url)) {
      const tplCfg = STUDY_RIVE_CAT_MANIFEST.byTemplate[align.previewTemplateCode];
      if (tplCfg && tplCfg.src !== source.url) return;
      const nextAtlasUrl = tplCfg?.atlasUrl;
      const nextPixelated = Boolean(tplCfg?.pixelated || tplCfg?.renderStyle === "pixel");
      const nextStyle = tplCfg?.renderStyle ?? (nextPixelated ? "pixel" : "journal");
      const canvas = canvasRef.current;
      if (canvas) {
        syncWorkbenchCanvasSize(canvas, nextStyle, latestMountConfigRef.current.sim.stageZoom);
      }
      let stale = false;
      void loadNativeRigBundle(source.url, nextAtlasUrl).then((bundle) => {
        if (!stale && nativePlayerRef.current === nativePlayer) {
          nativePlayer.setAtlas(bundle, {
            renderStyle: nextStyle,
            pixelated: nextPixelated,
            outlineColor: tplCfg?.outlineColor,
          });
        }
      });
      return () => {
        stale = true;
      };
    }
    return undefined;
  }, [previewCoat, align.previewTemplateCode, source]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const player = nativePlayerRef.current;
    if (!canvas || !player || !isNativeSource) return;
    const isPix = Boolean(previewTplConfig?.renderStyle === "pixel" || align.pixelated);
    syncWorkbenchCanvasSize(canvas, isPix ? "pixel" : "journal", sim.stageZoom);
    player.renderNow();
  }, [sim.stageZoom, isNativeSource, previewTplConfig, align.pixelated]);

  useEffect(() => {
    const player = nativePlayerRef.current;
    if (!player || !isNativeSource) return;
    const fx = sim.dir * align.defaultFacing < 0 ? -1 : 1;
    player.setStageTransform(align.offsetX, align.offsetY, align.scale * fx, align.scale);
    player.renderNow();
  }, [isNativeSource, align.offsetX, align.offsetY, align.scale, align.defaultFacing, sim.dir, inspected]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || source.kind === "none") return;

    let cancelled = false;
    let riveInstance: Rive | null = null;
    let nativePlayer: NativeRigPlayer | null = null;
    const { align: curAlign, sim: curSim, previewCoat: curCoat } = latestMountConfigRef.current;

    if (source.kind === "url" && isNativeRigSrc(source.url)) {
      const tplCfg = STUDY_RIVE_CAT_MANIFEST.byTemplate[curAlign.previewTemplateCode];
      const initAtlasUrl = tplCfg?.src === source.url ? tplCfg.atlasUrl : undefined;
      const initPixelated = Boolean(tplCfg?.pixelated || tplCfg?.renderStyle === "pixel");
      const initStyle = tplCfg?.renderStyle ?? (initPixelated ? "pixel" : "journal");
      syncWorkbenchCanvasSize(canvas, initStyle, curSim.stageZoom);

      const mountNative = (bundle: NonNullable<ReturnType<typeof getCachedNativeRigBundle>>) => {
        if (cancelled) return;
        const player = new NativeRigPlayer(canvas, bundle, {
          renderStyle: initStyle,
          pixelated: initPixelated,
          outlineColor: tplCfg?.outlineColor,
        });
        const live = latestMountConfigRef.current;
        const fx = live.sim.dir * live.align.defaultFacing < 0 ? -1 : 1;
        player.setStageTransform(live.align.offsetX, live.align.offsetY, live.align.scale * fx, live.align.scale);
        nativePlayer = player;
        const info = player.inspect();
        const map = new Map<string, UnifiedRiveInputHandle>();
        for (const h of info.handles) map.set(h.name, h);
        handlesMapRef.current = map;
        nativePlayerRef.current = player;
        player.renderNow();
        player.play();
        setLoadError(null);
        setInspected(info);
        setRawInputRevision((n) => n + 1);
      };

      const cached = getCachedNativeRigBundle(source.url, initAtlasUrl);
      if (cached) {
        mountNative(cached);
      } else {
        void loadNativeRigBundle(source.url, initAtlasUrl)
          .then(mountNative)
          .catch((err) => {
            if (cancelled) return;
            setLoadError(err instanceof Error ? err.message : "加载原生骨骼包 (.json) 失败");
            setInspected(null);
          });
      }
    } else if (webgl2Ok) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(168 * dpr);
      canvas.height = Math.round(164 * dpr);

      void Promise.all([import("@rive-app/webgl2"), import("@/lib/nook/rive-runtime")])
        .then(([riveMod, runtimeMod]) => {
          if (cancelled) return;
          runtimeMod.ensureRiveWasmConfigured();

          const baseParams = {
            canvas,
            artboard: requestedSelection.artboard || undefined,
            stateMachines: requestedSelection.stateMachine || undefined,
            autoplay: true,
            autoBind: true,
            useOffscreenRenderer: true,
            layout: new riveMod.Layout({
              fit: riveMod.Fit.Contain,
              alignment: riveMod.Alignment.BottomCenter,
            }),
            onLoad: () => {
              if (cancelled || !riveInstance) return;
              if (!requestedSelection.stateMachine && riveInstance.stateMachineNames.length > 0) {
                riveInstance.play(riveInstance.stateMachineNames[0]);
              } else if (riveInstance.stateMachineNames.length === 0 && riveInstance.animationNames.length > 0) {
                riveInstance.play(riveInstance.animationNames[0]);
              }
              riveInstance.resizeDrawingSurfaceToCanvas();
              runtimeMod.applyCoatToRiveViewModel(riveInstance, latestMountConfigRef.current.previewCoat ?? curCoat);

              const info = runtimeMod.inspectRiveInstance(
                riveInstance,
                requestedSelection.stateMachine || null,
              );
              const map = new Map<string, UnifiedRiveInputHandle>();
              for (const h of info.handles) map.set(h.name, h);
              handlesMapRef.current = map;
              riveRef.current = riveInstance;
              setLoadError(null);
              setInspected(info);
              setRawInputRevision((n) => n + 1);
            },
            onLoadError: () => {
              if (cancelled) return;
              setLoadError("加载 .riv 失败：请确认文件是有效的 Rive 二进制包，或路径可访问。");
              setInspected(null);
            },
          };

          riveInstance =
            source.kind === "file"
              ? new riveMod.Rive({ ...baseParams, buffer: source.buffer.slice(0) })
              : new riveMod.Rive({ ...baseParams, src: source.url });
        })
        .catch((err) => {
          if (cancelled) return;
          setLoadError(err instanceof Error ? err.message : "初始化 Rive 运行时失败");
        });
    }

    return () => {
      cancelled = true;
      riveRef.current = null;
      nativePlayerRef.current = null;
      handlesMapRef.current = new Map();
      try {
        nativePlayer?.cleanup();
        riveInstance?.cleanup();
      } catch {
        // Ignore cleanup errors on already-disposed contexts
      }
    };
  }, [source, requestedSelection.artboard, requestedSelection.stateMachine, webgl2Ok]);

  const handleLoadLocalFile = useCallback((file: File | null | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".riv")) {
      setLoadError("请选择扩展名为 .riv 的 Rive 动画文件。");
      return;
    }
    void file.arrayBuffer().then((buffer) => {
      setLoadError(null);
      setInspected(null);
      setRequestedSelection({ artboard: "", stateMachine: "" });
      setActiveAnimation("");
      setAlign((prev) => ({ ...prev, inputMap: {} }));
      setUrlDraft(`/nook/rive/${file.name}`);
      setSource({ kind: "file", name: file.name, buffer });
    });
  }, []);

  const handleLoadFromUrl = useCallback(() => {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    setLoadError(null);
    setInspected(null);
    setRequestedSelection({ artboard: "", stateMachine: "" });
    setActiveAnimation("");
    setSource({ kind: "url", url: trimmed });
  }, [urlDraft]);

  const ensureStateMachineRunning = useCallback(() => {
    if (!activeAnimation) return;
    setActiveAnimation("");
    if (nativePlayerRef.current) {
      nativePlayerRef.current.playLinearAnimation(null);
      return;
    }
    if (riveRef.current) {
      const sm = selection.stateMachine || inspected?.stateMachines[0];
      if (sm) {
        riveRef.current.stop();
        riveRef.current.play(sm);
      }
    }
  }, [activeAnimation, selection.stateMachine, inspected]);

  const handlePlayLinearAnimation = useCallback(
    (animName: string) => {
      setActiveAnimation(animName);
      if (nativePlayerRef.current) {
        nativePlayerRef.current.playLinearAnimation(animName || null);
        return;
      }
      if (!riveRef.current) return;
      if (animName) {
        riveRef.current.stop();
        riveRef.current.play(animName);
      } else {
        const sm = selection.stateMachine || inspected?.stateMachines[0];
        if (sm) {
          riveRef.current.stop();
          riveRef.current.play(sm);
        }
      }
    },
    [selection.stateMachine, inspected],
  );

  const handleSelectPose = useCallback(
    (pose: CatPose) => {
      ensureStateMachineRunning();
      setSim((prev) => ({ ...prev, pose }));
    },
    [ensureStateMachineRunning],
  );

  const handleTriggerPet = useCallback(() => {
    ensureStateMachineRunning();
    if (petTimerRef.current !== null) {
      window.clearTimeout(petTimerRef.current);
      petTimerRef.current = null;
    }
    setSim((prev) => ({ ...prev, eye: "happy" }));
    pushSimulatorFrame(true);
    petTimerRef.current = window.setTimeout(() => {
      petTimerRef.current = null;
      setSim((prev) => ({ ...prev, eye: "open" }));
    }, 980);
  }, [ensureStateMachineRunning, pushSimulatorFrame]);

  useEffect(() => {
    return () => {
      if (petTimerRef.current !== null) {
        window.clearTimeout(petTimerRef.current);
      }
    };
  }, []);

  const configSnippet = useMemo(() => {
    const cleanMap: RiveInputMap = {};
    for (const [k, v] of Object.entries(align.inputMap)) {
      if (v) cleanMap[k as keyof RiveInputMap] = v;
    }
    const targetSrc =
      source.kind === "url"
        ? source.url
        : source.kind === "file"
          ? `/nook/rive/${source.name}`
          : urlDraft || "/nook/rig/study-cat-rig.json";

    const cfg: RiveCatConfig = {
      src: targetSrc,
      artboard: selection.artboard || undefined,
      stateMachine: selection.stateMachine || undefined,
      scale: align.scale,
      offsetX: align.offsetX,
      offsetY: align.offsetY,
      defaultFacing: align.defaultFacing,
      pixelated: align.pixelated || undefined,
      fallbackSleepToStatic: align.fallbackSleepToStatic,
      inputMap: Object.keys(cleanMap).length > 0 ? cleanMap : undefined,
    };
    return serializeRiveConfigSnippet(align.exportSlot, cfg);
  }, [source, urlDraft, selection.artboard, selection.stateMachine, align]);

  return {
    fileInputRef,
    canvasRef,
    webgl2Ok,
    source,
    isNativeSource,
    urlDraft,
    setUrlDraft,
    loadError,
    inspected,
    rawInputRevision,
    bumpRawInputRevision: () => setRawInputRevision((n) => n + 1),
    selection,
    handleChangeArtboard,
    handleChangeStateMachine,
    sim,
    setSim,
    align,
    setAlign,
    resolvedBindings,
    previewCommand,
    configSnippet,
    handleSelectPreviewTemplate,
    handleLoadLocalFile,
    handleLoadFromUrl,
    handlePlayLinearAnimation,
    handleSelectPose,
    handleTriggerPet,
  };
}
