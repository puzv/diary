"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Rive } from "@rive-app/webgl2";

import { CAT_CARD_POOL, getCatTemplate } from "@/lib/nook-catalog";
import {
  NativeRigPlayer,
  getCachedNativeRigBundle,
  loadNativeRigBundle,
} from "@/lib/nook/native-rig-engine";
import {
  type RiveCatConfig,
  type RiveInputMap,
  STUDY_RIVE_CAT_MANIFEST,
  isNativeRigSrc,
  mapCatRigFrameToRive,
  resolveRiveInputBindings,
  serializeRiveConfigSnippet,
} from "@/lib/nook/rive-manifest";
import {
  type InspectedRiveFile,
  type UnifiedRiveInputHandle,
  isWebGL2Supported,
} from "@/lib/nook/rive-runtime";
import type { CatEyeState, CatPose } from "./cat-rig-types";
import styles from "./rive-cat-workbench.module.css";

const POSES: { id: CatPose; label: string }[] = [
  { id: "sit", label: "坐下 sit" },
  { id: "walk", label: "漫步 walk" },
  { id: "sleep", label: "睡觉 sleep" },
  { id: "eat", label: "吃饭 eat" },
  { id: "play", label: "逗猫 play" },
  { id: "groom", label: "舔毛 groom" },
  { id: "stretch", label: "伸懒腰 stretch" },
];

type LoadedSource =
  | { kind: "none" }
  | { kind: "file"; name: string; buffer: ArrayBuffer }
  | { kind: "url"; url: string };

const ALIAS_FIELDS: {
  key: keyof RiveInputMap;
  label: string;
  kind: "boolean" | "number" | "trigger";
}[] = [
  { key: "poseNumber", label: "姿态枚举 (Number)", kind: "number" },
  { key: "isWalking", label: "走路 (Boolean)", kind: "boolean" },
  { key: "isSleeping", label: "睡觉 (Boolean)", kind: "boolean" },
  { key: "isHappy", label: "开心 (Boolean)", kind: "boolean" },
  { key: "speed", label: "步速 (Number)", kind: "number" },
  { key: "petTrigger", label: "摸头 (Trigger)", kind: "trigger" },
  { key: "lookX", label: "视线 X (Number)", kind: "number" },
  { key: "lookY", label: "视线 Y (Number)", kind: "number" },
];

export function RiveCatWorkbench() {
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

  const [webgl2Ok] = useState<boolean>(() => (typeof document === "undefined" ? true : isWebGL2Supported()));
  const [source, setSource] = useState<LoadedSource>(() =>
    defaultManifestSrc ? { kind: "url", url: defaultManifestSrc } : { kind: "none" },
  );
  const [urlDraft, setUrlDraft] = useState<string>(defaultManifestSrc);
  const [dragging, setDragging] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [inspected, setInspected] = useState<InspectedRiveFile | null>(null);
  const [rawInputRevision, setRawInputRevision] = useState(0);

  const isNativeSource = source.kind === "url" && isNativeRigSrc(source.url);

  // Selection overrides inside the `.riv` file
  const [selectedArtboard, setSelectedArtboard] = useState<string>("");
  const [selectedStateMachine, setSelectedStateMachine] = useState<string>("");
  const [selectedAnimation, setSelectedAnimation] = useState<string>("");

  // Study Nook simulator state
  const [simPose, setSimPose] = useState<CatPose>("walk");
  const [simEye, setSimEye] = useState<CatEyeState>("open");
  const [simDir, setSimDir] = useState<1 | -1>(1);
  const [simSpeed, setSimSpeed] = useState<number>(0.7);
  const [simLookX, setSimLookX] = useState<number>(0);
  const [simLookY, setSimLookY] = useState<number>(0);
  const [isDark, setIsDark] = useState(false);
  const [stageZoom, setStageZoom] = useState<1 | 2 | 3>(2);
  const [showGuides, setShowGuides] = useState(true);

  // Alignment & manifest export config (default to manifest scale so /rig-lab matches /hachimi 1:1)
  const [previewTemplateCode, setPreviewTemplateCode] = useState<string>("journal_nuomi");
  const [exportSlot, setExportSlot] = useState<string>("defaultCat");
  const [scale, setScale] = useState<number>(
    () => STUDY_RIVE_CAT_MANIFEST.byTemplate.journal_nuomi?.scale ?? 0.72,
  );
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [defaultFacing, setDefaultFacing] = useState<1 | -1>(1);
  const [pixelated, setPixelated] = useState<boolean>(false);
  const [fallbackSleepToStatic, setFallbackSleepToStatic] = useState<boolean>(false);
  const [inputMap, setInputMap] = useState<RiveInputMap>({});
  const [copied, setCopied] = useState(false);

  const previewCoat = useMemo(() => getCatTemplate(previewTemplateCode).coat, [previewTemplateCode]);

  const resolvedBindings = useMemo(
    () => resolveRiveInputBindings(inspected?.availableInputs ?? [], inputMap),
    [inspected, inputMap],
  );

  const previewCommand = useMemo(
    () =>
      mapCatRigFrameToRive(
        {
          pose: simPose,
          eyeState: simEye,
          speedNorm: simPose === "walk" ? simSpeed : 0,
          walkBlend: simPose === "walk" ? simSpeed : 0,
          lookX: simLookX,
          lookY: simLookY,
        },
        resolvedBindings,
        {
          isDark,
          fallbackSleepToStatic,
        },
      ),
    [simPose, simEye, simSpeed, simLookX, simLookY, resolvedBindings, isDark, fallbackSleepToStatic],
  );

  // Push simulator state into live engine (Native WebGL2 Rig or Rive) whenever controls change
  const pushSimulatorFrame = useCallback(
    (firePet = false) => {
      if ((!riveRef.current && !nativePlayerRef.current) || !inspected) return;

      const cmd = mapCatRigFrameToRive(
        {
          pose: simPose,
          eyeState: firePet ? "happy" : simEye,
          speedNorm: simPose === "walk" ? simSpeed : 0,
          walkBlend: simPose === "walk" ? simSpeed : 0,
          lookX: simLookX,
          lookY: simLookY,
        },
        resolvedBindings,
        {
          isDark,
          shouldFirePetTrigger: firePet,
          fallbackSleepToStatic,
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
    [inspected, simPose, simEye, simSpeed, simLookX, simLookY, resolvedBindings, isDark, fallbackSleepToStatic],
  );

  useEffect(() => {
    pushSimulatorFrame(false);
  }, [pushSimulatorFrame]);

  const previewTplConfig = useMemo(
    () => STUDY_RIVE_CAT_MANIFEST.byTemplate[previewTemplateCode] ?? null,
    [previewTemplateCode],
  );

  // Keep native rig URL, scale, and pixel mode in sync when switching preview templates
  const handleSelectPreviewTemplate = useCallback(
    (nextCode: string) => {
      setPreviewTemplateCode(nextCode);
      const nextCfg = STUDY_RIVE_CAT_MANIFEST.byTemplate[nextCode];
      if (!nextCfg || source.kind !== "url" || !isNativeRigSrc(source.url)) return;
      setPixelated(Boolean(nextCfg.pixelated || nextCfg.renderStyle === "pixel"));
      setScale(nextCfg.scale ?? 1);
      setOffsetX(nextCfg.offsetX ?? 0);
      setOffsetY(nextCfg.offsetY ?? 0);
      if (nextCfg.src !== source.url) {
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
      const tplCfg = STUDY_RIVE_CAT_MANIFEST.byTemplate[previewTemplateCode];
      if (tplCfg && tplCfg.src !== source.url) return;
      const nextAtlasUrl = tplCfg?.atlasUrl;
      const nextPixelated = Boolean(tplCfg?.pixelated || tplCfg?.renderStyle === "pixel");
      const nextStyle = tplCfg?.renderStyle ?? (nextPixelated ? "pixel" : "journal");
      const nextOutline = tplCfg?.outlineColor;
      const canvas = canvasRef.current;
      if (canvas) {
        if (nextStyle === "pixel") {
          canvas.width = 672;
          canvas.height = 656;
        } else {
          const renderScale = Math.min(Math.max(window.devicePixelRatio || 1, 1.5) * stageZoom, 3.5);
          canvas.width = Math.round(168 * renderScale);
          canvas.height = Math.round(164 * renderScale);
        }
      }
      let stale = false;
      void loadNativeRigBundle(source.url, nextAtlasUrl).then((bundle) => {
        if (!stale && nativePlayerRef.current === nativePlayer) {
          nativePlayer.setAtlas(bundle, {
            renderStyle: nextStyle,
            pixelated: nextPixelated,
            outlineColor: nextOutline,
          });
        }
      });
      return () => {
        stale = true;
      };
    }
    return undefined;
  }, [previewCoat, previewTemplateCode, source, stageZoom]);

  // Dynamically resize native rig canvas backing store when zoom changes (without resetting SM state!)
  useEffect(() => {
    const canvas = canvasRef.current;
    const player = nativePlayerRef.current;
    if (!canvas || !player || !isNativeSource) return;
    const isPix = Boolean(previewTplConfig?.renderStyle === "pixel" || pixelated);
    if (isPix) {
      canvas.width = 672;
      canvas.height = 656;
    } else {
      const renderScale = Math.min(Math.max(window.devicePixelRatio || 1, 1.5) * stageZoom, 3.5);
      canvas.width = Math.round(168 * renderScale);
      canvas.height = Math.round(164 * renderScale);
    }
    player.renderNow();
  }, [stageZoom, isNativeSource, previewTplConfig, pixelated]);

  // Sync workbench alignment/facing transform directly into NativeRigPlayer (zero CSS scale blur!)
  useEffect(() => {
    const player = nativePlayerRef.current;
    if (!player || !isNativeSource) return;
    const fx = simDir * defaultFacing < 0 ? -1 : 1;
    player.setStageTransform(offsetX, offsetY, scale * fx, scale);
    player.renderNow();
  }, [isNativeSource, offsetX, offsetY, scale, simDir, defaultFacing, inspected]);

  // Mount / reload Native WebGL2 Rig (`.json`) or `@rive-app/webgl2` (`.riv`) whenever source/artboard/SM changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || source.kind === "none") {
      return;
    }

    let cancelled = false;
    let riveInstance: Rive | null = null;
    let nativePlayer: NativeRigPlayer | null = null;

    if (source.kind === "url" && isNativeRigSrc(source.url)) {
      const tplCfg = STUDY_RIVE_CAT_MANIFEST.byTemplate[previewTemplateCode];
      const initAtlasUrl = tplCfg?.src === source.url ? tplCfg.atlasUrl : undefined;
      const initPixelated = Boolean(tplCfg?.pixelated || tplCfg?.renderStyle === "pixel");
      const initStyle = tplCfg?.renderStyle ?? (initPixelated ? "pixel" : "journal");
      if (initStyle === "pixel") {
        canvas.width = 672;
        canvas.height = 656;
      } else {
        const renderScale = Math.min(Math.max(window.devicePixelRatio || 1, 1.5) * stageZoom, 3.5);
        canvas.width = Math.round(168 * renderScale);
        canvas.height = Math.round(164 * renderScale);
      }

      const mountNative = (bundle: NonNullable<ReturnType<typeof getCachedNativeRigBundle>>) => {
        if (cancelled) return;
        const player = new NativeRigPlayer(canvas, bundle, {
          renderStyle: initStyle,
          pixelated: initPixelated,
          outlineColor: tplCfg?.outlineColor,
        });
        const fx = simDir * defaultFacing < 0 ? -1 : 1;
        player.setStageTransform(offsetX, offsetY, scale * fx, scale);
        nativePlayer = player;
        const info = player.inspect();
        const map = new Map<string, UnifiedRiveInputHandle>();
        for (const h of info.handles) {
          map.set(h.name, h);
        }
        handlesMapRef.current = map;
        nativePlayerRef.current = player;
        player.renderNow();
        player.play();
        setLoadError(null);
        setInspected(info);
        setSelectedArtboard(info.activeArtboard);
        setSelectedStateMachine(info.activeStateMachine ?? "");
        setSelectedAnimation("");
        setRawInputRevision((n) => n + 1);
      };

      const cached = getCachedNativeRigBundle(source.url, initAtlasUrl);
      if (cached) {
        mountNative(cached);
      } else {
        void loadNativeRigBundle(source.url, initAtlasUrl)
          .then((bundle) => {
            mountNative(bundle);
          })
          .catch((err) => {
            if (cancelled) return;
            const msg = err instanceof Error ? err.message : "加载原生骨骼包 (.json) 失败";
            setLoadError(msg);
            setInspected(null);
          });
      }
    } else {
      if (!webgl2Ok) {
        return;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(168 * dpr);
      canvas.height = Math.round(164 * dpr);

      void Promise.all([import("@rive-app/webgl2"), import("@/lib/nook/rive-runtime")])
        .then(([riveMod, runtimeMod]) => {
          if (cancelled) return;
          runtimeMod.ensureRiveWasmConfigured();

          const baseParams = {
            canvas,
            artboard: selectedArtboard || undefined,
            stateMachines: selectedStateMachine || undefined,
            autoplay: true,
            autoBind: true,
            useOffscreenRenderer: true,
            layout: new riveMod.Layout({
              fit: riveMod.Fit.Contain,
              alignment: riveMod.Alignment.BottomCenter,
            }),
            onLoad: () => {
              if (cancelled || !riveInstance) return;
              if (!selectedStateMachine && riveInstance.stateMachineNames.length > 0) {
                riveInstance.play(riveInstance.stateMachineNames[0]);
              } else if (riveInstance.stateMachineNames.length === 0 && riveInstance.animationNames.length > 0) {
                riveInstance.play(riveInstance.animationNames[0]);
              }
              riveInstance.resizeDrawingSurfaceToCanvas();
              runtimeMod.applyCoatToRiveViewModel(riveInstance, previewCoat);

              const info = runtimeMod.inspectRiveInstance(riveInstance, selectedStateMachine || null);
              const map = new Map<string, UnifiedRiveInputHandle>();
              for (const h of info.handles) {
                map.set(h.name, h);
              }
              handlesMapRef.current = map;
              riveRef.current = riveInstance;
              setLoadError(null);
              setInspected(info);
              setSelectedArtboard(info.activeArtboard);
              setSelectedStateMachine(info.activeStateMachine ?? "");
              setSelectedAnimation("");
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
          const msg = err instanceof Error ? err.message : "初始化 Rive 运行时失败";
          setLoadError(msg);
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
    // `previewCoat` and `stageZoom` are synced separately to avoid reloading the rig on swatch/zoom changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, selectedArtboard, selectedStateMachine, webgl2Ok]);

  const handleLoadLocalFile = useCallback((file: File | null | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".riv")) {
      setLoadError("请选择扩展名为 .riv 的 Rive 动画文件。");
      return;
    }
    void file.arrayBuffer().then((buffer) => {
      setLoadError(null);
      setInspected(null);
      setSelectedArtboard("");
      setSelectedStateMachine("");
      setInputMap({});
      setUrlDraft(`/nook/rive/${file.name}`);
      setSource({ kind: "file", name: file.name, buffer });
    });
  }, []);

  const ensureStateMachineRunning = useCallback(() => {
    if (!selectedAnimation) return;
    setSelectedAnimation("");
    if (nativePlayerRef.current) {
      nativePlayerRef.current.playLinearAnimation(null);
      return;
    }
    if (riveRef.current) {
      const sm = selectedStateMachine || inspected?.stateMachines[0];
      if (sm) {
        riveRef.current.stop();
        riveRef.current.play(sm);
      }
    }
  }, [selectedAnimation, selectedStateMachine, inspected]);

  const handlePlayLinearAnimation = (animName: string) => {
    setSelectedAnimation(animName);
    if (nativePlayerRef.current) {
      nativePlayerRef.current.playLinearAnimation(animName || null);
      return;
    }
    if (!riveRef.current) return;
    if (animName) {
      riveRef.current.stop();
      riveRef.current.play(animName);
    } else {
      const sm = selectedStateMachine || inspected?.stateMachines[0];
      if (sm) {
        riveRef.current.stop();
        riveRef.current.play(sm);
      }
    }
  };

  const handleSelectPose = (pose: CatPose) => {
    ensureStateMachineRunning();
    setSimPose(pose);
  };

  const handleTriggerPet = () => {
    ensureStateMachineRunning();
    if (petTimerRef.current !== null) {
      window.clearTimeout(petTimerRef.current);
      petTimerRef.current = null;
    }
    setSimEye("happy");
    pushSimulatorFrame(true);
    petTimerRef.current = window.setTimeout(() => {
      petTimerRef.current = null;
      setSimEye("open");
    }, 980);
  };

  useEffect(() => {
    return () => {
      if (petTimerRef.current !== null) {
        window.clearTimeout(petTimerRef.current);
      }
    };
  }, []);

  const exportConfig: RiveCatConfig = useMemo(() => {
    const cleanMap: RiveInputMap = {};
    for (const [k, v] of Object.entries(inputMap)) {
      if (v) {
        cleanMap[k as keyof RiveInputMap] = v;
      }
    }
    const targetSrc =
      source.kind === "url"
        ? source.url
        : source.kind === "file"
          ? `/nook/rive/${source.name}`
          : urlDraft || "/nook/rive/study-cat.riv";

    return {
      src: targetSrc,
      artboard: selectedArtboard || undefined,
      stateMachine: selectedStateMachine || undefined,
      scale,
      offsetX,
      offsetY,
      defaultFacing,
      pixelated: pixelated || undefined,
      fallbackSleepToStatic,
      inputMap: Object.keys(cleanMap).length > 0 ? cleanMap : undefined,
    };
  }, [
    source,
    urlDraft,
    selectedArtboard,
    selectedStateMachine,
    scale,
    offsetX,
    offsetY,
    defaultFacing,
    pixelated,
    fallbackSleepToStatic,
    inputMap,
  ]);

  const configSnippet = useMemo(
    () => serializeRiveConfigSnippet(exportSlot, exportConfig),
    [exportSlot, exportConfig],
  );

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(configSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback ignored if clipboard permissions are blocked
    }
  };

  const flipX = simDir * defaultFacing < 0 ? -1 : 1;
  const stageTransform = isNativeSource
    ? "none"
    : `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${(scale * flipX).toFixed(3)}, ${scale.toFixed(3)})`;
  const sourceLabel =
    source.kind === "file"
      ? `本地文件: ${source.name}`
      : source.kind === "url"
        ? `路径: ${source.url}`
        : "尚未载入 .riv";

  // Keep raw input display reactive to handle mutations
  void rawInputRevision;

  return (
    <div className={styles.labPage}>
      <header className={styles.labHeader}>
        <div className={styles.labTitleWrap}>
          <h1 className={styles.labTitle}>今日哈基米 · 猫咪骨骼调试台</h1>
          <span className={styles.labBadge}>
            {isNativeSource ? "Native WebGL2 骨骼引擎 · 零启动闪屏" : "@rive-app/webgl2 · 自托管 WASM"}
          </span>
          <span className={`${styles.statusPill} ${!webgl2Ok ? styles.statusPillWarn : ""}`}>
            {!webgl2Ok ? "未检测到 WebGL2（书房将自动降级静图）" : sourceLabel}
          </span>
        </div>
        <div className={styles.labHeaderLinks}>
          <Link href="/hachimi" className={styles.backLink}>
            ← 返回书房
          </Link>
        </div>
      </header>

      <div className={styles.labGrid}>
        {/* Left column: Stage & Study Nook signal simulator */}
        <section className={styles.stageColumn}>
          <div className={styles.toolbarCard}>
            <div className={styles.toolbarGroup}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".riv"
                className={styles.hiddenInput}
                onChange={(e) => handleLoadLocalFile(e.target.files?.[0])}
              />
              <button
                type="button"
                className={styles.primaryBtn}
                onClick={() => fileInputRef.current?.click()}
              >
                选择本地 .riv 文件
              </button>
              <input
                type="text"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="/nook/rive/study-cat.riv"
                className={`${styles.urlInput} ${styles.mono}`}
              />
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => {
                  const trimmed = urlDraft.trim();
                  if (!trimmed) return;
                  setLoadError(null);
                  setInspected(null);
                  setSelectedArtboard("");
                  setSelectedStateMachine("");
                  setSource({ kind: "url", url: trimmed });
                }}
              >
                从路径加载
              </button>
            </div>
            <div className={styles.toolbarGroup}>
              {([1, 2, 3] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  className={`${styles.secondaryBtn} ${stageZoom === z ? styles.secondaryBtnActive : ""}`}
                  onClick={() => setStageZoom(z)}
                >
                  {z}×
                </button>
              ))}
              <button
                type="button"
                className={`${styles.secondaryBtn} ${showGuides ? styles.secondaryBtnActive : ""}`}
                onClick={() => setShowGuides((v) => !v)}
              >
                地板锚线
              </button>
              <button
                type="button"
                className={`${styles.secondaryBtn} ${isDark ? styles.secondaryBtnActive : ""}`}
                onClick={() => setIsDark((v) => !v)}
              >
                {isDark ? "🌙 夜间" : "☀️ 日间"}
              </button>
            </div>
          </div>

          {loadError ? <p className={styles.errorBanner}>{loadError}</p> : null}

          <div
            className={`${styles.stageCard} ${dragging ? styles.stageCardDragging : ""} ${isDark ? styles.stageCardDark : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleLoadLocalFile(e.dataTransfer.files?.[0]);
            }}
          >
            <div className={styles.stageTopHud}>
              <span className={styles.labBadge}>书房基准盒 168×164 · 脚底锚点 (84, 128)</span>
              {inspected ? (
                <span className={styles.statusPill}>
                  已就绪 · {inspected.handles.length} 个可控输入
                  {inspected.viewModelName ? ` · VM: ${inspected.viewModelName}` : ""}
                </span>
              ) : null}
            </div>

            {source.kind === "none" ? (
              <div className={styles.emptyPrompt}>
                <h2 className={styles.emptyTitle}>将任意 .riv 猫咪动画拖到这里立即试看</h2>
                <p className={styles.emptyDesc}>
                  支持直接拖入从 Rive Marketplace 下载或在 Rive 编辑器导出的 .riv 文件，无需先放入仓库。
                  调试台会自动扫描画板、状态机、输入项与 ViewModel 换色属性，并生成可直接粘贴的配置片段。
                </p>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => fileInputRef.current?.click()}
                >
                  打开本地 .riv 文件
                </button>
              </div>
            ) : (
              <div className={styles.stageViewport}>
                <div
                  className={styles.standeeFrame}
                  style={{ transform: `scale(${stageZoom})` }}
                >
                  {showGuides ? (
                    <>
                      <div className={styles.standeeGuideBox} />
                      <div className={styles.standeeGuideFloor} />
                      <div className={styles.standeeGuideCenter} />
                      <div className={styles.standeeGuideOrigin} />
                    </>
                  ) : null}
                  <div className={styles.motionWrapper} style={{ transform: stageTransform }}>
                    <canvas
                      key={isNativeSource ? "native-canvas" : "rive-canvas"}
                      ref={canvasRef}
                      width={336}
                      height={328}
                      className={styles.riveCanvas}
                      style={{
                        imageRendering: pixelated ? "pixelated" : "auto",
                        filter: isDark ? "brightness(0.84) saturate(0.92)" : undefined,
                      }}
                      onClick={handleTriggerPet}
                      title="点击触发摸头互动"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Study Nook Simulation Controls */}
          <div className={styles.simCard}>
            <h2 className={styles.cardTitle}>
              <span>书房状态模拟（映射至弹性状态机契约）</span>
              <span className={styles.mono}>
                有效姿态: {previewCommand.effectivePose}
                {previewCommand.isHappyActive ? " + happy" : ""}
              </span>
            </h2>

            <div className={styles.poseRow}>
              {POSES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`${styles.secondaryBtn} ${simPose === p.id ? styles.secondaryBtnActive : ""}`}
                  onClick={() => handleSelectPose(p.id)}
                >
                  {p.label}
                </button>
              ))}
              <button type="button" className={styles.primaryBtn} onClick={handleTriggerPet}>
                🐾 摸头触发 (pet)
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setSimDir((d) => (d === 1 ? -1 : 1))}
              >
                {simDir === 1 ? "朝向: 向右 →" : "朝向: ← 向左"}
              </button>
            </div>

            <div className={styles.sliderGrid}>
              <label className={styles.fieldRow}>
                <span className={styles.fieldHeader}>
                  <span>步速 speed</span>
                  <span className={styles.mono}>{simSpeed.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={simSpeed}
                  onChange={(e) => setSimSpeed(Number(e.target.value))}
                />
              </label>

              <label className={styles.fieldRow}>
                <span className={styles.fieldHeader}>
                  <span>视线 lookX</span>
                  <span className={styles.mono}>{simLookX.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={simLookX}
                  onChange={(e) => setSimLookX(Number(e.target.value))}
                />
              </label>

              <label className={styles.fieldRow}>
                <span className={styles.fieldHeader}>
                  <span>视线 lookY</span>
                  <span className={styles.mono}>{simLookY.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={simLookY}
                  onChange={(e) => setSimLookY(Number(e.target.value))}
                />
              </label>
            </div>

            {previewCommand.useStaticSleepFallback ? (
              <p className={styles.infoBanner}>
                当前 .riv 未检测到独立睡眠通道，书房里进入 sleep 时会自动切换为原版蜷缩睡姿图（sleep.webp + 飘浮 zZ）。
              </p>
            ) : null}
          </div>
        </section>

        {/* Right column: Inspector, manual raw controls, alignment, export */}
        <aside className={styles.inspectorColumn}>
          {/* 1. Artboard & State Machine Picker */}
          <div className={styles.panelCard}>
            <h2 className={styles.cardTitle}>1. 画板与状态机结构</h2>

            <label className={styles.fieldRow}>
              <span>Artboard</span>
              <select
                className={styles.selectInput}
                value={selectedArtboard}
                disabled={!inspected || inspected.artboards.length === 0}
                onChange={(e) => {
                  setSelectedArtboard(e.target.value);
                  setSelectedStateMachine("");
                }}
              >
                {inspected?.artboards.length ? (
                  inspected.artboards.map((ab, idx) => (
                    <option key={`${ab.name}-${idx}`} value={ab.name}>
                      {ab.name}
                    </option>
                  ))
                ) : (
                  <option value="">（载入 .riv 后自动读取）</option>
                )}
              </select>
            </label>

            <label className={styles.fieldRow}>
              <span>State Machine</span>
              <select
                className={styles.selectInput}
                value={selectedStateMachine}
                disabled={!inspected || inspected.stateMachines.length === 0}
                onChange={(e) => setSelectedStateMachine(e.target.value)}
              >
                {inspected?.stateMachines.length ? (
                  inspected.stateMachines.map((sm, idx) => (
                    <option key={`${sm}-${idx}`} value={sm}>
                      {sm}
                    </option>
                  ))
                ) : (
                  <option value="">（当前画板无 State Machine）</option>
                )}
              </select>
            </label>

            {inspected && inspected.animations.length > 0 ? (
              <label className={styles.fieldRow}>
                <span>时间轴动画预览（Linear Timelines）</span>
                <select
                  className={styles.selectInput}
                  value={selectedAnimation}
                  onChange={(e) => handlePlayLinearAnimation(e.target.value)}
                >
                  <option value="">（状态机 StudyCatSM 控制中）</option>
                  {inspected.animations.map((anim, idx) => (
                    <option key={`${anim}-${idx}`} value={anim}>
                      {anim}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>

          {/* 2. Raw Inputs Inspector */}
          <div className={styles.panelCard}>
            <h2 className={styles.cardTitle}>
              <span>2. 实时状态机输入</span>
              <span className={styles.mono}>{inspected?.handles.length ?? 0}</span>
            </h2>
            {inspected && inspected.handles.length > 0 ? (
              <div className={styles.inputList}>
                {inspected.handles.map((h) => {
                  const val = h.getValue?.();
                  return (
                    <div key={`${h.source}:${h.name}`} className={styles.inputRow}>
                      <div className={styles.inputNameWrap}>
                        <span className={styles.inputTag}>{h.source === "viewModel" ? "VM" : "SM"}</span>
                        <span className={styles.mono}>{h.name}</span>
                      </div>
                      {h.kind === "boolean" ? (
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) => {
                            h.setBoolean?.(e.target.checked);
                            setRawInputRevision((n) => n + 1);
                          }}
                        />
                      ) : h.kind === "number" ? (
                        <input
                          type="number"
                          step={0.1}
                          value={typeof val === "number" ? Number(val.toFixed(2)) : 0}
                          style={{ width: 68 }}
                          className={styles.selectInput}
                          onChange={(e) => {
                            h.setNumber?.(Number(e.target.value));
                            setRawInputRevision((n) => n + 1);
                          }}
                        />
                      ) : (
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={() => {
                            h.fire?.();
                            setRawInputRevision((n) => n + 1);
                          }}
                        >
                          Fire
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className={styles.infoBanner}>
                载入含 State Machine 或 Data Binding ViewModel 的 .riv 后，这里会自动列出所有可实时拨动的输入项。
              </p>
            )}
          </div>

          {/* 3. Alignment, Coat Preview & Input Alias Overrides */}
          <div className={styles.panelCard}>
            <h2 className={styles.cardTitle}>3. 书房对齐、换皮与输入别名</h2>

            <label className={styles.fieldRow}>
              <span>切换预览猫咪（全 {CAT_CARD_POOL.length} 只原生图集 / ViewModel）</span>
              <select
                className={styles.selectInput}
                value={previewTemplateCode}
                onChange={(e) => handleSelectPreviewTemplate(e.target.value)}
              >
                {CAT_CARD_POOL.map((cat) => (
                  <option key={cat.templateCode} value={cat.templateCode}>
                    {cat.defaultName} ({cat.templateCode})
                  </option>
                ))}
              </select>
            </label>

            <div className={styles.sliderGrid}>
              <label className={styles.fieldRow}>
                <span className={styles.fieldHeader}>
                  <span>缩放 scale</span>
                  <span className={styles.mono}>{scale.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.05}
                  value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}
                />
              </label>

              <label className={styles.fieldRow}>
                <span className={styles.fieldHeader}>
                  <span>水平偏移 offsetX</span>
                  <span className={styles.mono}>{offsetX}px</span>
                </span>
                <input
                  type="range"
                  min={-60}
                  max={60}
                  step={1}
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                />
              </label>

              <label className={styles.fieldRow}>
                <span className={styles.fieldHeader}>
                  <span>垂直偏移 offsetY</span>
                  <span className={styles.mono}>{offsetY}px</span>
                </span>
                <input
                  type="range"
                  min={-60}
                  max={60}
                  step={1}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                />
              </label>
            </div>

            <div className={styles.toolbarGroup}>
              <label className={styles.checkRow}>
                <input
                  type="checkbox"
                  checked={defaultFacing === -1}
                  onChange={(e) => setDefaultFacing(e.target.checked ? -1 : 1)}
                />
                <span>原图默认朝左</span>
              </label>
              <label className={styles.checkRow}>
                <input
                  type="checkbox"
                  checked={pixelated}
                  onChange={(e) => setPixelated(e.target.checked)}
                />
                <span>像素锐化</span>
              </label>
              <label className={styles.checkRow}>
                <input
                  type="checkbox"
                  checked={fallbackSleepToStatic}
                  onChange={(e) => setFallbackSleepToStatic(e.target.checked)}
                />
                <span>无睡姿时降级静图</span>
              </label>
            </div>

            {inspected && inspected.availableInputs.length > 0 ? (
              <div className={styles.aliasGrid}>
                {ALIAS_FIELDS.map((field) => {
                  const candidates = inspected.availableInputs.filter((i) => i.kind === field.kind);
                  return (
                    <label key={field.key} className={styles.fieldRow}>
                      <span>{field.label}</span>
                      <select
                        className={styles.selectInput}
                        value={inputMap[field.key] ?? ""}
                        onChange={(e) =>
                          setInputMap((prev) => ({
                            ...prev,
                            [field.key]: e.target.value || undefined,
                          }))
                        }
                      >
                        <option value="">
                          自动 ({resolvedBindings[field.key] ?? "未匹配"})
                        </option>
                        {candidates.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* 4. One-click Manifest Config Export */}
          <div className={styles.panelCard}>
            <h2 className={styles.cardTitle}>
              <span>4. 导出配置到 rive-manifest.ts</span>
              <button type="button" className={styles.secondaryBtn} onClick={() => void handleCopySnippet()}>
                {copied ? "已复制 ✓" : "复制代码"}
              </button>
            </h2>

            <label className={styles.fieldRow}>
              <span>生效层级</span>
              <select
                className={styles.selectInput}
                value={exportSlot}
                onChange={(e) => setExportSlot(e.target.value)}
              >
                <option value="defaultCat">defaultCat（全部 {CAT_CARD_POOL.length} 只猫通用）</option>
                <option value="journal">byStyle.journal（水彩绘本猫）</option>
                <option value="pixel">byStyle.pixel（像素猫）</option>
                {CAT_CARD_POOL.map((c) => (
                  <option key={c.templateCode} value={c.templateCode}>
                    byTemplate.{c.templateCode}（{c.defaultName}）
                  </option>
                ))}
              </select>
            </label>

            <pre className={`${styles.codeBlock} ${styles.mono}`}>{configSnippet}</pre>
          </div>
        </aside>
      </div>
    </div>
  );
}
