"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import artStyles from "@/components/companion/nook-art.module.css";
import { NookCatGraphic } from "@/components/companion/nook-cat-art";
import {
  NookGridGuidesGraphic,
  NookItemGraphic,
  NookLightingGraphic,
  NookRoomShellGraphic,
  NookSvgDefs,
} from "@/components/companion/nook-decor-art";
import { isMotionEnabled } from "@/components/moments/spring";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  DEFAULT_NOTE_TEXT,
  MAX_NOTE_LENGTH,
  NookCatalog,
  type NookPlacedItem,
  type NookRoomState,
  OBLIQUE_GRID,
  type RoamingCatSpec,
  computeCatDepthZ,
  floorToSvg,
  getCatTemplate,
  getItemRenderTransform,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import { NookIcon, PullCordSwitch, cleanCopy } from "./nook-moments";
import type { FloatingFx, StudyCatsVisualState } from "./use-companion-cat";
import type { DragUiState } from "./use-nook-drag";

function WallNoteForm({
  itemId,
  initialText,
  onSave,
}: {
  itemId: string;
  initialText: string;
  onSave: (id: string, draftText: string) => void;
}) {
  const [noteDraft, setNoteDraft] = useState(initialText);

  return (
    <form
      className={styles.noteForm}
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = noteDraft.trim().slice(0, MAX_NOTE_LENGTH) || DEFAULT_NOTE_TEXT;
        setNoteDraft(trimmed);
        onSave(itemId, trimmed);
      }}
    >
      <input
        type="text"
        className={styles.noteInput}
        maxLength={MAX_NOTE_LENGTH}
        value={noteDraft}
        onChange={(e) => setNoteDraft(e.target.value)}
        placeholder={HACHIMI_STUDY_UI_COPY.stage.wallNotePlaceholder}
        aria-label={HACHIMI_STUDY_UI_COPY.stage.wallNoteAriaLabel}
      />
      <button type="submit" className={styles.inspActionBtn}>
        <span>{HACHIMI_STUDY_UI_COPY.stage.wallNoteSaveBtn}</span>
      </button>
    </form>
  );
}

export type NookStageProps = {
  stageRef: React.RefObject<HTMLDivElement | null>;
  svgRef: React.RefObject<SVGSVGElement | null>;
  registerCatGroupRef: (catId: string, node: SVGGElement | null) => void;
  roomState: NookRoomState;
  displayCats: readonly RoamingCatSpec[];
  hasOwnedCats: boolean;
  studyCatCount: number;
  unopenedPacks: number;
  catsVisual: StudyCatsVisualState;
  fxItems: readonly FloatingFx[];
  isDark: boolean;
  arranging: boolean;
  saveStatus: "idle" | "saving" | "saved" | "error";
  worldStyle: React.CSSProperties;
  cameraAnimating: boolean;
  canPan: boolean;
  panThumbRatio: number;
  selectedItem: NookPlacedItem | null;
  dragUi: DragUiState | null;
  toast: { msg: string; tone: "neutral" | "ok" | "error" } | null;
  onSwitchScene: (scene: "study" | "cafe") => void;
  onStagePointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onClearSelection: () => void;
  onStartMoveDrag: (e: React.PointerEvent<SVGGElement>, item: NookPlacedItem) => void;
  onToggleLampLit: (id: string) => void;
  onFlipItem: (id: string) => void;
  onStashItem: (id: string) => void;
  onSaveWallNote: (id: string, text: string) => void;
  onPetCat: (catId: string) => void;
  onQuickOpenPack: () => void;
};

type RenderEntry =
  | { key: string; kind: "item"; item: NookPlacedItem; x: number; y: number; z: number }
  | { key: string; kind: "cat"; cat: RoamingCatSpec; x: number; y: number; z: number };

export function NookStage({
  stageRef,
  svgRef,
  registerCatGroupRef,
  roomState,
  displayCats,
  hasOwnedCats,
  studyCatCount,
  unopenedPacks,
  catsVisual,
  fxItems,
  isDark,
  arranging,
  saveStatus,
  worldStyle,
  cameraAnimating,
  canPan,
  panThumbRatio,
  selectedItem,
  dragUi,
  toast,
  onSwitchScene,
  onStagePointerDown,
  onClearSelection,
  onStartMoveDrag,
  onToggleLampLit,
  onFlipItem,
  onStashItem,
  onSaveWallNote,
  onPetCat,
  onQuickOpenPack,
}: NookStageProps) {
  const itemMotionRefs = useRef<Map<string, SVGGElement>>(new Map());
  const lampIgniteRefs = useRef<Map<string, SVGCircleElement>>(new Map());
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

  const registerLampIgniteRef = useCallback((itemId: string, node: SVGCircleElement | null) => {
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

  const sortedEntries = useMemo(() => {
    const list: RenderEntry[] = [];
    for (const item of roomState.placed) {
      const pos = getItemRenderTransform(item, roomState.placed);
      if (pos) list.push({ key: item.id, kind: "item", item, ...pos });
    }
    for (const cat of displayCats) {
      const vis = catsVisual.byId[cat.id];
      const gx = vis?.depthGx ?? 2.25;
      const gy = vis?.depthGy ?? 3.22;
      const svgPt = floorToSvg(gx, gy);
      list.push({
        key: `cat:${cat.id}`,
        kind: "cat",
        cat,
        x: svgPt.x,
        y: svgPt.y,
        z: computeCatDepthZ(roomState.placed, gx, gy),
      });
    }
    list.sort((a, b) => a.z - b.z);
    return list;
  }, [catsVisual.byId, displayCats, roomState.placed]);

  const idleSelectionFootprint = useMemo(() => {
    if (!arranging || !selectedItem || dragUi?.preview) return null;
    const spec = NookCatalog[selectedItem.kind];
    if (
      selectedItem.layer === "wall" &&
      typeof selectedItem.col === "number" &&
      typeof selectedItem.wallY === "number"
    ) {
      return {
        type: "rect" as const,
        x: OBLIQUE_GRID.x0 + selectedItem.col * OBLIQUE_GRID.colW,
        y: selectedItem.wallY - 64,
        w: (spec.wCols ?? 1) * OBLIQUE_GRID.colW,
        h: 66,
      };
    }
    if (
      (selectedItem.layer === "floor" || selectedItem.layer === "rug") &&
      typeof selectedItem.gx === "number" &&
      typeof selectedItem.gy === "number"
    ) {
      const gw = spec.gw ?? 1;
      const gh = spec.gh ?? 1;
      const p0 = floorToSvg(selectedItem.gx, selectedItem.gy);
      const p1 = floorToSvg(selectedItem.gx + gw, selectedItem.gy);
      const p2 = floorToSvg(selectedItem.gx + gw, selectedItem.gy + gh);
      const p3 = floorToSvg(selectedItem.gx, selectedItem.gy + gh);
      return {
        type: "poly" as const,
        points: `${p0.x},${p0.y} ${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`,
      };
    }
    if (selectedItem.layer === "surface") {
      const pos = getItemRenderTransform(selectedItem, roomState.placed);
      if (pos) return { type: "surface" as const, cx: pos.x, cy: pos.y };
    }
    return null;
  }, [arranging, selectedItem, dragUi?.preview, roomState.placed]);

  const stageCopy = HACHIMI_STUDY_UI_COPY.stage;

  const catStatusText = useMemo(() => {
    if (!hasOwnedCats) {
      return `${displayCats[0]?.name ?? "糯米"} · ${stageCopy.catStatusPreviewSuffix}`;
    }
    if (displayCats.length === 0) {
      return stageCopy.catStatusEmptyStudy;
    }
    if (displayCats.length > 1) {
      return `${displayCats.map((c) => c.name).join(" · ")}（${displayCats.length} 只伴读中）`;
    }
    const lead = displayCats[0];
    const vis = catsVisual.byId[lead.id];
    if (vis?.eyeState === "happy" && vis.pose !== "play") {
      return `${lead.name} · ${stageCopy.catStatusPurring}`;
    }
    const poseLabel =
      vis?.pose === "sleep"
        ? stageCopy.catPoses.sleep
        : vis?.pose === "eat"
          ? stageCopy.catPoses.eat
          : vis?.pose === "play"
            ? stageCopy.catPoses.play
            : vis?.pose === "walk"
              ? stageCopy.catPoses.walk
              : stageCopy.catPoses.sit;
    return `${lead.name} · ${poseLabel}`;
  }, [catsVisual.byId, displayCats, hasOwnedCats, stageCopy]);

  const isInspectingItem = Boolean(arranging && selectedItem);

  return (
    <section className={styles.stageCol} aria-label={stageCopy.sectionAriaLabel}>
      <figure
        className={`${styles.paperPlate} ${styles.studyPlate}`}
        data-arranging={arranging ? "true" : "false"}
        data-lit-card=""
      >
        {/* Zero-Occlusion Pure Gallery Room Artwork */}
        <div
          ref={stageRef}
          className={styles.immersiveStage}
          data-pannable={canPan ? "true" : "false"}
          onPointerDown={onStagePointerDown}
        >
          <div
            className={styles.cameraWorld}
            data-animate={cameraAnimating ? "true" : "false"}
            style={worldStyle}
          >
            <svg
              ref={svgRef}
              className={styles.sceneSvg}
              viewBox="88 50 512 368"
              role="img"
              aria-label={stageCopy.svgAriaLabel}
            >
              <NookSvgDefs prefix="nook-room" />

              <NookRoomShellGraphic
                prefix="nook-room"
                wallpaperId={roomState.wallpaperId}
                flooringId={roomState.flooringId}
                isDark={isDark}
              />

              <NookGridGuidesGraphic visible={arranging} />

              <NookLightingGraphic
                prefix="nook-room"
                placed={roomState.placed}
                isDark={isDark}
                mode="floor"
              />

              {/* Dashed Selection / Drag Snap Footprint Layer */}
              <g pointerEvents="none">
                {dragUi?.preview ? (
                  dragUi.preview.previewType === "poly" ? (
                    <polygon
                      points={dragUi.preview.points}
                      fill={dragUi.preview.ok ? "#38594e" : "#c84b38"}
                      fillOpacity={0.14}
                      stroke={dragUi.preview.ok ? "#38594e" : "#c84b38"}
                      strokeWidth={2}
                      strokeDasharray="5.5 3.8"
                      className={snapPulseClass}
                    />
                  ) : dragUi.preview.previewType === "rect" ? (
                    <rect
                      x={dragUi.preview.x}
                      y={dragUi.preview.y}
                      width={dragUi.preview.w}
                      height={dragUi.preview.h}
                      rx={6}
                      fill={dragUi.preview.ok ? "#38594e" : "#c84b38"}
                      fillOpacity={0.14}
                      stroke={dragUi.preview.ok ? "#38594e" : "#c84b38"}
                      strokeWidth={1.9}
                      strokeDasharray="5.5 3.8"
                      className={snapPulseClass}
                    />
                  ) : (
                    <g>
                      <circle
                        cx={dragUi.preview.cx}
                        cy={dragUi.preview.cy - 6}
                        r={18}
                        fill="#38594e"
                        fillOpacity={0.16}
                        stroke="#38594e"
                        strokeWidth={1.8}
                        strokeDasharray="4 3"
                        className={snapPulseClass}
                      />
                      <g transform={`translate(${dragUi.preview.cx} ${dragUi.preview.cy - 6})`}>
                        <circle
                          cx={0}
                          cy={0}
                          r={18}
                          fill="none"
                          stroke="#38594e"
                          strokeWidth={1.5}
                          className={snapRingClass}
                        />
                      </g>
                    </g>
                  )
                ) : idleSelectionFootprint ? (
                  idleSelectionFootprint.type === "poly" ? (
                    <polygon
                      points={idleSelectionFootprint.points}
                      fill="#b87d32"
                      fillOpacity={0.07}
                      stroke="#b87d32"
                      strokeWidth={1.8}
                      strokeDasharray="5.5 3.8"
                      className={artStyles.idleSelection}
                    />
                  ) : idleSelectionFootprint.type === "rect" ? (
                    <rect
                      x={idleSelectionFootprint.x}
                      y={idleSelectionFootprint.y}
                      width={idleSelectionFootprint.w}
                      height={idleSelectionFootprint.h}
                      rx={6}
                      fill="#b87d32"
                      fillOpacity={0.07}
                      stroke="#b87d32"
                      strokeWidth={1.7}
                      strokeDasharray="5.5 3.8"
                      className={artStyles.idleSelection}
                    />
                  ) : (
                    <circle
                      cx={idleSelectionFootprint.cx}
                      cy={idleSelectionFootprint.cy - 6}
                      r={18}
                      fill="none"
                      stroke="#b87d32"
                      strokeWidth={1.6}
                      strokeDasharray="4.5 3"
                      className={artStyles.idleSelection}
                    />
                  )
                ) : null}
              </g>

              {/* Y-Sorted Furniture & Up to 3 Co-Living Companion Cats */}
              <g stroke="#46392e" strokeWidth={1.3} strokeLinejoin="round" strokeLinecap="round">
                {sortedEntries.map((entry) => {
                  if (entry.kind === "cat") {
                    const vis = catsVisual.byId[entry.cat.id];
                    const tpl = getCatTemplate(entry.cat.templateCode);
                    return (
                      <g
                        key={entry.key}
                        ref={(node) => registerCatGroupRef(entry.cat.id, node)}
                        className={styles.svgItem}
                        pointerEvents={arranging ? "none" : "auto"}
                        opacity={arranging ? 0.78 : 1}
                        transform={`translate(${entry.x} ${entry.y})`}
                        onPointerDown={(e) => {
                          if (arranging) return;
                          e.stopPropagation();
                          onPetCat(entry.cat.id);
                        }}
                      >
                        <NookCatGraphic
                          pose={vis?.pose ?? "sit"}
                          eyeState={vis?.eyeState ?? "open"}
                          dir={vis?.dir ?? 1}
                          artStyle={entry.cat.artStyle}
                          coat={tpl.coat}
                          craft={entry.cat.craft ?? tpl.craft}
                          showTeaser={Boolean(vis?.teaserActive)}
                          spriteUrl={entry.cat.spriteUrl}
                          sprites={entry.cat.sprites}
                          isDark={isDark}
                          phaseSeed={entry.cat.id}
                          reactionPulse={vis?.reactionPulse ?? null}
                        />
                      </g>
                    );
                  }

                  const { item, x, y } = entry;
                  const spec = NookCatalog[item.kind];
                  const isDragging = dragUi?.draggingId === item.id;
                  const isSurfaceTarget = dragUi?.surfaceParentId === item.id;
                  const surfaceY = spec.surfaceOffsetY || -24;
                  return (
                    <g
                      key={item.id}
                      className={styles.svgItem}
                      data-arranging={arranging ? "true" : "false"}
                      data-dragging={isDragging ? "true" : "false"}
                      transform={`translate(${x} ${y}) scale(${item.flipX ? -1 : 1} 1)`}
                      onPointerDown={(e) => onStartMoveDrag(e, item)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <g
                        ref={(node) => registerItemMotionRef(item.id, node)}
                        className={
                          isDragging
                            ? `${artStyles.itemMotion} ${artStyles.itemDragging}`
                            : artStyles.itemMotion
                        }
                      >
                        <NookItemGraphic
                          kind={item.kind}
                          prefix="nook-room"
                          isDark={isDark}
                          lit={item.lit !== false}
                          bowlFish={item.kind === "ceramic_bowl" ? catsVisual.bowlFishVisual : 0}
                          animated
                        />
                      </g>
                      {isSurfaceTarget ? (
                        <g pointerEvents="none">
                          <ellipse
                            cx={0}
                            cy={surfaceY}
                            rx={34}
                            ry={11}
                            fill="#38594e"
                            fillOpacity={0.18}
                            stroke="#38594e"
                            strokeWidth={1.6}
                            strokeDasharray="4 3"
                            className={snapPulseClass}
                          />
                          <g transform={`translate(0 ${surfaceY})`}>
                            <ellipse
                              cx={0}
                              cy={0}
                              rx={34}
                              ry={11}
                              fill="none"
                              stroke="#38594e"
                              strokeWidth={1.4}
                              className={snapRingClass}
                            />
                          </g>
                        </g>
                      ) : null}
                    </g>
                  );
                })}
              </g>

              <NookLightingGraphic
                prefix="nook-room"
                placed={roomState.placed}
                isDark={isDark}
                mode="halos"
                registerLampIgniteRef={registerLampIgniteRef}
              />

              {/* Floating Pet / Feed / Teaser FX & Micro-Particles */}
              <g pointerEvents="none">
                {fxItems.map((fx) => (
                  <g key={fx.id} transform={`translate(${fx.x.toFixed(1)} ${(fx.y - 34).toFixed(1)})`}>
                    {fx.tone === "pet" ? (
                      <>
                        <path
                          d="M0 1.4 C0 -0.2 -2.6 -0.6 -2.6 1.2 C-2.6 2.8 0 4.2 0 4.2 C0 4.2 2.6 2.8 2.6 1.2 C2.6 -0.6 0 -0.2 0 1.4 Z"
                          fill="#e06b57"
                          className={artStyles.fxParticleA}
                        />
                        <path
                          d="M0 -2.6 L0.9 -0.9 L2.6 0 L0.9 0.9 L0 2.6 L-0.9 0.9 L-2.6 0 L-0.9 -0.9 Z"
                          fill="#f0c164"
                          className={artStyles.fxParticleB}
                        />
                        <circle cx={0} cy={0} r={1.8} fill="#f2a999" className={artStyles.fxParticleC} />
                      </>
                    ) : fx.tone === "feed" ? (
                      <>
                        <path
                          d="M0 -2.8 L1 -1 L2.8 0 L1 1 L0 2.8 L-1 1 L-2.8 0 L-1 -1 Z"
                          fill="#e8ad4a"
                          className={artStyles.fxParticleA}
                        />
                        <circle cx={0} cy={0} r={2} fill="#f4cb77" className={artStyles.fxParticleB} />
                        <path
                          d="M0 -2.2 L0.8 -0.8 L2.2 0 L0.8 0.8 L0 2.2 L-0.8 0.8 L-2.2 0 L-0.8 -0.8 Z"
                          fill="#d98952"
                          className={artStyles.fxParticleC}
                        />
                      </>
                    ) : (
                      <>
                        <path
                          d="M0 -2.6 L0.9 -0.9 L2.6 0 L0.9 0.9 L0 2.6 L-0.9 0.9 L-2.6 0 L-0.9 -0.9 Z"
                          fill="#d97f5c"
                          className={artStyles.fxParticleA}
                        />
                        <path
                          d="M0 -2.2 L0.8 -0.8 L2.2 0 L0.8 0.8 L0 2.2 L-0.8 0.8 L-2.2 0 L-0.8 -0.8 Z"
                          fill="#eab863"
                          className={artStyles.fxParticleB}
                        />
                        <circle cx={0} cy={0} r={1.7} fill="#c84b38" className={artStyles.fxParticleC} />
                      </>
                    )}
                    <text
                      x={0}
                      y={0}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="600"
                      fill="#c84b38"
                      className={artStyles.floatFx}
                    >
                      {fx.text}
                    </text>
                  </g>
                ))}
              </g>
            </svg>
          </div>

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
        <figcaption
          className={styles.museumColophon}
          data-inspecting={isInspectingItem ? "true" : "false"}
        >
          {isInspectingItem && selectedItem ? (
            <div className={styles.inlineInspector}>
              <div className={styles.inspectorTop}>
                <div className={styles.inspectorTitle}>
                  <span className={styles.inspectorDot} />
                  <span className={styles.inspectorItemName}>
                    {NookCatalog[selectedItem.kind].name}
                  </span>
                  <span className={styles.inspectorMeta}>
                    {selectedItem.layer === "wall"
                      ? stageCopy.inspectorLayers.wall
                      : selectedItem.layer === "rug"
                        ? stageCopy.inspectorLayers.rug
                        : selectedItem.layer === "surface"
                          ? stageCopy.inspectorLayers.surface
                          : stageCopy.inspectorLayers.floor}
                  </span>
                </div>

                <div className={styles.inspectorActions}>
                  {NookCatalog[selectedItem.kind].isLamp ? (
                    <PullCordSwitch
                      lit={selectedItem.lit !== false}
                      onLabel={stageCopy.lampTurnOn}
                      offLabel={stageCopy.lampTurnOff}
                      onToggle={() => onToggleLampLit(selectedItem.id)}
                    />
                  ) : null}
                  <button
                    type="button"
                    className={styles.inspActionBtn}
                    onClick={() => onFlipItem(selectedItem.id)}
                  >
                    <NookIcon name="flip" size={13} />
                    <span>{cleanCopy(stageCopy.flipBtn)}</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.inspActionBtn} ${styles.inspActionDanger}`}
                    onClick={() => onStashItem(selectedItem.id)}
                  >
                    <NookIcon name="stash" size={13} />
                    <span>{cleanCopy(stageCopy.stashBtn)}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.inspCloseBtn}
                    aria-label="取消选中家具"
                    onClick={onClearSelection}
                  >
                    <NookIcon name="close" size={12} />
                  </button>
                </div>
              </div>

              {NookCatalog[selectedItem.kind].isNote ? (
                <WallNoteForm
                  key={`${selectedItem.id}:${selectedItem.noteText ?? ""}`}
                  itemId={selectedItem.id}
                  initialText={selectedItem.noteText || DEFAULT_NOTE_TEXT}
                  onSave={onSaveWallNote}
                />
              ) : null}
            </div>
          ) : (
            <>
              <div className={styles.colophonLeft}>
                <span
                  className={styles.breathOrb}
                  data-arranging={arranging ? "true" : "false"}
                  aria-hidden="true"
                >
                  <span className={styles.breathRingOuter} />
                  <span className={styles.breathRingInner} />
                  <span className={styles.breathCore} />
                </span>
                <span className={styles.colophonText}>
                  {arranging
                    ? saveStatus === "saving"
                      ? stageCopy.savingHint
                      : stageCopy.arrangingHint
                    : catStatusText}
                </span>
              </div>

              <div className={styles.colophonRight}>
                {!hasOwnedCats && unopenedPacks > 0 && !arranging ? (
                  <button
                    type="button"
                    className={styles.colophonActionLink}
                    onClick={onQuickOpenPack}
                  >
                    <span>拆开首包结缘</span>
                    <NookIcon name="chevronRight" size={13} />
                  </button>
                ) : (
                  <span className={styles.colophonQuietNote}>
                    {arranging ? "拖入网格自动吸附" : "轻触画中小猫或灯具可互动"}
                  </span>
                )}
              </div>
            </>
          )}
        </figcaption>
      </figure>
    </section>
  );
}
