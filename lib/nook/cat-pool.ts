import type { CatArtStyle, CatCraft, CatRarity, RoamingCatSpec } from "./catalog-data.ts";

export const STAMP_PACK_COST = 7;
export const DUPLICATE_CAT_FISH_BONUS = 25;

// Stage 3 Study Companionship & Feeding Economy Constants (single source of truth for easy tuning)
export const MAX_STUDY_CATS = 3;
export const DAILY_CHECKIN_STUDY_BOND = 8;
export const DAILY_DIARY_STUDY_BOND = 15;
export const STUDY_FEED_FISH_COST = 5;
export const STUDY_DAILY_FEED_LIMIT = 3;
export const STUDY_FEED_COOLDOWN_HOURS = 4;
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
    label: "N · 素笺",
    shortLabel: "N",
    tipMult: 1.0,
    nextBond: 40,
    nextFish: 30,
    nextDesc: "棉纸压纹装裱 + 解锁专属昵称改名",
  },
  {
    idx: 1,
    rarity: "R",
    craft: "paper",
    hasWaxSeal: false,
    label: "R · 压纹",
    shortLabel: "R",
    tipMult: 1.15,
    nextBond: 80,
    nextFish: 60,
    nextDesc: "拉丝星芒烫银装裱 + 菱格冰晶蚀刻",
  },
  {
    idx: 2,
    rarity: "SR",
    craft: "silver",
    hasWaxSeal: false,
    label: "SR · 烫银",
    shortLabel: "SR",
    tipMult: 1.35,
    nextBond: 140,
    nextFish: 100,
    nextDesc: "全息彩虹光栅装裱 + 七彩折射视差",
  },
  {
    idx: 3,
    rarity: "SSR",
    craft: "holo",
    hasWaxSeal: false,
    label: "SSR · 全息",
    shortLabel: "SSR",
    tipMult: 1.6,
    nextBond: 220,
    nextFish: 150,
    nextDesc: "24K 浮雕鎏金装裱 + 双层碎金星砂",
  },
  {
    idx: 4,
    rarity: "UR",
    craft: "gold",
    hasWaxSeal: false,
    label: "UR · 鎏金",
    shortLabel: "UR",
    tipMult: 1.9,
    nextBond: 300,
    nextFish: 180,
    nextDesc: "加盖立体朱砂金边「🐾 知己火漆章」与纪念来信",
  },
  {
    idx: 5,
    rarity: "UR",
    craft: "gold",
    hasWaxSeal: true,
    label: "UR · 传世火漆",
    shortLabel: "🐾UR",
    tipMult: 2.2,
    nextBond: 300,
    nextFish: 0,
    nextDesc: "已臻传世满阶 · 永久佩戴知己火漆章",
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
  journal: { label: "手账淡彩", glyph: "✒️" },
  pixel: { label: "复古像素", glyph: "👾" },
  collage: { label: "手作剪纸", glyph: "✂️" },
};

export const CAT_CRAFT_LABELS: Record<CatCraft, string> = {
  linen: "N · 素笺",
  paper: "R · 压纹",
  silver: "SR · 烫银",
  holo: "SSR · 全息",
  gold: "UR · 鎏金",
};

/**
 * Series 01 collectible cat roster (10 templates across 3 art styles & 5 rarities:
 * 3 N + 2 R + 2 SR + 2 SSR + 1 UR). Both `weight` and `stampWeight` sum to 100.
 */
export const CAT_CARD_POOL: readonly CatCardTemplate[] = [
  {
    templateCode: "journal_mianmian",
    defaultName: "棉棉",
    artStyle: "journal",
    rarity: "N",
    craft: "linen",
    craftLabel: "N · 素笺",
    natureLabel: "探头小书童",
    favoriteFood: "热牛奶泡芙",
    quote: "“总爱从精装日记本后探出半颗白绒脑袋，替你守住朱红书签。”",
    weight: 16,
    stampWeight: 12,
    coat: { body: "#fffdf8", ear: "#d9b796", patch: "#f2e6d3", tail: "#ede0cb", eye: "#46392e" },
  },
  {
    templateCode: "pixel_mantou",
    defaultName: "馒头",
    artStyle: "pixel",
    rarity: "N",
    craft: "linen",
    craftLabel: "N · 素笺",
    natureLabel: "暖桌小面团",
    favoriteFood: "热腾腾奶黄包",
    quote: "“像刚出笼的白面团一样趴在桌角，陪你把琐碎日常慢慢写完。”",
    weight: 15,
    stampWeight: 11,
    coat: { body: "#fbf6ec", ear: "#cbb08d", patch: "#efe2cc", tail: "#d5bc9b", eye: "#3d332a" },
  },
  {
    templateCode: "collage_zhituan",
    defaultName: "纸团",
    artStyle: "collage",
    rarity: "N",
    craft: "linen",
    craftLabel: "N · 素笺",
    natureLabel: "牛皮纸信使",
    favoriteFood: "烤小银鱼",
    quote: "“由旧信封与手撕便签拼成的小猫，耳朵里总藏着温柔的回音。”",
    weight: 14,
    stampWeight: 11,
    coat: { body: "#f7f1e3", ear: "#8f7356", patch: "#c4ab89", tail: "#8f7356", eye: "#3b3026" },
  },
  {
    templateCode: "journal_nuomi",
    defaultName: "糯米",
    artStyle: "journal",
    rarity: "R",
    craft: "paper",
    craftLabel: "R · 压纹",
    natureLabel: "粘人伴读猫",
    favoriteFood: "烤小鱼饼",
    quote: "“写到第三行时，它会悄悄把下巴搁在你的手腕旁。”",
    weight: 15,
    stampWeight: 14,
    coat: { body: "#faf3e6", ear: "#b68158", patch: "#d3a67b", tail: "#c8996e", eye: "#46392e" },
  },
  {
    templateCode: "pixel_youtiao",
    defaultName: "油条",
    artStyle: "pixel",
    rarity: "R",
    craft: "paper",
    craftLabel: "R · 压纹",
    natureLabel: "脆皮像素橘",
    favoriteFood: "芝麻酥鱼干",
    quote: "“刚出锅般暖烘烘的 8-bit 橘纹小猫，爱在橡木地板上踩出清脆脚步声。”",
    weight: 13,
    stampWeight: 12,
    coat: { body: "#f4c687", ear: "#c87634", patch: "#df9448", tail: "#d5843d", eye: "#3a2b1d", stripes: true },
  },
  {
    templateCode: "journal_guihua",
    defaultName: "桂花",
    artStyle: "journal",
    rarity: "SR",
    craft: "silver",
    craftLabel: "SR · 烫银",
    natureLabel: "月光晒背猫",
    favoriteFood: "桂花冻干",
    quote: "“银月落在拱窗台，它的胡须与尾尖也镀上一层细细铂银。”",
    weight: 8,
    stampWeight: 11,
    coat: { body: "#f5cfa0", ear: "#c97a3e", patch: "#d98c4a", tail: "#cf8342", eye: "#3f2e1f", stripes: true },
  },
  {
    templateCode: "pixel_zhishi",
    defaultName: "芝士块",
    artStyle: "pixel",
    rarity: "SR",
    craft: "silver",
    craftLabel: "SR · 烫银",
    natureLabel: "桌面跑酷王",
    favoriteFood: "木天蓼棒",
    quote: "“从 16-bit 银色掌机里跳出来的三花猫，踩地板会发出清亮电子轻响。”",
    weight: 8,
    stampWeight: 11,
    coat: { body: "#fff7e2", ear: "#e0873b", patch: "#3c3632", tail: "#e0873b", eye: "#2d2926" },
  },
  {
    templateCode: "pixel_meiqiu",
    defaultName: "小煤球",
    artStyle: "pixel",
    rarity: "SSR",
    craft: "holo",
    craftLabel: "SSR · 全息",
    natureLabel: "深夜守夜员",
    favoriteFood: "金枪鱼罐头",
    quote: "“黑夜模式亮起时，它的一双像素金瞳像两盏小小星灯。”",
    weight: 4,
    stampWeight: 7,
    coat: { body: "#2c2b33", ear: "#1c1b22", patch: "#434152", tail: "#24232c", eye: "#fbbf24" },
  },
  {
    templateCode: "collage_yunduo",
    defaultName: "云朵",
    artStyle: "collage",
    rarity: "SSR",
    craft: "holo",
    craftLabel: "SSR · 全息",
    natureLabel: "纸箱收藏家",
    favoriteFood: "脆脆小鱼干",
    quote: "“带着手撕和纸白边的奶牛猫，走路自带轻盈的纸页沙沙声。”",
    weight: 4,
    stampWeight: 6,
    coat: { body: "#fffcf5", ear: "#343230", patch: "#3b3836", tail: "#343230", eye: "#2a2725" },
  },
  {
    templateCode: "collage_hupo",
    defaultName: "金箔琥珀",
    artStyle: "collage",
    rarity: "UR",
    craft: "gold",
    craftLabel: "UR · 鎏金",
    natureLabel: "镇宅灵感猫仙",
    favoriteFood: "特选三文鱼",
    quote: "“浮雕金箔皇冠与朱砂领结之间，藏着一整年温柔落笔的灵感。”",
    weight: 3,
    stampWeight: 5,
    coat: { body: "#fffaf0", ear: "#d99b43", patch: "#f1c76e", tail: "#d99b43", eye: "#92400e", crown: true },
    isCustomizable: true,
  },
] as const;

export const CAT_TEMPLATE_MAP: Readonly<Record<string, CatCardTemplate>> = Object.fromEntries(
  CAT_CARD_POOL.map((tpl) => [tpl.templateCode, tpl]),
);

export function getCatTemplate(templateCode: string | undefined): CatCardTemplate {
  if (templateCode && templateCode in CAT_TEMPLATE_MAP) {
    return CAT_TEMPLATE_MAP[templateCode];
  }
  return CAT_TEMPLATE_MAP.journal_nuomi ?? CAT_CARD_POOL[0];
}

/**
 * Deterministically maps an integer roll in `[0, 99]` to a Series 01 cat card template.
 */
export function rollCatCardTemplate(payMode: "pack" | "stamps", roll0to99: number): CatCardTemplate {
  const clamped = Math.max(0, Math.min(99, Math.floor(Number.isFinite(roll0to99) ? roll0to99 : 0)));
  let acc = 0;
  for (const tpl of CAT_CARD_POOL) {
    acc += payMode === "stamps" ? tpl.stampWeight : tpl.weight;
    if (clamped < acc) {
      return tpl;
    }
  }
  return CAT_CARD_POOL[CAT_CARD_POOL.length - 1];
}

function isValidArtStyle(val: unknown): val is CatArtStyle {
  return val === "journal" || val === "pixel" || val === "collage";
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
  if (rarity === "UR" && hasWaxSeal) return "UR · 传世火漆";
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
  };
}
