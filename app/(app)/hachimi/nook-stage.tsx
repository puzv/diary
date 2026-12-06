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
import { type CatVisualState, type FloatingFx, INITIAL_CAT_POS } from "./use-companion-cat";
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
        placeholder="记一句想挂在墙上的话…"
        aria-label="墙面日记便签内容"
      />
      <button type="submit" className={styles.inspBtn}>
        更新便签
      </button>
    </form>
  );
}

type NookStageProps = {
  stageRef: React.RefObject<HTMLDivElement | null>;
  svgRef: React.RefObject<SVGSVGElement | null>;
  catGroupRef: React.RefObject<SVGGElement | null>;
  roomState: NookRoomState;
  residentCat: RoamingCatSpec;
  hasOwnedActiveCat: boolean;
  unopenedPacks: number;
  catVisual: CatVisualState;
  fxItems: readonly FloatingFx[];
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
  onStagePointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onSelectZoomMode: (mode: NookZoomMode) => void;
  onToggleArrange: () => void;
  onStartMoveDrag: (e: React.PointerEvent<SVGGElement>, item: NookPlacedItem) => void;
  onToggleLampLit: (id: string) => void;
  onFlipItem: (id: string) => void;
  onStashItem: (id: string) => void;
  onSaveWallNote: (id: string, text: string) => void;
  onPetCat: () => void;
  onFeedPreview: () => void;
  onTriggerTeaser: () => void;
  onInspectActiveCat: () => void;
  onQuickOpenPack: () => void;
};

type RenderEntry =
  | { key: string; kind: "item"; item: NookPlacedItem; x: number; y: number; z: number }
  | { key: string; kind: "cat"; x: number; y: number; z: number };

const INITIAL_CAT_SVG = floorToSvg(INITIAL_CAT_POS.gx, INITIAL_CAT_POS.gy);

export function NookStage({
  stageRef,
  svgRef,
  catGroupRef,
  roomState,
  residentCat,
  hasOwnedActiveCat,
  unopenedPacks,
  catVisual,
  fxItems,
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
  onStagePointerDown,
  onSelectZoomMode,
  onToggleArrange,
  onStartMoveDrag,
  onToggleLampLit,
  onFlipItem,
  onStashItem,
  onSaveWallNote,
  onPetCat,
  onFeedPreview,
  onTriggerTeaser,
  onInspectActiveCat,
  onQuickOpenPack,
}: NookStageProps) {
  const catTemplate = useMemo(
    () => getCatTemplate(residentCat.templateCode),
    [residentCat.templateCode],
  );

  const sortedEntries = useMemo(() => {
    const list: RenderEntry[] = [];
    for (const item of roomState.placed) {
      const pos = getItemRenderTransform(item, roomState.placed);
      if (pos) list.push({ key: item.id, kind: "item", item, ...pos });
    }
    list.push({
      key: "__companion_cat__",
      kind: "cat",
      x: INITIAL_CAT_SVG.x,
      y: INITIAL_CAT_SVG.y,
      z: computeCatDepthZ(roomState.placed, catVisual.depthGx, catVisual.depthGy),
    });
    list.sort((a, b) => a.z - b.z);
    return list;
  }, [catVisual.depthGx, catVisual.depthGy, roomState.placed]);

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

  const catStatusText = useMemo(() => {
    const nameLabel = hasOwnedActiveCat ? residentCat.name : `${residentCat.name} · 试住`;
    if (catVisual.eyeState === "happy" && catVisual.pose !== "play") {
      return `${nameLabel} · 眯眼打呼噜中`;
    }
    const poseLabel =
      catVisual.pose === "sleep"
        ? "趴垫小憩中"
        : catVisual.pose === "eat"
          ? "低头吃鱼饼"
          : catVisual.pose === "play"
            ? "追羽毛逗猫棒"
            : catVisual.pose === "walk"
              ? "巡视书房中"
              : "窗光陪伴中";
    return `${nameLabel} · ${poseLabel}`;
  }, [catVisual.eyeState, catVisual.pose, hasOwnedActiveCat, residentCat.name]);

  return (
    <section className={styles.stageCol} aria-label="手账风书房小窝画布区">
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
              aria-label="可布置手绘斜角剖面小屋"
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

              {/* Dashed Selection / Drag Snap Footprint Layer (Renders flat UNDER furniture) */}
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

              {/* Y-Sorted Furniture & Resident Companion Cat */}
              <g stroke="#46392e" strokeWidth={1.3} strokeLinejoin="round" strokeLinecap="round">
                {sortedEntries.map((entry) => {
                  if (entry.kind === "cat") {
                    return (
                      <g
                        key={entry.key}
                        ref={catGroupRef}
                        className={styles.svgItem}
                        pointerEvents={arranging ? "none" : "auto"}
                        opacity={arranging ? 0.78 : 1}
                        transform={`translate(${entry.x} ${entry.y})`}
                        onPointerDown={(e) => {
                          if (arranging) return;
                          e.stopPropagation();
                          onPetCat();
                        }}
                      >
                        <NookCatGraphic
                          pose={catVisual.pose}
                          eyeState={catVisual.eyeState}
                          dir={catVisual.dir}
                          artStyle={residentCat.artStyle}
                          coat={catTemplate.coat}
                          craft={residentCat.craft ?? catTemplate.craft}
                          showTeaser={catVisual.teaserActive}
                          spriteUrl={residentCat.spriteUrl}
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
                        bowlFish={item.kind === "ceramic_bowl" ? catVisual.bowlFishVisual : 0}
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

          {/* Minimal Top-Corner Controls */}
          <div className={styles.stageCorners}>
            <div className={styles.camSeg} role="group" aria-label="镜头缩放切换">
              <button
                type="button"
                className={styles.camOpt}
                data-active={zoomMode === "closeup" ? "true" : "false"}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onSelectZoomMode("closeup")}
              >
                近景
              </button>
              <button
                type="button"
                className={styles.camOpt}
                data-active={zoomMode === "overview" ? "true" : "false"}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onSelectZoomMode("overview")}
              >
                全景
              </button>
            </div>

            <button
              type="button"
              className={styles.arrangeChip}
              data-active={arranging ? "true" : "false"}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onToggleArrange}
            >
              {arranging ? "✓ 完成布置" : "✨ 布置"}
            </button>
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

        {/* Clean Bottom Companion Dock */}
        <figcaption className={styles.playDock}>
          <div className={styles.statusMeta}>
            <span className={styles.statusDot} />
            <span className={styles.statusText}>
              {arranging
                ? saveStatus === "saving"
                  ? "正在保存书房布置…"
                  : "拖拽家具微调位置 · 小猫会自动让路"
                : catStatusText}
            </span>
          </div>
          <div className={styles.dockBtns}>
            <button type="button" className={styles.dockActionBtn} onClick={onFeedPreview}>
              🐟 喂鱼饼
            </button>
            <button type="button" className={styles.dockActionBtn} onClick={onTriggerTeaser}>
              🪶 逗猫
            </button>
            {hasOwnedActiveCat ? (
              <button type="button" className={styles.dockActionBtn} onClick={onInspectActiveCat}>
                🃏 猫卡
              </button>
            ) : unopenedPacks > 0 ? (
              <button type="button" className={styles.dockActionBtn} onClick={onQuickOpenPack}>
                🎁 拆包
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
                  ? "墙面装饰"
                  : selectedItem.layer === "rug"
                    ? "编织地毯"
                    : selectedItem.layer === "surface"
                      ? "桌面叠放"
                      : "地面家具"}
              </span>
            </div>
            <div className={styles.inspectorActions}>
              {NookCatalog[selectedItem.kind].isLamp ? (
                <button
                  type="button"
                  className={styles.inspBtn}
                  onClick={() => onToggleLampLit(selectedItem.id)}
                >
                  💡 {selectedItem.lit === false ? "开灯" : "关灯"}
                </button>
              ) : null}
              <button
                type="button"
                className={styles.inspBtn}
                onClick={() => onFlipItem(selectedItem.id)}
              >
                ↔ 朝向
              </button>
              <button
                type="button"
                className={styles.inspStashBtn}
                onClick={() => onStashItem(selectedItem.id)}
              >
                📥 收回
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
