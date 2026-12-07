import { type OwnedCompanionCat, getCatTierMeta } from "./cat-pool.ts";

/**
 * Isolated Stage 3 Cat Cafe Domain Module.
 * Strictly separated from Study Nook & Affection:
 * Cat Cafe produces ONLY dried fish (`🐟`) via offline crystal tip jar and max 3 daily regulars.
 */

export const CAFE_DAILY_ORDER_LIMIT = 3;

export type CafeEquipId = "espresso" | "dome" | "vinyl";

export type CafeEquipLevels = {
  espresso: 1 | 2 | 3;
  dome: 1 | 2 | 3;
  vinyl: 1 | 2 | 3;
};

export type CafeEquipMeta = {
  id: CafeEquipId;
  name: string;
  desc: string;
  costs: readonly [0, number, number];
  levelNames: readonly [string, string, string];
};

export const CAFE_ESPRESSO_BASE_RATES = [6, 9, 13] as const;
export const CAFE_DOME_ORDER_MULTS = [1.0, 1.25, 1.5] as const;
export const CAFE_VINYL_CAP_HOURS = [24, 36, 48] as const;

export const CAFE_EQUIP_META: readonly CafeEquipMeta[] = [
  {
    id: "espresso",
    name: "☕ 黄铜意式咖啡机",
    desc: "提升吧台每小时小费基数（6→9→13 🐟/猫），Lv.2 冒绵密蒸汽、Lv.3 鎏金大师机",
    costs: [0, 70, 150],
    levelNames: ["Lv.1 铜壶手冲", "Lv.2 黄铜意式机", "Lv.3 鎏金大师机"],
  },
  {
    id: "dome",
    name: "🍰 暖光点心玻璃罩",
    desc: "提升熟客点单小鱼干打赏（1.0×→1.25×→1.5×），Lv.3 解锁皇家双层茶塔",
    costs: [0, 70, 150],
    levelNames: ["Lv.1 木盘点心", "Lv.2 暖光玻璃罩", "Lv.3 皇家双层塔"],
  },
  {
    id: "vinyl",
    name: "🎵 复古黑胶留声机",
    desc: "扩容离线小费罐上限（24h→36h→48h），Lv.3 点亮街角霓虹猫咖灯牌",
    costs: [0, 70, 150],
    levelNames: ["Lv.1 柜台服务铃", "Lv.2 黑胶留声机", "Lv.3 暖灯黑胶角"],
  },
] as const;

export type CafeFlavorTag = "热饮" | "点心" | "清茶" | "治愈" | "香甜" | "暖胃";

export type CafeRecipe = {
  id: string;
  icon: string;
  name: string;
  tags: readonly [CafeFlavorTag, CafeFlavorTag];
  reqTemplates: readonly string[];
  baseTip: number;
  combo: boolean;
  universalDual?: boolean;
};

/** Signature cafe drink/pastry for every Series 01 cat template. */
export const CAFE_SIGNATURE_RECIPES: readonly CafeRecipe[] = [
  {
    id: "sig_mianmian",
    icon: "🧁",
    name: "热牛奶鱼饼泡芙",
    tags: ["点心", "治愈"],
    reqTemplates: ["journal_mianmian"],
    baseTip: 14,
    combo: false,
  },
  {
    id: "sig_mantou",
    icon: "🍡",
    name: "8-bit 暖桌奶黄包",
    tags: ["点心", "暖胃"],
    reqTemplates: ["pixel_mantou"],
    baseTip: 13,
    combo: false,
  },
  {
    id: "sig_zhituan",
    icon: "🍵",
    name: "牛皮纸烘青乌龙",
    tags: ["清茶", "暖胃"],
    reqTemplates: ["collage_zhituan"],
    baseTip: 13,
    combo: false,
  },
  {
    id: "sig_nuomi",
    icon: "☕",
    name: "猫爪焦糖拿铁",
    tags: ["热饮", "香甜"],
    reqTemplates: ["journal_nuomi"],
    baseTip: 14,
    combo: false,
  },
  {
    id: "sig_youtiao",
    icon: "🥨",
    name: "芝麻酥脆豆乳卷",
    tags: ["点心", "香甜"],
    reqTemplates: ["pixel_youtiao"],
    baseTip: 14,
    combo: false,
  },
  {
    id: "sig_guihua",
    icon: "🌼",
    name: "月光桂花冰美式",
    tags: ["清茶", "治愈"],
    reqTemplates: ["journal_guihua"],
    baseTip: 15,
    combo: false,
  },
  {
    id: "sig_zhishi",
    icon: "🧀",
    name: "半熟海盐芝士挞",
    tags: ["点心", "香甜"],
    reqTemplates: ["pixel_zhishi"],
    baseTip: 15,
    combo: false,
  },
  {
    id: "sig_meiqiu",
    icon: "🌌",
    name: "星夜黑巧热可可",
    tags: ["热饮", "治愈"],
    reqTemplates: ["pixel_meiqiu"],
    baseTip: 16,
    combo: false,
  },
  {
    id: "sig_yunduo",
    icon: "🍵",
    name: "和纸桂花冷萃",
    tags: ["清茶", "治愈"],
    reqTemplates: ["collage_yunduo"],
    baseTip: 16,
    combo: false,
  },
  {
    id: "sig_hupo",
    icon: "🍯",
    name: "琥珀金箔蜂蜜拿铁",
    tags: ["热饮", "香甜"],
    reqTemplates: ["collage_hupo"],
    baseTip: 18,
    combo: false,
  },
] as const;

export const CAFE_COMBO_RECIPES: readonly CafeRecipe[] = [
  {
    id: "combo_cloud_latte",
    icon: "☁️",
    name: "云朵猫爪拿铁",
    tags: ["热饮", "治愈"],
    reqTemplates: ["journal_nuomi", "journal_mianmian"],
    baseTip: 24,
    combo: true,
  },
  {
    id: "combo_pixel_brunch",
    icon: "🥞",
    name: "8-bit 暖桌双脆拼",
    tags: ["点心", "暖胃"],
    reqTemplates: ["pixel_mantou", "pixel_youtiao"],
    baseTip: 24,
    combo: true,
  },
  {
    id: "combo_letter_tea",
    icon: "🍂",
    name: "桂花信笺冷萃",
    tags: ["清茶", "治愈"],
    reqTemplates: ["journal_guihua", "collage_zhituan"],
    baseTip: 24,
    combo: true,
  },
  {
    id: "combo_midnight_cheese",
    icon: "🌙",
    name: "午夜星芒芝士可可",
    tags: ["热饮", "点心"],
    reqTemplates: ["pixel_zhishi", "pixel_meiqiu"],
    baseTip: 25,
    combo: true,
  },
  {
    id: "combo_gilded_souffle",
    icon: "👑",
    name: "鎏金云朵舒芙蕾",
    tags: ["点心", "治愈"],
    reqTemplates: ["collage_yunduo", "collage_hupo"],
    baseTip: 26,
    combo: true,
  },
] as const;

export const UNIVERSAL_DUAL_COMBO_RECIPE: CafeRecipe = {
  id: "combo_house_duet",
  icon: "🐾",
  name: "双猫主理拼配特调",
  tags: ["热饮", "治愈"],
  reqTemplates: [],
  baseTip: 22,
  combo: true,
  universalDual: true,
};

export const ALL_CAFE_RECIPES: readonly CafeRecipe[] = [
  ...CAFE_SIGNATURE_RECIPES,
  ...CAFE_COMBO_RECIPES,
  UNIVERSAL_DUAL_COMBO_RECIPE,
];

export type CafeRegular = {
  id: string;
  name: string;
  wantTag: CafeFlavorTag;
  wish: string;
  happyReply: string;
  coatColor: string;
  hairColor: string;
  glasses: boolean;
};

export const CAFE_REGULARS: readonly CafeRegular[] = [
  {
    id: "reg_lin",
    name: "林同学 · 赶稿研究生",
    wantTag: "热饮",
    wish: "“改了一下午开题报告脑袋嗡嗡的，想喝杯热乎微甜的拿铁提提神…”",
    happyReply: "“哇！奶泡上还有一颗小猫爪印，喝完感觉又能写五百字了！”",
    coatColor: "#546e7a",
    hairColor: "#2d2825",
    glasses: true,
  },
  {
    id: "reg_azhe",
    name: "阿哲 · 深夜插画师",
    wantTag: "点心",
    wish: "“刚画完一张线稿肚子饿扁啦，有没有刚出炉、软乎乎的甜点心呀？”",
    happyReply: "“香得连画笔都拿不住啦！明天带速写本给吧台小猫画张像~”",
    coatColor: "#8c5c42",
    hairColor: "#3b2c23",
    glasses: false,
  },
  {
    id: "reg_zhou",
    name: "周爷爷 · 街角旧书店主",
    wantTag: "清茶",
    wish: "“午后理完两箱旧书，想来一杯清香不腻的茶歇歇脚。”",
    happyReply: "“这茶香真清透！这群小猫比我书店里那只还勤快哩。”",
    coatColor: "#5e6b58",
    hairColor: "#b8b3a8",
    glasses: true,
  },
  {
    id: "reg_xiaoyu",
    name: "小雨 · 避雨邮差姑娘",
    wantTag: "治愈",
    wish: "“外面风好凉呀，今天想来一份最治愈暖心的招牌！”",
    happyReply: "“捧在手心里暖透啦！这封猫爪明信片我顺手帮你们盖个邮戳~”",
    coatColor: "#486b5e",
    hairColor: "#3e2e24",
    glasses: false,
  },
] as const;

export type CafeState = {
  barSlots: [string | null, string | null];
  equipLevels: CafeEquipLevels;
  jarUpdatedAtMs: number;
  bankedFish: number;
  customerIdx: number;
  customerServed: boolean;
  customerReply: string;
  orderDate: string;
  orderCount: number;
  totalOrdersServed: number;
};

function clampEquipLv(val: unknown): 1 | 2 | 3 {
  const n = Math.floor(Number(val));
  if (n >= 3) return 3;
  if (n === 2) return 2;
  return 1;
}

export function getSignatureRecipeForTemplate(templateCode: string): CafeRecipe {
  return (
    CAFE_SIGNATURE_RECIPES.find((r) => r.reqTemplates[0] === templateCode) ??
    CAFE_SIGNATURE_RECIPES[0]
  );
}

export function normalizeCafeState(
  raw: unknown,
  ownedCats: readonly OwnedCompanionCat[],
  today: string,
  nowMs: number,
): CafeState {
  const validCatIds = new Set(ownedCats.map((c) => c.id));
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const rawSlots = Array.isArray(obj.barSlots) ? obj.barSlots : [null, null];

  const slot0 = typeof rawSlots[0] === "string" && validCatIds.has(rawSlots[0]) ? rawSlots[0] : null;
  const rawSlot1 = typeof rawSlots[1] === "string" && validCatIds.has(rawSlots[1]) ? rawSlots[1] : null;
  const slot1 = rawSlot1 && rawSlot1 !== slot0 ? rawSlot1 : null;

  const rawEquip =
    obj.equipLevels && typeof obj.equipLevels === "object" && !Array.isArray(obj.equipLevels)
      ? (obj.equipLevels as Record<string, unknown>)
      : {};

  const rawJarMs = Number(obj.jarUpdatedAtMs);
  const jarUpdatedAtMs = Number.isFinite(rawJarMs) && rawJarMs > 0 ? Math.floor(rawJarMs) : nowMs;
  const rawBanked = Number(obj.bankedFish);
  const bankedFish = Number.isFinite(rawBanked) && rawBanked > 0 ? Math.floor(rawBanked) : 0;

  const rawCustIdx = Math.floor(Number(obj.customerIdx));
  const customerIdx =
    Number.isFinite(rawCustIdx) && rawCustIdx >= 0 ? rawCustIdx % CAFE_REGULARS.length : 0;

  const rawOrderDate = typeof obj.orderDate === "string" ? obj.orderDate : today;
  const sameDay = rawOrderDate === today;
  const rawOrderCount = Math.floor(Number(obj.orderCount));
  const orderCount =
    sameDay && Number.isFinite(rawOrderCount) && rawOrderCount > 0
      ? Math.min(CAFE_DAILY_ORDER_LIMIT, rawOrderCount)
      : 0;

  const rawTotalServed = Math.floor(Number(obj.totalOrdersServed));
  const totalOrdersServed =
    Number.isFinite(rawTotalServed) && rawTotalServed > 0 ? rawTotalServed : 0;

  return {
    barSlots: [slot0, slot1],
    equipLevels: {
      espresso: clampEquipLv(rawEquip.espresso),
      dome: clampEquipLv(rawEquip.dome),
      vinyl: clampEquipLv(rawEquip.vinyl),
    },
    jarUpdatedAtMs,
    bankedFish,
    customerIdx,
    customerServed: sameDay ? Boolean(obj.customerServed) : false,
    customerReply: sameDay && typeof obj.customerReply === "string" ? obj.customerReply : "",
    orderDate: today,
    orderCount,
    totalOrdersServed,
  };
}

export function getBarCats(
  barSlots: readonly [string | null, string | null],
  ownedCats: readonly OwnedCompanionCat[],
): OwnedCompanionCat[] {
  const byId = new Map(ownedCats.map((c) => [c.id, c]));
  const out: OwnedCompanionCat[] = [];
  for (const id of barSlots) {
    if (!id) continue;
    const cat = byId.get(id);
    if (cat) out.push(cat);
  }
  return out;
}

export function getUnlockedCafeRecipes(
  barSlots: readonly [string | null, string | null],
  ownedCats: readonly OwnedCompanionCat[],
): CafeRecipe[] {
  const barCats = getBarCats(barSlots, ownedCats);
  if (barCats.length === 0) return [];
  const tplSet = new Set(barCats.map((c) => c.templateCode));

  const signatures = barCats.map((cat) => getSignatureRecipeForTemplate(cat.templateCode));
  if (barCats.length < 2) {
    return signatures;
  }

  const namedCombo = CAFE_COMBO_RECIPES.find((combo) =>
    combo.reqTemplates.every((tpl) => tplSet.has(tpl)),
  );
  return [...signatures, namedCombo ?? UNIVERSAL_DUAL_COMBO_RECIPE];
}

export function computeCafeHourlyRate(
  barSlots: readonly [string | null, string | null],
  ownedCats: readonly OwnedCompanionCat[],
  equipLevels: CafeEquipLevels,
): number {
  const barCats = getBarCats(barSlots, ownedCats);
  if (barCats.length === 0) return 0;
  const basePerCat = CAFE_ESPRESSO_BASE_RATES[equipLevels.espresso - 1] ?? 6;
  const multSum = barCats.reduce((acc, cat) => acc + getCatTierMeta(cat).tipMult, 0);
  return Math.round(basePerCat * multSum);
}

export function getCafeJarCapHours(equipLevels: CafeEquipLevels): number {
  return CAFE_VINYL_CAP_HOURS[equipLevels.vinyl - 1] ?? 24;
}

export function computeCafeTipJar(
  cafeState: CafeState,
  ownedCats: readonly OwnedCompanionCat[],
  nowMs: number,
): {
  hourlyRate: number;
  capHours: number;
  maxJarFish: number;
  accruedFish: number;
  totalFish: number;
  fillPct: number;
} {
  const hourlyRate = computeCafeHourlyRate(cafeState.barSlots, ownedCats, cafeState.equipLevels);
  const capHours = getCafeJarCapHours(cafeState.equipLevels);
  const maxJarFish = Math.max(24, capHours * Math.max(6, hourlyRate));
  const elapsedHours = Math.max(0, (nowMs - cafeState.jarUpdatedAtMs) / 3_600_000);
  const accruedFish = hourlyRate > 0 ? Math.floor(Math.min(capHours, elapsedHours) * hourlyRate) : 0;
  const totalFish = Math.min(maxJarFish, cafeState.bankedFish + accruedFish);
  const fillPct = Math.min(100, Math.round((totalFish / maxJarFish) * 100));

  return {
    hourlyRate,
    capHours,
    maxJarFish,
    accruedFish,
    totalFish,
    fillPct,
  };
}

export function bankCafeTipJar(
  cafeState: CafeState,
  ownedCats: readonly OwnedCompanionCat[],
  nowMs: number,
): CafeState {
  const jar = computeCafeTipJar(cafeState, ownedCats, nowMs);
  return {
    ...cafeState,
    bankedFish: jar.totalFish,
    jarUpdatedAtMs: nowMs,
  };
}

export function computeRegularOrderReward(
  recipe: CafeRecipe,
  regular: CafeRegular,
  barCats: readonly OwnedCompanionCat[],
  equipLevels: CafeEquipLevels,
): { isPerfect: boolean; fishEarned: number } {
  const avgMult =
    barCats.length > 0
      ? barCats.reduce((acc, c) => acc + getCatTierMeta(c).tipMult, 0) / barCats.length
      : 1;
  const domeMult = CAFE_DOME_ORDER_MULTS[equipLevels.dome - 1] ?? 1;
  const isPerfect = recipe.tags.includes(regular.wantTag);
  const fishEarned = Math.max(1, Math.round(recipe.baseTip * avgMult * domeMult * (isPerfect ? 2 : 1)));
  return { isPerfect, fishEarned };
}
