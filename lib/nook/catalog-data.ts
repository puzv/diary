import {
  NOOK_CATEGORY_LABELS,
  NOOK_DEFAULTS_COPY,
  NOOK_ITEM_COPY,
  NOOK_SURFACE_COPY,
} from "../copy/hachimi.ts";
import { CAT_TEMPLATE_SPRITES, type CatSpriteSpec, NOOK_ITEM_SPRITES } from "./sprite-manifest.ts";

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
  | "lamp_desk"
  | "ceiling_pendant"
  | "ceiling_ivy"
  | "ceiling_garland"
  | "ceiling_mobile";

export type NookLayer = "ceiling" | "wall" | "rug" | "floor" | "surface";
export type NookWallSide = "back" | "left" | "right";
export type NookCategory = "all" | "surfaces" | "ceiling" | "wall" | "rug" | "furniture" | "small" | "shop";
export type NookPresetId = "read_corner" | "study_corner" | "custom";

export const DEFAULT_NOTE_TEXT = NOOK_DEFAULTS_COPY.defaultWallNoteText;
export const MAX_NOTE_LENGTH = 28;
export const DEFAULT_CAT_NAME = NOOK_DEFAULTS_COPY.previewCatName;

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
  sprites?: CatSpriteSpec;
};

export const PREVIEW_RESIDENT_CAT: RoamingCatSpec = {
  id: "preview_nuomi",
  templateCode: "journal_nuomi",
  name: DEFAULT_CAT_NAME,
  artStyle: "journal",
  coatId: "caramel_cream",
  rarity: "R",
  craft: "paper",
  natureLabel: NOOK_DEFAULTS_COPY.previewCatNatureLabel,
  get spriteUrl() {
    const spec = CAT_TEMPLATE_SPRITES.journal_nuomi;
    return spec?.poses?.sit ?? spec?.spriteUrl;
  },
  get sprites() {
    return CAT_TEMPLATE_SPRITES.journal_nuomi;
  },
};

export type NookPlacedItem = {
  id: string;
  kind: NookItemKind;
  layer: NookLayer;
  flipX: boolean;
  /** Optional 3-wall side for wall-mounted items (defaults to "back" for legacy saves). */
  wallSide?: NookWallSide;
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
  cols: 8,
  rows: 5.5,
  sideWallCols: 5.5,
  skew: 0.4,
  worldW: 688,
  worldH: 472,
  minWallY: 56,
  maxWallY: 198,
} as const;

export const WALLPAPERS: Record<WallpaperId, SurfaceSpec<WallpaperId>> = {
  wall_plaster: {
    id: "wall_plaster",
    name: NOOK_SURFACE_COPY.wallpapers.wall_plaster.name,
    price: 0,
    desc: NOOK_SURFACE_COPY.wallpapers.wall_plaster.desc,
    swatchColor: "#efe7d2",
    layerKind: "wall",
  },
  wall_sage: {
    id: "wall_sage",
    name: NOOK_SURFACE_COPY.wallpapers.wall_sage.name,
    price: 30,
    desc: NOOK_SURFACE_COPY.wallpapers.wall_sage.desc,
    swatchColor: "#d5decb",
    layerKind: "wall",
  },
};

export const FLOORINGS: Record<FlooringId, SurfaceSpec<FlooringId>> = {
  floor_oak: {
    id: "floor_oak",
    name: NOOK_SURFACE_COPY.floorings.floor_oak.name,
    price: 0,
    desc: NOOK_SURFACE_COPY.floorings.floor_oak.desc,
    swatchColor: "#ecdbb7",
    layerKind: "floor",
  },
  floor_walnut: {
    id: "floor_walnut",
    name: NOOK_SURFACE_COPY.floorings.floor_walnut.name,
    price: 35,
    desc: NOOK_SURFACE_COPY.floorings.floor_walnut.desc,
    swatchColor: "#b8936d",
    layerKind: "floor",
  },
};

export const NookCatalog: Record<NookItemKind, NookItemSpec> = {
  win_arch: {
    kind: "win_arch",
    name: NOOK_ITEM_COPY.win_arch.name,
    cat: "wall",
    layer: "wall",
    wCols: 1.5,
    defaultY: 174,
    price: 0,
    emitsLight: true,
    tag: NOOK_ITEM_COPY.win_arch.tag,
    ...NOOK_ITEM_SPRITES.win_arch,
  },
  shelf_wall: {
    kind: "shelf_wall",
    name: NOOK_ITEM_COPY.shelf_wall.name,
    cat: "wall",
    layer: "wall",
    wCols: 1.5,
    defaultY: 162,
    price: 0,
    surfaceOffsetY: -6,
    maxSlots: 2,
    spanX: 52,
    tag: NOOK_ITEM_COPY.shelf_wall.tag,
    ...NOOK_ITEM_SPRITES.shelf_wall,
  },
  lamp_sconce: {
    kind: "lamp_sconce",
    name: NOOK_ITEM_COPY.lamp_sconce.name,
    cat: "wall",
    layer: "wall",
    wCols: 1.0,
    defaultY: 158,
    price: 0,
    isLamp: true,
    tag: NOOK_ITEM_COPY.lamp_sconce.tag,
    ...NOOK_ITEM_SPRITES.lamp_sconce,
  },
  wall_note: {
    kind: "wall_note",
    name: NOOK_ITEM_COPY.wall_note.name,
    cat: "wall",
    layer: "wall",
    wCols: 1.0,
    defaultY: 154,
    price: 0,
    isNote: true,
    tag: NOOK_ITEM_COPY.wall_note.tag,
    ...NOOK_ITEM_SPRITES.wall_note,
  },

  rug_kilim: {
    kind: "rug_kilim",
    name: NOOK_ITEM_COPY.rug_kilim.name,
    cat: "rug",
    layer: "rug",
    gw: 3.0,
    gh: 2.5,
    price: 0,
    tag: NOOK_ITEM_COPY.rug_kilim.tag,
    ...NOOK_ITEM_SPRITES.rug_kilim,
  },
  rug_sage: {
    kind: "rug_sage",
    name: NOOK_ITEM_COPY.rug_sage.name,
    cat: "rug",
    layer: "rug",
    gw: 3.0,
    gh: 2.5,
    price: 35,
    tag: NOOK_ITEM_COPY.rug_sage.tag,
    ...NOOK_ITEM_SPRITES.rug_sage,
  },

  bookcase: {
    kind: "bookcase",
    name: NOOK_ITEM_COPY.bookcase.name,
    cat: "furniture",
    layer: "floor",
    gw: 1.5,
    gh: 1.0,
    price: 0,
    tag: NOOK_ITEM_COPY.bookcase.tag,
    ...NOOK_ITEM_SPRITES.bookcase,
  },
  armchair: {
    kind: "armchair",
    name: NOOK_ITEM_COPY.armchair.name,
    cat: "furniture",
    layer: "floor",
    gw: 1.5,
    gh: 1.5,
    price: 0,
    tag: NOOK_ITEM_COPY.armchair.tag,
    ...NOOK_ITEM_SPRITES.armchair,
  },
  desk_oak: {
    kind: "desk_oak",
    name: NOOK_ITEM_COPY.desk_oak.name,
    cat: "furniture",
    layer: "floor",
    gw: 2.0,
    gh: 1.5,
    price: 0,
    surfaceOffsetY: -54,
    maxSlots: 2,
    spanX: 46,
    tag: NOOK_ITEM_COPY.desk_oak.tag,
    ...NOOK_ITEM_SPRITES.desk_oak,
  },
  side_table: {
    kind: "side_table",
    name: NOOK_ITEM_COPY.side_table.name,
    cat: "furniture",
    layer: "floor",
    gw: 1.0,
    gh: 1.0,
    price: 0,
    surfaceOffsetY: -38,
    maxSlots: 1,
    spanX: 16,
    tag: NOOK_ITEM_COPY.side_table.tag,
    ...NOOK_ITEM_SPRITES.side_table,
  },
  cat_tower: {
    kind: "cat_tower",
    name: NOOK_ITEM_COPY.cat_tower.name,
    cat: "furniture",
    layer: "floor",
    gw: 1.5,
    gh: 1.5,
    price: 65,
    tag: NOOK_ITEM_COPY.cat_tower.tag,
    ...NOOK_ITEM_SPRITES.cat_tower,
  },
  cat_cushion: {
    kind: "cat_cushion",
    name: NOOK_ITEM_COPY.cat_cushion.name,
    cat: "furniture",
    layer: "floor",
    gw: 1.5,
    gh: 1.0,
    price: 0,
    isFlatMat: true,
    tag: NOOK_ITEM_COPY.cat_cushion.tag,
    ...NOOK_ITEM_SPRITES.cat_cushion,
  },
  cardboard_box: {
    kind: "cardboard_box",
    name: NOOK_ITEM_COPY.cardboard_box.name,
    cat: "furniture",
    layer: "floor",
    gw: 1.5,
    gh: 1.0,
    price: 25,
    tag: NOOK_ITEM_COPY.cardboard_box.tag,
    ...NOOK_ITEM_SPRITES.cardboard_box,
  },

  vermilion_diary: {
    kind: "vermilion_diary",
    name: NOOK_ITEM_COPY.vermilion_diary.name,
    cat: "small",
    layer: "floor",
    stackable: true,
    gw: 1.0,
    gh: 1.0,
    price: 0,
    tag: NOOK_ITEM_COPY.vermilion_diary.tag,
    ...NOOK_ITEM_SPRITES.vermilion_diary,
  },
  potted_plant: {
    kind: "potted_plant",
    name: NOOK_ITEM_COPY.potted_plant.name,
    cat: "small",
    layer: "floor",
    stackable: true,
    gw: 1.0,
    gh: 1.0,
    price: 0,
    tag: NOOK_ITEM_COPY.potted_plant.tag,
    ...NOOK_ITEM_SPRITES.potted_plant,
  },
  ceramic_bowl: {
    kind: "ceramic_bowl",
    name: NOOK_ITEM_COPY.ceramic_bowl.name,
    cat: "small",
    layer: "floor",
    stackable: true,
    gw: 1.0,
    gh: 1.0,
    price: 0,
    tag: NOOK_ITEM_COPY.ceramic_bowl.tag,
    ...NOOK_ITEM_SPRITES.ceramic_bowl,
  },
  yarn_ball: {
    kind: "yarn_ball",
    name: NOOK_ITEM_COPY.yarn_ball.name,
    cat: "small",
    layer: "floor",
    stackable: true,
    gw: 1.0,
    gh: 1.0,
    price: 20,
    tag: NOOK_ITEM_COPY.yarn_ball.tag,
    ...NOOK_ITEM_SPRITES.yarn_ball,
  },
  lamp_desk: {
    kind: "lamp_desk",
    name: NOOK_ITEM_COPY.lamp_desk.name,
    cat: "small",
    layer: "floor",
    stackable: true,
    gw: 1.0,
    gh: 1.0,
    price: 30,
    isLamp: true,
    tag: NOOK_ITEM_COPY.lamp_desk.tag,
    ...NOOK_ITEM_SPRITES.lamp_desk,
  },

  ceiling_pendant: {
    kind: "ceiling_pendant",
    name: NOOK_ITEM_COPY.ceiling_pendant.name,
    cat: "ceiling",
    layer: "ceiling",
    gw: 1.5,
    gh: 1.5,
    price: 0,
    isLamp: true,
    tag: NOOK_ITEM_COPY.ceiling_pendant.tag,
    ...NOOK_ITEM_SPRITES.ceiling_pendant,
  },
  ceiling_ivy: {
    kind: "ceiling_ivy",
    name: NOOK_ITEM_COPY.ceiling_ivy.name,
    cat: "ceiling",
    layer: "ceiling",
    gw: 1.0,
    gh: 1.0,
    price: 0,
    tag: NOOK_ITEM_COPY.ceiling_ivy.tag,
    ...NOOK_ITEM_SPRITES.ceiling_ivy,
  },
  ceiling_garland: {
    kind: "ceiling_garland",
    name: NOOK_ITEM_COPY.ceiling_garland.name,
    cat: "ceiling",
    layer: "ceiling",
    gw: 2.0,
    gh: 1.0,
    price: 30,
    isLamp: true,
    tag: NOOK_ITEM_COPY.ceiling_garland.tag,
    ...NOOK_ITEM_SPRITES.ceiling_garland,
  },
  ceiling_mobile: {
    kind: "ceiling_mobile",
    name: NOOK_ITEM_COPY.ceiling_mobile.name,
    cat: "ceiling",
    layer: "ceiling",
    gw: 1.5,
    gh: 1.5,
    price: 40,
    tag: NOOK_ITEM_COPY.ceiling_mobile.tag,
    ...NOOK_ITEM_SPRITES.ceiling_mobile,
  },
};

export const NOOK_CATEGORIES: ReadonlyArray<{ id: NookCategory; label: string }> = [
  { id: "all", label: NOOK_CATEGORY_LABELS.all },
  { id: "surfaces", label: NOOK_CATEGORY_LABELS.surfaces },
  { id: "ceiling", label: NOOK_CATEGORY_LABELS.ceiling },
  { id: "wall", label: NOOK_CATEGORY_LABELS.wall },
  { id: "rug", label: NOOK_CATEGORY_LABELS.rug },
  { id: "furniture", label: NOOK_CATEGORY_LABELS.furniture },
  { id: "small", label: NOOK_CATEGORY_LABELS.small },
  { id: "shop", label: NOOK_CATEGORY_LABELS.shop },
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
    { id: "r_pendant", kind: "ceiling_pendant", layer: "ceiling", gx: 3.0, gy: 1.5, flipX: false, lit: true },
    { id: "r_ivy", kind: "ceiling_ivy", layer: "ceiling", gx: 1.0, gy: 1.0, flipX: false },
    { id: "r_win", kind: "win_arch", layer: "wall", wallSide: "back", col: 3.0, wallY: 164, flipX: false },
    { id: "r_sconce", kind: "lamp_sconce", layer: "wall", wallSide: "left", col: 3.0, wallY: 146, flipX: false, lit: true },
    { id: "r_note", kind: "wall_note", layer: "wall", wallSide: "right", col: 1.5, wallY: 144, flipX: false, noteText: DEFAULT_NOTE_TEXT },
    { id: "r_rug", kind: "rug_kilim", layer: "rug", gx: 2.5, gy: 1.5, flipX: false },
    { id: "r_shelf", kind: "bookcase", layer: "floor", gx: 0.5, gy: 0.0, flipX: false },
    { id: "r_chair", kind: "armchair", layer: "floor", gx: 2.5, gy: 0.5, flipX: false },
    { id: "r_table", kind: "side_table", layer: "floor", gx: 4.5, gy: 0.5, flipX: false },
    { id: "r_diary", kind: "vermilion_diary", layer: "surface", parentId: "r_table", slotIdx: 0, flipX: false },
    { id: "r_cushion", kind: "cat_cushion", layer: "floor", gx: 2.5, gy: 3.0, flipX: false },
    { id: "r_plant", kind: "potted_plant", layer: "floor", gx: 6.5, gy: 0.5, flipX: false },
    { id: "r_bowl", kind: "ceramic_bowl", layer: "floor", gx: 6.0, gy: 2.5, flipX: false },
    { id: "r_tower", kind: "cat_tower", layer: "floor", gx: 0.5, gy: 2.5, flipX: false },
    { id: "r_yarn", kind: "yarn_ball", layer: "floor", gx: 4.5, gy: 3.5, flipX: false },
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
    { id: "p_pendant", kind: "ceiling_pendant", layer: "ceiling", gx: 4.0, gy: 1.5, flipX: false, lit: true },
    { id: "p_ivy", kind: "ceiling_ivy", layer: "ceiling", gx: 1.0, gy: 1.0, flipX: false },
    { id: "p_win", kind: "win_arch", layer: "wall", wallSide: "back", col: 2.0, wallY: 164, flipX: false },
    { id: "p_wshelf", kind: "shelf_wall", layer: "wall", wallSide: "back", col: 4.5, wallY: 154, flipX: false },
    { id: "p_sconce", kind: "lamp_sconce", layer: "wall", wallSide: "right", col: 2.0, wallY: 146, flipX: false, lit: true },
    {
      id: "p_rug",
      kind: ownedItems.has("rug_sage") ? "rug_sage" : "rug_kilim",
      layer: "rug",
      gx: 1.5,
      gy: 1.5,
      flipX: false,
    },
    { id: "p_tower", kind: "cat_tower", layer: "floor", gx: 0.5, gy: 0.5, flipX: false },
    { id: "p_plant", kind: "potted_plant", layer: "surface", parentId: "p_wshelf", slotIdx: 0, flipX: false },
    { id: "p_desk", kind: "desk_oak", layer: "floor", gx: 4.5, gy: 0.5, flipX: false },
    { id: "p_diary", kind: "vermilion_diary", layer: "surface", parentId: "p_desk", slotIdx: 0, flipX: false },
    { id: "p_dlamp", kind: "lamp_desk", layer: "surface", parentId: "p_desk", slotIdx: 1, flipX: false, lit: true },
    { id: "p_chair", kind: "armchair", layer: "floor", gx: 5.5, gy: 2.5, flipX: true },
    { id: "p_cushion", kind: "cat_cushion", layer: "floor", gx: 1.5, gy: 3.0, flipX: false },
    { id: "p_bowl", kind: "ceramic_bowl", layer: "floor", gx: 3.5, gy: 3.0, flipX: false },
    { id: "p_yarn", kind: "yarn_ball", layer: "floor", gx: 0.5, gy: 2.5, flipX: false },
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
