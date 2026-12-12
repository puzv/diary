"use client";

import type React from "react";

import artStyles from "@/components/companion/nook-art.module.css";
import { NookItemGraphic } from "@/components/companion/nook-decor-art";
import {
  NookCatalog,
  type NookPlacedItem,
  type NookWallSide,
  STUDY_3D,
  normalizeWallSide,
  wallToLocalPx,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import type { DragUiState } from "./use-nook-drag";

const BACK_WALL_COLS = Array.from({ length: STUDY_3D.cols + 1 }, (_, i) => i);
const SIDE_WALL_COLS = [0, 1, 2, 3, 4, 5, STUDY_3D.sideWallCols];
const WALL_GUIDE_YS = [88, 146, 198];

export function NookStageWallPlane({
  side,
  items,
  wallFallbackBg,
  wallSpriteUrl,
  surfaceFilter,
  isDark,
  arranging,
  dragUi,
  selectedItem,
  snapPulseClass,
  registerItemMotionRef,
  onStartMoveDrag,
}: {
  side: NookWallSide;
  items: readonly NookPlacedItem[];
  wallFallbackBg: string;
  wallSpriteUrl?: string;
  surfaceFilter: string;
  isDark: boolean;
  arranging: boolean;
  dragUi: DragUiState | null;
  selectedItem: NookPlacedItem | null;
  snapPulseClass: string;
  registerItemMotionRef: (itemId: string, node: SVGGElement | null) => void;
  onStartMoveDrag: (e: React.PointerEvent<Element>, item: NookPlacedItem) => void;
}) {
  const isBack = side === "back";
  const planeW = isBack ? STUDY_3D.roomW : STUDY_3D.roomD;
  const colStops = isBack ? BACK_WALL_COLS : SIDE_WALL_COLS;
  const unit = isBack ? STUDY_3D.tileW : STUDY_3D.tileD;

  const dragWallPreview =
    dragUi?.preview?.layer === "wall" && dragUi.preview.wallSide === side ? dragUi.preview : null;
  const selectedWallItem =
    arranging &&
    !dragUi?.preview &&
    selectedItem?.layer === "wall" &&
    normalizeWallSide(selectedItem.wallSide) === side
      ? selectedItem
      : null;

  return (
    <>
      {/* Wallpaper texture spanning wall */}
      <div
        className={styles.wallSurfaceClip}
        style={{ background: wallFallbackBg }}
        aria-hidden="true"
      >
        {wallSpriteUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={wallSpriteUrl}
            alt=""
            draggable={false}
            className={styles.wallSurfaceImg}
            style={{ filter: surfaceFilter }}
          />
        ) : null}
        <div className={styles.wallCrownMolding} />
        <div className={styles.wallBaseboard} />
        <div className={styles.wallCornerShade} data-side={side} />
      </div>

      {/* Front architectural bleed strip on Left & Right walls to seal ultrawide translucent edges */}
      {side === "left" ? (
        <div
          className={styles.wallBleedLeft}
          style={{ width: `${STUDY_3D.frontBleedZ}px`, background: wallFallbackBg }}
          aria-hidden="true"
        >
          {wallSpriteUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={wallSpriteUrl}
              alt=""
              draggable={false}
              className={styles.wallSurfaceImg}
              style={{ filter: surfaceFilter }}
            />
          ) : null}
          <div className={styles.wallCrownMolding} />
          <div className={styles.wallBaseboard} />
        </div>
      ) : null}
      {side === "right" ? (
        <div
          className={styles.wallBleedRight}
          style={{ width: `${STUDY_3D.frontBleedZ}px`, background: wallFallbackBg }}
          aria-hidden="true"
        >
          {wallSpriteUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={wallSpriteUrl}
              alt=""
              draggable={false}
              className={styles.wallSurfaceImg}
              style={{ filter: surfaceFilter }}
            />
          ) : null}
          <div className={styles.wallCrownMolding} />
          <div className={styles.wallBaseboard} />
        </div>
      ) : null}

      {/* Dashed Arrange Grid Guides on this Wall */}
      <svg
        className={styles.planeGridSvg}
        viewBox={`0 0 ${planeW} ${STUDY_3D.roomH}`}
        style={{ opacity: arranging ? 1 : 0 }}
        aria-hidden="true"
      >
        {colStops.map((c) => (
          <line
            key={`${side}-c-${c}`}
            x1={c * unit}
            y1={14}
            x2={c * unit}
            y2={STUDY_3D.roomH - 12}
            stroke={isDark ? "#b8d0c0" : "#5e4e3c"}
            strokeWidth={0.9}
            strokeDasharray="4 4"
            opacity={0.34}
          />
        ))}
        {WALL_GUIDE_YS.map((wy) => {
          const { ly } = wallToLocalPx(side, 0, wy);
          return (
            <line
              key={`${side}-y-${wy}`}
              x1={0}
              y1={ly}
              x2={planeW}
              y2={ly}
              stroke={isDark ? "#b8d0c0" : "#5e4e3c"}
              strokeWidth={0.8}
              strokeDasharray="4 5"
              opacity={0.3}
            />
          );
        })}
        {dragWallPreview ? (
          <rect
            x={dragWallPreview.col * unit}
            y={wallToLocalPx(side, 0, dragWallPreview.wallY).ly - 68}
            width={dragWallPreview.wCols * unit}
            height={72}
            rx={7}
            fill={dragWallPreview.ok ? "#38594e" : "#c84b38"}
            fillOpacity={0.18}
            stroke={dragWallPreview.ok ? "#38594e" : "#c84b38"}
            strokeWidth={2.2}
            strokeDasharray="6 4"
            className={snapPulseClass}
          />
        ) : selectedWallItem &&
          typeof selectedWallItem.col === "number" &&
          typeof selectedWallItem.wallY === "number" ? (
          <rect
            x={selectedWallItem.col * unit}
            y={wallToLocalPx(side, 0, selectedWallItem.wallY).ly - 68}
            width={(NookCatalog[selectedWallItem.kind].wCols ?? 1) * unit}
            height={72}
            rx={7}
            fill="#b87d32"
            fillOpacity={0.1}
            stroke="#b87d32"
            strokeWidth={2}
            strokeDasharray="6 4"
            className={artStyles.idleSelection}
          />
        ) : null}
      </svg>

      {/* Wall-Mounted Items (flat in true 3D perspective on Back / Left / Right Wall!) */}
      {items.map((item) => {
        const spec = NookCatalog[item.kind];
        const wCols = spec.wCols ?? 1;
        const col = item.col ?? 0;
        const wallY = item.wallY ?? spec.defaultY ?? 156;
        const { lx, ly } = wallToLocalPx(side, col + wCols / 2, wallY);
        const isDragging = dragUi?.draggingId === item.id;
        const isSurfaceTarget = dragUi?.surfaceParentId === item.id;
        return (
          <div
            key={item.id}
            className={styles.wallItemAnchor}
            style={{ left: `${lx}px`, top: `${ly}px` }}
          >
            <svg
              className={styles.wallItemSvg}
              viewBox="-84 -116 168 148"
              width="168"
              height="148"
            >
              <g
                className={styles.svgItem}
                data-arranging={arranging ? "true" : "false"}
                data-dragging={isDragging ? "true" : "false"}
                transform={item.flipX ? "scale(-1 1)" : undefined}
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
                    isDark={isDark}
                    lit={item.lit !== false}
                    animated
                  />
                </g>
                {isSurfaceTarget ? (
                  <ellipse
                    cx={0}
                    cy={spec.surfaceOffsetY ?? -6}
                    rx={36}
                    ry={10}
                    fill="#38594e"
                    fillOpacity={0.22}
                    stroke="#38594e"
                    strokeWidth={1.8}
                    strokeDasharray="4 3"
                    className={snapPulseClass}
                    pointerEvents="none"
                  />
                ) : null}
              </g>
            </svg>
          </div>
        );
      })}
    </>
  );
}
