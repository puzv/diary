/**
 * Pure analytic 2.5D 3-Wall Paper-Theater projection & raycasting engine.
 *
 * Uses the exact W3C CSS Transforms Level 2 right-handed pinhole coordinate system
 * (+X right, +Y down, +Z out of screen toward viewer) so the background CSS 3D
 * convex hollow room box (Left / Back / Right walls + Floor + Ceiling) and the
 * foreground depth-sorted upright paper-standees (furniture + 60fps skeletal cats)
 * align to < 0.01px across all viewports, yaw angles, and devices.
 *
 * Keep imports explicit `.ts` with zero DOM/React dependencies for Node testability.
 */

import {
  NookCatalog,
  type NookItemKind,
  type NookPlacedItem,
  type NookWallSide,
  OBLIQUE_GRID,
} from "./catalog-data.ts";
import { boxesOverlap, getSlotX, snapHalf } from "./grid-geometry.ts";

export type Vec3 = { x: number; y: number; z: number };

export type ProjectedPoint3D = {
  sx: number;
  sy: number;
  scale: number;
  depth: number;
};

export type StudyCamera3D = {
  stageW: number;
  stageH: number;
  fov: number;
  shiftZ: number;
  offX: number;
  offY: number;
  pitchDeg: number;
  yawDeg: number;
};

export const STUDY_3D = {
  tileW: 86,
  tileD: 86,
  cols: OBLIQUE_GRID.cols, // 8
  rows: OBLIQUE_GRID.rows, // 5.5
  sideWallCols: OBLIQUE_GRID.sideWallCols, // 5.5
  roomW: OBLIQUE_GRID.cols * 86, // 688
  roomD: OBLIQUE_GRID.rows * 86, // 473
  roomH: 320,
  floorY: 126,
  ceilY: 126 - 320, // -194
  wallCenterY: 126 - 320 / 2, // -34
  /** Legacy wall baseline (OBLIQUE_GRID.y0 = 212). wallY=198 -> 14px above floor. */
  wallBaselineY: OBLIQUE_GRID.y0,
  /** Extra forward architectural bleed on floor/side walls to seal ultrawide & mobile +/-46deg edges. */
  frontBleedZ: 260,
  /** Mobile maximum 3-wall orbit yaw angle in degrees. */
  mobileMaxYaw: 46,
  /** Desktop maximum 3-wall orbit yaw angle in degrees. */
  desktopMaxYaw: 22,
  /** Counter-skew angle to rectify existing oblique floor & rug WebPs (-16/40 = -0.4 -> 21.8deg). */
  rectifySkewDeg: 21.8,
} as const;

export function getWallMaxCols(side: NookWallSide): number {
  return side === "back" ? STUDY_3D.cols : STUDY_3D.sideWallCols;
}

export function normalizeWallSide(side: unknown): NookWallSide {
  return side === "left" || side === "right" ? side : "back";
}

export function wallYToWorldY(wallY: number): number {
  return STUDY_3D.floorY - (STUDY_3D.wallBaselineY - wallY);
}

export function worldYToWallY(worldY: number): number {
  return STUDY_3D.wallBaselineY - (STUDY_3D.floorY - worldY);
}

/** Local 2D coordinates inside a wall plane div (origin top-left of that wall). */
export function wallToLocalPx(
  side: NookWallSide,
  colCenter: number,
  wallY: number,
): { lx: number; ly: number } {
  const unit = side === "back" ? STUDY_3D.tileW : STUDY_3D.tileD;
  const lx = colCenter * unit;
  const ly = wallYToWorldY(wallY) - STUDY_3D.ceilY;
  return { lx, ly };
}

export type StandeeProjectionMode = "world3d" | "billboard";

export type StandeeExtrusionSpec = {
  /** Total Z-axis thickness in world px (front face sits at +depth/2, back slices recede to -depth/2). */
  depth: number;
  /** Number of darkened silhouette slices behind the front face. */
  slices: number;
  /** Flat floor contact shadow lying directly on floorY (rotateX(90deg)) inside the 3D card. */
  shadow: {
    width: number;
    height: number;
    offsetY: number;
    opacity: number;
  } | null;
};

const NO_EXTRUSION: StandeeExtrusionSpec = { depth: 0, slices: 0, shadow: null };

/**
 * Large structured furniture & wide ceiling banners lock 100% into the room's
 * true 3D perspective plane (`world3d`, 0% camera staring) while small decor,
 * radial ceiling hangings, and living cats stay upright `billboard`s.
 */
export function getStandeeProjectionMode(kind: NookItemKind): StandeeProjectionMode {
  switch (kind) {
    case "bookcase":
    case "desk_oak":
    case "armchair":
    case "cat_tower":
    case "cardboard_box":
    case "side_table":
    case "cat_cushion":
    case "ceiling_garland":
      return "world3d";
    default:
      return "billboard";
  }
}

/**
 * Physical thickness & flat floor-shadow profile for `world3d` furniture standees.
 * Keeps 100% of existing watercolor WebP silhouettes while giving big pieces real
 * 3D extruded wood/velvet volume and grounded contact shadows when orbiting.
 */
export function getStandeeExtrusionSpec(kind: NookItemKind): StandeeExtrusionSpec {
  switch (kind) {
    case "armchair":
      return { depth: 20, slices: 7, shadow: { width: 108, height: 58, offsetY: 9, opacity: 0.42 } };
    case "desk_oak":
      return { depth: 18, slices: 6, shadow: { width: 112, height: 56, offsetY: 10, opacity: 0.40 } };
    case "bookcase":
      return { depth: 16, slices: 6, shadow: { width: 96, height: 44, offsetY: 9, opacity: 0.38 } };
    case "cat_tower":
      return { depth: 16, slices: 6, shadow: { width: 106, height: 50, offsetY: 8, opacity: 0.38 } };
    case "cardboard_box":
      return { depth: 16, slices: 6, shadow: { width: 84, height: 44, offsetY: 7, opacity: 0.36 } };
    case "side_table":
      return { depth: 12, slices: 5, shadow: { width: 74, height: 42, offsetY: 7, opacity: 0.36 } };
    case "cat_cushion":
      return { depth: 5, slices: 3, shadow: { width: 92, height: 46, offsetY: 10, opacity: 0.32 } };
    default:
      return NO_EXTRUSION;
  }
}

/**
 * Compute evenly spaced Z offsets (back-to-front) for silhouette extrusion slices,
 * centered around `z = 0` so the furniture pivots around its geometric center of mass.
 */
export function getStandeeExtrusionSliceOffsets(spec: StandeeExtrusionSpec): {
  frontZ: number;
  backZs: number[];
} {
  if (spec.depth <= 0 || spec.slices <= 0) {
    return { frontZ: 0, backZs: [] };
  }
  const half = spec.depth / 2;
  const step = spec.depth / spec.slices;
  const backZs: number[] = [];
  for (let i = 0; i < spec.slices; i++) {
    backZs.push(Number((-half + i * step).toFixed(2)));
  }
  return { frontZ: Number(half.toFixed(2)), backZs };
}

/**
 * World-space yaw for a `world3d` standee (0deg parallel to back wall by default;
 * ±90deg when stacked on a Left or Right wall shelf).
 */
export function getStandeeWorldYawDeg(
  item: NookPlacedItem,
  placed: readonly NookPlacedItem[],
): number {
  if (item.layer === "surface" && item.parentId) {
    const parent = placed.find((p) => p.id === item.parentId);
    if (parent?.layer === "wall") {
      const side = normalizeWallSide(parent.wallSide);
      if (side === "left") return 90;
      if (side === "right") return -90;
    }
  }
  return 0;
}

/**
 * Exact W3C CSS 3D world-locked card transform for a `preserve-3d` standee card
 * hosted inside a `.standeeWorld3dSlot` (`perspective: cam.fov`).
 * Matches `.stage3dViewport` + `.stage3dWorld` pixel-for-pixel while isolating
 * each item's 3D depth volume and flat floor shadow via flat `z-index` slots.
 */
export function buildStandeeWorld3dCardTransform(
  cam: StudyCamera3D,
  world: Vec3,
  worldYawDeg = 0,
): string {
  const base = `${buildCameraWorldCssTransform(cam)} translate3d(${world.x.toFixed(2)}px, ${world.y.toFixed(2)}px, ${world.z.toFixed(2)}px)`;
  return Math.abs(worldYawDeg) > 0.01 ? `${base} rotateY(${worldYawDeg.toFixed(2)}deg)` : base;
}

/**
 * Single-element variant including inline `perspective(cam.fov)` for flat 3D anchors.
 */
export function buildStandeeWorld3dCssTransform(
  cam: StudyCamera3D,
  world: Vec3,
  worldYawDeg = 0,
): string {
  return `perspective(${cam.fov.toFixed(1)}px) ${buildStandeeWorld3dCardTransform(cam, world, worldYawDeg)}`;
}

/** Convert 0..cols / 0..rows floor grid coordinates into CSS 3D world coordinates. */
export function gridFloorToWorld(gx: number, gy: number, liftY = 0): Vec3 {
  return {
    x: (gx - STUDY_3D.cols / 2) * STUDY_3D.tileW,
    y: STUDY_3D.floorY - liftY,
    z: (gy - STUDY_3D.rows / 2) * STUDY_3D.tileD,
  };
}

/** Convert 0..cols / 0..rows ceiling grid coordinates into CSS 3D world coordinates. */
export function gridCeilingToWorld(gx: number, gy: number, dropY = 0): Vec3 {
  return {
    x: (gx - STUDY_3D.cols / 2) * STUDY_3D.tileW,
    y: STUDY_3D.ceilY + dropY,
    z: (gy - STUDY_3D.rows / 2) * STUDY_3D.tileD,
  };
}

/** Convert wall-mounted `(side, colCenter, wallY)` + optional inward offset into world coords. */
export function wallToWorld(
  side: NookWallSide,
  colCenter: number,
  wallY: number,
  inwardOffset = 0,
  alongOffset = 0,
): Vec3 {
  const y = wallYToWorldY(wallY);
  const halfW = STUDY_3D.roomW / 2;
  const halfD = STUDY_3D.roomD / 2;
  if (side === "left") {
    // Left wall faces +X; local +lx goes from front (+halfD) toward back (-halfD)
    return {
      x: -halfW + inwardOffset,
      y,
      z: halfD - colCenter * STUDY_3D.tileD - alongOffset,
    };
  }
  if (side === "right") {
    // Right wall faces -X; local +lx goes from back (-halfD) toward front (+halfD)
    return {
      x: halfW - inwardOffset,
      y,
      z: -halfD + colCenter * STUDY_3D.tileD + alongOffset,
    };
  }
  // Back wall faces +Z; local +lx goes from left (-halfW) toward right (+halfW)
  return {
    x: -halfW + colCenter * STUDY_3D.tileW + alongOffset,
    y,
    z: -halfD + inwardOffset,
  };
}

/**
 * Compute responsive 2.5D camera parameters shared verbatim between CSS 3D stage
 * transforms and JS analytic projection / raycasting.
 */
export function computeStudyCamera3D({
  stageW,
  stageH,
  arranging,
  desktopCuriosOpen,
  isMobile,
  yawDeg,
  pitchOffsetDeg = 0,
  zoomMode = "overview",
}: {
  stageW: number;
  stageH: number;
  arranging: boolean;
  desktopCuriosOpen: boolean;
  isMobile: boolean;
  yawDeg: number;
  pitchOffsetDeg?: number;
  zoomMode?: "overview" | "closeup";
}): StudyCamera3D {
  const w = Math.max(320, stageW);
  const h = Math.max(320, stageH);

  const hasRightPanel = !isMobile && desktopCuriosOpen && w >= 960;
  const rightReserve = hasRightPanel ? Math.min(368, Math.round(w * 0.255)) : 0;
  const usableW = Math.max(320, w - rightReserve);
  const usableH = Math.max(300, h - (arranging ? (isMobile ? 284 : 232) : 0));

  const baseFov = isMobile
    ? Math.max(500, Math.min(640, h * 0.68))
    : Math.max(820, Math.min(1180, usableW * 0.72));
  const fov = zoomMode === "closeup" && !isMobile ? baseFov * 1.16 : baseFov;

  const baseDist = isMobile
    ? arranging
      ? 525
      : 475
    : Math.max(455, Math.min(590, 560 * (940 / Math.max(660, usableH))));
  const dist = zoomMode === "closeup" && !isMobile ? Math.max(410, baseDist - 42) : baseDist;
  const shiftZ = fov - dist;

  // On desktop: shift gently left when translucent right curios are open.
  // On mobile: couple horizontal glide with yaw so Left & Right walls fill ~60%+ of narrow portrait viewports.
  const mobileYawNorm = Math.max(-1, Math.min(1, yawDeg / STUDY_3D.mobileMaxYaw));
  const offX = isMobile
    ? Math.round(-mobileYawNorm * 165)
    : hasRightPanel
      ? -Math.round((rightReserve / 2) * (dist / fov))
      : 0;

  // Looking upward toward ceiling smoothly shifts vertical framing so the full 8x5.5 ceiling clears the top HUD & bottom drawer
  const ceilingLiftFactor = Math.max(0, Math.min(1, -pitchOffsetDeg / 22));
  const baseOffY = arranging
    ? -(isMobile ? Math.min(112, Math.round(h * 0.125)) : Math.min(76, Math.round(h * 0.082)))
    : isMobile
      ? 10
      : 14;
  const offY = Math.round(baseOffY + ceilingLiftFactor * (isMobile ? 124 : 112));
  const pitchDeg = (isMobile ? 11 : 10) + pitchOffsetDeg;

  return {
    stageW: w,
    stageH: h,
    fov,
    shiftZ,
    offX,
    offY,
    pitchDeg,
    yawDeg,
  };
}

/** Exact CSS transform string for `.stage3dWorld` matching `project3D` pixel-for-pixel. */
export function buildCameraWorldCssTransform(cam: StudyCamera3D): string {
  return `translate3d(${cam.offX.toFixed(2)}px, ${cam.offY.toFixed(2)}px, ${cam.shiftZ.toFixed(2)}px) rotateX(${(-cam.pitchDeg).toFixed(3)}deg) rotateY(${cam.yawDeg.toFixed(3)}deg)`;
}

/**
 * Project a CSS 3D world point `(xw, yw, zw)` to stage-local pixel coordinates `(sx, sy)`
 * matching `perspective: cam.fov` + `buildCameraWorldCssTransform(cam)` identically.
 */
export function project3D(xw: number, yw: number, zw: number, cam: StudyCamera3D): ProjectedPoint3D {
  const yr = (cam.yawDeg * Math.PI) / 180;
  const pr = (cam.pitchDeg * Math.PI) / 180;
  const cosY = Math.cos(yr);
  const sinY = Math.sin(yr);
  const cosP = Math.cos(pr);
  const sinP = Math.sin(pr);

  // 1. rotateY(+yawDeg)
  const x1 = xw * cosY + zw * sinY;
  const y1 = yw;
  const z1 = -xw * sinY + zw * cosY;

  // 2. rotateX(-pitchDeg)
  const x2 = x1;
  const y2 = y1 * cosP + z1 * sinP;
  const z2 = -y1 * sinP + z1 * cosP;

  // 3. translate3d(offX, offY, shiftZ)
  const xc = x2 + cam.offX;
  const yc = y2 + cam.offY;
  const zc = z2 + cam.shiftZ;

  // 4. Pinhole perspective divide
  const depth = Math.max(24, cam.fov - zc);
  const scale = cam.fov / depth;
  return {
    sx: cam.stageW / 2 + xc * scale,
    sy: cam.stageH / 2 + yc * scale,
    scale,
    depth,
  };
}

/** Exact analytic inverse ray of `project3D` from stage-local `(sx, sy)` into CSS 3D world space. */
export function unprojectRay3D(
  sx: number,
  sy: number,
  cam: StudyCamera3D,
): { origin: Vec3; dir: Vec3 } {
  const yr = (cam.yawDeg * Math.PI) / 180;
  const pr = (cam.pitchDeg * Math.PI) / 180;
  const cosY = Math.cos(yr);
  const sinY = Math.sin(yr);
  const cosP = Math.cos(pr);
  const sinP = Math.sin(pr);

  const invRot = (a: number, b: number, c: number): Vec3 => {
    // Undo rotateX(-pitch) -> rotateX(+pitch)
    const a1 = a;
    const b1 = b * cosP - c * sinP;
    const c1 = b * sinP + c * cosP;
    // Undo rotateY(+yaw) -> rotateY(-yaw)
    return {
      x: a1 * cosY - c1 * sinY,
      y: b1,
      z: a1 * sinY + c1 * cosY,
    };
  };

  const u = (sx - cam.stageW / 2) / cam.fov;
  const v = (sy - cam.stageH / 2) / cam.fov;

  const origin = invRot(-cam.offX, -cam.offY, cam.fov - cam.shiftZ);
  const dir = invRot(u, v, -1);
  return { origin, dir };
}

export function raycastStudyFloor(
  sx: number,
  sy: number,
  cam: StudyCamera3D,
  allowOutOfBounds = false,
): { gx: number; gy: number; world: Vec3; inside: boolean } | null {
  const { origin, dir } = unprojectRay3D(sx, sy, cam);
  if (Math.abs(dir.y) < 1e-5) return null;
  const t = (STUDY_3D.floorY - origin.y) / dir.y;
  if (t <= 10) return null;
  const wx = origin.x + dir.x * t;
  const wz = origin.z + dir.z * t;
  const gx = wx / STUDY_3D.tileW + STUDY_3D.cols / 2;
  const gy = wz / STUDY_3D.tileD + STUDY_3D.rows / 2;
  const inside = gx >= -0.05 && gx <= STUDY_3D.cols + 0.05 && gy >= -0.05 && gy <= STUDY_3D.rows + 0.05;
  if (!allowOutOfBounds && !inside) return null;
  return { gx, gy, world: { x: wx, y: STUDY_3D.floorY, z: wz }, inside };
}

export function raycastStudyCeiling(
  sx: number,
  sy: number,
  cam: StudyCamera3D,
  allowOutOfBounds = false,
): { gx: number; gy: number; world: Vec3; inside: boolean } | null {
  const { origin, dir } = unprojectRay3D(sx, sy, cam);
  if (Math.abs(dir.y) < 1e-5) return null;
  const t = (STUDY_3D.ceilY - origin.y) / dir.y;
  if (t <= 10) return null;
  const wx = origin.x + dir.x * t;
  const wz = origin.z + dir.z * t;
  const gx = wx / STUDY_3D.tileW + STUDY_3D.cols / 2;
  const gy = wz / STUDY_3D.tileD + STUDY_3D.rows / 2;
  const inside = gx >= -0.05 && gx <= STUDY_3D.cols + 0.05 && gy >= -0.05 && gy <= STUDY_3D.rows + 0.05;
  if (!allowOutOfBounds && !inside) return null;
  return { gx, gy, world: { x: wx, y: STUDY_3D.ceilY, z: wz }, inside };
}

export type WallRaycastHit = {
  side: NookWallSide;
  col: number;
  wallY: number;
  t: number;
  world: Vec3;
};

export function raycastStudyWalls(sx: number, sy: number, cam: StudyCamera3D): WallRaycastHit | null {
  const { origin, dir } = unprojectRay3D(sx, sy, cam);
  const halfW = STUDY_3D.roomW / 2;
  const halfD = STUDY_3D.roomD / 2;
  const hits: WallRaycastHit[] = [];

  // Back wall: z = -halfD
  if (Math.abs(dir.z) > 1e-5) {
    const t = (-halfD - origin.z) / dir.z;
    if (t > 10) {
      const wx = origin.x + dir.x * t;
      const wy = origin.y + dir.y * t;
      if (wx >= -halfW - 14 && wx <= halfW + 14 && wy >= STUDY_3D.ceilY - 10 && wy <= STUDY_3D.floorY + 18) {
        const col = (wx + halfW) / STUDY_3D.tileW;
        hits.push({
          side: "back",
          col,
          wallY: worldYToWallY(wy),
          t,
          world: { x: wx, y: wy, z: -halfD },
        });
      }
    }
  }

  // Left wall: x = -halfW (only when ray hits interior face moving toward -X)
  if (dir.x < -1e-5) {
    const t = (-halfW - origin.x) / dir.x;
    if (t > 10) {
      const wz = origin.z + dir.z * t;
      const wy = origin.y + dir.y * t;
      if (wz >= -halfD - 14 && wz <= halfD + 14 && wy >= STUDY_3D.ceilY - 10 && wy <= STUDY_3D.floorY + 18) {
        const col = (halfD - wz) / STUDY_3D.tileD;
        hits.push({
          side: "left",
          col,
          wallY: worldYToWallY(wy),
          t,
          world: { x: -halfW, y: wy, z: wz },
        });
      }
    }
  }

  // Right wall: x = +halfW (only when ray hits interior face moving toward +X)
  if (dir.x > 1e-5) {
    const t = (halfW - origin.x) / dir.x;
    if (t > 10) {
      const wz = origin.z + dir.z * t;
      const wy = origin.y + dir.y * t;
      if (wz >= -halfD - 14 && wz <= halfD + 14 && wy >= STUDY_3D.ceilY - 10 && wy <= STUDY_3D.floorY + 18) {
        const col = (wz + halfD) / STUDY_3D.tileD;
        hits.push({
          side: "right",
          col,
          wallY: worldYToWallY(wy),
          t,
          world: { x: halfW, y: wy, z: wz },
        });
      }
    }
  }

  if (hits.length === 0) return null;
  hits.sort((a, b) => a.t - b.t);
  return hits[0];
}

export function getParentTopWorld3D(parent: NookPlacedItem): {
  world: Vec3;
  maxSlots: number;
  spanX: number;
  slotAxis: Vec3;
} | null {
  const spec = NookCatalog[parent.kind];
  if (!spec || !spec.surfaceOffsetY || !spec.maxSlots || !spec.spanX) return null;

  if (parent.layer === "wall" && typeof parent.col === "number" && typeof parent.wallY === "number") {
    const side = normalizeWallSide(parent.wallSide);
    const wCols = spec.wCols ?? 1;
    const base = wallToWorld(side, parent.col + wCols / 2, parent.wallY, 16, 0);
    const slotAxis: Vec3 =
      side === "left" ? { x: 0, y: 0, z: -1 } : side === "right" ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
    return {
      world: { x: base.x, y: base.y + spec.surfaceOffsetY, z: base.z },
      maxSlots: spec.maxSlots,
      spanX: spec.spanX,
      slotAxis,
    };
  }

  if (parent.layer === "floor" && typeof parent.gx === "number" && typeof parent.gy === "number") {
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    const pt = gridFloorToWorld(parent.gx + gw / 2, parent.gy + gh * 0.62);
    return {
      world: { x: pt.x, y: pt.y + spec.surfaceOffsetY, z: pt.z },
      maxSlots: spec.maxSlots,
      spanX: spec.spanX,
      slotAxis: { x: 1, y: 0, z: 0 },
    };
  }

  return null;
}

export function getItemWorldPosition3D(
  item: NookPlacedItem,
  placed: readonly NookPlacedItem[],
): { world: Vec3; depthBias: number } | null {
  const spec = NookCatalog[item.kind];
  if (!spec) return null;

  if (item.layer === "wall" && typeof item.col === "number" && typeof item.wallY === "number") {
    const side = normalizeWallSide(item.wallSide);
    const wCols = spec.wCols ?? 1;
    return {
      world: wallToWorld(side, item.col + wCols / 2, item.wallY, 2, 0),
      depthBias: 0,
    };
  }

  if (item.layer === "ceiling" && typeof item.gx === "number" && typeof item.gy === "number") {
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    return {
      world: gridCeilingToWorld(item.gx + gw / 2, item.gy + gh / 2),
      depthBias: -24,
    };
  }

  if (item.layer === "rug" && typeof item.gx === "number" && typeof item.gy === "number") {
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    return {
      world: gridFloorToWorld(item.gx + gw / 2, item.gy + gh / 2),
      depthBias: 400,
    };
  }

  if (item.layer === "floor" && typeof item.gx === "number" && typeof item.gy === "number") {
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    const anchorGy = spec.isFlatMat ? item.gy + gh * 0.56 : item.gy + gh * 0.62;
    return {
      world: gridFloorToWorld(item.gx + gw / 2, anchorGy),
      depthBias: spec.isFlatMat ? 26 : 0,
    };
  }

  if (item.layer === "surface" && item.parentId && typeof item.slotIdx === "number") {
    const parent = placed.find((p) => p.id === item.parentId);
    if (!parent) return null;
    const pInfo = getParentTopWorld3D(parent);
    if (!pInfo) return null;
    const offset = getSlotX(item.slotIdx, pInfo.maxSlots, pInfo.spanX);
    return {
      world: {
        x: pInfo.world.x + pInfo.slotAxis.x * offset,
        y: pInfo.world.y,
        z: pInfo.world.z + pInfo.slotAxis.z * offset,
      },
      // Sort slightly in front of parent furniture/shelf
      depthBias: -14,
    };
  }

  return null;
}

export type PlacementCandidate3D =
  | {
      ok: boolean;
      layer: "surface";
      parentId: string;
      slotIdx: number;
      reason: string;
      sx: number;
      sy: number;
      scale: number;
    }
  | {
      ok: boolean;
      layer: "wall";
      wallSide: NookWallSide;
      col: number;
      wallY: number;
      wCols: number;
      reason: string;
    }
  | {
      ok: boolean;
      layer: "ceiling" | "rug" | "floor";
      gx: number;
      gy: number;
      gw: number;
      gh: number;
      reason: string;
    };

export function validatePlacement3D(
  placed: readonly NookPlacedItem[],
  kind: NookItemKind,
  sx: number,
  sy: number,
  cam: StudyCamera3D,
  ignoreId: string | null,
): PlacementCandidate3D {
  const spec = NookCatalog[kind];

  // 1. Stackable items check projected tabletop / wall-shelf surface slots first
  if (spec.stackable) {
    let bestHit: {
      parent: NookPlacedItem;
      slotIdx: number;
      proj: ProjectedPoint3D;
      dist: number;
    } | null = null;

    for (const parent of placed) {
      if (parent.id === ignoreId) continue;
      const pInfo = getParentTopWorld3D(parent);
      if (!pInfo) continue;

      const used = new Set(
        placed
          .filter((c) => c.layer === "surface" && c.parentId === parent.id && c.id !== ignoreId)
          .map((c) => c.slotIdx ?? -1),
      );

      for (let s = 0; s < pInfo.maxSlots; s++) {
        if (used.has(s)) continue;
        const offset = getSlotX(s, pInfo.maxSlots, pInfo.spanX);
        const slotWorld: Vec3 = {
          x: pInfo.world.x + pInfo.slotAxis.x * offset,
          y: pInfo.world.y,
          z: pInfo.world.z + pInfo.slotAxis.z * offset,
        };
        const proj = project3D(slotWorld.x, slotWorld.y, slotWorld.z, cam);
        const dist = Math.hypot(sx - proj.sx, sy - proj.sy);
        const hitRadius = Math.max(36, 46 * proj.scale);
        if (dist <= hitRadius && (!bestHit || dist < bestHit.dist)) {
          bestHit = { parent, slotIdx: s, proj, dist };
        }
      }
    }

    if (bestHit) {
      return {
        ok: true,
        layer: "surface",
        parentId: bestHit.parent.id,
        slotIdx: bestHit.slotIdx,
        reason: `✨ 叠放到「${NookCatalog[bestHit.parent.kind].name}」`,
        sx: bestHit.proj.sx,
        sy: bestHit.proj.sy,
        scale: bestHit.proj.scale,
      };
    }
  }

  // 2. Wall items raycast across Left / Back / Right walls seamlessly
  if (spec.layer === "wall") {
    const wCols = spec.wCols ?? 1;
    const hit = raycastStudyWalls(sx, sy, cam);
    if (!hit) {
      return {
        ok: false,
        layer: "wall",
        wallSide: "back",
        col: Math.max(0, Math.min(STUDY_3D.cols - wCols, 3)),
        wallY: spec.defaultY ?? 156,
        wCols,
        reason: "请拖到左墙、正墙或右墙上",
      };
    }

    const maxCols = getWallMaxCols(hit.side);
    const col = Math.max(0, Math.min(maxCols - wCols, snapHalf(hit.col - wCols / 2)));
    const wallY = Math.max(OBLIQUE_GRID.minWallY, Math.min(196, Math.round(hit.wallY)));
    let ok = true;
    const sideLabel = hit.side === "left" ? "左墙" : hit.side === "right" ? "右墙" : "正墙";
    let reason = `贴${sideLabel}对齐`;

    for (const other of placed) {
      if (other.id === ignoreId || other.layer !== "wall") continue;
      if (normalizeWallSide(other.wallSide) !== hit.side) continue;
      const oSpec = NookCatalog[other.kind];
      const oCol = other.col ?? 0;
      const oY = other.wallY ?? 170;
      if (boxesOverlap(col, wallY - 55, wCols, 65, oCol, oY - 55, oSpec.wCols ?? 1, 65)) {
        ok = false;
        reason = `与「${oSpec.name}」墙面重叠`;
        break;
      }
    }

    return {
      ok,
      layer: "wall",
      wallSide: hit.side,
      col,
      wallY,
      wCols,
      reason,
    };
  }

  // 2.5 Ceiling items raycast cleanly onto the 8×5.5 overhead ceiling plane
  if (spec.layer === "ceiling") {
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    const hit = raycastStudyCeiling(sx, sy, cam, true);
    if (!hit) {
      return {
        ok: false,
        layer: "ceiling",
        gx: 3,
        gy: 1.5,
        gw,
        gh,
        reason: "请拖到上方天花板区域",
      };
    }

    const gx = Math.max(0, Math.min(STUDY_3D.cols - gw, snapHalf(hit.gx - gw / 2)));
    const gy = Math.max(0, Math.min(STUDY_3D.rows - gh, snapHalf(hit.gy - gh / 2)));
    let ok = hit.inside;
    let reason = ok ? `天花板挂点 (${gx}, ${gy})` : "请拖到上方天花板区域";

    if (ok) {
      for (const other of placed) {
        if (other.id === ignoreId || other.layer !== "ceiling") continue;
        const oSpec = NookCatalog[other.kind];
        if (boxesOverlap(gx, gy, gw, gh, other.gx ?? 0, other.gy ?? 0, oSpec.gw ?? 1, oSpec.gh ?? 1)) {
          ok = false;
          reason = `与「${oSpec.name}」挂饰重叠`;
          break;
        }
      }
    }

    return {
      ok,
      layer: "ceiling",
      gx,
      gy,
      gw,
      gh,
      reason,
    };
  }

  // 3. Floor & Rug items raycast cleanly onto the 8×5.5 perspective floor
  const gw = spec.gw ?? 1;
  const gh = spec.gh ?? 1;
  const hit = raycastStudyFloor(sx, sy, cam, true);
  if (!hit) {
    return {
      ok: false,
      layer: spec.layer === "rug" ? "rug" : "floor",
      gx: 0,
      gy: 0,
      gw,
      gh,
      reason: "请放到底部地板区域",
    };
  }

  const gx = Math.max(0, Math.min(STUDY_3D.cols - gw, snapHalf(hit.gx - gw / 2)));
  const gy = Math.max(0, Math.min(STUDY_3D.rows - gh, snapHalf(hit.gy - gh / 2)));
  let ok = hit.inside;
  let reason = ok ? (spec.layer === "rug" ? "可铺在地板此处" : `网格对齐 (${gx}, ${gy})`) : "请放到底部地板区域";

  if (ok) {
    for (const other of placed) {
      if (other.id === ignoreId) continue;
      if (spec.layer === "rug") {
        if (other.layer !== "rug") continue;
        const oSpec = NookCatalog[other.kind];
        if (boxesOverlap(gx, gy, gw, gh, other.gx ?? 0, other.gy ?? 0, oSpec.gw ?? 1, oSpec.gh ?? 1)) {
          ok = false;
          reason = `与「${oSpec.name}」地毯重叠`;
          break;
        }
      } else {
        if (other.layer !== "floor") continue;
        const oSpec = NookCatalog[other.kind];
        if (boxesOverlap(gx, gy, gw, gh, other.gx ?? 0, other.gy ?? 0, oSpec.gw ?? 1, oSpec.gh ?? 1)) {
          ok = false;
          reason = `与「${oSpec.name}」格子重叠`;
          break;
        }
      }
    }
  }

  return {
    ok,
    layer: spec.layer === "rug" ? "rug" : "floor",
    gx,
    gy,
    gw,
    gh,
    reason,
  };
}
