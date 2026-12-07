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
export const DEFAULT_CAT_NAME = "糯米";

export type CatArtStyle = "journal" | "pixel" | "collage";
export type CatRarity = "N" | "R" | "SR" | "SSR" | "UR";
export type CatCraft = "linen" | "paper" | "silver" | "holo" | "gold";

export type RoamingCatSpec = {
  id: string;
  templateCode?: string;
  name: string;
  artStyle: CatArtStyle;
  coatId: string;
  rarity: CatRarity;
  craft?: CatCraft;
  hasWaxSeal?: boolean;
  natureLabel: string;
  spriteUrl?: string;
};

export const PREVIEW_RESIDENT_CAT: RoamingCatSpec = {
  id: "preview_nuomi",
  templateCode: "journal_nuomi",
  name: DEFAULT_CAT_NAME,
  artStyle: "journal",
  coatId: "caramel_cream",
  rarity: "R",
  craft: "paper",
  natureLabel: "书房试住小猫",
};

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
  version: 1 | 2;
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
  /** Low-profile floor mat/cushion that cats can walk and sleep on top of. */
  isFlatMat?: boolean;
  /** Optional custom image override for one-click artwork replacement. */
  spriteUrl?: string;
  spriteBox?: { x: number; y: number; width: number; height: number };
};

export const OBLIQUE_GRID = {
  x0: 176,
  y0: 212,
  colW: 68,
  rowH: 40,
  shearX: -16,
  cols: 6,
  rows: 4.5,
  skew: 0.4,
  worldW: 512,
  worldH: 368,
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
    gw: 2.0,
    gh: 1.5,
    price: 0,
    surfaceOffsetY: -54,
    maxSlots: 2,
    spanX: 46,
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
    gw: 1.5,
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
    isFlatMat: true,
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
    tag: "点击即可添小鱼干喂小猫",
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

export function buildReadCornerPreset(inventory?: NookInventory): NookRoomState {
  const ownedItems = new Set<NookItemKind>(inventory?.ownedItems ?? STARTER_OWNED_ITEMS);
  const ownedWalls = new Set<WallpaperId>(inventory?.ownedWalls ?? STARTER_OWNED_WALLS);
  const ownedFloors = new Set<FlooringId>(inventory?.ownedFloors ?? STARTER_OWNED_FLOORS);

  const candidates: NookPlacedItem[] = [
    { id: "r_win", kind: "win_arch", layer: "wall", col: 1.5, wallY: 172, flipX: false },
    { id: "r_sconce", kind: "lamp_sconce", layer: "wall", col: 3.0, wallY: 156, flipX: false, lit: true },
    { id: "r_note", kind: "wall_note", layer: "wall", col: 4.5, wallY: 152, flipX: false, noteText: DEFAULT_NOTE_TEXT },
    { id: "r_rug", kind: "rug_kilim", layer: "rug", gx: 1.0, gy: 1.0, flipX: false },
    { id: "r_shelf", kind: "bookcase", layer: "floor", gx: 0.0, gy: 0.0, flipX: false },
    { id: "r_chair", kind: "armchair", layer: "floor", gx: 1.5, gy: 1.0, flipX: false },
    { id: "r_table", kind: "side_table", layer: "floor", gx: 3.0, gy: 1.0, flipX: false },
    { id: "r_diary", kind: "vermilion_diary", layer: "surface", parentId: "r_table", slotIdx: 0, flipX: false },
    { id: "r_cushion", kind: "cat_cushion", layer: "floor", gx: 1.5, gy: 2.5, flipX: false },
    { id: "r_plant", kind: "potted_plant", layer: "floor", gx: 4.5, gy: 0.0, flipX: false },
    { id: "r_bowl", kind: "ceramic_bowl", layer: "floor", gx: 4.5, gy: 2.0, flipX: false },
    { id: "r_tower", kind: "cat_tower", layer: "floor", gx: 0.0, gy: 2.5, flipX: false },
    { id: "r_yarn", kind: "yarn_ball", layer: "floor", gx: 3.5, gy: 3.0, flipX: false },
  ];

  const placed = candidates.filter((item) => ownedItems.has(item.kind));
  return {
    version: 2,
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
    { id: "p_win", kind: "win_arch", layer: "wall", col: 1.0, wallY: 172, flipX: false },
    { id: "p_wshelf", kind: "shelf_wall", layer: "wall", col: 3.0, wallY: 162, flipX: false },
    { id: "p_sconce", kind: "lamp_sconce", layer: "wall", col: 5.0, wallY: 156, flipX: false, lit: true },
    {
      id: "p_rug",
      kind: ownedItems.has("rug_sage") ? "rug_sage" : "rug_kilim",
      layer: "rug",
      gx: 0.5,
      gy: 1.5,
      flipX: false,
    },
    { id: "p_tower", kind: "cat_tower", layer: "floor", gx: 1.5, gy: 0.5, flipX: false },
    { id: "p_plant", kind: "potted_plant", layer: "surface", parentId: "p_wshelf", slotIdx: 0, flipX: false },
    { id: "p_desk", kind: "desk_oak", layer: "floor", gx: 3.5, gy: 0.5, flipX: false },
    { id: "p_diary", kind: "vermilion_diary", layer: "surface", parentId: "p_desk", slotIdx: 0, flipX: false },
    { id: "p_dlamp", kind: "lamp_desk", layer: "surface", parentId: "p_desk", slotIdx: 1, flipX: false, lit: true },
    { id: "p_chair", kind: "armchair", layer: "floor", gx: 4.0, gy: 2.5, flipX: true },
    { id: "p_cushion", kind: "cat_cushion", layer: "floor", gx: 0.5, gy: 2.5, flipX: false },
    { id: "p_bowl", kind: "ceramic_bowl", layer: "floor", gx: 2.5, gy: 2.5, flipX: false },
    { id: "p_yarn", kind: "yarn_ball", layer: "floor", gx: 0.0, gy: 1.0, flipX: false },
  ];

  const placed = candidates.filter((item) => ownedItems.has(item.kind));
  return {
    version: 2,
    activePreset: "study_corner",
    wallpaperId: ownedWalls.has("wall_sage") ? "wall_sage" : "wall_plaster",
    flooringId: ownedFloors.has("floor_walnut") ? "floor_walnut" : "floor_oak",
    placed,
  };
}
