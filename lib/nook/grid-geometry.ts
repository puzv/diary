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

export function getSlotX(slotIdx: number, maxSlots: number, spanX: number): number {
  if (maxSlots === 1) return 0;
  if (maxSlots === 2) return slotIdx === 0 ? -spanX * 0.34 : spanX * 0.34;
  return (slotIdx - 1) * spanX * 0.35;
}

export function findAutoSpot(
  placed: readonly NookPlacedItem[],
  kind: NookItemKind,
): Partial<NookPlacedItem> | null {
  const spec = NookCatalog[kind];
  if (spec.stackable) {
    for (const parent of placed) {
      const pSpec = NookCatalog[parent.kind];
      if (!pSpec?.surfaceOffsetY || !pSpec.maxSlots || !pSpec.spanX) continue;
      if (
        (parent.layer === "wall" && (typeof parent.col !== "number" || typeof parent.wallY !== "number")) ||
        (parent.layer === "floor" && (typeof parent.gx !== "number" || typeof parent.gy !== "number")) ||
        (parent.layer !== "wall" && parent.layer !== "floor")
      ) {
        continue;
      }
      const used = new Set(
        placed.filter((c) => c.layer === "surface" && c.parentId === parent.id).map((c) => c.slotIdx ?? -1),
      );
      for (let s = 0; s < pSpec.maxSlots; s++) {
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

  const targetLayer = spec.layer === "rug" ? "rug" : "floor";
  const gw = spec.gw ?? 1;
  const gh = spec.gh ?? 1;
  for (let start = 0.5; start >= 0; start -= 0.5) {
    for (let gy = start; gy <= OBLIQUE_GRID.rows - gh; gy += 0.5) {
      for (let gx = start; gx <= OBLIQUE_GRID.cols - gw; gx += 0.5) {
        const collides = placed.some((other) => {
          if (other.layer !== targetLayer) return false;
          const oSpec = NookCatalog[other.kind];
          return boxesOverlap(gx, gy, gw, gh, other.gx ?? 0, other.gy ?? 0, oSpec.gw ?? 1, oSpec.gh ?? 1);
        });
        if (!collides) {
          return { layer: targetLayer, gx, gy };
        }
      }
    }
  }
  return null;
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
