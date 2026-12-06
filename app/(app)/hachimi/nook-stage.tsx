"use client";

import type React from "react";
import { useMemo, useState } from "react";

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
  floorToSvg,
  getItemRenderTransform,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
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
  svgRef: React.RefObject<SVGSVGElement | null>;
  roomState: NookRoomState;
  isDark: boolean;
  arranging: boolean;
  selectedItem: NookPlacedItem | null;
  dragUi: DragUiState | null;
  toast: { msg: string; tone: "neutral" | "ok" | "error" } | null;
  onClearSelection: () => void;
  onStartMoveDrag: (e: React.PointerEvent<SVGGElement>, item: NookPlacedItem) => void;
  onToggleLampLit: (id: string) => void;
  onFlipItem: (id: string) => void;
  onStashItem: (id: string) => void;
  onSaveWallNote: (id: string, text: string) => void;
};

export function NookStage({
  svgRef,
  roomState,
  isDark,
  arranging,
  selectedItem,
  dragUi,
  toast,
  onClearSelection,
  onStartMoveDrag,
  onToggleLampLit,
  onFlipItem,
  onStashItem,
  onSaveWallNote,
}: NookStageProps) {
  const sortedItems = useMemo(() => {
    const list: Array<{ item: NookPlacedItem; x: number; y: number; z: number }> = [];
    for (const item of roomState.placed) {
      const pos = getItemRenderTransform(item, roomState.placed);
      if (pos) list.push({ item, ...pos });
    }
    list.sort((a, b) => a.z - b.z);
    return list;
  }, [roomState.placed]);

  // Compute dashed selection polygon/rect when selected idle (no bottom circle!)
  const idleSelectionFootprint = useMemo(() => {
    if (!arranging || !selectedItem || dragUi?.preview) return null;
    const spec = NookCatalog[selectedItem.kind];
    if (selectedItem.layer === "wall" && typeof selectedItem.col === "number" && typeof selectedItem.wallY === "number") {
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

  const captionInfo = useMemo(() => {
    if (roomState.activePreset === "read_corner") {
      return {
        title: "窗边阅读角",
        desc: "拱窗下铺着暖编织毯与扶手椅，边桌上摊开今日日记，前方留出一整片阳光空地。",
      };
    }
    if (roomState.activePreset === "study_corner") {
      return {
        title: "书桌写作角",
        desc: "原木写作桌与墙挂隔板收在光线充沛的一角，猫软垫与小食碗就在手边。",
      };
    }
    return {
      title: "我的手账书房小窝",
      desc: arranging
        ? "拖入下方家具到地板格子或后墙，也可直接将小物叠放到书桌、边桌与墙面隔板上。"
        : "点「布置房间」可自由拖拽、切换墙纸地板或从鱼干铺解锁新家具；夜晚点击灯具可开关暖光。",
    };
  }, [arranging, roomState.activePreset]);

  return (
    <section className={styles.stageCol} aria-label="手账风书房小窝画布区">
      <figure className={styles.paperPlate} data-arranging={arranging ? "true" : "false"}>
        <svg
          ref={svgRef}
          className={styles.sceneSvg}
          viewBox="73 41 657 404"
          role="img"
          aria-label="可布置手绘斜角剖面小屋"
          onClick={() => {
            if (arranging) onClearSelection();
          }}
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

          {/* Placed Furniture & Stacked Props */}
          <g stroke="#46392e" strokeWidth={1.32} strokeLinejoin="round" strokeLinecap="round">
            {sortedItems.map(({ item, x, y }) => {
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
        </svg>

        {toast ? (
          <div className={styles.stageToast} data-tone={toast.tone}>
            {toast.msg}
          </div>
        ) : null}

        <figcaption className={styles.plateCaption}>
          <div className={styles.captionMeta}>
            <div className={styles.captionRow}>
              <h2 className={styles.sceneTitle}>{captionInfo.title}</h2>
              <p className={styles.sceneDesc}>{captionInfo.desc}</p>
            </div>
          </div>
          <span className={styles.countBadge}>已摆 {roomState.placed.length} 件</span>
        </figcaption>
      </figure>

      {/* Selected Item Inspector Bar */}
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
                ↔ 左右朝向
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
