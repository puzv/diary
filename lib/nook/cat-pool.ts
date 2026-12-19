import { CAT_BINDER_COPY } from "../copy/hachimi.ts";
import type { CatArtStyle, CatCraft, CatRarity, RoamingCatSpec } from "./catalog-data.ts";
import {
  ACTIVE_CAT_TEMPLATE_CODES,
  type CatCardSceneTheme,
  type CatSeriesId,
  RARITY_DEFAULT_CRAFT,
  SERIES_01_CATS,
  SERIES_CATALOG_META,
} from "./series/series-01.ts";
import { CAT_TEMPLATE_SPRITES } from "./sprite-manifest.ts";

export { ACTIVE_CAT_TEMPLATE_CODES, SERIES_CATALOG_META };
export type { CatCardSceneTheme, CatSeriesId };

export const STAMP_PACK_COST = 7;
export const DUPLICATE_CAT_FISH_BONUS = 25;

// Stage 3 Study Companionship & Feeding Economy Constants (single source of truth for easy tuning)
export const MAX_STUDY_CATS = 3;
export const DAILY_CHECKIN_STUDY_BOND = 8;
export const DAILY_DIARY_STUDY_BOND = 15;
export const STUDY_FEED_FISH_COST = 5;
export const STUDY_DAILY_FEED_LIMIT = 3;
const STUDY_FEED_COOLDOWN_HOURS = 4;
export const STUDY_FEED_COOLDOWN_MS = STUDY_FEED_COOLDOWN_HOURS * 60 * 60 * 1000;
export const STUDY_FEED_BASE_BOND = 15;
export const STUDY_FEED_BOWL_BONUS = 3;

export type CatPromotionTier = {
  idx: number;
  rarity: CatRarity;
  craft: CatCraft;
  hasWaxSeal: boolean;
  label: string;
  shortLabel: string;
  tipMult: number;
  nextBond: number;
  nextFish: number;
  nextDesc: string;
};

export const CAT_PROMOTION_TIERS: readonly CatPromotionTier[] = [
  {
    idx: 0,
    rarity: "N",
    craft: "linen",
    hasWaxSeal: false,
    label: CAT_BINDER_COPY.craftLabels.linen,
    shortLabel: "N",
    tipMult: 1.0,
    nextBond: 40,
    nextFish: 30,
    nextDesc: CAT_BINDER_COPY.promotionTierDescs[0],
  },
  {
    idx: 1,
    rarity: "R",
    craft: "paper",
    hasWaxSeal: false,
    label: CAT_BINDER_COPY.craftLabels.paper,
    shortLabel: "R",
    tipMult: 1.15,
    nextBond: 80,
    nextFish: 60,
    nextDesc: CAT_BINDER_COPY.promotionTierDescs[1],
  },
  {
    idx: 2,
    rarity: "SR",
    craft: "silver",
    hasWaxSeal: false,
    label: CAT_BINDER_COPY.craftLabels.silver,
    shortLabel: "SR",
    tipMult: 1.35,
    nextBond: 140,
    nextFish: 100,
    nextDesc: CAT_BINDER_COPY.promotionTierDescs[2],
  },
  {
    idx: 3,
    rarity: "SSR",
    craft: "holo",
    hasWaxSeal: false,
    label: CAT_BINDER_COPY.craftLabels.holo,
    shortLabel: "SSR",
    tipMult: 1.6,
    nextBond: 220,
    nextFish: 150,
    nextDesc: CAT_BINDER_COPY.promotionTierDescs[3],
  },
  {
    idx: 4,
    rarity: "UR",
    craft: "gold",
    hasWaxSeal: false,
    label: CAT_BINDER_COPY.craftLabels.gold,
    shortLabel: "UR",
    tipMult: 1.9,
    nextBond: 300,
    nextFish: 180,
    nextDesc: CAT_BINDER_COPY.promotionTierDescs[4],
  },
  {
    idx: 5,
    rarity: "UR",
    craft: "gold",
    hasWaxSeal: true,
    label: CAT_BINDER_COPY.waxSealCraftLabel,
    shortLabel: "🐾UR",
    tipMult: 2.2,
    nextBond: 300,
    nextFish: 0,
    nextDesc: CAT_BINDER_COPY.promotionTierDescs[5],
  },
] as const;

export type StudyFeedState = {
  date: string;
  count: number;
  lastFedAtMs: number;
};

export type StudyFeedAvailability = {
  usedToday: number;
  remainingToday: number;
  cooldownRemainingMs: number;
  canFeed: boolean;
  reason: "ok" | "daily_limit" | "cooldown";
};

export type CatCoatPalette = {
  body: string;
  ear: string;
  patch: string;
  tail: string;
  eye: string;
  crown?: boolean;
  stripes?: boolean;
};

export type CatCardTemplate = {
  templateCode: string;
  seriesId: CatSeriesId;
  defaultName: string;
  artStyle: CatArtStyle;
  rarity: CatRarity;
  craft: CatCraft;
  craftLabel: string;
  natureLabel: string;
  favoriteFood: string;
  quote: string;
  weight: number;
  stampWeight: number;
  coat: CatCoatPalette;
  cardSceneTheme?: CatCardSceneTheme;
  isCustomizable?: boolean;
};

export type OwnedCompanionCat = {
  id: string;
  templateCode: string;
  name: string;
  artStyle: CatArtStyle;
  rarity: CatRarity;
  craft: CatCraft;
  hasWaxSeal: boolean;
  natureLabel: string;
  favoriteFood: string;
  solarTerm: string;
  copies: number;
  affection: number;
  createdAt: string;
};

export const CAT_STYLE_META: Record<CatArtStyle, { label: string; glyph: string }> = {
  journal: { label: CAT_BINDER_COPY.styleLabels.journal, glyph: "✒️" },
  pixel: { label: CAT_BINDER_COPY.styleLabels.pixel, glyph: "👾" },
};

const CAT_CRAFT_LABELS: Record<CatCraft, string> = {
  linen: CAT_BINDER_COPY.craftLabels.linen,
  paper: CAT_BINDER_COPY.craftLabels.paper,
  silver: CAT_BINDER_COPY.craftLabels.silver,
  holo: CAT_BINDER_COPY.craftLabels.holo,
  gold: CAT_BINDER_COPY.craftLabels.gold,
};

export const CAT_RARITY_ORDER: readonly CatRarity[] = ["N", "R", "SR", "SSR", "UR"] as const;

/**
 * Single source of truth for per-tier drop odds in basis points (10,000 = 100.00%).
 * Used by both the two-stage gacha sampler and the Pack Altar UI odds disclosure.
 */
export const CAT_TIER_ODDS_BPS: Readonly<Record<"pack" | "stamps", Readonly<Record<CatRarity, number>>>> = {
  pack: { N: 4500, R: 2800, SR: 1600, SSR: 800, UR: 300 },
  stamps: { N: 2800, R: 3000, SR: 2400, SSR: 1300, UR: 500 },
};

export type ActiveTierOddEntry = {
  rarity: CatRarity;
  craft: CatCraft;
  craftLabel: string;
  count: number;
  bps: number;
  pct: number;
};

/**
 * Series 01 collectible cat roster (40 templates: 20 `journal` watercolor + 20 `pixel` 16-bit).
 * Per-cat `weight` / `stampWeight` are derived from `CAT_TIER_ODDS_BPS` so display metadata stays synced.
 */
const SERIES_01_TIER_COUNTS: Record<CatRarity, number> = {
  N: SERIES_01_CATS.filter((c) => c.rarity === "N").length,
  R: SERIES_01_CATS.filter((c) => c.rarity === "R").length,
  SR: SERIES_01_CATS.filter((c) => c.rarity === "SR").length,
  SSR: SERIES_01_CATS.filter((c) => c.rarity === "SSR").length,
  UR: SERIES_01_CATS.filter((c) => c.rarity === "UR").length,
};

export const CAT_CARD_POOL: readonly CatCardTemplate[] = SERIES_01_CATS.map((entry) => {
  const craft = RARITY_DEFAULT_CRAFT[entry.rarity];
  const tierCount = Math.max(1, SERIES_01_TIER_COUNTS[entry.rarity]);
  return {
    templateCode: entry.templateCode,
    seriesId: entry.seriesId,
    defaultName: entry.defaultName,
    artStyle: entry.artStyle,
    rarity: entry.rarity,
    craft,
    craftLabel: CAT_CRAFT_LABELS[craft],
    natureLabel: entry.natureLabel,
    favoriteFood: entry.favoriteFood,
    quote: entry.quote,
    weight: CAT_TIER_ODDS_BPS.pack[entry.rarity] / tierCount,
    stampWeight: CAT_TIER_ODDS_BPS.stamps[entry.rarity] / tierCount,
    coat: entry.coat,
    cardSceneTheme: entry.cardSceneTheme,
  };
});

const CAT_TEMPLATE_MAP: Readonly<Record<string, CatCardTemplate>> = Object.fromEntries(
  CAT_CARD_POOL.map((tpl) => [tpl.templateCode, tpl]),
);

export function getCatTemplate(templateCode: string | undefined): CatCardTemplate {
  if (templateCode && templateCode in CAT_TEMPLATE_MAP) {
    return CAT_TEMPLATE_MAP[templateCode];
  }
  return CAT_TEMPLATE_MAP.journal_nuomi ?? CAT_CARD_POOL[0];
}

/**
 * Computes exact active rarity-tier probabilities for UI disclosure and sampling,
 * re-normalizing cleanly if a custom pool omits any tier.
 */
export function getActiveTierOdds(
  payMode: "pack" | "stamps",
  pool: readonly CatCardTemplate[] = CAT_CARD_POOL,
): ActiveTierOddEntry[] {
  const counts: Record<CatRarity, number> = { N: 0, R: 0, SR: 0, SSR: 0, UR: 0 };
  for (const tpl of pool) {
    counts[tpl.rarity] += 1;
  }
  const rawOdds = CAT_TIER_ODDS_BPS[payMode];
  const activeWeightSum = CAT_RARITY_ORDER.reduce(
    (sum, rarity) => sum + (counts[rarity] > 0 ? rawOdds[rarity] : 0),
    0,
  );
  if (activeWeightSum <= 0) return [];

  return CAT_RARITY_ORDER.filter((rarity) => counts[rarity] > 0).map((rarity) => {
    const craft = RARITY_DEFAULT_CRAFT[rarity];
    const bps = Math.round((rawOdds[rarity] * 10000) / activeWeightSum);
    return {
      rarity,
      craft,
      craftLabel: CAT_CRAFT_LABELS[craft],
      count: counts[rarity],
      bps,
      pct: Number((bps / 100).toFixed(2)),
    };
  });
}

/**
 * Two-stage basis-point gacha sampler (`[0, 9999]` for rarity tier + `[0, 999999]` for intra-tier selection).
 * Eliminates the legacy 100-bucket pigeonhole deadlock so pools of 40, 200, or 1000+ cats always keep
 * exact tier odds and strictly positive uniform intra-tier probability for every single cat.
 */
export function rollCatCardTemplate(
  payMode: "pack" | "stamps",
  tierRoll0to9999: number,
  intraRoll0to999999?: number,
  pool: readonly CatCardTemplate[] = CAT_CARD_POOL,
): CatCardTemplate {
  const safePool = pool.length > 0 ? pool : CAT_CARD_POOL;
  const buckets: Record<CatRarity, CatCardTemplate[]> = { N: [], R: [], SR: [], SSR: [], UR: [] };
  for (const tpl of safePool) {
    buckets[tpl.rarity].push(tpl);
  }

  const rawOdds = CAT_TIER_ODDS_BPS[payMode];
  const activeTiers = CAT_RARITY_ORDER.filter((r) => buckets[r].length > 0);
  const totalBps = activeTiers.reduce((sum, r) => sum + rawOdds[r], 0);
  const clampedTierRoll = Math.max(
    0,
    Math.min(9999, Math.floor(Number.isFinite(tierRoll0to9999) ? tierRoll0to9999 : 0)),
  );
  const scaledTarget = (clampedTierRoll * totalBps) / 10000;

  let chosenTier: CatRarity = activeTiers[activeTiers.length - 1] ?? "N";
  let acc = 0;
  let tierStart = 0;
  let tierSpan = 1;
  for (const rarity of activeTiers) {
    const span = rawOdds[rarity];
    if (scaledTarget < acc + span) {
      chosenTier = rarity;
      tierStart = acc;
      tierSpan = Math.max(1, span);
      break;
    }
    acc += span;
  }

  const bucket = buckets[chosenTier];
  if (bucket.length <= 1) {
    return bucket[0] ?? safePool[0];
  }

  let idx: number;
  if (typeof intraRoll0to999999 === "number" && Number.isFinite(intraRoll0to999999)) {
    const clampedIntra = Math.max(0, Math.min(999_999, Math.floor(intraRoll0to999999)));
    idx = Math.floor((clampedIntra * bucket.length) / 1_000_000);
  } else {
    const localPos = Math.max(0, scaledTarget - tierStart);
    idx = Math.floor((localPos * bucket.length) / tierSpan);
  }

  return bucket[Math.max(0, Math.min(bucket.length - 1, idx))] ?? safePool[0];
}

function isValidArtStyle(val: unknown): val is CatArtStyle {
  return val === "journal" || val === "pixel";
}

function isValidCraft(val: unknown): val is CatCraft {
  return val === "linen" || val === "paper" || val === "silver" || val === "holo" || val === "gold";
}

function isValidRarity(val: unknown): val is CatRarity {
  return val === "N" || val === "R" || val === "SR" || val === "SSR" || val === "UR";
}

export function normalizeOwnedCat(raw: unknown): OwnedCompanionCat | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== "string" || !obj.id) return null;
  const templateCode =
    typeof obj.templateCode === "string"
      ? obj.templateCode
      : typeof obj.template_code === "string"
        ? obj.template_code
        : "";
  if (!templateCode || !(templateCode in CAT_TEMPLATE_MAP)) return null;

  const tpl = CAT_TEMPLATE_MAP[templateCode];
  const rawName = typeof obj.name === "string" && obj.name.trim() ? obj.name.trim().slice(0, 32) : tpl.defaultName;
  const rawArtStyle = obj.artStyle ?? obj.art_style;
  const rawCraft = obj.craft;
  const rawRarity = obj.rarity;
  const rawNature = obj.natureLabel ?? obj.nature_label;
  const rawFood = obj.favoriteFood ?? obj.favorite_food;
  const rawTerm = obj.solarTerm ?? obj.solar_term;
  const rawCreated = obj.createdAt ?? obj.created_at;

  const copiesNum = Number(obj.copies);
  const affectionNum = Number(obj.affection);
  const rawWax = obj.hasWaxSeal ?? obj.has_wax_seal;
  const resolvedRarity = isValidRarity(rawRarity) ? rawRarity : tpl.rarity;
  const resolvedCraft = isValidCraft(rawCraft) ? rawCraft : tpl.craft;

  return {
    id: obj.id,
    templateCode,
    name: rawName,
    artStyle: isValidArtStyle(rawArtStyle) ? rawArtStyle : tpl.artStyle,
    rarity: resolvedRarity,
    craft: resolvedCraft,
    hasWaxSeal: Boolean(rawWax) && resolvedRarity === "UR",
    natureLabel: typeof rawNature === "string" && rawNature.trim() ? rawNature.trim() : tpl.natureLabel,
    favoriteFood: typeof rawFood === "string" && rawFood.trim() ? rawFood.trim() : tpl.favoriteFood,
    solarTerm: typeof rawTerm === "string" && rawTerm.trim() ? rawTerm.trim() : "冬至",
    copies: Number.isFinite(copiesNum) && copiesNum >= 1 ? Math.floor(copiesNum) : 1,
    affection: Number.isFinite(affectionNum) && affectionNum >= 0 ? Math.floor(affectionNum) : 0,
    createdAt: typeof rawCreated === "string" ? rawCreated : "",
  };
}

export function normalizeOwnedCats(raw: unknown): OwnedCompanionCat[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: OwnedCompanionCat[] = [];
  for (const item of raw) {
    const cat = normalizeOwnedCat(item);
    if (!cat || seen.has(cat.templateCode)) continue;
    seen.add(cat.templateCode);
    out.push(cat);
  }
  return out;
}

export function getCatTierIndex(rarity: CatRarity, hasWaxSeal = false): number {
  if (rarity === "UR" && hasWaxSeal) return 5;
  if (rarity === "UR") return 4;
  if (rarity === "SSR") return 3;
  if (rarity === "SR") return 2;
  if (rarity === "R") return 1;
  return 0;
}

export function getCatTierMeta(cat: Pick<OwnedCompanionCat, "rarity" | "hasWaxSeal">): CatPromotionTier {
  return CAT_PROMOTION_TIERS[getCatTierIndex(cat.rarity, cat.hasWaxSeal)] ?? CAT_PROMOTION_TIERS[0];
}

export function getCatCraftDisplayLabel(
  rarity: CatRarity,
  craft: CatCraft,
  hasWaxSeal = false,
): string {
  if (rarity === "UR" && hasWaxSeal) return CAT_BINDER_COPY.waxSealCraftLabel;
  return CAT_CRAFT_LABELS[craft] ?? CAT_CRAFT_LABELS.linen;
}

export function getNextPromotionSpec(
  cat: Pick<OwnedCompanionCat, "rarity" | "hasWaxSeal">,
): { current: CatPromotionTier; next: CatPromotionTier } | null {
  const idx = getCatTierIndex(cat.rarity, cat.hasWaxSeal);
  if (idx >= CAT_PROMOTION_TIERS.length - 1) return null;
  return {
    current: CAT_PROMOTION_TIERS[idx],
    next: CAT_PROMOTION_TIERS[idx + 1],
  };
}

export function canPromoteCat(
  cat: Pick<OwnedCompanionCat, "rarity" | "hasWaxSeal" | "affection">,
  fish: number,
): boolean {
  const spec = getNextPromotionSpec(cat);
  if (!spec) return false;
  return cat.affection >= spec.current.nextBond && fish >= spec.current.nextFish;
}

export function canRenameCat(cat: Pick<OwnedCompanionCat, "rarity" | "hasWaxSeal">): boolean {
  return getCatTierIndex(cat.rarity, cat.hasWaxSeal) >= 1;
}

export function sanitizeCatNickname(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 10);
  return cleaned.length > 0 ? cleaned : null;
}

export function normalizeStudyFeedState(raw: unknown, today: string): StudyFeedState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { date: today, count: 0, lastFedAtMs: 0 };
  }
  const obj = raw as Record<string, unknown>;
  const date = typeof obj.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(obj.date) ? obj.date : today;
  const rawCount = Number(obj.count);
  const rawLast = Number(obj.lastFedAtMs);
  const lastFedAtMs = Number.isFinite(rawLast) && rawLast > 0 ? Math.floor(rawLast) : 0;
  const count =
    date === today && Number.isFinite(rawCount) && rawCount > 0
      ? Math.min(STUDY_DAILY_FEED_LIMIT, Math.floor(rawCount))
      : 0;
  return { date: today, count, lastFedAtMs };
}

export function getStudyFeedAvailability(
  feedState: StudyFeedState,
  today: string,
  nowMs: number,
): StudyFeedAvailability {
  const normalized = normalizeStudyFeedState(feedState, today);
  const usedToday = normalized.count;
  const remainingToday = Math.max(0, STUDY_DAILY_FEED_LIMIT - usedToday);
  const elapsed = normalized.lastFedAtMs > 0 ? Math.max(0, nowMs - normalized.lastFedAtMs) : STUDY_FEED_COOLDOWN_MS;
  const cooldownRemainingMs =
    normalized.lastFedAtMs > 0 && elapsed < STUDY_FEED_COOLDOWN_MS
      ? STUDY_FEED_COOLDOWN_MS - elapsed
      : 0;

  if (remainingToday <= 0) {
    return { usedToday, remainingToday: 0, cooldownRemainingMs, canFeed: false, reason: "daily_limit" };
  }
  if (cooldownRemainingMs > 0) {
    return { usedToday, remainingToday, cooldownRemainingMs, canFeed: false, reason: "cooldown" };
  }
  return { usedToday, remainingToday, cooldownRemainingMs: 0, canFeed: true, reason: "ok" };
}

export function normalizeStudyCatIds(
  rawStudyIds: unknown,
  roamingCatId: string | null,
  ownedCats: readonly OwnedCompanionCat[],
  excludedCafeCatIds: ReadonlySet<string>,
): string[] {
  const validIds = new Set(ownedCats.map((c) => c.id));
  const out: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(rawStudyIds)) {
    for (const item of rawStudyIds) {
      if (typeof item !== "string" || !validIds.has(item) || excludedCafeCatIds.has(item) || seen.has(item)) {
        continue;
      }
      seen.add(item);
      out.push(item);
      if (out.length >= MAX_STUDY_CATS) break;
    }
  }

  // Fallback for legacy pre-Stage-3 profiles whose study_cat_ids is unset and cafe bar is empty.
  if (
    out.length === 0 &&
    !Array.isArray(rawStudyIds) &&
    excludedCafeCatIds.size === 0 &&
    ownedCats.length > 0
  ) {
    const fallback = roamingCatId && validIds.has(roamingCatId) ? roamingCatId : ownedCats[0].id;
    out.push(fallback);
  }

  return out;
}

export function toRoamingCatSpec(cat: OwnedCompanionCat): RoamingCatSpec {
  const spriteSpec = CAT_TEMPLATE_SPRITES[cat.templateCode];
  return {
    id: cat.id,
    templateCode: cat.templateCode,
    name: cat.name,
    artStyle: cat.artStyle,
    coatId: cat.templateCode,
    rarity: cat.rarity,
    craft: cat.craft,
    hasWaxSeal: cat.hasWaxSeal,
    natureLabel: cat.natureLabel,
    spriteUrl: spriteSpec?.spriteUrl,
    sprites: spriteSpec,
  };
}
