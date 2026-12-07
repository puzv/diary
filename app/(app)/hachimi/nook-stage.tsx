"use client";

import type React from "react";
import { useMemo, useState } from "react";

import artStyles from "@/components/companion/nook-art.module.css";
import { NookCatGraphic } from "@/components/companion/nook-cat-art";
import {
  NookGridGuidesGraphic,
  NookItemGraphic,
  NookLightingGraphic,
  NookRoomShellGraphic,
  NookSvgDefs,
} from "@/components/companion/nook-decor-art";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  DEFAULT_NOTE_TEXT,
  MAX_NOTE_LENGTH,
  MAX_STUDY_CATS,
  NookCatalog,
  type NookPlacedItem,
  type NookRoomState,
  OBLIQUE_GRID,
  type RoamingCatSpec,
  STUDY_DAILY_FEED_LIMIT,
  STUDY_FEED_FISH_COST,
  type StudyFeedAvailability,
  computeCatDepthZ,
  floorToSvg,
  getCatTemplate,
  getItemRenderTransform,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import type { FloatingFx, StudyCatsVisualState } from "./use-companion-cat";
import type { NookZoomMode } from "./use-nook-camera";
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
      <button type="submit" className={styles.inspBtn}>
        {HACHIMI_STUDY_UI_COPY.stage.wallNoteSaveBtn}
      </button>
    </form>
  );
}

function formatCooldownShort(ms: number): string {
  const mins = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h${m > 0 ? `${m}m` : ""}` : `${m}m`;
}

type NookStageProps = {
  stageRef: React.RefObject<HTMLDivElement | null>;
  svgRef: React.RefObject<SVGSVGElement | null>;
  registerCatGroupRef: (catId: string, node: SVGGElement | null) => void;
  roomState: NookRoomState;
  displayCats: readonly RoamingCatSpec[];
  hasOwnedCats: boolean;
  studyCatCount: number;
  cafeJarFish: number;
  unopenedPacks: number;
  catsVisual: StudyCatsVisualState;
  fxItems: readonly FloatingFx[];
  feedAvailability: StudyFeedAvailability;
  feedBusy: boolean;
  isDark: boolean;
  arranging: boolean;
  saveStatus: "idle" | "saving" | "saved" | "error";
  zoomMode: NookZoomMode;
  worldStyle: React.CSSProperties;
  cameraAnimating: boolean;
  canPan: boolean;
  panThumbRatio: number;
  selectedItem: NookPlacedItem | null;
  dragUi: DragUiState | null;
  toast: { msg: string; tone: "neutral" | "ok" | "error" } | null;
  onSwitchScene: (scene: "study" | "cafe") => void;
  onStagePointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onSelectZoomMode: (mode: NookZoomMode) => void;
  onToggleArrange: () => void;
  onStartMoveDrag: (e: React.PointerEvent<SVGGElement>, item: NookPlacedItem) => void;
  onToggleLampLit: (id: string) => void;
  onFlipItem: (id: string) => void;
  onStashItem: (id: string) => void;
  onSaveWallNote: (id: string, text: string) => void;
  onPetCat: (catId: string) => void;
  onFeedStudy: () => void;
  onTriggerTeaser: () => void;
  onInspectActiveCat: () => void;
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
  cafeJarFish,
  unopenedPacks,
  catsVisual,
  fxItems,
  feedAvailability,
  feedBusy,
  isDark,
  arranging,
  saveStatus,
  zoomMode,
  worldStyle,
  cameraAnimating,
  canPan,
  panThumbRatio,
  selectedItem,
  dragUi,
  toast,
  onSwitchScene,
  onStagePointerDown,
  onSelectZoomMode,
  onToggleArrange,
  onStartMoveDrag,
  onToggleLampLit,
  onFlipItem,
  onStashItem,
  onSaveWallNote,
  onPetCat,
  onFeedStudy,
  onTriggerTeaser,
  onInspectActiveCat,
  onQuickOpenPack,
}: NookStageProps) {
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

  const feedBtnLabel = useMemo(() => {
    if (!hasOwnedCats) return stageCopy.feedPreviewBtn;
    if (studyCatCount === 0) return stageCopy.feedEmptyBtn;
    if (feedBusy) return stageCopy.feedBusyBtn;
    if (feedAvailability.reason === "daily_limit") {
      return `✓ 已喂饱 (${STUDY_DAILY_FEED_LIMIT}/${STUDY_DAILY_FEED_LIMIT})`;
    }
    if (feedAvailability.reason === "cooldown") {
      return `⏳ ${formatCooldownShort(feedAvailability.cooldownRemainingMs)} (${feedAvailability.usedToday}/${STUDY_DAILY_FEED_LIMIT})`;
    }
    return `🐟 喂鱼饼 -${STUDY_FEED_FISH_COST}🐟 (${feedAvailability.usedToday}/${STUDY_DAILY_FEED_LIMIT})`;
  }, [feedAvailability, feedBusy, hasOwnedCats, stageCopy, studyCatCount]);

  return (
    <section className={styles.stageCol} aria-label={stageCopy.sectionAriaLabel}>
      <figure className={styles.paperPlate} data-arranging={arranging ? "true" : "false"}>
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
                    />
                  ) : (
                    <circle
                      cx={dragUi.preview.cx}
                      cy={dragUi.preview.cy - 6}
                      r={18}
                      fill="#38594e"
                      fillOpacity={0.16}
                      stroke="#38594e"
                      strokeWidth={1.8}
                      strokeDasharray="4 3"
                    />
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
                        />
                      </g>
                    );
                  }

                  const { item, x, y } = entry;
                  const spec = NookCatalog[item.kind];
                  const isDragging = dragUi?.draggingId === item.id;
                  const isSurfaceTarget = dragUi?.surfaceParentId === item.id;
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
                      <NookItemGraphic
                        kind={item.kind}
                        prefix="nook-room"
                        isDark={isDark}
                        lit={item.lit !== false}
                        bowlFish={item.kind === "ceramic_bowl" ? catsVisual.bowlFishVisual : 0}
                      />
                      {isSurfaceTarget ? (
                        <ellipse
                          cx={0}
                          cy={spec.surfaceOffsetY || -24}
                          rx={34}
                          ry={11}
                          fill="#38594e"
                          fillOpacity={0.18}
                          stroke="#38594e"
                          strokeWidth={1.6}
                          strokeDasharray="4 3"
                        />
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
              />

              {/* Floating Pet / Feed FX */}
              <g pointerEvents="none">
                {fxItems.map((fx) => (
                  <text
                    key={fx.id}
                    x={fx.x}
                    y={fx.y - 34}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="600"
                    fill="#c84b38"
                    className={artStyles.floatFx}
                  >
                    {fx.text}
                  </text>
                ))}
              </g>
            </svg>
          </div>

          {/* Empty Study Guidance Banner when all owned cats are dispatched away */}
          {hasOwnedCats && studyCatCount === 0 && !arranging ? (
            <div className={styles.emptyStudyBanner}>
              <span>{stageCopy.emptyStudyMsg}</span>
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

          {/* Top-Corner Controls: Dual-Scene Switcher + Camera & Arrange */}
          <div className={styles.stageCorners}>
            <div className={styles.sceneSwitch} role="tablist" aria-label="书房与街角猫咖切换">
              <button
                type="button"
                className={styles.sceneOpt}
                data-active="true"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <span>
                  🏡 <span className={styles.hideSmInline}>伴读</span>书房 ({studyCatCount}/{MAX_STUDY_CATS})
                </span>
              </button>
              <button
                type="button"
                className={styles.sceneOpt}
                data-active="false"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onSwitchScene("cafe")}
              >
                <span>
                  ☕ <span className={styles.hideSmInline}>街角</span>猫咖
                </span>
                {cafeJarFish > 0 ? <span className={styles.jarDot}>+{cafeJarFish}🐟</span> : null}
              </button>
            </div>

            <div className={styles.studyRightCtrls}>
              <div className={styles.camSeg} role="group" aria-label={stageCopy.zoomAriaLabel}>
                <button
                  type="button"
                  className={styles.camOpt}
                  data-active={zoomMode === "closeup" ? "true" : "false"}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onSelectZoomMode("closeup")}
                >
                  {stageCopy.zoomCloseup}
                </button>
                <button
                  type="button"
                  className={styles.camOpt}
                  data-active={zoomMode === "overview" ? "true" : "false"}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onSelectZoomMode("overview")}
                >
                  {stageCopy.zoomOverview}
                </button>
              </div>

              <button
                type="button"
                className={styles.arrangeChip}
                data-active={arranging ? "true" : "false"}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onToggleArrange}
              >
                {arranging ? stageCopy.arrangeDone : stageCopy.arrangeStart}
              </button>
            </div>
          </div>

          {toast ? (
            <div className={styles.stageToast} data-tone={toast.tone}>
              {toast.msg}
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

        {/* Bottom Companion Dock */}
        <figcaption className={styles.playDock}>
          <div className={styles.statusMeta}>
            <span className={styles.statusDot} />
            <span className={styles.statusText}>
              {arranging
                ? saveStatus === "saving"
                  ? stageCopy.savingHint
                  : stageCopy.arrangingHint
                : catStatusText}
            </span>
          </div>
          <div className={styles.dockBtns}>
            <button
              type="button"
              className={styles.dockActionBtn}
              disabled={feedBusy || (hasOwnedCats && (studyCatCount === 0 || !feedAvailability.canFeed))}
              onClick={onFeedStudy}
              title={stageCopy.feedTooltip}
            >
              {feedBtnLabel}
            </button>
            <button type="button" className={styles.dockActionBtn} onClick={onTriggerTeaser}>
              {stageCopy.teaserBtn}
            </button>
            {hasOwnedCats ? (
              <button type="button" className={styles.dockActionBtn} onClick={onInspectActiveCat}>
                {stageCopy.catCardBtn}
              </button>
            ) : unopenedPacks > 0 ? (
              <button type="button" className={styles.dockActionBtn} onClick={onQuickOpenPack}>
                {stageCopy.openPackBtn}
              </button>
            ) : null}
          </div>
        </figcaption>
      </figure>

      {/* Selected Item Inspector Bar (Only when Arranging) */}
      {arranging && selectedItem ? (
        <div className={styles.inspectorBar}>
          <div className={styles.inspectorTop}>
            <div className={styles.inspectorTitle}>
              <span className={styles.inspectorDot} />
              <span>{NookCatalog[selectedItem.kind].name}</span>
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
                <button
                  type="button"
                  className={styles.inspBtn}
                  onClick={() => onToggleLampLit(selectedItem.id)}
                >
                  💡 {selectedItem.lit === false ? stageCopy.lampTurnOn : stageCopy.lampTurnOff}
                </button>
              ) : null}
              <button
                type="button"
                className={styles.inspBtn}
                onClick={() => onFlipItem(selectedItem.id)}
              >
                {stageCopy.flipBtn}
              </button>
              <button
                type="button"
                className={styles.inspStashBtn}
                onClick={() => onStashItem(selectedItem.id)}
              >
                {stageCopy.stashBtn}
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
      ) : null}
    </section>
  );
}
