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

export type CatPoseSpriteKey = "sit" | "happy" | "sleep" | "walk1" | "walk2" | "eat" | "play";

export type CatSpriteSpec = {
  /** Legacy/default Study Nook sprite fallback (typically mirrors `poses.sit`). */
  spriteUrl?: string;
  /** Multi-pose transparent WebP sprites for the Study Nook (`sit`, `happy`, `sleep`, `walk1`, `walk2`, `eat`, `play`). */
  poses?: Partial<Record<CatPoseSpriteKey, string>>;
  /** Dedicated high-resolution transparent WebP portrait for 3D Collectible Cards & mini thumbs (`planeFg`). */
  cardUrl?: string;
  /** Render sprites with crisp nearest-neighbor pixel grid (`image-rendering: pixelated`). */
  pixelated?: boolean;
  /** Optional anchor-relative SVG bounding box overrides per pose (defaults to `DEFAULT_CAT_POSE_BOXES`). */
  poseBoxes?: Partial<Record<CatPoseSpriteKey, SpriteBox>>;
  /** Optional night-mode CSS filter override (e.g. gentler dimming for dark coats like `pixel_meiqiu`). */
  nightFilter?: string;
};

/**
 * Calibrated default anchor-relative SVG bounding boxes for Study Nook cat poses,
 * matching the `OBLIQUE_GRID` (`6×4.5`) furniture scale and `cat_cushion` (`yOffset = -11`) hollow.
 */
export const DEFAULT_CAT_POSE_BOXES: Record<CatPoseSpriteKey, SpriteBox> = {
  sit: { x: -30, y: -58, width: 60, height: 62 },
  happy: { x: -30, y: -58, width: 60, height: 62 },
  sleep: { x: -30, y: -35, width: 60, height: 39 },
  walk1: { x: -32, y: -54, width: 64, height: 58 },
  walk2: { x: -32, y: -54, width: 64, height: 58 },
  eat: { x: -32, y: -52, width: 64, height: 56 },
  play: { x: -32, y: -60, width: 64, height: 64 },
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

export const CAT_TEMPLATE_SPRITES: Record<string, CatSpriteSpec> = {
  journal_mianmian: {
    spriteUrl: "/nook/cats/journal_mianmian/sit.webp",
    cardUrl: "/nook/cats/journal_mianmian/card.webp",
    poses: {
      sit: "/nook/cats/journal_mianmian/sit.webp",
      happy: "/nook/cats/journal_mianmian/happy.webp",
      sleep: "/nook/cats/journal_mianmian/sleep.webp",
      walk1: "/nook/cats/journal_mianmian/walk1.webp",
      walk2: "/nook/cats/journal_mianmian/walk2.webp",
      eat: "/nook/cats/journal_mianmian/eat.webp",
      play: "/nook/cats/journal_mianmian/play.webp",
    },
    poseBoxes: {
      sit: { x: -27, y: -58, width: 54, height: 60 },
      happy: { x: -27, y: -58, width: 54, height: 60 },
      sleep: { x: -28, y: -36, width: 56, height: 42 },
      walk1: { x: -33, y: -46, width: 66, height: 49 },
      walk2: { x: -33, y: -46, width: 66, height: 49 },
      eat: { x: -33, y: -34, width: 66, height: 36 },
      play: { x: -33, y: -46, width: 66, height: 49 },
    },
  },
  pixel_mantou: {
    spriteUrl: "/nook/cats/pixel_mantou/sit.webp",
    cardUrl: "/nook/cats/pixel_mantou/card.webp",
    pixelated: true,
    poses: {
      sit: "/nook/cats/pixel_mantou/sit.webp",
      happy: "/nook/cats/pixel_mantou/happy.webp",
      sleep: "/nook/cats/pixel_mantou/sleep.webp",
      walk1: "/nook/cats/pixel_mantou/walk1.webp",
      walk2: "/nook/cats/pixel_mantou/walk2.webp",
      eat: "/nook/cats/pixel_mantou/eat.webp",
      play: "/nook/cats/pixel_mantou/play.webp",
    },
    poseBoxes: {
      sit: { x: -29, y: -53, width: 58, height: 55 },
      happy: { x: -29, y: -53, width: 58, height: 55 },
      sleep: { x: -26, y: -38, width: 53, height: 46 },
      walk1: { x: -32, y: -49, width: 64, height: 52 },
      walk2: { x: -32, y: -49, width: 64, height: 52 },
      eat: { x: -31, y: -41, width: 62, height: 43 },
      play: { x: -32, y: -52, width: 64, height: 55 },
    },
  },
  collage_zhituan: {
    spriteUrl: "/nook/cats/collage_zhituan/sit.webp",
    cardUrl: "/nook/cats/collage_zhituan/card.webp",
    poses: {
      sit: "/nook/cats/collage_zhituan/sit.webp",
      happy: "/nook/cats/collage_zhituan/happy.webp",
      sleep: "/nook/cats/collage_zhituan/sleep.webp",
      walk1: "/nook/cats/collage_zhituan/walk1.webp",
      walk2: "/nook/cats/collage_zhituan/walk2.webp",
      eat: "/nook/cats/collage_zhituan/eat.webp",
      play: "/nook/cats/collage_zhituan/play.webp",
    },
    poseBoxes: {
      sit: { x: -23, y: -61, width: 46, height: 64 },
      happy: { x: -23, y: -61, width: 46, height: 64 },
      sleep: { x: -26, y: -39, width: 53, height: 47 },
      walk1: { x: -30, y: -55, width: 60, height: 58 },
      walk2: { x: -30, y: -55, width: 60, height: 58 },
      eat: { x: -31, y: -37, width: 62, height: 39 },
      play: { x: -31, y: -53, width: 62, height: 56 },
    },
  },
  journal_nuomi: {
    spriteUrl: "/nook/cats/journal_nuomi/sit.webp",
    cardUrl: "/nook/cats/journal_nuomi/card.webp",
    poses: {
      sit: "/nook/cats/journal_nuomi/sit.webp",
      happy: "/nook/cats/journal_nuomi/happy.webp",
      sleep: "/nook/cats/journal_nuomi/sleep.webp",
      walk1: "/nook/cats/journal_nuomi/walk1.webp",
      walk2: "/nook/cats/journal_nuomi/walk2.webp",
      eat: "/nook/cats/journal_nuomi/eat.webp",
      play: "/nook/cats/journal_nuomi/play.webp",
    },
    poseBoxes: {
      sit: { x: -29, y: -56, width: 58, height: 58 },
      happy: { x: -29, y: -56, width: 58, height: 58 },
      sleep: { x: -28, y: -36, width: 56, height: 42 },
      walk1: { x: -34, y: -45, width: 68, height: 48 },
      walk2: { x: -34, y: -45, width: 68, height: 48 },
      eat: { x: -33, y: -36, width: 66, height: 38 },
      play: { x: -29, y: -59, width: 58, height: 61 },
    },
  },
  pixel_youtiao: {
    spriteUrl: "/nook/cats/pixel_youtiao/sit.webp",
    cardUrl: "/nook/cats/pixel_youtiao/card.webp",
    pixelated: true,
    poses: {
      sit: "/nook/cats/pixel_youtiao/sit.webp",
      happy: "/nook/cats/pixel_youtiao/happy.webp",
      sleep: "/nook/cats/pixel_youtiao/sleep.webp",
      walk1: "/nook/cats/pixel_youtiao/walk1.webp",
      walk2: "/nook/cats/pixel_youtiao/walk2.webp",
      eat: "/nook/cats/pixel_youtiao/eat.webp",
      play: "/nook/cats/pixel_youtiao/play.webp",
    },
    poseBoxes: {
      sit: { x: -29, y: -56, width: 58, height: 58 },
      happy: { x: -29, y: -56, width: 58, height: 58 },
      sleep: { x: -27, y: -36, width: 54, height: 42 },
      walk1: { x: -31, y: -48, width: 62, height: 50 },
      walk2: { x: -31, y: -48, width: 62, height: 50 },
      eat: { x: -29, y: -46, width: 58, height: 48 },
      play: { x: -34, y: -39, width: 68, height: 41 },
    },
  },
  journal_guihua: {
    spriteUrl: "/nook/cats/journal_guihua/sit.webp",
    cardUrl: "/nook/cats/journal_guihua/card.webp",
    poses: {
      sit: "/nook/cats/journal_guihua/sit.webp",
      happy: "/nook/cats/journal_guihua/happy.webp",
      sleep: "/nook/cats/journal_guihua/sleep.webp",
      walk1: "/nook/cats/journal_guihua/walk1.webp",
      walk2: "/nook/cats/journal_guihua/walk2.webp",
      eat: "/nook/cats/journal_guihua/eat.webp",
      play: "/nook/cats/journal_guihua/play.webp",
    },
    poseBoxes: {
      sit: { x: -28, y: -58, width: 57, height: 60 },
      happy: { x: -28, y: -58, width: 57, height: 60 },
      sleep: { x: -28, y: -37, width: 56, height: 44 },
      walk1: { x: -32, y: -50, width: 65, height: 53 },
      walk2: { x: -32, y: -50, width: 65, height: 53 },
      eat: { x: -32, y: -36, width: 64, height: 38 },
      play: { x: -32, y: -53, width: 64, height: 56 },
    },
  },
  pixel_zhishi: {
    spriteUrl: "/nook/cats/pixel_zhishi/sit.webp",
    cardUrl: "/nook/cats/pixel_zhishi/card.webp",
    pixelated: true,
    poses: {
      sit: "/nook/cats/pixel_zhishi/sit.webp",
      happy: "/nook/cats/pixel_zhishi/happy.webp",
      sleep: "/nook/cats/pixel_zhishi/sleep.webp",
      walk1: "/nook/cats/pixel_zhishi/walk1.webp",
      walk2: "/nook/cats/pixel_zhishi/walk2.webp",
      eat: "/nook/cats/pixel_zhishi/eat.webp",
      play: "/nook/cats/pixel_zhishi/play.webp",
    },
    poseBoxes: {
      sit: { x: -29, y: -56, width: 58, height: 58 },
      happy: { x: -29, y: -56, width: 58, height: 58 },
      sleep: { x: -27, y: -36, width: 54, height: 43 },
      walk1: { x: -31, y: -48, width: 62, height: 50 },
      walk2: { x: -32, y: -48, width: 64, height: 50 },
      eat: { x: -32, y: -34, width: 64, height: 35 },
      play: { x: -29, y: -50, width: 58, height: 52 },
    },
  },
  pixel_meiqiu: {
    spriteUrl: "/nook/cats/pixel_meiqiu/sit.webp",
    cardUrl: "/nook/cats/pixel_meiqiu/card.webp",
    pixelated: true,
    nightFilter: "brightness(0.96) contrast(1.04) saturate(1.02)",
    poses: {
      sit: "/nook/cats/pixel_meiqiu/sit.webp",
      happy: "/nook/cats/pixel_meiqiu/happy.webp",
      sleep: "/nook/cats/pixel_meiqiu/sleep.webp",
      walk1: "/nook/cats/pixel_meiqiu/walk1.webp",
      walk2: "/nook/cats/pixel_meiqiu/walk2.webp",
      eat: "/nook/cats/pixel_meiqiu/eat.webp",
      play: "/nook/cats/pixel_meiqiu/play.webp",
    },
    poseBoxes: {
      sit: { x: -28, y: -55, width: 56, height: 58 },
      happy: { x: -28, y: -55, width: 56, height: 58 },
      sleep: { x: -27, y: -36, width: 54, height: 42 },
      walk1: { x: -32, y: -48, width: 64, height: 50 },
      walk2: { x: -32, y: -48, width: 64, height: 50 },
      eat: { x: -30, y: -37, width: 60, height: 39 },
      play: { x: -28, y: -61, width: 56, height: 64 },
    },
  },
  collage_yunduo: {
    spriteUrl: "/nook/cats/collage_yunduo/sit.webp",
    cardUrl: "/nook/cats/collage_yunduo/card.webp",
    poses: {
      sit: "/nook/cats/collage_yunduo/sit.webp",
      happy: "/nook/cats/collage_yunduo/happy.webp",
      sleep: "/nook/cats/collage_yunduo/sleep.webp",
      walk1: "/nook/cats/collage_yunduo/walk1.webp",
      walk2: "/nook/cats/collage_yunduo/walk2.webp",
      eat: "/nook/cats/collage_yunduo/eat.webp",
      play: "/nook/cats/collage_yunduo/play.webp",
    },
    poseBoxes: {
      sit: { x: -24, y: -61, width: 49, height: 64 },
      happy: { x: -24, y: -61, width: 49, height: 64 },
      sleep: { x: -27, y: -38, width: 55, height: 45 },
      walk1: { x: -32, y: -49, width: 64, height: 52 },
      walk2: { x: -32, y: -49, width: 64, height: 52 },
      eat: { x: -31, y: -38, width: 62, height: 40 },
      play: { x: -32, y: -49, width: 64, height: 52 },
    },
  },
  collage_hupo: {
    spriteUrl: "/nook/cats/collage_hupo/sit.webp",
    cardUrl: "/nook/cats/collage_hupo/card.webp",
    poses: {
      sit: "/nook/cats/collage_hupo/sit.webp",
      happy: "/nook/cats/collage_hupo/happy.webp",
      sleep: "/nook/cats/collage_hupo/sleep.webp",
      walk1: "/nook/cats/collage_hupo/walk1.webp",
      walk2: "/nook/cats/collage_hupo/walk2.webp",
      eat: "/nook/cats/collage_hupo/eat.webp",
      play: "/nook/cats/collage_hupo/play.webp",
    },
    poseBoxes: {
      sit: { x: -24, y: -61, width: 48, height: 64 },
      happy: { x: -24, y: -61, width: 48, height: 64 },
      sleep: { x: -26, y: -39, width: 52, height: 47 },
      walk1: { x: -30, y: -53, width: 59, height: 56 },
      walk2: { x: -30, y: -53, width: 59, height: 56 },
      eat: { x: -31, y: -39, width: 62, height: 42 },
      play: { x: -29, y: -63, width: 59, height: 66 },
    },
  },
};

export function hasStudyCatSprites(spec: CatSpriteSpec | undefined): boolean {
  if (!spec) return false;
  if (spec.spriteUrl) return true;
  return Boolean(spec.poses && Object.values(spec.poses).some(Boolean));
}
