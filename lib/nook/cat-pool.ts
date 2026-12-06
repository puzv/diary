import type { CatArtStyle, CatCraft, CatRarity, RoamingCatSpec } from "./catalog-data.ts";

export const STAMP_PACK_COST = 7;
export const DUPLICATE_CAT_FISH_BONUS = 25;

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

  return {
    id: obj.id,
    templateCode,
    name: rawName,
    artStyle: isValidArtStyle(rawArtStyle) ? rawArtStyle : tpl.artStyle,
    rarity: isValidRarity(rawRarity) ? rawRarity : tpl.rarity,
    craft: isValidCraft(rawCraft) ? rawCraft : tpl.craft,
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

export function toRoamingCatSpec(cat: OwnedCompanionCat): RoamingCatSpec {
  return {
    id: cat.id,
    templateCode: cat.templateCode,
    name: cat.name,
    artStyle: cat.artStyle,
    coatId: cat.templateCode,
    rarity: cat.rarity,
    craft: cat.craft,
    natureLabel: cat.natureLabel,
  };
}
