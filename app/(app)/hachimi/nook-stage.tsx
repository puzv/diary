"use client";

import type React from "react";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";

import type { CatRigHandle } from "@/components/companion/cat-rig-types";
import artStyles from "@/components/companion/nook-art.module.css";
import { NookCatGraphic } from "@/components/companion/nook-cat-art";
import { StudyRiveCat } from "@/components/companion/study-rive-cat";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import { resolveRiveCatConfig } from "@/lib/nook/rive-manifest";
import {
  NOOK_SURFACE_SPRITES,
  NookCatalog,
  type NookPlacedItem,
  type NookRoomState,
  type NookWallSide,
  type RoamingCatSpec,
  STUDY_3D,
  type StudyCamera3D,
  type Vec3,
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
import { NookStageCeilingPlane, NookStageFloorPlane } from "./nook-stage-room-planes";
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
import { useStageItemPulses } from "./use-stage-item-pulses";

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

  const { registerItemMotionRef, registerLampIgniteRef } = useStageItemPulses({
    placed: roomState.placed,
    dragUi,
  });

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
              <NookStageCeilingPlane
                isDark={isDark}
                arranging={arranging}
                dragUi={dragUi}
                selectedItem={selectedItem}
                snapPulseClass={snapPulseClass}
              />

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
              <NookStageFloorPlane
                roomState={roomState}
                floorFallbackBg={floorFallbackBg}
                floorSpriteUrl={floorSpriteUrl}
                surfaceFilter={surfaceFilter}
                windows={partitioned.windows}
                rugs={partitioned.rugs}
                tapRipples={tapRipples}
                dustPuffs={dustPuffs}
                isDark={isDark}
                arranging={arranging}
                dragUi={dragUi}
                selectedItem={selectedItem}
                snapPulseClass={snapPulseClass}
                onStartMoveDrag={onStartMoveDrag}
              />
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
