import {
  NookCatalog,
  OBLIQUE_GRID,
  type NookItemKind,
  type NookPlacedItem,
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
    return { x: pt.x, y: pt.y, z: 200 + (item.gy + gh) * 20 };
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
    const wallY = Math.max(145, Math.min(198, Math.round(svgY)));
    let ok = svgY <= 228;
    let reason = ok ? "贴墙对齐" : "请放到上方后墙区域";
    if (ok) {
      for (const other of placed) {
        if (other.id === ignoreId || other.layer !== "wall") continue;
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

  let ok = svgY >= 198;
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
    for (let col = 0.5; col <= OBLIQUE_GRID.cols - wCols; col += 0.5) {
      const cx = OBLIQUE_GRID.x0 + (col + wCols / 2) * OBLIQUE_GRID.colW;
      const res = validatePlacementCandidate(placed, kind, cx, spec.defaultY ?? 168, null);
      if (res.ok && res.layer === "wall") return { layer: "wall", col: res.col, wallY: res.wallY };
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
