import {
  NookCatalog,
  OBLIQUE_GRID,
  type NookItemKind,
  type NookPlacedItem,
  type NookWallSide,
} from "./catalog-data.ts";

export function snapHalf(v: number): number {
  return Math.round(v * 2) / 2;
}

export function floorToSvg(u: number, v: number): { x: number; y: number } {
  return {
    x: OBLIQUE_GRID.x0 + u * OBLIQUE_GRID.colW + v * OBLIQUE_GRID.shearX,
    y: OBLIQUE_GRID.y0 + v * OBLIQUE_GRID.rowH,
  };
}

export function svgToFloor(svgX: number, svgY: number): { u: number; v: number } {
  const v = (svgY - OBLIQUE_GRID.y0) / OBLIQUE_GRID.rowH;
  const u = (svgX - OBLIQUE_GRID.x0 - v * OBLIQUE_GRID.shearX) / OBLIQUE_GRID.colW;
  return { u, v };
}

export function boxesOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw - 0.01 && ax + aw - 0.01 > bx && ay < by + bh - 0.01 && ay + ah - 0.01 > by;
}

export function getParentTopSvg(parent: NookPlacedItem): {
  x: number;
  y: number;
  zBase: number;
  maxSlots: number;
  spanX: number;
} | null {
  const spec = NookCatalog[parent.kind];
  if (!spec || !spec.surfaceOffsetY || !spec.maxSlots || !spec.spanX) return null;

  if (parent.layer === "wall" && typeof parent.col === "number" && typeof parent.wallY === "number") {
    const wCols = spec.wCols ?? 1;
    const px = OBLIQUE_GRID.x0 + (parent.col + wCols / 2) * OBLIQUE_GRID.colW;
    return {
      x: px,
      y: parent.wallY + spec.surfaceOffsetY,
      zBase: 140,
      maxSlots: spec.maxSlots,
      spanX: spec.spanX,
    };
  }

  if (parent.layer === "floor" && typeof parent.gx === "number" && typeof parent.gy === "number") {
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    const pt = floorToSvg(parent.gx + gw / 2, parent.gy + gh * 0.72);
    return {
      x: pt.x,
      y: pt.y + spec.surfaceOffsetY,
      zBase: 200 + (parent.gy + gh) * 20,
      maxSlots: spec.maxSlots,
      spanX: spec.spanX,
    };
  }

  return null;
}

export function getSlotX(slotIdx: number, maxSlots: number, spanX: number): number {
  if (maxSlots === 1) return 0;
  if (maxSlots === 2) return slotIdx === 0 ? -spanX * 0.34 : spanX * 0.34;
  return (slotIdx - 1) * spanX * 0.35;
}

export function getItemRenderTransform(
  item: NookPlacedItem,
  placed: readonly NookPlacedItem[],
): { x: number; y: number; z: number } | null {
  const spec = NookCatalog[item.kind];
  if (!spec) return null;

  if (item.layer === "wall" && typeof item.col === "number" && typeof item.wallY === "number") {
    const wCols = spec.wCols ?? 1;
    return {
      x: OBLIQUE_GRID.x0 + (item.col + wCols / 2) * OBLIQUE_GRID.colW,
      y: item.wallY,
      z: 140,
    };
  }

  if (item.layer === "rug" && typeof item.gx === "number" && typeof item.gy === "number") {
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    const pt = floorToSvg(item.gx + gw / 2, item.gy + gh / 2);
    return { x: pt.x, y: pt.y, z: 40 + (item.gy + gh) * 5 };
  }

  if (item.layer === "floor" && typeof item.gx === "number" && typeof item.gy === "number") {
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    const pt = floorToSvg(item.gx + gw / 2, item.gy + gh * 0.72);
    const z = spec.isFlatMat ? 200 + (item.gy + gh * 0.45) * 20 : 200 + (item.gy + gh) * 20;
    return { x: pt.x, y: pt.y, z };
  }

  if (item.layer === "surface" && item.parentId && typeof item.slotIdx === "number") {
    const parent = placed.find((p) => p.id === item.parentId);
    if (!parent) return null;
    const pInfo = getParentTopSvg(parent);
    if (!pInfo) return null;
    return {
      x: pInfo.x + getSlotX(item.slotIdx, pInfo.maxSlots, pInfo.spanX),
      y: pInfo.y,
      z: pInfo.zBase + 6,
    };
  }

  return null;
}

export type PlacementCandidate =
  | {
      ok: boolean;
      layer: "surface";
      parentId: string;
      slotIdx: number;
      reason: string;
      previewType: "circle";
      cx: number;
      cy: number;
    }
  | {
      ok: boolean;
      layer: "wall";
      col: number;
      wallY: number;
      reason: string;
      previewType: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
    }
  | {
      ok: boolean;
      layer: "rug" | "floor";
      gx: number;
      gy: number;
      reason: string;
      previewType: "poly";
      points: string;
    };

export function validatePlacementCandidate(
  placed: readonly NookPlacedItem[],
  kind: NookItemKind,
  svgX: number,
  svgY: number,
  ignoreId: string | null,
): PlacementCandidate {
  const spec = NookCatalog[kind];

  if (spec.stackable) {
    for (const parent of placed) {
      if (parent.id === ignoreId) continue;
      const pInfo = getParentTopSvg(parent);
      if (!pInfo) continue;
      if (Math.abs(svgX - pInfo.x) <= pInfo.spanX * 0.8 && Math.abs(svgY - pInfo.y) <= 26) {
        const used = new Set(
          placed
            .filter((c) => c.layer === "surface" && c.parentId === parent.id && c.id !== ignoreId)
            .map((c) => c.slotIdx ?? -1),
        );
        let best: number | null = null;
        let bestDist = Infinity;
        for (let s = 0; s < pInfo.maxSlots; s++) {
          if (used.has(s)) continue;
          const sx = pInfo.x + getSlotX(s, pInfo.maxSlots, pInfo.spanX);
          const d = Math.abs(svgX - sx);
          if (d < bestDist) {
            bestDist = d;
            best = s;
          }
        }
        if (best !== null) {
          const sx = pInfo.x + getSlotX(best, pInfo.maxSlots, pInfo.spanX);
          return {
            ok: true,
            layer: "surface",
            parentId: parent.id,
            slotIdx: best,
            reason: `✨ 叠放到「${NookCatalog[parent.kind].name}」`,
            previewType: "circle",
            cx: sx,
            cy: pInfo.y,
          };
        }
      }
    }
  }

  if (spec.layer === "wall") {
    const wCols = spec.wCols ?? 1;
    const rawCol = (svgX - OBLIQUE_GRID.x0) / OBLIQUE_GRID.colW - wCols / 2;
    const col = Math.max(0, Math.min(OBLIQUE_GRID.cols - wCols, snapHalf(rawCol)));
    const wallY = Math.max(OBLIQUE_GRID.minWallY, Math.min(196, Math.round(svgY)));
    let ok = svgY <= 222;
    let reason = ok ? "贴墙对齐" : "请放到上方后墙区域";
    if (ok) {
      for (const other of placed) {
        if (other.id === ignoreId || other.layer !== "wall") continue;
        if (other.wallSide === "left" || other.wallSide === "right") continue;
        const oSpec = NookCatalog[other.kind];
        const oCol = other.col ?? 0;
        const oY = other.wallY ?? 170;
        if (boxesOverlap(col, wallY - 55, wCols, 65, oCol, oY - 55, oSpec.wCols ?? 1, 65)) {
          ok = false;
          reason = `与「${oSpec.name}」墙面重叠`;
          break;
        }
      }
    }
    return {
      ok,
      layer: "wall",
      col,
      wallY,
      reason,
      previewType: "rect",
      x: OBLIQUE_GRID.x0 + col * OBLIQUE_GRID.colW,
      y: wallY - 64,
      w: wCols * OBLIQUE_GRID.colW,
      h: 66,
    };
  }

  const gw = spec.gw ?? 1;
  const gh = spec.gh ?? 1;
  const { u, v } = svgToFloor(svgX, svgY);
  const gx = Math.max(0, Math.min(OBLIQUE_GRID.cols - gw, snapHalf(u - gw / 2)));
  const gy = Math.max(0, Math.min(OBLIQUE_GRID.rows - gh, snapHalf(v - gh / 2)));

  let ok = svgY >= 195;
  let reason = ok ? (spec.layer === "rug" ? "可铺在地板此处" : `斜角对齐 (${gx}, ${gy})`) : "请放到底部地板区域";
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

  const p0 = floorToSvg(gx, gy);
  const p1 = floorToSvg(gx + gw, gy);
  const p2 = floorToSvg(gx + gw, gy + gh);
  const p3 = floorToSvg(gx, gy + gh);
  return {
    ok,
    layer: spec.layer === "rug" ? "rug" : "floor",
    gx,
    gy,
    reason,
    previewType: "poly",
    points: `${p0.x},${p0.y} ${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`,
  };
}

export function findAutoSpot(
  placed: readonly NookPlacedItem[],
  kind: NookItemKind,
): Partial<NookPlacedItem> | null {
  const spec = NookCatalog[kind];
  if (spec.stackable) {
    for (const parent of placed) {
      const pInfo = getParentTopSvg(parent);
      if (!pInfo) continue;
      const used = new Set(
        placed.filter((c) => c.layer === "surface" && c.parentId === parent.id).map((c) => c.slotIdx ?? -1),
      );
      for (let s = 0; s < pInfo.maxSlots; s++) {
        if (!used.has(s)) return { layer: "surface", parentId: parent.id, slotIdx: s };
      }
    }
  }

  if (spec.layer === "wall") {
    const wCols = spec.wCols ?? 1;
    const defaultY = spec.defaultY ?? 156;
    const sides: NookWallSide[] = ["back", "left", "right"];
    for (const side of sides) {
      const maxCols = side === "back" ? OBLIQUE_GRID.cols : OBLIQUE_GRID.sideWallCols;
      for (let col = 0.5; col <= maxCols - wCols; col += 0.5) {
        const collides = placed.some((other) => {
          if (other.layer !== "wall") return false;
          const oSide: NookWallSide =
            other.wallSide === "left" || other.wallSide === "right" ? other.wallSide : "back";
          if (oSide !== side) return false;
          const oSpec = NookCatalog[other.kind];
          return boxesOverlap(
            col,
            defaultY - 55,
            wCols,
            65,
            other.col ?? 0,
            (other.wallY ?? 170) - 55,
            oSpec.wCols ?? 1,
            65,
          );
        });
        if (!collides) {
          return { layer: "wall", wallSide: side, col, wallY: defaultY };
        }
      }
    }
    return null;
  }

  if (spec.layer === "ceiling") {
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    for (let gy = 1.0; gy <= OBLIQUE_GRID.rows - gh; gy += 0.5) {
      for (let gx = 1.0; gx <= OBLIQUE_GRID.cols - gw; gx += 0.5) {
        const collides = placed.some((other) => {
          if (other.layer !== "ceiling") return false;
          const oSpec = NookCatalog[other.kind];
          return boxesOverlap(gx, gy, gw, gh, other.gx ?? 0, other.gy ?? 0, oSpec.gw ?? 1, oSpec.gh ?? 1);
        });
        if (!collides) {
          return { layer: "ceiling", gx, gy };
        }
      }
    }
    return null;
  }

  const gw = spec.gw ?? 1;
  const gh = spec.gh ?? 1;
  for (let start = 0.5; start >= 0; start -= 0.5) {
    for (let gy = start; gy <= OBLIQUE_GRID.rows - gh; gy += 0.5) {
      for (let gx = start; gx <= OBLIQUE_GRID.cols - gw; gx += 0.5) {
        const pt = floorToSvg(gx + gw / 2, gy + gh / 2);
        const res = validatePlacementCandidate(placed, kind, pt.x, pt.y, null);
        if (res.ok && (res.layer === "floor" || res.layer === "rug")) {
          return { layer: res.layer, gx: res.gx, gy: res.gy };
        }
      }
    }
  }
  return null;
}

/**
 * Computes the render depth `z` for a cat at floor grid `(gx, gy)`, guaranteeing
 * the cat always draws above any flat mat (`cat_cushion`) it overlaps while
 * still properly sorting behind taller furniture in front of it.
 */
export function computeCatDepthZ(
  placed: readonly NookPlacedItem[],
  gx: number,
  gy: number,
): number {
  let z = 200 + (gy + 0.32) * 20;
  for (const item of placed) {
    if (item.layer !== "floor" || typeof item.gx !== "number" || typeof item.gy !== "number") continue;
    const spec = NookCatalog[item.kind];
    if (!spec?.isFlatMat) continue;
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    if (
      gx >= item.gx - 0.15 &&
      gx <= item.gx + gw + 0.15 &&
      gy >= item.gy - 0.15 &&
      gy <= item.gy + gh + 0.15
    ) {
      const matZ = 200 + (item.gy + gh * 0.45) * 20;
      z = Math.max(z, matZ + 6);
    }
  }
  return z;
}

export function isFloorPointBlockedForCat(
  placed: readonly NookPlacedItem[],
  gx: number,
  gy: number,
): boolean {
  if (gx < 0.45 || gx > OBLIQUE_GRID.cols - 0.45 || gy < 0.55 || gy > OBLIQUE_GRID.rows - 0.35) {
    return true;
  }
  for (const item of placed) {
    if (item.layer !== "floor" || typeof item.gx !== "number" || typeof item.gy !== "number") continue;
    const spec = NookCatalog[item.kind];
    if (!spec || spec.isFlatMat) continue;
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    if (
      gx > item.gx - 0.18 &&
      gx < item.gx + gw + 0.18 &&
      gy > item.gy - 0.12 &&
      gy < item.gy + gh + 0.16
    ) {
      return true;
    }
  }
  return false;
}

const CAT_GRID_US = Array.from({ length: 15 }, (_, i) => 0.5 + i * 0.5); // 0.5 .. 7.5
const CAT_GRID_VS = Array.from({ length: 10 }, (_, i) => 0.5 + i * 0.5); // 0.5 .. 5.0

export function pickNearestWalkableCatPoint(
  placed: readonly NookPlacedItem[],
  gx: number,
  gy: number,
): { gx: number; gy: number } {
  let best: { gx: number; gy: number } | null = null;
  let bestDist = Infinity;
  for (const u of CAT_GRID_US) {
    for (const v of CAT_GRID_VS) {
      if (isFloorPointBlockedForCat(placed, u, v)) continue;
      const d = Math.hypot(u - gx, v - gy);
      if (d < bestDist) {
        bestDist = d;
        best = { gx: u, gy: v };
      }
    }
  }
  return best ?? { gx: 2.5, gy: 3.0 };
}

/**
 * 8-neighbor BFS pathfinder on the 0.5-tile floor grid (with corner-cut guard)
 * so cats smoothly route around solid furniture without clipping.
 */
export function findCatWalkPath(
  placed: readonly NookPlacedItem[],
  fromGx: number,
  fromGy: number,
  toGx: number,
  toGy: number,
): Array<{ gx: number; gy: number }> {
  const start = pickNearestWalkableCatPoint(placed, fromGx, fromGy);
  const goalSnap = pickNearestWalkableCatPoint(placed, toGx, toGy);
  const exactGoalWalkable = !isFloorPointBlockedForCat(placed, toGx, toGy);

  const cols = CAT_GRID_US.length;
  const rows = CAT_GRID_VS.length;
  const toIdx = (ci: number, ri: number) => ri * cols + ci;
  const clampCol = (u: number) => Math.max(0, Math.min(cols - 1, Math.round((u - 0.5) * 2)));
  const clampRow = (v: number) => Math.max(0, Math.min(rows - 1, Math.round((v - 0.5) * 2)));

  const walkable = new Uint8Array(cols * rows);
  for (let ri = 0; ri < rows; ri++) {
    for (let ci = 0; ci < cols; ci++) {
      if (!isFloorPointBlockedForCat(placed, CAT_GRID_US[ci], CAT_GRID_VS[ri])) {
        walkable[toIdx(ci, ri)] = 1;
      }
    }
  }

  const startCi = clampCol(start.gx);
  const startRi = clampRow(start.gy);
  const goalCi = clampCol(goalSnap.gx);
  const goalRi = clampRow(goalSnap.gy);
  const startKey = toIdx(startCi, startRi);
  const goalKey = toIdx(goalCi, goalRi);

  const parent = new Int16Array(cols * rows).fill(-1);
  const visited = new Uint8Array(cols * rows);
  const queue: number[] = [startKey];
  visited[startKey] = 1;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const;

  let reached = startKey === goalKey;
  for (let head = 0; head < queue.length && !reached; head++) {
    const cur = queue[head];
    const ci = cur % cols;
    const ri = Math.floor(cur / cols);
    for (const [dc, dr] of dirs) {
      const nc = ci + dc;
      const nr = ri + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nk = toIdx(nc, nr);
      if (visited[nk] || !walkable[nk]) continue;
      if (dc !== 0 && dr !== 0) {
        if (!walkable[toIdx(ci + dc, ri)] || !walkable[toIdx(ci, ri + dr)]) continue;
      }
      visited[nk] = 1;
      parent[nk] = cur;
      if (nk === goalKey) {
        reached = true;
        break;
      }
      queue.push(nk);
    }
  }

  if (!reached) {
    return exactGoalWalkable ? [{ gx: toGx, gy: toGy }] : [goalSnap];
  }

  const gridPath: Array<{ gx: number; gy: number }> = [];
  let cur = goalKey;
  while (cur !== -1 && cur !== startKey) {
    const ci = cur % cols;
    const ri = Math.floor(cur / cols);
    gridPath.push({ gx: CAT_GRID_US[ci], gy: CAT_GRID_VS[ri] });
    cur = parent[cur];
  }
  gridPath.reverse();

  if (exactGoalWalkable) {
    const last = gridPath[gridPath.length - 1];
    if (!last || Math.hypot(last.gx - toGx, last.gy - toGy) > 0.05) {
      gridPath.push({ gx: toGx, gy: toGy });
    }
  } else if (gridPath.length === 0) {
    gridPath.push(goalSnap);
  }

  return gridPath;
}
