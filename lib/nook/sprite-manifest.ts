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
import { SERIES_01_CATS } from "./series/series-01.ts";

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
  /** Fallback static WebP sprite for Study Nook if WebGL2/rig loading fails (`sit.webp`). */
  spriteUrl?: string;
  /** Dedicated high-resolution transparent WebP portrait for 3D Collectible Cards & mini thumbs (`planeFg`). */
  cardUrl?: string;
  /** Render sprites with crisp nearest-neighbor pixel grid (`image-rendering: pixelated`). */
  pixelated?: boolean;
  /** Optional night-mode CSS filter override (e.g. gentler dimming for dark coats like `pixel_meiqiu`). */
  nightFilter?: string;
};

/**
 * Pre-calibrated `spriteBox` anchors for all 18 Study Nook items matching the existing
 * `OBLIQUE_GRID` (`skew = 0.4`, `colW = 68`, `rowH = 40`, `shearX = -16`) SVG geometry.
 * Leave `spriteUrl` undefined to render the built-in hand-drawn SVG fallback.
 */
export const NOOK_ITEM_SPRITES: Record<NookItemKind, ItemSpriteSpec> = {
  win_arch: {
    spriteUrl: "/nook/items/win_arch.webp",
    spriteNightUrl: "/nook/items/win_arch_night.webp",
    spriteBox: { x: -59, y: -94, width: 118, height: 104 },
  },
  shelf_wall: {
    spriteUrl: "/nook/items/shelf_wall.webp",
    spriteBox: { x: -49.9, y: -15.2, width: 99.7, height: 37.5 },
  },
  lamp_sconce: {
    spriteUrl: "/nook/items/lamp_sconce.webp",
    spriteLitOffUrl: "/nook/items/lamp_sconce_off.webp",
    spriteBox: { x: -19.7, y: -44, width: 54.8, height: 46 },
  },
  wall_note: {
    spriteUrl: "/nook/items/wall_note.webp",
    spriteBox: { x: -20.6, y: -42, width: 41.3, height: 44 },
  },
  rug_kilim: {
    spriteUrl: "/nook/items/rug_kilim.webp",
    spriteBox: { x: -108.7, y: -44, width: 217.4, height: 88 },
  },
  rug_sage: {
    spriteUrl: "/nook/items/rug_sage.webp",
    spriteBox: { x: -108.8, y: -44, width: 217.7, height: 88 },
  },
  bookcase: {
    spriteUrl: "/nook/items/bookcase.webp",
    spriteBox: { x: -47.3, y: -99, width: 96.6, height: 115.4 },
  },
  armchair: {
    spriteUrl: "/nook/items/armchair.webp",
    spriteBox: { x: -56.4, y: -80, width: 112.7, height: 94.7 },
  },
  desk_oak: {
    spriteUrl: "/nook/items/desk_oak.webp",
    spriteBox: { x: -55.8, y: -60.6, width: 111.6, height: 79.6 },
  },
  side_table: {
    spriteUrl: "/nook/items/side_table.webp",
    spriteBox: { x: -39.2, y: -49.1, width: 78.5, height: 60 },
  },
  cat_tower: {
    spriteUrl: "/nook/items/cat_tower.webp",
    spriteBox: { x: -61, y: -104, width: 122, height: 118.8 },
  },
  cat_cushion: {
    spriteUrl: "/nook/items/cat_cushion.webp",
    spriteBox: { x: -48.3, y: -31.4, width: 96.6, height: 51 },
  },
  cardboard_box: {
    spriteUrl: "/nook/items/cardboard_box.webp",
    spriteBox: { x: -41.2, y: -39.8, width: 82.5, height: 51.9 },
  },
  vermilion_diary: {
    spriteUrl: "/nook/items/vermilion_diary.webp",
    spriteBox: { x: -20.6, y: -11.5, width: 41.1, height: 22 },
  },
  potted_plant: {
    spriteUrl: "/nook/items/potted_plant.webp",
    spriteBox: { x: -30.4, y: -54, width: 60.9, height: 64.6 },
  },
  ceramic_bowl: {
    spriteUrl: "/nook/items/ceramic_bowl.webp",
    spriteFullUrl: "/nook/items/ceramic_bowl_full.webp",
    spriteBox: { x: -20.7, y: -18.7, width: 41.4, height: 27.4 },
  },
  yarn_ball: {
    spriteUrl: "/nook/items/yarn_ball.webp",
    spriteBox: { x: -16.4, y: -20, width: 51.8, height: 25.6 },
  },
  lamp_desk: {
    spriteUrl: "/nook/items/lamp_desk.webp",
    spriteLitOffUrl: "/nook/items/lamp_desk_off.webp",
    spriteBox: { x: -18.8, y: -41.5, width: 37.6, height: 48.4 },
  },
  ceiling_pendant: {
    spriteBox: { x: -34, y: 0, width: 68, height: 84 },
  },
  ceiling_ivy: {
    spriteBox: { x: -28, y: 0, width: 56, height: 86 },
  },
  ceiling_garland: {
    spriteBox: { x: -66, y: 0, width: 132, height: 54 },
  },
  ceiling_mobile: {
    spriteBox: { x: -34, y: 0, width: 68, height: 88 },
  },
};

export const NOOK_SURFACE_SPRITES: {
  wallpapers: Record<WallpaperId, SurfaceSpriteSpec>;
  floorings: Record<FlooringId, SurfaceSpriteSpec>;
} = {
  wallpapers: {
    wall_plaster: { spriteUrl: "/nook/surfaces/wall_plaster.webp" },
    wall_sage: { spriteUrl: "/nook/surfaces/wall_sage.webp" },
  },
  floorings: {
    floor_oak: { spriteUrl: "/nook/surfaces/floor_oak.webp" },
    floor_walnut: { spriteUrl: "/nook/surfaces/floor_walnut.webp" },
  },
};

export const CAT_TEMPLATE_SPRITES: Record<string, CatSpriteSpec> = Object.fromEntries(
  SERIES_01_CATS.map((cat) => [
    cat.templateCode,
    {
      spriteUrl: `/nook/cats/${cat.templateCode}/sit.webp`,
      cardUrl: `/nook/cats/${cat.templateCode}/card.webp`,
      ...(cat.artStyle === "pixel" ? { pixelated: true } : {}),
      ...(cat.nightFilter ? { nightFilter: cat.nightFilter } : {}),
    } satisfies CatSpriteSpec,
  ]),
);
