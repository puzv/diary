export type WallpaperId = "wall_plaster" | "wall_sage";
export type FlooringId = "floor_oak" | "floor_walnut";

export type NookItemKind =
  | "win_arch"
  | "shelf_wall"
  | "lamp_sconce"
  | "wall_note"
  | "rug_kilim"
  | "rug_sage"
  | "bookcase"
  | "armchair"
  | "desk_oak"
  | "side_table"
  | "cat_tower"
  | "cat_cushion"
  | "cardboard_box"
  | "vermilion_diary"
  | "potted_plant"
  | "ceramic_bowl"
  | "yarn_ball"
  | "lamp_desk";

export type NookLayer = "wall" | "rug" | "floor" | "surface";
export type NookCategory = "all" | "surfaces" | "wall" | "rug" | "furniture" | "small" | "shop";
export type NookPresetId = "read_corner" | "study_corner" | "custom";

export const DEFAULT_NOTE_TEXT = "10.14 · 初闻桂花香";
export const MAX_NOTE_LENGTH = 28;

export type NookPlacedItem = {
  id: string;
  kind: NookItemKind;
  layer: NookLayer;
  flipX: boolean;
  col?: number;
  wallY?: number;
  gx?: number;
  gy?: number;
  parentId?: string;
  slotIdx?: number;
  lit?: boolean;
  noteText?: string;
};

export type NookRoomState = {
  version: 1;
  activePreset: NookPresetId;
  wallpaperId: WallpaperId;
  flooringId: FlooringId;
  placed: NookPlacedItem[];
};

export type NookInventory = {
  ownedWalls: WallpaperId[];
  ownedFloors: FlooringId[];
  ownedItems: NookItemKind[];
};

export type SurfaceSpec<Id extends string> = {
  id: Id;
  name: string;
  price: number;
  desc: string;
  swatchColor: string;
  layerKind: "wall" | "floor";
};

export type NookItemSpec = {
  kind: NookItemKind;
  name: string;
  cat: Exclude<NookCategory, "all" | "surfaces" | "shop">;
  layer: Exclude<NookLayer, "surface">;
  price: number;
  tag: string;
  wCols?: number;
  defaultY?: number;
  gw?: number;
  gh?: number;
  stackable?: boolean;
  surfaceOffsetY?: number;
  maxSlots?: number;
  spanX?: number;
  emitsLight?: boolean;
  isLamp?: boolean;
  isNote?: boolean;
  /** Optional custom image override for one-click artwork replacement. */
  spriteUrl?: string;
  spriteBox?: { x: number; y: number; width: number; height: number };
};

export const OBLIQUE_GRID = {
  x0: 184,
  y0: 217,
  colW: 64,
  rowH: 37.8,
  shearX: -15.2,
  cols: 8,
  rows: 5,
  skew: 0.4021,
} as const;

export const WALLPAPERS: Record<WallpaperId, SurfaceSpec<WallpaperId>> = {
  wall_plaster: {
    id: "wall_plaster",
    name: "暖米灰泥素墙",
    price: 0,
    desc: "温柔纸本肌理，留白最耐看",
    swatchColor: "#efe7d2",
    layerKind: "wall",
  },
  wall_sage: {
    id: "wall_sage",
    name: "鼠尾草藤纹竖墙",
    price: 30,
    desc: "淡雅手绘植物细纹墙纸",
    swatchColor: "#d5decb",
    layerKind: "wall",
  },
};

export const FLOORINGS: Record<FlooringId, SurfaceSpec<FlooringId>> = {
  floor_oak: {
    id: "floor_oak",
    name: "浅橡木斜拼地板",
    price: 0,
    desc: "温润日光感长条木板",
    swatchColor: "#ecdbb7",
    layerKind: "floor",
  },
  floor_walnut: {
    id: "floor_walnut",
    name: "暖胡桃复古地板",
    price: 35,
    desc: "沉淀书房味的深胡桃木",
    swatchColor: "#b8936d",
    layerKind: "floor",
  },
};

export const NookCatalog: Record<NookItemKind, NookItemSpec> = {
  win_arch: {
    kind: "win_arch",
    name: "拱顶静谧木窗",
    cat: "wall",
    layer: "wall",
    wCols: 1.5,
    defaultY: 174,
    price: 0,
    emitsLight: true,
    tag: "窗光照亮书房，移动窗户光斑跟着走",
  },
  shelf_wall: {
    kind: "shelf_wall",
    name: "墙挂原木隔板",
    cat: "wall",
    layer: "wall",
    wCols: 1.5,
    defaultY: 162,
    price: 0,
    surfaceOffsetY: -6,
    maxSlots: 2,
    spanX: 52,
    tag: "墙上可摆 2 件小物",
  },
  lamp_sconce: {
    kind: "lamp_sconce",
    name: "黄铜百褶小壁灯",
    cat: "wall",
    layer: "wall",
    wCols: 1.0,
    defaultY: 158,
    price: 0,
    isLamp: true,
    tag: "点击可开关暖黄壁灯",
  },
  wall_note: {
    kind: "wall_note",
    name: "墙面日记纪念便签",
    cat: "wall",
    layer: "wall",
    wCols: 1.0,
    defaultY: 154,
    price: 0,
    isNote: true,
    tag: "把想记住的某一天贴在墙上",
  },

  rug_kilim: {
    kind: "rug_kilim",
    name: "赤陶几何编织毯",
    cat: "rug",
    layer: "rug",
    gw: 3.0,
    gh: 2.5,
    price: 0,
    tag: "圈出暖烘烘的阅读区，家具可压在上面",
  },
  rug_sage: {
    kind: "rug_sage",
    name: "鼠尾草暖格纹毯",
    cat: "rug",
    layer: "rug",
    gw: 3.0,
    gh: 2.5,
    price: 35,
    tag: "森林与亚麻色调格纹毯",
  },

  bookcase: {
    kind: "bookcase",
    name: "拱顶独立原木书柜",
    cat: "furniture",
    layer: "floor",
    gw: 1.5,
    gh: 1.0,
    price: 0,
    tag: "带弧形拱顶的三层书柜",
  },
  armchair: {
    kind: "armchair",
    name: "鼠尾草亚麻扶手椅",
    cat: "furniture",
    layer: "floor",
    gw: 1.5,
    gh: 1.5,
    price: 0,
    tag: "软软的阅读单人沙发",
  },
  desk_oak: {
    kind: "desk_oak",
    name: "原木双抽写作小桌",
    cat: "furniture",
    layer: "floor",
    gw: 2.5,
    gh: 1.5,
    price: 0,
    surfaceOffsetY: -54,
    maxSlots: 2,
    spanX: 52,
    tag: "桌面支持同时叠放 2 件小物",
  },
  side_table: {
    kind: "side_table",
    name: "圆润日记边桌",
    cat: "furniture",
    layer: "floor",
    gw: 1.0,
    gh: 1.0,
    price: 0,
    surfaceOffsetY: -38,
    maxSlots: 1,
    spanX: 16,
    tag: "放手账本或小台灯刚刚好",
  },
  cat_tower: {
    kind: "cat_tower",
    name: "剑麻双层猫爬架",
    cat: "furniture",
    layer: "floor",
    gw: 2.0,
    gh: 1.5,
    price: 65,
    tag: "猫树瞭望台 + 小木屋",
  },
  cat_cushion: {
    kind: "cat_cushion",
    name: "藤编云朵猫软垫",
    cat: "furniture",
    layer: "floor",
    gw: 1.5,
    gh: 1.0,
    price: 0,
    tag: "摆在哪儿猫就在哪儿打盹",
  },
  cardboard_box: {
    kind: "cardboard_box",
    name: "藏猫瓦楞纸箱",
    cat: "furniture",
    layer: "floor",
    gw: 1.5,
    gh: 1.0,
    price: 25,
    tag: "有神秘吸引力的纸箱角落",
  },

  vermilion_diary: {
    kind: "vermilion_diary",
    name: "摊开朱红手账本",
    cat: "small",
    layer: "floor",
    stackable: true,
    gw: 1.0,
    gh: 1.0,
    price: 0,
    tag: "放边桌或书桌上，一隅日记记忆",
  },
  potted_plant: {
    kind: "potted_plant",
    name: "赤陶镜面草盆栽",
    cat: "small",
    layer: "floor",
    stackable: true,
    gw: 1.0,
    gh: 1.0,
    price: 0,
    tag: "生机盎然的小绿植",
  },
  ceramic_bowl: {
    kind: "ceramic_bowl",
    name: "青花小鱼陶瓷碗",
    cat: "small",
    layer: "floor",
    stackable: true,
    gw: 1.0,
    gh: 1.0,
    price: 0,
    tag: "后续第3步可直接喂小鱼饼",
  },
  yarn_ball: {
    kind: "yarn_ball",
    name: "茜草红毛线球",
    cat: "small",
    layer: "floor",
    stackable: true,
    gw: 1.0,
    gh: 1.0,
    price: 20,
    tag: "摊在地毯边最有生活感",
  },
  lamp_desk: {
    kind: "lamp_desk",
    name: "黄铜百褶小台灯",
    cat: "small",
    layer: "floor",
    stackable: true,
    gw: 1.0,
    gh: 1.0,
    price: 30,
    isLamp: true,
    tag: "放上桌，夜晚点亮一圈暖光",
  },
};

export const NOOK_CATEGORIES: ReadonlyArray<{ id: NookCategory; label: string }> = [
  { id: "all", label: "全部" },
  { id: "surfaces", label: "🎨 墙面地板" },
  { id: "wall", label: "🪟 墙挂与便签" },
  { id: "rug", label: "🧶 编织地毯" },
  { id: "furniture", label: "🪑 房间大件" },
  { id: "small", label: "🐾 桌面与小物" },
  { id: "shop", label: "🐟 家具铺" },
];

export const STARTER_OWNED_WALLS: WallpaperId[] = ["wall_plaster"];
export const STARTER_OWNED_FLOORS: FlooringId[] = ["floor_oak"];
export const STARTER_OWNED_ITEMS: NookItemKind[] = (Object.keys(NookCatalog) as NookItemKind[]).filter(
  (k) => NookCatalog[k].price === 0,
);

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

export function buildReadCornerPreset(inventory?: NookInventory): NookRoomState {
  const ownedItems = new Set<NookItemKind>(inventory?.ownedItems ?? STARTER_OWNED_ITEMS);
  const ownedWalls = new Set<WallpaperId>(inventory?.ownedWalls ?? STARTER_OWNED_WALLS);
  const ownedFloors = new Set<FlooringId>(inventory?.ownedFloors ?? STARTER_OWNED_FLOORS);

  const candidates: NookPlacedItem[] = [
    { id: "r_win", kind: "win_arch", layer: "wall", col: 1.5, wallY: 174, flipX: false },
    { id: "r_note", kind: "wall_note", layer: "wall", col: 4.5, wallY: 148, flipX: false, noteText: DEFAULT_NOTE_TEXT },
    { id: "r_rug", kind: "rug_kilim", layer: "rug", gx: 1.0, gy: 1.0, flipX: false },
    { id: "r_shelf", kind: "bookcase", layer: "floor", gx: 0.0, gy: 0.0, flipX: false },
    { id: "r_chair", kind: "armchair", layer: "floor", gx: 1.5, gy: 1.0, flipX: false },
    { id: "r_table", kind: "side_table", layer: "floor", gx: 3.0, gy: 1.0, flipX: false },
    { id: "r_diary", kind: "vermilion_diary", layer: "surface", parentId: "r_table", slotIdx: 0, flipX: false },
    { id: "r_cushion", kind: "cat_cushion", layer: "floor", gx: 2.0, gy: 2.5, flipX: false },
    { id: "r_plant", kind: "potted_plant", layer: "floor", gx: 4.5, gy: 0.0, flipX: false },
    { id: "r_bowl", kind: "ceramic_bowl", layer: "floor", gx: 5.5, gy: 1.5, flipX: false },
    { id: "r_tower", kind: "cat_tower", layer: "floor", gx: 6.0, gy: 0.5, flipX: false },
    { id: "r_yarn", kind: "yarn_ball", layer: "floor", gx: 5.5, gy: 2.5, flipX: false },
  ];

  const placed = candidates.filter((item) => ownedItems.has(item.kind));
  return {
    version: 1,
    activePreset: "read_corner",
    wallpaperId: ownedWalls.has("wall_plaster") ? "wall_plaster" : STARTER_OWNED_WALLS[0],
    flooringId: ownedFloors.has("floor_oak") ? "floor_oak" : STARTER_OWNED_FLOORS[0],
    placed,
  };
}

export function buildStudyCornerPreset(inventory?: NookInventory): NookRoomState {
  const ownedItems = new Set<NookItemKind>(inventory?.ownedItems ?? STARTER_OWNED_ITEMS);
  const ownedWalls = new Set<WallpaperId>(inventory?.ownedWalls ?? STARTER_OWNED_WALLS);
  const ownedFloors = new Set<FlooringId>(inventory?.ownedFloors ?? STARTER_OWNED_FLOORS);

  const candidates: NookPlacedItem[] = [
    { id: "p_win", kind: "win_arch", layer: "wall", col: 1.5, wallY: 174, flipX: false },
    { id: "p_wshelf", kind: "shelf_wall", layer: "wall", col: 4.0, wallY: 160, flipX: false },
    { id: "p_sconce", kind: "lamp_sconce", layer: "wall", col: 6.5, wallY: 158, flipX: false, lit: true },
    {
      id: "p_rug",
      kind: ownedItems.has("rug_sage") ? "rug_sage" : "rug_kilim",
      layer: "rug",
      gx: 1.5,
      gy: 2.0,
      flipX: false,
    },
    { id: "p_tower", kind: "cat_tower", layer: "floor", gx: 2.0, gy: 1.5, flipX: false },
    { id: "p_plant", kind: "potted_plant", layer: "surface", parentId: "p_wshelf", slotIdx: 0, flipX: false },
    { id: "p_desk", kind: "desk_oak", layer: "floor", gx: 4.5, gy: 0.5, flipX: false },
    { id: "p_diary", kind: "vermilion_diary", layer: "surface", parentId: "p_desk", slotIdx: 0, flipX: false },
    { id: "p_dlamp", kind: "lamp_desk", layer: "surface", parentId: "p_desk", slotIdx: 1, flipX: false, lit: true },
    { id: "p_chair", kind: "armchair", layer: "floor", gx: 5.5, gy: 2.5, flipX: true },
    { id: "p_cushion", kind: "cat_cushion", layer: "floor", gx: 0.5, gy: 2.5, flipX: false },
    { id: "p_bowl", kind: "ceramic_bowl", layer: "floor", gx: 0.5, gy: 1.0, flipX: false },
    { id: "p_yarn", kind: "yarn_ball", layer: "floor", gx: 3.5, gy: 3.5, flipX: false },
  ];

  const placed = candidates.filter((item) => ownedItems.has(item.kind));
  return {
    version: 1,
    activePreset: "study_corner",
    wallpaperId: ownedWalls.has("wall_sage") ? "wall_sage" : "wall_plaster",
    flooringId: ownedFloors.has("floor_walnut") ? "floor_walnut" : "floor_oak",
    placed,
  };
}

export function normalizeInventory(raw: unknown): NookInventory {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const wallSet = new Set<WallpaperId>(STARTER_OWNED_WALLS);
  const floorSet = new Set<FlooringId>(STARTER_OWNED_FLOORS);
  const itemSet = new Set<NookItemKind>(STARTER_OWNED_ITEMS);

  if (Array.isArray(obj.ownedWalls)) {
    for (const id of obj.ownedWalls) {
      if (typeof id === "string" && id in WALLPAPERS) wallSet.add(id as WallpaperId);
    }
  }
  if (Array.isArray(obj.ownedFloors)) {
    for (const id of obj.ownedFloors) {
      if (typeof id === "string" && id in FLOORINGS) floorSet.add(id as FlooringId);
    }
  }
  if (Array.isArray(obj.ownedItems)) {
    for (const id of obj.ownedItems) {
      if (typeof id === "string" && id in NookCatalog) itemSet.add(id as NookItemKind);
    }
  }

  return {
    ownedWalls: Array.from(wallSet),
    ownedFloors: Array.from(floorSet),
    ownedItems: Array.from(itemSet),
  };
}

const ITEM_ID_RE = /^[a-zA-Z0-9_-]{2,48}$/;

export function validateRoomStateStructure(
  raw: unknown,
  inventory: NookInventory,
): { ok: true; state: NookRoomState } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "无效的房间数据结构" };
  }
  const obj = raw as Record<string, unknown>;
  const wallpaperId = typeof obj.wallpaperId === "string" ? obj.wallpaperId : "wall_plaster";
  const flooringId = typeof obj.flooringId === "string" ? obj.flooringId : "floor_oak";

  if (!(wallpaperId in WALLPAPERS) || !inventory.ownedWalls.includes(wallpaperId as WallpaperId)) {
    return { ok: false, error: "墙纸未解锁或不存在" };
  }
  if (!(flooringId in FLOORINGS) || !inventory.ownedFloors.includes(flooringId as FlooringId)) {
    return { ok: false, error: "地板未解锁或不存在" };
  }

  const activePreset: NookPresetId =
    obj.activePreset === "read_corner" || obj.activePreset === "study_corner" || obj.activePreset === "custom"
      ? obj.activePreset
      : "custom";

  if (!Array.isArray(obj.placed) || obj.placed.length > 32) {
    return { ok: false, error: "摆放物品数量异常" };
  }

  const normalized: NookPlacedItem[] = [];
  const seenIds = new Set<string>();
  const seenKinds = new Set<NookItemKind>();

  for (const entry of obj.placed) {
    if (!entry || typeof entry !== "object") {
      return { ok: false, error: "家具项格式无效" };
    }
    const item = entry as Record<string, unknown>;
    if (typeof item.id !== "string" || !ITEM_ID_RE.test(item.id) || seenIds.has(item.id)) {
      return { ok: false, error: "家具 ID 无效或重复" };
    }
    if (typeof item.kind !== "string" || !(item.kind in NookCatalog)) {
      return { ok: false, error: "未知家具类型" };
    }
    const kind = item.kind as NookItemKind;
    if (!inventory.ownedItems.includes(kind) || seenKinds.has(kind)) {
      return { ok: false, error: "包含未解锁或重复的家具" };
    }
    const spec = NookCatalog[kind];
    seenIds.add(item.id);
    seenKinds.add(kind);

    const flipX = Boolean(item.flipX);
    const lit = typeof item.lit === "boolean" ? item.lit : undefined;
    const noteText =
      spec.isNote && typeof item.noteText === "string"
        ? item.noteText.trim().slice(0, MAX_NOTE_LENGTH) || DEFAULT_NOTE_TEXT
        : undefined;

    const layer = item.layer;
    if (layer === "wall") {
      if (spec.layer !== "wall") return { ok: false, error: "图层类型不匹配" };
      const col = typeof item.col === "number" ? snapHalf(item.col) : NaN;
      const wallY = typeof item.wallY === "number" ? Math.round(item.wallY) : NaN;
      const wCols = spec.wCols ?? 1;
      if (!Number.isFinite(col) || col < 0 || col > OBLIQUE_GRID.cols - wCols || !Number.isFinite(wallY) || wallY < 145 || wallY > 198) {
        return { ok: false, error: "墙面坐标越界" };
      }
      normalized.push({ id: item.id, kind, layer: "wall", flipX, col, wallY, lit, noteText });
    } else if (layer === "rug" || layer === "floor") {
      if (spec.layer !== layer) return { ok: false, error: "图层类型不匹配" };
      const gx = typeof item.gx === "number" ? snapHalf(item.gx) : NaN;
      const gy = typeof item.gy === "number" ? snapHalf(item.gy) : NaN;
      const gw = spec.gw ?? 1;
      const gh = spec.gh ?? 1;
      if (!Number.isFinite(gx) || gx < 0 || gx > OBLIQUE_GRID.cols - gw || !Number.isFinite(gy) || gy < 0 || gy > OBLIQUE_GRID.rows - gh) {
        return { ok: false, error: "地面坐标越界" };
      }
      normalized.push({ id: item.id, kind, layer, flipX, gx, gy, lit });
    } else if (layer === "surface") {
      if (!spec.stackable || typeof item.parentId !== "string" || !ITEM_ID_RE.test(item.parentId) || typeof item.slotIdx !== "number") {
        return { ok: false, error: "桌面叠放信息无效" };
      }
      normalized.push({
        id: item.id,
        kind,
        layer: "surface",
        flipX,
        parentId: item.parentId,
        slotIdx: Math.trunc(item.slotIdx),
        lit,
      });
    } else {
      return { ok: false, error: "未知家具图层" };
    }
  }

  // Verify non-overlap & valid parent slots
  const usedSlots = new Set<string>();
  for (let i = 0; i < normalized.length; i++) {
    const a = normalized[i];
    const specA = NookCatalog[a.kind];
    if (a.layer === "surface") {
      const parent = normalized.find((p) => p.id === a.parentId);
      const pSpec = parent ? NookCatalog[parent.kind] : null;
      if (!parent || !pSpec?.maxSlots || a.slotIdx === undefined || a.slotIdx < 0 || a.slotIdx >= pSpec.maxSlots) {
        return { ok: false, error: "桌面母体或槽位无效" };
      }
      const slotKey = `${parent.id}:${a.slotIdx}`;
      if (usedSlots.has(slotKey)) return { ok: false, error: "桌面槽位冲突" };
      usedSlots.add(slotKey);
      continue;
    }

    for (let j = i + 1; j < normalized.length; j++) {
      const b = normalized[j];
      if (b.layer !== a.layer) continue;
      const specB = NookCatalog[b.kind];
      if (a.layer === "wall") {
        if (boxesOverlap(a.col!, a.wallY! - 55, specA.wCols ?? 1, 65, b.col!, b.wallY! - 55, specB.wCols ?? 1, 65)) {
          return { ok: false, error: "墙面物品存在重叠" };
        }
      } else {
        if (boxesOverlap(a.gx!, a.gy!, specA.gw ?? 1, specA.gh ?? 1, b.gx!, b.gy!, specB.gw ?? 1, specB.gh ?? 1)) {
          return { ok: false, error: "地面或地毯物品存在重叠" };
        }
      }
    }
  }

  return {
    ok: true,
    state: {
      version: 1,
      activePreset,
      wallpaperId: wallpaperId as WallpaperId,
      flooringId: flooringId as FlooringId,
      placed: normalized,
    },
  };
}

export function normalizeRoomState(raw: unknown, inventory: NookInventory): NookRoomState {
  if (raw && typeof raw === "object" && Object.keys(raw as Record<string, unknown>).length > 0) {
    const validated = validateRoomStateStructure(raw, inventory);
    if (validated.ok) return validated.state;
  }
  return buildReadCornerPreset(inventory);
}
