"use client";

import type React from "react";

import artStyles from "@/components/companion/nook-art.module.css";
import { NookItemGraphic } from "@/components/companion/nook-decor-art";
import {
  NOOK_ITEM_SPRITES,
  NookCatalog,
  type NookPlacedItem,
  type StandeeProjectionMode,
  type StudyCamera3D,
  type Vec3,
  buildStandeeWorld3dCardTransform,
  getStandeeExtrusionSliceOffsets,
  getStandeeExtrusionSpec,
  project3D,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import type { DragUiState } from "./use-nook-drag";

export type StandeeTrack = {
  slotEl: HTMLDivElement;
  cardEl: HTMLDivElement | null;
  projectionMode: StandeeProjectionMode;
  world: Vec3;
  worldYawDeg: number;
  depthBias: number;
  lastFovStr: string;
};

export type PartitionedStandee = {
  item: NookPlacedItem;
  projectionMode: StandeeProjectionMode;
  world: Vec3;
  worldYawDeg: number;
  depthBias: number;
  isCeiling: boolean;
};

export function NookStageStandeeItem({
  entry,
  camera3D,
  isDark,
  arranging,
  bowlFishVisual,
  dragUi,
  selectedItem,
  snapPulseClass,
  snapRingClass,
  standeeMapRef,
  standeeCardMapRef,
  registerItemMotionRef,
  onStartMoveDrag,
}: {
  entry: PartitionedStandee;
  camera3D: StudyCamera3D;
  isDark: boolean;
  arranging: boolean;
  bowlFishVisual: number;
  dragUi: DragUiState | null;
  selectedItem: NookPlacedItem | null;
  snapPulseClass: string;
  snapRingClass: string;
  standeeMapRef: React.MutableRefObject<Map<string, StandeeTrack>>;
  standeeCardMapRef: React.MutableRefObject<Map<string, HTMLDivElement>>;
  registerItemMotionRef: (itemId: string, node: SVGGElement | null) => void;
  onStartMoveDrag: (e: React.PointerEvent<Element>, item: NookPlacedItem) => void;
}) {
  const { item, projectionMode, world, worldYawDeg, depthBias, isCeiling } = entry;
  const spec = NookCatalog[item.kind];
  const spriteSpec = NOOK_ITEM_SPRITES[item.kind];
  const proj = project3D(world.x, world.y, world.z, camera3D);
  const isDragging = dragUi?.draggingId === item.id;
  const isSurfaceTarget = dragUi?.surfaceParentId === item.id;
  const isSelectedSurface =
    arranging && !dragUi?.preview && selectedItem?.id === item.id && item.layer === "surface";
  const surfaceY = spec.surfaceOffsetY || -24;
  const zIndex = Math.round(3000 - proj.depth - depthBias);

  const extrusion =
    projectionMode === "world3d" ? getStandeeExtrusionSpec(item.kind) : { depth: 0, slices: 0, shadow: null };
  const { frontZ, backZs } = getStandeeExtrusionSliceOffsets(extrusion);
  const sliceSpriteUrl =
    (isDark && spriteSpec?.spriteNightUrl) || spec.spriteUrl || spriteSpec?.spriteUrl;
  const spriteBox = spec.spriteBox ?? spriteSpec?.spriteBox;
  const hasExtrusion = Boolean(projectionMode === "world3d" && backZs.length > 0 && sliceSpriteUrl && spriteBox);

  const frontSvg = (
    <svg
      className={
        isCeiling
          ? styles.ceilingStandeeSvg
          : hasExtrusion
            ? styles.standeeSvgExtruded
            : styles.standeeSvg
      }
      viewBox={isCeiling ? "-84 -12 168 132" : "-84 -128 168 164"}
      width="168"
      height={isCeiling ? "132" : "164"}
      style={hasExtrusion && frontZ > 0 ? { transform: `translateZ(${frontZ}px)` } : undefined}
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
          <g className={isCeiling && !isDragging ? styles.ceilingSway : undefined}>
            <NookItemGraphic
              kind={item.kind}
              isDark={isDark}
              lit={item.lit !== false}
              bowlFish={item.kind === "ceramic_bowl" ? bowlFishVisual : 0}
              animated
            />
          </g>
        </g>
        {isSurfaceTarget ? (
          <g pointerEvents="none">
            <ellipse
              cx={0}
              cy={surfaceY}
              rx={34}
              ry={11}
              fill="#38594e"
              fillOpacity={0.2}
              stroke="#38594e"
              strokeWidth={1.7}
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
        {isSelectedSurface ? (
          <circle
            cx={0}
            cy={-16}
            r={22}
            fill="none"
            stroke="#b87d32"
            strokeWidth={1.7}
            strokeDasharray="4.5 3"
            className={artStyles.idleSelection}
            pointerEvents="none"
          />
        ) : null}
      </g>
    </svg>
  );

  if (projectionMode === "world3d") {
    const fovStr = `${camera3D.fov.toFixed(1)}px`;
    const cardTransform = buildStandeeWorld3dCardTransform(camera3D, world, worldYawDeg);
    return (
      <div
        ref={(slotNode) => {
          if (slotNode) {
            standeeMapRef.current.set(item.id, {
              slotEl: slotNode,
              cardEl: standeeCardMapRef.current.get(item.id) ?? null,
              projectionMode,
              world,
              worldYawDeg,
              depthBias,
              lastFovStr: fovStr,
            });
          } else {
            standeeMapRef.current.delete(item.id);
          }
        }}
        className={styles.standeeWorld3dSlot}
        style={{ perspective: fovStr, zIndex }}
      >
        <div
          ref={(cardNode) => {
            if (cardNode) {
              standeeCardMapRef.current.set(item.id, cardNode);
              const existing = standeeMapRef.current.get(item.id);
              if (existing) existing.cardEl = cardNode;
            } else {
              standeeCardMapRef.current.delete(item.id);
            }
          }}
          className={styles.standeeWorld3dCard}
          data-dragging={isDragging ? "true" : "false"}
          style={{ transform: cardTransform }}
        >
          {/* Flat 3D floor contact shadow anchoring big furniture to the wood floor */}
          {extrusion.shadow ? (
            <div
              className={styles.standeeFloorShadow}
              style={{
                width: `${extrusion.shadow.width}px`,
                height: `${extrusion.shadow.height}px`,
                left: `${-extrusion.shadow.width / 2}px`,
                top: `${-extrusion.shadow.height / 2}px`,
                opacity: isDragging
                  ? extrusion.shadow.opacity * 0.4
                  : isDark
                    ? Math.min(0.62, extrusion.shadow.opacity * 1.28)
                    : extrusion.shadow.opacity,
                transform: `translate3d(0px, ${extrusion.shadow.offsetY}px, 0px) rotateX(90deg)`,
              }}
              aria-hidden="true"
            />
          ) : null}

          {/* Silhouette-matched thick diorama slices behind front watercolor art */}
          {hasExtrusion && sliceSpriteUrl && spriteBox
            ? backZs.map((zPx, sliceIdx) => {
                const depthRatio = backZs.length > 1 ? sliceIdx / (backZs.length - 1) : 1;
                const bright = isDark
                  ? (0.5 + depthRatio * 0.16).toFixed(3)
                  : (0.7 + depthRatio * 0.18).toFixed(3);
                const sat = isDark ? "0.92" : "1.08";
                return (
                  <div
                    key={sliceIdx}
                    className={styles.standeeExtrudeSlice}
                    style={{
                      transform: `translateZ(${zPx}px)${item.flipX ? " scaleX(-1)" : ""}`,
                    }}
                    aria-hidden="true"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={sliceSpriteUrl}
                      alt=""
                      draggable={false}
                      className={styles.standeeExtrudeImg}
                      style={{
                        left: `${spriteBox.x}px`,
                        top: `${spriteBox.y}px`,
                        width: `${spriteBox.width}px`,
                        height: `${spriteBox.height}px`,
                        filter: `brightness(${bright}) saturate(${sat})`,
                      }}
                    />
                  </div>
                );
              })
            : null}

          {frontSvg}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={(node) => {
        if (node) {
          standeeMapRef.current.set(item.id, {
            slotEl: node,
            cardEl: null,
            projectionMode,
            world,
            worldYawDeg,
            depthBias,
            lastFovStr: "",
          });
        } else {
          standeeMapRef.current.delete(item.id);
        }
      }}
      className={styles.standeeAnchor}
      style={{
        transform: `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0) scale(${proj.scale.toFixed(4)})`,
        zIndex,
      }}
    >
      {frontSvg}
    </div>
  );
}
