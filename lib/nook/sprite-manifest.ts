/**
 * Centralized watercolor WebP sprite manifest for `/hachimi` Study Nook & Series 01 Cats.
 *
 * Exclusive territory for the `diary-art` (`feat/wave1-art`) track:
 * place transparent WebP assets under `public/nook/` and configure `spriteUrl` + `spriteBox`
 * here without touching UI layout `.tsx` files or `lib/copy/hachimi.ts`.
 *
 * Note: keep all imports type-only with explicit `.ts` extensions so Node
 * `--experimental-strip-types` unit tests execute with zero circular runtime dependency.
 */

import type { FlooringId, NookItemKind, WallpaperId } from "./catalog-data.ts";

export type SpriteBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ItemSpriteSpec = {
  /** Daytime / default transparent WebP path under `public/` (e.g. `"/nook/items/desk_oak.webp"`). */
  spriteUrl?: string;
  /** Optional night-mode WebP override (`isDark === true`). Falls back to subtle CSS night tint on `spriteUrl`. */
  spriteNightUrl?: string;
  /** Optional lamp-off WebP override when `isLamp && !lit`. */
  spriteLitOffUrl?: string;
  /** Optional filled-bowl WebP override when `kind === "ceramic_bowl" && bowlFish > 0`. */
  spriteFullUrl?: string;
  /** Anchor-relative SVG bounding box where `(0, 0)` is the floor/wall/surface placement anchor. */
  spriteBox: SpriteBox;
};

export type SurfaceSpriteSpec = {
  /** Daytime surface texture under `public/` (e.g. `"/nook/surfaces/wall_plaster.webp"`). */
  spriteUrl?: string;
  /** Optional night-mode texture override (`isDark === true`). */
  spriteNightUrl?: string;
};

export type CatSpriteSpec = {
  /** Optional transparent WebP sprite for the cat inside the Study Nook. */
  spriteUrl?: string;
};

/**
 * Pre-calibrated `spriteBox` anchors for all 18 Study Nook items matching the existing
 * `OBLIQUE_GRID` (`skew = 0.4`, `colW = 68`, `rowH = 40`, `shearX = -16`) SVG geometry.
 * Leave `spriteUrl` undefined to render the built-in hand-drawn SVG fallback.
 */
export const NOOK_ITEM_SPRITES: Record<NookItemKind, ItemSpriteSpec> = {
  win_arch: {
    spriteUrl: undefined,
    spriteBox: { x: -46, y: -90, width: 92, height: 98 },
  },
  shelf_wall: {
    spriteUrl: undefined,
    spriteBox: { x: -44, y: -18, width: 90, height: 32 },
  },
  lamp_sconce: {
    spriteUrl: undefined,
    spriteBox: { x: -16, y: -46, width: 44, height: 42 },
  },
  wall_note: {
    spriteUrl: undefined,
    spriteBox: { x: -22, y: -42, width: 44, height: 44 },
  },
  rug_kilim: {
    spriteUrl: undefined,
    spriteBox: { x: -108, y: -40, width: 216, height: 80 },
  },
  rug_sage: {
    spriteUrl: undefined,
    spriteBox: { x: -108, y: -40, width: 216, height: 80 },
  },
  bookcase: {
    spriteUrl: undefined,
    spriteBox: { x: -46, y: -104, width: 84, height: 108 },
  },
  armchair: {
    spriteUrl: undefined,
    spriteBox: { x: -40, y: -80, width: 80, height: 84 },
  },
  desk_oak: {
    spriteUrl: undefined,
    spriteBox: { x: -60, y: -74, width: 116, height: 86 },
  },
  side_table: {
    spriteUrl: undefined,
    spriteBox: { x: -28, y: -52, width: 56, height: 56 },
  },
  cat_tower: {
    spriteUrl: undefined,
    spriteBox: { x: -38, y: -108, width: 76, height: 114 },
  },
  cat_cushion: {
    spriteUrl: undefined,
    spriteBox: { x: -40, y: -28, width: 80, height: 36 },
  },
  cardboard_box: {
    spriteUrl: undefined,
    spriteBox: { x: -32, y: -44, width: 64, height: 50 },
  },
  vermilion_diary: {
    spriteUrl: undefined,
    spriteBox: { x: -18, y: -18, width: 38, height: 22 },
  },
  potted_plant: {
    spriteUrl: undefined,
    spriteBox: { x: -24, y: -64, width: 48, height: 68 },
  },
  ceramic_bowl: {
    spriteUrl: undefined,
    spriteBox: { x: -16, y: -16, width: 32, height: 20 },
  },
  yarn_ball: {
    spriteUrl: undefined,
    spriteBox: { x: -14, y: -20, width: 58, height: 24 },
  },
  lamp_desk: {
    spriteUrl: undefined,
    spriteBox: { x: -16, y: -44, width: 32, height: 46 },
  },
};

export const NOOK_SURFACE_SPRITES: {
  wallpapers: Record<WallpaperId, SurfaceSpriteSpec>;
  floorings: Record<FlooringId, SurfaceSpriteSpec>;
} = {
  wallpapers: {
    wall_plaster: { spriteUrl: undefined },
    wall_sage: { spriteUrl: undefined },
  },
  floorings: {
    floor_oak: { spriteUrl: undefined },
    floor_walnut: { spriteUrl: undefined },
  },
};

export const CAT_TEMPLATE_SPRITES: Record<string, CatSpriteSpec> = {
  journal_mianmian: { spriteUrl: undefined },
  pixel_mantou: { spriteUrl: undefined },
  collage_zhituan: { spriteUrl: undefined },
  journal_nuomi: { spriteUrl: undefined },
  pixel_youtiao: { spriteUrl: undefined },
  journal_guihua: { spriteUrl: undefined },
  pixel_zhishi: { spriteUrl: undefined },
  pixel_meiqiu: { spriteUrl: undefined },
  collage_yunduo: { spriteUrl: undefined },
  collage_hupo: { spriteUrl: undefined },
};
