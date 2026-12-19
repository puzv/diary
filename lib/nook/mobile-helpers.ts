import { CAT_BINDER_COPY } from "../copy/hachimi.ts";
import type { CatArtStyle, CatCraft, CatRarity } from "./catalog-data.ts";
import {
  type CatCoatSpec,
  RARITY_DEFAULT_CRAFT,
  SERIES_01_CATS,
} from "./series/series-01.ts";

export type MobileCatCatalogItem = {
  templateCode: string;
  defaultName: string;
  artStyle: CatArtStyle;
  rarity: CatRarity;
  craft: CatCraft;
  craftLabel: string;
  natureLabel: string;
  favoriteFood: string;
  quote: string;
  coat: CatCoatSpec;
  cardImagePath: string;
};

/**
 * Resolves the active companion cat shown on mobile:
 * valid `mobileFeaturedCatId` -> valid `roamingCatId` -> oldest owned cat -> `null`.
 */
export function resolveMobileActiveCatId(
  cats: readonly { id: string }[],
  mobileFeaturedCatId: string | null | undefined,
  roamingCatId: string | null | undefined,
): string | null {
  if (mobileFeaturedCatId && cats.some((c) => c.id === mobileFeaturedCatId)) {
    return mobileFeaturedCatId;
  }
  if (roamingCatId && cats.some((c) => c.id === roamingCatId)) {
    return roamingCatId;
  }
  return cats[0]?.id ?? null;
}

/**
 * Builds the pure, serializable Series 01 cat catalog payload for mobile clients.
 */
export function buildMobileCatCatalog(): MobileCatCatalogItem[] {
  return SERIES_01_CATS.map((cat) => {
    const craft = RARITY_DEFAULT_CRAFT[cat.rarity];
    return {
      templateCode: cat.templateCode,
      defaultName: cat.defaultName,
      artStyle: cat.artStyle,
      rarity: cat.rarity,
      craft,
      craftLabel: CAT_BINDER_COPY.craftLabels[craft],
      natureLabel: cat.natureLabel,
      favoriteFood: cat.favoriteFood,
      quote: cat.quote,
      coat: cat.coat,
      cardImagePath: `/nook/cats/${cat.templateCode}/card.webp`,
    };
  });
}
