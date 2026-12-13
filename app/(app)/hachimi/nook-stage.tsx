"use client";

import type React from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";

import type { CatRigHandle } from "@/components/companion/cat-rig-types";
import artStyles from "@/components/companion/nook-art.module.css";
import { NookCatGraphic } from "@/components/companion/nook-cat-art";
import { StudyRiveCat } from "@/components/companion/study-rive-cat";
import { isMotionEnabled } from "@/components/moments/spring";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import { resolveRiveCatConfig } from "@/lib/nook/rive-manifest";
import {
  FLOORINGS,
  NOOK_SURFACE_SPRITES,
  NookCatalog,
  type NookPlacedItem,
  type NookRoomState,
  type NookWallSide,
  type RoamingCatSpec,
  STUDY_3D,
  type StudyCamera3D,
  type Vec3,
  WALLPAPERS,
  buildCameraWorldCssTransform,
  buildStandeeWorld3dCardTransform,
  getCatTemplate,
  getItemWorldPosition3D,
  getStandeeProjectionMode,
  getStandeeWorldYawDeg,
  gridFloorToWorld,
  normalizeWallSide,
  project3D,
  wallToWorld,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import { NookIcon, cleanCopy } from "./nook-moments";
import { NookStageColophon } from "./nook-stage-inspector";
import {
  NookStageStandeeItem,
  type PartitionedStandee,
  type StandeeTrack,
} from "./nook-stage-standee";
import { NookStageWallPlane } from "./nook-stage-wall-plane";
import {
  type DustPuffFx,
  type FloatingFx,
  type FloorTapRippleFx,
  type StudyCatsVisualState,
  formatStudyCatStatusText,
} from "./use-companion-cat";
import type { NookCameraPreset } from "./use-nook-camera";
import type { DragUiState } from "./use-nook-drag";

export type NookStageProps = {
  stageRef: React.RefObject<HTMLDivElement | null>;
  registerCatGroupRef: (catId: string, node: HTMLDivElement | null, fallbackIdx?: number) => void;
  registerCatRigHandle?: (catId: string, handle: CatRigHandle | null) => void;
  syncCatsNow: (cam?: StudyCamera3D) => void;
  roomState: NookRoomState;
  displayCats: readonly RoamingCatSpec[];
  hasOwnedCats: boolean;
  studyCatCount: number;
  unopenedPacks: number;
  catsVisual: StudyCatsVisualState;
  fxItems: readonly FloatingFx[];
  dustPuffs?: readonly DustPuffFx[];
  tapRipples?: readonly FloorTapRippleFx[];
  isDark: boolean;
  arranging: boolean;
  saveStatus: "idle" | "saving" | "saved" | "error";
  camera3D: StudyCamera3D;
  subscribeCamera: (listener: (cam: StudyCamera3D) => void) => () => void;
  syncCameraNow: () => void;
  activeCameraPreset: NookCameraPreset;
  onSelectCameraPreset: (preset: NookCameraPreset) => void;
  canPan: boolean;
  panThumbRatio: number;
  selectedItem: NookPlacedItem | null;
  dragUi: DragUiState | null;
  toast: { msg: string; tone: "neutral" | "ok" | "error" } | null;
  onSwitchScene: (scene: "study" | "cafe") => void;
  onStagePointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onStagePointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onStagePointerLeave: () => void;
  onClearSelection: () => void;
  onStartMoveDrag: (e: React.PointerEvent<Element>, item: NookPlacedItem) => void;
  onToggleLampLit: (id: string) => void;
  onFlipItem: (id: string) => void;
  onStashItem: (id: string) => void;
  onSaveWallNote: (id: string, text: string) => void;
  onPetCat: (catId: string) => void;
  onQuickOpenPack: () => void;
};

type LampHaloTrack = {
  el: HTMLDivElement;
  world: Vec3;
};

type FxTrack = {
  el: HTMLDivElement;
  world: Vec3;
};

const BACK_WALL_COLS = Array.from({ length: STUDY_3D.cols + 1 }, (_, i) => i);
const FLOOR_ROW_STOPS = [0, 1, 2, 3, 4, 5, STUDY_3D.rows];

export function NookStage({
  stageRef,
  registerCatGroupRef,
  registerCatRigHandle,
  syncCatsNow,
  roomState,
  displayCats,
  hasOwnedCats,
  studyCatCount,
  unopenedPacks,
  catsVisual,
  fxItems,
  dustPuffs = [],
  tapRipples = [],
  isDark,
  arranging,
  saveStatus,
  camera3D,
  subscribeCamera,
  syncCameraNow,
  activeCameraPreset,
  onSelectCameraPreset,
  canPan,
  panThumbRatio,
  selectedItem,
  dragUi,
  toast,
  onSwitchScene,
  onStagePointerDown,
  onStagePointerMove,
  onStagePointerLeave,
  onClearSelection,
  onStartMoveDrag,
  onToggleLampLit,
  onFlipItem,
  onStashItem,
  onSaveWallNote,
  onPetCat,
  onQuickOpenPack,
}: NookStageProps) {
  const world3dRef = useRef<HTMLDivElement | null>(null);
  const standeeMapRef = useRef<Map<string, StandeeTrack>>(new Map());
  const standeeCardMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const haloMapRef = useRef<Map<string, LampHaloTrack>>(new Map());
  const fxMapRef = useRef<Map<number, FxTrack>>(new Map());
  const itemMotionRefs = useRef<Map<string, SVGGElement>>(new Map());
  const lampIgniteRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const pulseParityRef = useRef<Map<string, "a" | "b">>(new Map());
  const pulseTimersRef = useRef<Map<string, number>>(new Map());
  const prevPlacedMetaRef = useRef<Map<string, { flipX: boolean; lit: boolean }> | null>(null);
  const activeDragRef = useRef<{ id: string; lastPreviewOk: boolean | null } | null>(null);

  const registerItemMotionRef = useCallback((itemId: string, node: SVGGElement | null) => {
    if (node) {
      itemMotionRefs.current.set(itemId, node);
    } else {
      itemMotionRefs.current.delete(itemId);
    }
  }, []);

  const registerLampIgniteRef = useCallback((itemId: string, node: HTMLDivElement | null) => {
    if (node) {
      lampIgniteRefs.current.set(itemId, node);
    } else {
      lampIgniteRefs.current.delete(itemId);
    }
  }, []);

  const triggerItemPulse = useCallback((itemId: string, kind: "drop" | "flip" | "reject", durationMs: number) => {
    if (!isMotionEnabled()) return;
    const el = itemMotionRefs.current.get(itemId);
    if (!el) return;
    const key = `item:${itemId}`;
    const nextParity: "a" | "b" = pulseParityRef.current.get(key) === "a" ? "b" : "a";
    pulseParityRef.current.set(key, nextParity);
    const pulseVal = `${kind}-${nextParity}`;
    el.dataset.pulse = pulseVal;

    const existing = pulseTimersRef.current.get(key);
    if (existing) window.clearTimeout(existing);
    const timerId = window.setTimeout(() => {
      pulseTimersRef.current.delete(key);
      if (el.dataset.pulse === pulseVal) {
        delete el.dataset.pulse;
      }
    }, durationMs + 40);
    pulseTimersRef.current.set(key, timerId);
  }, []);

  const triggerLampIgnite = useCallback((itemId: string) => {
    if (!isMotionEnabled()) return;
    const el = lampIgniteRefs.current.get(itemId);
    if (!el) return;
    const key = `lamp:${itemId}`;
    const nextParity: "a" | "b" = pulseParityRef.current.get(key) === "a" ? "b" : "a";
    pulseParityRef.current.set(key, nextParity);
    el.dataset.ignite = nextParity;

    const existing = pulseTimersRef.current.get(key);
    if (existing) window.clearTimeout(existing);
    const timerId = window.setTimeout(() => {
      pulseTimersRef.current.delete(key);
      if (el.dataset.ignite === nextParity) {
        delete el.dataset.ignite;
      }
    }, 460);
    pulseTimersRef.current.set(key, timerId);
  }, []);

  // Zero-re-render 60fps synchronization of CSS 3D room box + projected foreground standees/halos/FX/cats
  useEffect(() => {
    return subscribeCamera((cam) => {
      const worldEl = world3dRef.current;
      if (worldEl) {
        worldEl.style.transform = buildCameraWorldCssTransform(cam);
      }
      const fovStr = `${cam.fov.toFixed(1)}px`;
      for (const [itemId, track] of standeeMapRef.current.entries()) {
        const proj = project3D(track.world.x, track.world.y, track.world.z, cam);
        track.slotEl.style.zIndex = String(Math.round(3000 - proj.depth - track.depthBias));
        if (track.projectionMode === "world3d") {
          if (track.lastFovStr !== fovStr) {
            track.slotEl.style.perspective = fovStr;
            track.lastFovStr = fovStr;
          }
          const cardEl = track.cardEl ?? standeeCardMapRef.current.get(itemId) ?? null;
          if (cardEl) {
            cardEl.style.transform = buildStandeeWorld3dCardTransform(cam, track.world, track.worldYawDeg);
          }
        } else {
          track.slotEl.style.transform = `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0) scale(${proj.scale.toFixed(4)})`;
        }
      }
      for (const track of haloMapRef.current.values()) {
        const proj = project3D(track.world.x, track.world.y, track.world.z, cam);
        track.el.style.transform = `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0) scale(${proj.scale.toFixed(4)})`;
      }
      for (const track of fxMapRef.current.values()) {
        const proj = project3D(track.world.x, track.world.y, track.world.z, cam);
        track.el.style.transform = `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0)`;
      }
      syncCatsNow(cam);
    });
  }, [subscribeCamera, syncCatsNow]);

  // Synchronously re-apply live 60fps camera transforms before browser paint whenever React updates items/FX
  useLayoutEffect(() => {
    syncCameraNow();
    syncCatsNow();
  }, [camera3D, fxItems, roomState.placed, syncCameraNow, syncCatsNow]);

  useEffect(() => {
    const prevMeta = prevPlacedMetaRef.current;
    const nextMeta = new Map<string, { flipX: boolean; lit: boolean }>();
    for (const item of roomState.placed) {
      nextMeta.set(item.id, {
        flipX: Boolean(item.flipX),
        lit: item.lit !== false,
      });
    }

    if (prevMeta === null) {
      prevPlacedMetaRef.current = nextMeta;
      return;
    }

    const justPulsedIds = new Set<string>();
    for (const item of roomState.placed) {
      const prev = prevMeta.get(item.id);
      const currFlip = Boolean(item.flipX);
      const currLit = item.lit !== false;
      const spec = NookCatalog[item.kind];

      if (!prev) {
        triggerItemPulse(item.id, "drop", 360);
        justPulsedIds.add(item.id);
      } else {
        if (prev.flipX !== currFlip) {
          triggerItemPulse(item.id, "flip", 260);
          justPulsedIds.add(item.id);
        }
        if (spec.isLamp && !prev.lit && currLit) {
          triggerLampIgnite(item.id);
        }
      }
    }

    if (dragUi?.draggingId) {
      activeDragRef.current = {
        id: dragUi.draggingId,
        lastPreviewOk: dragUi.preview
          ? dragUi.preview.ok
          : activeDragRef.current?.id === dragUi.draggingId
            ? activeDragRef.current.lastPreviewOk
            : null,
      };
    } else if (!dragUi && activeDragRef.current) {
      const { id, lastPreviewOk } = activeDragRef.current;
      activeDragRef.current = null;
      if (!justPulsedIds.has(id)) {
        if (lastPreviewOk === true) {
          triggerItemPulse(id, "drop", 360);
        } else if (lastPreviewOk === false) {
          triggerItemPulse(id, "reject", 240);
        }
      }
    }

    prevPlacedMetaRef.current = nextMeta;
  }, [dragUi, roomState.placed, triggerItemPulse, triggerLampIgnite]);

  useEffect(() => {
    const timers = pulseTimersRef.current;
    return () => {
      for (const timerId of timers.values()) {
        window.clearTimeout(timerId);
      }
      timers.clear();
    };
  }, []);

  const snapParity = (dragUi?.snapSeq ?? 0) % 2 === 0 ? "a" : "b";
  const snapPulseClass = snapParity === "a" ? artStyles.snapPulseA : artStyles.snapPulseB;
  const snapRingClass = snapParity === "a" ? artStyles.snapRingA : artStyles.snapRingB;

  // Partition room items cleanly into 3-wall architectural planes, flat floor rugs, and upright standees
  const partitioned = useMemo(() => {
    const walls: Record<NookWallSide, NookPlacedItem[]> = { back: [], left: [], right: [] };
    const rugs: NookPlacedItem[] = [];
    const standees: PartitionedStandee[] = [];
    const lamps: Array<{ item: NookPlacedItem; world: Vec3 }> = [];
    const windows: Array<{ item: NookPlacedItem; side: NookWallSide }> = [];

    for (const item of roomState.placed) {
      const spec = NookCatalog[item.kind];
      if (!spec) continue;

      if (item.layer === "wall") {
        const side = normalizeWallSide(item.wallSide);
        walls[side].push(item);
        if (spec.emitsLight) windows.push({ item, side });
        if (spec.isLamp && typeof item.col === "number" && typeof item.wallY === "number") {
          const wCols = spec.wCols ?? 1;
          lamps.push({
            item,
            world: wallToWorld(side, item.col + wCols / 2, item.wallY - 22, 16, 0),
          });
        }
      } else if (item.layer === "rug") {
        rugs.push(item);
      } else {
        const pos = getItemWorldPosition3D(item, roomState.placed);
        if (pos) {
          const isCeiling = item.layer === "ceiling";
          standees.push({
            item,
            projectionMode: getStandeeProjectionMode(item.kind),
            world: pos.world,
            worldYawDeg: getStandeeWorldYawDeg(item, roomState.placed),
            depthBias: pos.depthBias,
            isCeiling,
          });
          if (spec.isLamp) {
            lamps.push({
              item,
              world: {
                x: pos.world.x,
                y: isCeiling ? pos.world.y + (item.kind === "ceiling_garland" ? 34 : 62) : pos.world.y - 26,
                z: pos.world.z,
              },
            });
          }
        }
      }
    }

    return { walls, rugs, standees, lamps, windows };
  }, [roomState.placed]);

  const wallSprite = NOOK_SURFACE_SPRITES.wallpapers[roomState.wallpaperId];
  const wallSpriteUrl =
    isDark && wallSprite?.spriteNightUrl ? wallSprite.spriteNightUrl : wallSprite?.spriteUrl;
  const floorSprite = NOOK_SURFACE_SPRITES.floorings[roomState.flooringId];
  const floorSpriteUrl =
    isDark && floorSprite?.spriteNightUrl ? floorSprite.spriteNightUrl : floorSprite?.spriteUrl;

  const surfaceFilter = isDark ? "brightness(0.68) saturate(0.86)" : "brightness(1) saturate(1)";
  const wallFallbackBg =
    roomState.wallpaperId === "wall_sage"
      ? isDark
        ? "linear-gradient(180deg, #2d3839 0%, #242e2f 100%)"
        : "linear-gradient(180deg, #dce4d3 0%, #ccd7c3 100%)"
      : isDark
        ? "linear-gradient(180deg, #363c4b 0%, #2a303d 100%)"
        : "linear-gradient(180deg, #f3ebda 0%, #e6ddc7 100%)";
  const floorFallbackBg =
    roomState.flooringId === "floor_walnut"
      ? isDark
        ? "linear-gradient(180deg, #382d27 0%, #453730 100%)"
        : "linear-gradient(180deg, #b8916a 0%, #c69f78 100%)"
      : isDark
        ? "linear-gradient(180deg, #433c34 0%, #524a40 100%)"
        : "linear-gradient(180deg, #dfc494 0%, #ebd2a4 100%)";

  const stageCopy = HACHIMI_STUDY_UI_COPY.stage;

  const catStatusText = useMemo(
    () =>
      formatStudyCatStatusText({
        displayCats,
        catsVisualById: catsVisual.byId,
        hasOwnedCats,
      }),
    [catsVisual.byId, displayCats, hasOwnedCats],
  );

  const dragFloorPreview =
    dragUi?.preview && (dragUi.preview.layer === "floor" || dragUi.preview.layer === "rug")
      ? dragUi.preview
      : null;
  const selectedFloorItem =
    arranging &&
    !dragUi?.preview &&
    selectedItem &&
    (selectedItem.layer === "floor" || selectedItem.layer === "rug")
      ? selectedItem
      : null;
  const dragCeilingPreview =
    dragUi?.preview && dragUi.preview.layer === "ceiling" ? dragUi.preview : null;
  const selectedCeilingItem =
    arranging && !dragUi?.preview && selectedItem && selectedItem.layer === "ceiling"
      ? selectedItem
      : null;

  return (
    <section className={styles.stageCol} aria-label={stageCopy.sectionAriaLabel}>
      <figure
        className={`${styles.paperPlate} ${styles.studyPlate}`}
        data-arranging={arranging ? "true" : "false"}
        data-lit-card=""
      >
        {/* 2.5D Paper-Theater 3-Wall Perspective Stage */}
        <div
          ref={stageRef}
          className={styles.immersiveStage}
          data-pannable={canPan ? "true" : "false"}
          onPointerDown={onStagePointerDown}
          onPointerMove={onStagePointerMove}
          onPointerLeave={onStagePointerLeave}
          role="region"
          aria-label={stageCopy.svgAriaLabel}
        >
          {/* LAYER 1: Hardware-Accelerated Convex Hollow 3D Room Shell (Zero Self-Intersections) */}
          <div
            className={styles.stage3dViewport}
            style={{ perspective: `${camera3D.fov.toFixed(1)}px` }}
          >
            <div
              ref={world3dRef}
              className={styles.stage3dWorld}
              style={{ transform: buildCameraWorldCssTransform(camera3D) }}
            >
              {/* Ceiling Plane (8×5.5 decoratable ceiling grid + overhead drag/selection footprint) */}
              <div
                className={styles.plane3dCeiling}
                style={{
                  width: `${STUDY_3D.roomW}px`,
                  height: `${STUDY_3D.roomD + STUDY_3D.frontBleedZ}px`,
                  marginLeft: `${-STUDY_3D.roomW / 2}px`,
                  marginTop: `${-(STUDY_3D.roomD + STUDY_3D.frontBleedZ) / 2}px`,
                  transform: `translate3d(0px, ${STUDY_3D.ceilY}px, ${STUDY_3D.frontBleedZ / 2}px) rotateX(-90deg)`,
                }}
                aria-hidden="true"
              >
                <svg
                  className={styles.ceilingOverlaySvg}
                  viewBox={`0 0 ${STUDY_3D.roomW} ${STUDY_3D.roomD}`}
                  style={{
                    top: `${STUDY_3D.frontBleedZ}px`,
                    height: `${STUDY_3D.roomD}px`,
                    opacity: arranging ? 1 : 0,
                  }}
                >
                  {BACK_WALL_COLS.map((c) => (
                    <line
                      key={`cc-${c}`}
                      x1={c * STUDY_3D.tileW}
                      y1={0}
                      x2={c * STUDY_3D.tileW}
                      y2={STUDY_3D.roomD}
                      stroke={isDark ? "#b8d0c0" : "#6c5c47"}
                      strokeWidth={1}
                      strokeDasharray="4 4"
                      opacity={0.34}
                    />
                  ))}
                  {FLOOR_ROW_STOPS.map((r) => {
                    const cy = (STUDY_3D.rows - r) * STUDY_3D.tileD;
                    return (
                      <line
                        key={`cr-${r}`}
                        x1={0}
                        y1={cy}
                        x2={STUDY_3D.roomW}
                        y2={cy}
                        stroke={isDark ? "#b8d0c0" : "#6c5c47"}
                        strokeWidth={1}
                        strokeDasharray="4 4"
                        opacity={0.34}
                      />
                    );
                  })}
                </svg>

                {dragCeilingPreview ? (
                  <div
                    className={`${styles.floorFootprint} ${snapPulseClass}`}
                    data-valid={dragCeilingPreview.ok ? "true" : "false"}
                    style={{
                      left: `${dragCeilingPreview.gx * STUDY_3D.tileW}px`,
                      top: `${STUDY_3D.frontBleedZ + (STUDY_3D.rows - (dragCeilingPreview.gy + dragCeilingPreview.gh)) * STUDY_3D.tileD}px`,
                      width: `${dragCeilingPreview.gw * STUDY_3D.tileW}px`,
                      height: `${dragCeilingPreview.gh * STUDY_3D.tileD}px`,
                    }}
                  />
                ) : selectedCeilingItem &&
                  typeof selectedCeilingItem.gx === "number" &&
                  typeof selectedCeilingItem.gy === "number" ? (
                  <div
                    className={`${styles.floorFootprint} ${artStyles.idleSelection}`}
                    data-selected="true"
                    style={{
                      left: `${selectedCeilingItem.gx * STUDY_3D.tileW}px`,
                      top: `${STUDY_3D.frontBleedZ + (STUDY_3D.rows - (selectedCeilingItem.gy + (NookCatalog[selectedCeilingItem.kind].gh ?? 1))) * STUDY_3D.tileD}px`,
                      width: `${(NookCatalog[selectedCeilingItem.kind].gw ?? 1) * STUDY_3D.tileW}px`,
                      height: `${(NookCatalog[selectedCeilingItem.kind].gh ?? 1) * STUDY_3D.tileD}px`,
                    }}
                  />
                ) : null}
              </div>

              {/* Back Wall (8 cols, facing +Z) */}
              <div
                className={styles.plane3dWall}
                data-wall="back"
                style={{
                  width: `${STUDY_3D.roomW}px`,
                  height: `${STUDY_3D.roomH}px`,
                  marginLeft: `${-STUDY_3D.roomW / 2}px`,
                  marginTop: `${-STUDY_3D.roomH / 2}px`,
                  transform: `translate3d(0px, ${STUDY_3D.wallCenterY}px, ${-STUDY_3D.roomD / 2}px)`,
                }}
              >
                <NookStageWallPlane
                  side="back"
                  items={partitioned.walls.back}
                  wallFallbackBg={wallFallbackBg}
                  wallSpriteUrl={wallSpriteUrl}
                  surfaceFilter={surfaceFilter}
                  isDark={isDark}
                  arranging={arranging}
                  dragUi={dragUi}
                  selectedItem={selectedItem}
                  snapPulseClass={snapPulseClass}
                  registerItemMotionRef={registerItemMotionRef}
                  onStartMoveDrag={onStartMoveDrag}
                />
              </div>

              {/* Left Wall (5.5 cols, facing +X) */}
              <div
                className={styles.plane3dWall}
                data-wall="left"
                style={{
                  width: `${STUDY_3D.roomD}px`,
                  height: `${STUDY_3D.roomH}px`,
                  marginLeft: `${-STUDY_3D.roomD / 2}px`,
                  marginTop: `${-STUDY_3D.roomH / 2}px`,
                  transform: `translate3d(${-STUDY_3D.roomW / 2}px, ${STUDY_3D.wallCenterY}px, 0px) rotateY(90deg)`,
                }}
              >
                <NookStageWallPlane
                  side="left"
                  items={partitioned.walls.left}
                  wallFallbackBg={wallFallbackBg}
                  wallSpriteUrl={wallSpriteUrl}
                  surfaceFilter={surfaceFilter}
                  isDark={isDark}
                  arranging={arranging}
                  dragUi={dragUi}
                  selectedItem={selectedItem}
                  snapPulseClass={snapPulseClass}
                  registerItemMotionRef={registerItemMotionRef}
                  onStartMoveDrag={onStartMoveDrag}
                />
              </div>

              {/* Right Wall (5.5 cols, facing -X) */}
              <div
                className={styles.plane3dWall}
                data-wall="right"
                style={{
                  width: `${STUDY_3D.roomD}px`,
                  height: `${STUDY_3D.roomH}px`,
                  marginLeft: `${-STUDY_3D.roomD / 2}px`,
                  marginTop: `${-STUDY_3D.roomH / 2}px`,
                  transform: `translate3d(${STUDY_3D.roomW / 2}px, ${STUDY_3D.wallCenterY}px, 0px) rotateY(-90deg)`,
                }}
              >
                <NookStageWallPlane
                  side="right"
                  items={partitioned.walls.right}
                  wallFallbackBg={wallFallbackBg}
                  wallSpriteUrl={wallSpriteUrl}
                  surfaceFilter={surfaceFilter}
                  isDark={isDark}
                  arranging={arranging}
                  dragUi={dragUi}
                  selectedItem={selectedItem}
                  snapPulseClass={snapPulseClass}
                  registerItemMotionRef={registerItemMotionRef}
                  onStartMoveDrag={onStartMoveDrag}
                />
              </div>

              {/* Floor Plane (8×5.5 playable grid + front bleed threshold, facing UP) */}
              <div
                className={styles.plane3dFloor}
                style={{
                  width: `${STUDY_3D.roomW}px`,
                  height: `${STUDY_3D.roomD}px`,
                  marginLeft: `${-STUDY_3D.roomW / 2}px`,
                  marginTop: `${-STUDY_3D.roomD / 2}px`,
                  transform: `translate3d(0px, ${STUDY_3D.floorY}px, 0px) rotateX(90deg)`,
                }}
              >
                {/* Rectified Wood Plank Texture (counter-skewed +21.8deg from oblique WebP into 1-pt perspective!) */}
                <div
                  className={styles.floorSurfaceClip}
                  style={{
                    height: `${STUDY_3D.roomD + STUDY_3D.frontBleedZ}px`,
                    background: floorFallbackBg,
                  }}
                  aria-hidden="true"
                >
                  {floorSpriteUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={floorSpriteUrl}
                      alt={`${WALLPAPERS[roomState.wallpaperId].name} · ${FLOORINGS[roomState.flooringId].name}`}
                      draggable={false}
                      className={styles.floorSurfaceImg}
                      style={{
                        filter: surfaceFilter,
                        transform: `skewX(${STUDY_3D.rectifySkewDeg}deg) scale(1.48, 1.08)`,
                      }}
                    />
                  ) : null}
                  <div className={styles.floorAmbientAo} />
                </div>

                {/* Volumetric Window Sunbeams / Moonbeams on Floor (works from Back / Left / Right wall!) */}
                <svg
                  className={styles.floorOverlaySvg}
                  viewBox={`0 0 ${STUDY_3D.roomW} ${STUDY_3D.roomD}`}
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="nook3d-sun-beam" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fff4bf" stopOpacity="0.52" />
                      <stop offset="72%" stopColor="#fff2b5" stopOpacity="0.16" />
                      <stop offset="100%" stopColor="#fff2b5" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="nook3d-moon-beam" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#bdd4ff" stopOpacity="0.30" />
                      <stop offset="75%" stopColor="#aec8ff" stopOpacity="0.08" />
                      <stop offset="100%" stopColor="#aec8ff" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {partitioned.windows.map(({ item, side }) => {
                    const spec = NookCatalog[item.kind];
                    const wCols = spec.wCols ?? 1.5;
                    const colCenter = (item.col ?? 2) + wCols / 2;
                    let beamPath = "";
                    if (side === "back") {
                      const cx = colCenter * STUDY_3D.tileW;
                      beamPath = `M${cx - 52} 0 L${cx + 52} 0 L${cx + 76} 224 L${cx - 76} 224 Z`;
                    } else if (side === "left") {
                      const cy = STUDY_3D.roomD - colCenter * STUDY_3D.tileD;
                      beamPath = `M0 ${cy - 48} L0 ${cy + 48} L218 ${cy + 74} L218 ${cy - 74} Z`;
                    } else {
                      const cy = colCenter * STUDY_3D.tileD;
                      beamPath = `M${STUDY_3D.roomW} ${cy - 48} L${STUDY_3D.roomW} ${cy + 48} L${STUDY_3D.roomW - 218} ${cy + 74} L${STUDY_3D.roomW - 218} ${cy - 74} Z`;
                    }
                    return (
                      <g key={`beam3d-${item.id}`}>
                        <path
                          d={beamPath}
                          fill="url(#nook3d-sun-beam)"
                          className={artStyles.sunBeam}
                          style={{ opacity: isDark ? 0 : 0.78, transition: "opacity 360ms ease" }}
                        />
                        <path
                          d={beamPath}
                          fill="url(#nook3d-moon-beam)"
                          className={artStyles.moonBeam}
                          style={{ opacity: isDark ? 0.85 : 0, transition: "opacity 360ms ease" }}
                        />
                      </g>
                    );
                  })}

                  {/* 8×5.5 Dashed Arrange Floor Grid */}
                  <g style={{ opacity: arranging ? 1 : 0, transition: "opacity 220ms ease" }}>
                    {BACK_WALL_COLS.map((c) => (
                      <line
                        key={`fc-${c}`}
                        x1={c * STUDY_3D.tileW}
                        y1={0}
                        x2={c * STUDY_3D.tileW}
                        y2={STUDY_3D.roomD}
                        stroke={isDark ? "#b8d0c0" : "#5e4e3c"}
                        strokeWidth={1}
                        strokeDasharray="4 4"
                        opacity={0.36}
                      />
                    ))}
                    {FLOOR_ROW_STOPS.map((r) => (
                      <line
                        key={`fr-${r}`}
                        x1={0}
                        y1={r * STUDY_3D.tileD}
                        x2={STUDY_3D.roomW}
                        y2={r * STUDY_3D.tileD}
                        stroke={isDark ? "#b8d0c0" : "#5e4e3c"}
                        strokeWidth={1}
                        strokeDasharray="4 4"
                        opacity={0.36}
                      />
                    ))}
                  </g>

                  {/* Floor Tap Summon Ripples & Cat Footstep Dust Puffs (Flat in 3D Perspective!) */}
                  {tapRipples.map((r) => (
                    <g
                      key={`rip-${r.id}`}
                      transform={`translate(${(r.gx * STUDY_3D.tileW).toFixed(1)} ${(r.gy * STUDY_3D.tileD).toFixed(1)})`}
                    >
                      <circle
                        cx={0}
                        cy={0}
                        r={20}
                        fill="none"
                        stroke={isDark ? "#fde68a" : "#fffaf0"}
                        strokeWidth={2.4}
                        className={artStyles.tapRipple}
                      />
                    </g>
                  ))}
                  {dustPuffs.map((d) => (
                    <circle
                      key={`dust-${d.id}`}
                      cx={(d.gx * STUDY_3D.tileW).toFixed(1)}
                      cy={(d.gy * STUDY_3D.tileD).toFixed(1)}
                      r={3.5}
                      fill={isDark ? "#d9cfc0" : "#fff6e5"}
                      className={artStyles.dustPuff}
                    />
                  ))}
                </svg>

                {/* Rectified Woven Rugs Laid Flat Directly on the 3D Floor */}
                {partitioned.rugs.map((rug) => {
                  const spec = NookCatalog[rug.kind];
                  const gw = spec.gw ?? 3;
                  const gh = spec.gh ?? 2.5;
                  const gx = rug.gx ?? 2;
                  const gy = rug.gy ?? 1.5;
                  const isDragging = dragUi?.draggingId === rug.id;
                  const rugUrl = spec.spriteUrl;
                  return (
                    <div
                      key={rug.id}
                      className={styles.floorRugTile}
                      data-arranging={arranging ? "true" : "false"}
                      data-dragging={isDragging ? "true" : "false"}
                      style={{
                        left: `${gx * STUDY_3D.tileW}px`,
                        top: `${gy * STUDY_3D.tileD}px`,
                        width: `${gw * STUDY_3D.tileW}px`,
                        height: `${gh * STUDY_3D.tileD}px`,
                      }}
                      onPointerDown={(e) => onStartMoveDrag(e, rug)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {rugUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={rugUrl}
                          alt={spec.name}
                          draggable={false}
                          className={styles.floorRugImg}
                          style={{
                            filter: surfaceFilter,
                            transform: `${rug.flipX ? "scaleX(-1) " : ""}skewX(${STUDY_3D.rectifySkewDeg}deg) scale(1.16, 1.04)`,
                          }}
                        />
                      ) : (
                        <div className={styles.floorRugFallback} />
                      )}
                    </div>
                  );
                })}

                {/* Floor Drag Snap Preview / Idle Selected Floor Footprint */}
                {dragFloorPreview ? (
                  <div
                    className={`${styles.floorFootprint} ${snapPulseClass}`}
                    data-valid={dragFloorPreview.ok ? "true" : "false"}
                    style={{
                      left: `${dragFloorPreview.gx * STUDY_3D.tileW}px`,
                      top: `${dragFloorPreview.gy * STUDY_3D.tileD}px`,
                      width: `${dragFloorPreview.gw * STUDY_3D.tileW}px`,
                      height: `${dragFloorPreview.gh * STUDY_3D.tileD}px`,
                    }}
                    aria-hidden="true"
                  />
                ) : selectedFloorItem &&
                  typeof selectedFloorItem.gx === "number" &&
                  typeof selectedFloorItem.gy === "number" ? (
                  <div
                    className={`${styles.floorFootprint} ${artStyles.idleSelection}`}
                    data-selected="true"
                    style={{
                      left: `${selectedFloorItem.gx * STUDY_3D.tileW}px`,
                      top: `${selectedFloorItem.gy * STUDY_3D.tileD}px`,
                      width: `${(NookCatalog[selectedFloorItem.kind].gw ?? 1) * STUDY_3D.tileW}px`,
                      height: `${(NookCatalog[selectedFloorItem.kind].gh ?? 1) * STUDY_3D.tileD}px`,
                    }}
                    aria-hidden="true"
                  />
                ) : null}
              </div>
            </div>
          </div>

          {/* LAYER 2: Analytic 3D-Projected Upright Paper-Theater Standees (Furniture, Ceiling Hangings + 60fps Cats) */}
          <div className={styles.stageStandeeLayer}>
            {partitioned.standees.map((entry) => (
              <NookStageStandeeItem
                key={entry.item.id}
                entry={entry}
                camera3D={camera3D}
                isDark={isDark}
                arranging={arranging}
                bowlFishVisual={catsVisual.bowlFishVisual}
                dragUi={dragUi}
                selectedItem={selectedItem}
                snapPulseClass={snapPulseClass}
                snapRingClass={snapRingClass}
                standeeMapRef={standeeMapRef}
                standeeCardMapRef={standeeCardMapRef}
                registerItemMotionRef={registerItemMotionRef}
                onStartMoveDrag={onStartMoveDrag}
              />
            ))}

            {/* Co-Living Companion Cats (Rive WebGL2 when configured in manifest, clean WebP/SVG fallback otherwise) */}
            {displayCats.map((cat, idx) => {
              const vis = catsVisual.byId[cat.id];
              const tpl = getCatTemplate(cat.templateCode);
              const riveConfig = resolveRiveCatConfig(cat.templateCode, cat.artStyle);
              return (
                <div
                  key={`cat:${cat.id}`}
                  ref={(node) => registerCatGroupRef(cat.id, node, idx)}
                  className={styles.standeeAnchor}
                  style={{ opacity: arranging ? 0.78 : 1 }}
                >
                  {riveConfig && cat.templateCode ? (
                    <StudyRiveCat
                      catId={cat.id}
                      templateCode={cat.templateCode}
                      config={riveConfig}
                      coat={tpl.coat}
                      initialPose={vis?.pose ?? "sit"}
                      initialEyeState={vis?.eyeState ?? "open"}
                      initialDir={vis?.dir ?? 1}
                      isDark={isDark}
                      showTeaser={Boolean(vis?.teaserActive)}
                      sprites={cat.sprites}
                      reactionPulse={vis?.reactionPulse ?? null}
                      arranging={arranging}
                      onPetCat={onPetCat}
                      registerRigHandle={registerCatRigHandle}
                    />
                  ) : (
                    <svg
                      className={styles.standeeSvg}
                      viewBox="-84 -128 168 164"
                      width="168"
                      height="164"
                    >
                      <g
                        className={styles.svgItem}
                        pointerEvents={arranging ? "none" : "auto"}
                        onPointerDown={(e) => {
                          if (arranging) return;
                          e.stopPropagation();
                          onPetCat(cat.id);
                        }}
                      >
                        <NookCatGraphic
                          pose={vis?.pose ?? "sit"}
                          eyeState={vis?.eyeState ?? "open"}
                          dir={vis?.dir ?? 1}
                          templateCode={cat.templateCode}
                          artStyle={cat.artStyle}
                          coat={tpl.coat}
                          craft={cat.craft ?? tpl.craft}
                          showTeaser={Boolean(vis?.teaserActive)}
                          spriteUrl={cat.spriteUrl}
                          sprites={cat.sprites}
                          isDark={isDark}
                          phaseSeed={cat.id}
                          reactionPulse={vis?.reactionPulse ?? null}
                        />
                      </g>
                    </svg>
                  )}
                </div>
              );
            })}

            {/* Surface Drag Snap Circle Indicator */}
            {dragUi?.preview?.layer === "surface" ? (
              <div
                className={styles.standeeAnchor}
                style={{
                  transform: `translate3d(${dragUi.preview.sx.toFixed(1)}px, ${(dragUi.preview.sy - 6).toFixed(1)}px, 0) scale(${dragUi.preview.scale.toFixed(3)})`,
                  zIndex: 4200,
                }}
                aria-hidden="true"
              >
                <svg className={styles.snapRingSvg} viewBox="-40 -40 80 80" width="80" height="80">
                  <circle
                    cx={0}
                    cy={0}
                    r={18}
                    fill="#38594e"
                    fillOpacity={0.18}
                    stroke="#38594e"
                    strokeWidth={1.8}
                    strokeDasharray="4 3"
                    className={snapPulseClass}
                  />
                  <circle
                    cx={0}
                    cy={0}
                    r={18}
                    fill="none"
                    stroke="#38594e"
                    strokeWidth={1.5}
                    className={snapRingClass}
                  />
                </svg>
              </div>
            ) : null}

            {/* Projected Lamp Halos (Wall Sconces on all 3 walls + Desk Lamps) */}
            {partitioned.lamps.map(({ item, world }) => {
              const proj = project3D(world.x, world.y, world.z, camera3D);
              const isLit = item.lit !== false;
              return (
                <div
                  key={`halo-${item.id}`}
                  ref={(node) => {
                    if (node) {
                      haloMapRef.current.set(item.id, { el: node, world });
                    } else {
                      haloMapRef.current.delete(item.id);
                    }
                  }}
                  className={styles.lampHalo3dAnchor}
                  style={{
                    transform: `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0) scale(${proj.scale.toFixed(4)})`,
                  }}
                  aria-hidden="true"
                >
                  <div
                    className={styles.lampHalo3dNight}
                    style={{ opacity: isDark && isLit ? 1 : 0 }}
                  />
                  <div
                    className={styles.lampHalo3dDay}
                    style={{ opacity: !isDark && isLit ? 0.58 : 0 }}
                  />
                  <div
                    ref={(node) => registerLampIgniteRef(item.id, node)}
                    className={`${styles.lampHalo3dIgnite} ${artStyles.lampIgnite}`}
                  />
                </div>
              );
            })}

            {/* Floating Pet / Feed / Teaser Micro-FX */}
            {fxItems.map((fx) => {
              const world = gridFloorToWorld(fx.gx, fx.gy, fx.liftY + 52);
              const proj = project3D(world.x, world.y, world.z, camera3D);
              return (
                <div
                  key={fx.id}
                  ref={(node) => {
                    if (node) {
                      fxMapRef.current.set(fx.id, { el: node, world });
                    } else {
                      fxMapRef.current.delete(fx.id);
                    }
                  }}
                  className={styles.fx3dAnchor}
                  style={{
                    transform: `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0)`,
                  }}
                  aria-hidden="true"
                >
                  <span className={`${styles.fx3dLabel} ${artStyles.floatFx}`}>{fx.text}</span>
                </div>
              );
            })}
          </div>

          {/* Edge Auto-Pan Tactile Indicators when Dragging near Left/Right Screen Edge */}
          <div
            className={styles.edgeAutoPanLeft}
            data-active={dragUi?.edgePanDir === -1 ? "true" : "false"}
            aria-hidden="true"
          >
            <NookIcon name="chevronLeft" size={18} />
          </div>
          <div
            className={styles.edgeAutoPanRight}
            data-active={dragUi?.edgePanDir === 1 ? "true" : "false"}
            aria-hidden="true"
          >
            <NookIcon name="chevronRight" size={18} />
          </div>

          {/* Hybrid Mode A+B Arrange Camera Preset Capsule (Left / Center / Right / Ceiling) */}
          {arranging ? (
            <div
              className={styles.cameraPresetBar}
              role="group"
              aria-label="书房三面墙与天花板视角快捷切换"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className={styles.cameraPresetBtn}
                aria-pressed={activeCameraPreset === "left"}
                onClick={() => onSelectCameraPreset("left")}
              >
                <NookIcon name="chevronLeft" size={12} />
                <span>左墙</span>
              </button>
              <button
                type="button"
                className={styles.cameraPresetBtn}
                aria-pressed={activeCameraPreset === "center"}
                onClick={() => onSelectCameraPreset("center")}
              >
                <span>正视</span>
              </button>
              <button
                type="button"
                className={styles.cameraPresetBtn}
                aria-pressed={activeCameraPreset === "right"}
                onClick={() => onSelectCameraPreset("right")}
              >
                <span>右墙</span>
                <NookIcon name="chevronRight" size={12} />
              </button>
              <span className={styles.cameraPresetSep} aria-hidden="true" />
              <button
                type="button"
                className={styles.cameraPresetBtn}
                aria-pressed={activeCameraPreset === "ceiling"}
                onClick={() => onSelectCameraPreset("ceiling")}
              >
                <span>▴ 天花板</span>
              </button>
            </div>
          ) : null}

          {/* Empty Study Guidance Whisper when all owned cats are dispatched away */}
          {hasOwnedCats && studyCatCount === 0 && !arranging ? (
            <div className={styles.emptyStudyBanner}>
              <span>{cleanCopy(stageCopy.emptyStudyMsg)}</span>
              <button
                type="button"
                className={styles.emptyStudyBtn}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onSwitchScene("cafe")}
              >
                {stageCopy.emptyStudyBtn}
              </button>
            </div>
          ) : null}

          {toast ? (
            <div className={styles.stageToast} data-tone={toast.tone}>
              {cleanCopy(toast.msg)}
            </div>
          ) : null}

          {canPan ? (
            <div className={styles.panTrack} aria-hidden="true">
              <div
                className={styles.panThumb}
                style={{ left: `${(panThumbRatio * 42).toFixed(1)}px` }}
              />
            </div>
          ) : null}
        </div>

        {/* Museum Breathing Colophon Plaque / Atelier Pull-Cord Inspector */}
        <NookStageColophon
          arranging={arranging}
          selectedItem={selectedItem}
          saveStatus={saveStatus}
          catStatusText={catStatusText}
          hasOwnedCats={hasOwnedCats}
          unopenedPacks={unopenedPacks}
          onToggleLampLit={onToggleLampLit}
          onFlipItem={onFlipItem}
          onStashItem={onStashItem}
          onClearSelection={onClearSelection}
          onSaveWallNote={onSaveWallNote}
          onQuickOpenPack={onQuickOpenPack}
        />
      </figure>
    </section>
  );
}
