"use client";

import type React from "react";

import artStyles from "@/components/companion/nook-art.module.css";
import {
  FLOORINGS,
  NookCatalog,
  type NookPlacedItem,
  type NookRoomState,
  type NookWallSide,
  STUDY_3D,
  WALLPAPERS,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import type { DustPuffFx, FloorTapRippleFx } from "./use-companion-cat";
import type { DragUiState } from "./use-nook-drag";

const BACK_WALL_COLS = Array.from({ length: STUDY_3D.cols + 1 }, (_, i) => i);
const FLOOR_ROW_STOPS = [0, 1, 2, 3, 4, 5, STUDY_3D.rows];

export function NookStageCeilingPlane({
  isDark,
  arranging,
  dragUi,
  selectedItem,
  snapPulseClass,
}: {
  isDark: boolean;
  arranging: boolean;
  dragUi: DragUiState | null;
  selectedItem: NookPlacedItem | null;
  snapPulseClass: string;
}) {
  const dragCeilingPreview =
    dragUi?.preview && dragUi.preview.layer === "ceiling" ? dragUi.preview : null;
  const selectedCeilingItem =
    arranging && !dragUi?.preview && selectedItem && selectedItem.layer === "ceiling"
      ? selectedItem
      : null;

  return (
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
  );
}

export function NookStageFloorPlane({
  roomState,
  floorFallbackBg,
  floorSpriteUrl,
  surfaceFilter,
  windows,
  rugs,
  tapRipples,
  dustPuffs,
  isDark,
  arranging,
  dragUi,
  selectedItem,
  snapPulseClass,
  onStartMoveDrag,
}: {
  roomState: NookRoomState;
  floorFallbackBg: string;
  floorSpriteUrl: string | undefined;
  surfaceFilter: string;
  windows: readonly { item: NookPlacedItem; side: NookWallSide }[];
  rugs: readonly NookPlacedItem[];
  tapRipples: readonly FloorTapRippleFx[];
  dustPuffs: readonly DustPuffFx[];
  isDark: boolean;
  arranging: boolean;
  dragUi: DragUiState | null;
  selectedItem: NookPlacedItem | null;
  snapPulseClass: string;
  onStartMoveDrag: (e: React.PointerEvent<Element>, item: NookPlacedItem) => void;
}) {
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

  return (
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

        {windows.map(({ item, side }) => {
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
      {rugs.map((rug) => {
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
  );
}
