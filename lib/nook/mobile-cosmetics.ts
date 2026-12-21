import type { CatRarity } from "./catalog-data.ts";

export type MobileAccessorySlot = "neck" | "head" | "aura";

export type MobileAccessoryCatalogItem = {
  id: string;
  slot: MobileAccessorySlot;
  rarity: CatRarity;
  exclusive: boolean;
  priceFish: number;
  requiredCatCodes?: readonly string[];
};

export type MobileSceneCatalogItem = {
  id: string;
  kind: "standard" | "ur_exclusive";
  priceFish: number;
  requiredCatCodes?: readonly string[];
};

export type MobileCatAccessoryLoadout = {
  neck?: string;
  head?: string;
  aura?: string;
};

export type MobileCosmeticsState = {
  ownedAccessoryIds: string[];
  ownedSceneIds: string[];
  loadoutsByCatId: Record<string, MobileCatAccessoryLoadout>;
  selectedSceneId: string;
  autoMatchUr: boolean;
};

export const DEFAULT_MOBILE_SCENE_ID = "studio_xuanzhi";

const ACCESSORY_SLOTS: readonly MobileAccessorySlot[] = ["neck", "head", "aura"];
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const SLOT_UNLOCK_RULES: Readonly<
  Record<CatRarity, { unlockedSlots: readonly MobileAccessorySlot[]; allowExclusiveInNeck: boolean }>
> = {
  N: { unlockedSlots: ["neck"], allowExclusiveInNeck: false },
  R: { unlockedSlots: ["neck"], allowExclusiveInNeck: true },
  SR: { unlockedSlots: ["neck", "head"], allowExclusiveInNeck: true },
  SSR: { unlockedSlots: ["neck", "head", "aura"], allowExclusiveInNeck: true },
  UR: { unlockedSlots: ["neck", "head", "aura"], allowExclusiveInNeck: true },
};

export const MOBILE_ACCESSORY_CATALOG: readonly MobileAccessoryCatalogItem[] = [
  // General (6)
  { id: "neck_crimson_bow", slot: "neck", rarity: "N", exclusive: false, priceFish: 30 },
  { id: "neck_sky_bell", slot: "neck", rarity: "N", exclusive: false, priceFish: 35 },
  { id: "neck_daisy_collar", slot: "neck", rarity: "N", exclusive: false, priceFish: 40 },
  { id: "neck_amber_kerchief", slot: "neck", rarity: "N", exclusive: false, priceFish: 40 },
  { id: "neck_oat_scarf", slot: "neck", rarity: "N", exclusive: false, priceFish: 45 },
  { id: "aura_warm_motes", slot: "aura", rarity: "R", exclusive: false, priceFish: 60 },

  // SR Exclusive (9)
  { id: "head_osmanthus", slot: "head", rarity: "SR", exclusive: true, priceFish: 65, requiredCatCodes: ["journal_guihua"] },
  { id: "head_tea_sprout", slot: "head", rarity: "SR", exclusive: true, priceFish: 65, requiredCatCodes: ["journal_mocha"] },
  { id: "head_ginkgo", slot: "head", rarity: "SR", exclusive: true, priceFish: 65, requiredCatCodes: ["journal_xingye"] },
  { id: "head_retro_shades", slot: "head", rarity: "SR", exclusive: true, priceFish: 75, requiredCatCodes: ["pixel_zhangji"] },
  { id: "head_boba_cup", slot: "head", rarity: "SR", exclusive: true, priceFish: 70, requiredCatCodes: ["pixel_boba"] },
  { id: "head_beret", slot: "head", rarity: "SR", exclusive: true, priceFish: 70, requiredCatCodes: ["journal_yantai"] },
  { id: "head_battery", slot: "head", rarity: "SR", exclusive: true, priceFish: 65, requiredCatCodes: ["pixel_diandian"] },
  { id: "neck_lanyard", slot: "neck", rarity: "SR", exclusive: true, priceFish: 55, requiredCatCodes: ["pixel_diandian"] },
  { id: "neck_crimson_bell", slot: "neck", rarity: "SR", exclusive: true, priceFish: 55, requiredCatCodes: ["pixel_meiqiu"] },

  // SSR Exclusive (8)
  { id: "neck_scroll_bow", slot: "neck", rarity: "SSR", exclusive: true, priceFish: 80, requiredCatCodes: ["journal_mianmian"] },
  { id: "neck_porcelain", slot: "neck", rarity: "SSR", exclusive: true, priceFish: 95, requiredCatCodes: ["journal_qinghua"] },
  { id: "head_crescent", slot: "head", rarity: "SSR", exclusive: true, priceFish: 95, requiredCatCodes: ["journal_jiyue"] },
  { id: "neck_star_cape", slot: "neck", rarity: "SSR", exclusive: true, priceFish: 100, requiredCatCodes: ["journal_jiyue"] },
  { id: "head_wizard_hat", slot: "head", rarity: "SSR", exclusive: true, priceFish: 95, requiredCatCodes: ["pixel_xingfa"] },
  { id: "head_chef_band", slot: "head", rarity: "SSR", exclusive: true, priceFish: 90, requiredCatCodes: ["pixel_lamian"] },
  { id: "head_astro_helmet", slot: "head", rarity: "SSR", exclusive: true, priceFish: 105, requiredCatCodes: ["pixel_yuhang"] },
  { id: "neck_space_collar", slot: "neck", rarity: "SSR", exclusive: true, priceFish: 90, requiredCatCodes: ["pixel_yuhang"] },

  // UR / High-Tier Exclusive (7)
  { id: "head_dragon_horns", slot: "head", rarity: "UR", exclusive: true, priceFish: 130, requiredCatCodes: ["journal_naitanglong"] },
  { id: "head_tangerine", slot: "head", rarity: "UR", exclusive: true, priceFish: 115, requiredCatCodes: ["journal_tunju"] },
  {
    id: "head_gold_crown",
    slot: "head",
    rarity: "UR",
    exclusive: true,
    priceFish: 130,
    requiredCatCodes: ["journal_jingxun", "pixel_taomang", "pixel_mibo"],
  },
  { id: "head_angel_halo", slot: "head", rarity: "UR", exclusive: true, priceFish: 130, requiredCatCodes: ["pixel_zhihuan"] },
  { id: "neck_teal_gem", slot: "neck", rarity: "UR", exclusive: true, priceFish: 115, requiredCatCodes: ["pixel_zhihuan"] },
  {
    id: "aura_star_gold",
    slot: "aura",
    rarity: "UR",
    exclusive: true,
    priceFish: 120,
    requiredCatCodes: [
      "journal_naitanglong",
      "journal_jingxun",
      "journal_tunju",
      "pixel_zhihuan",
      "pixel_taomang",
      "pixel_mibo",
    ],
  },
  {
    id: "aura_aurora_eye",
    slot: "aura",
    rarity: "SSR",
    exclusive: true,
    priceFish: 95,
    requiredCatCodes: [
      "journal_mianmian",
      "journal_qinghua",
      "journal_jiyue",
      "pixel_xingfa",
      "pixel_lamian",
      "pixel_yuhang",
    ],
  },
];

export const MOBILE_SCENE_CATALOG: readonly MobileSceneCatalogItem[] = [
  { id: "studio_xuanzhi", kind: "standard", priceFish: 0 },
  { id: "window_afternoon", kind: "standard", priceFish: 80 },
  { id: "tea_veranda", kind: "standard", priceFish: 100 },
  { id: "midnight_lantern", kind: "standard", priceFish: 120 },
  { id: "ur_naitanglong", kind: "ur_exclusive", priceFish: 180, requiredCatCodes: ["journal_naitanglong"] },
  { id: "ur_jingxun", kind: "ur_exclusive", priceFish: 180, requiredCatCodes: ["journal_jingxun"] },
  { id: "ur_tunju", kind: "ur_exclusive", priceFish: 180, requiredCatCodes: ["journal_tunju"] },
  { id: "ur_zhihuan", kind: "ur_exclusive", priceFish: 180, requiredCatCodes: ["pixel_zhihuan"] },
  { id: "ur_taomang", kind: "ur_exclusive", priceFish: 180, requiredCatCodes: ["pixel_taomang"] },
  { id: "ur_mibo", kind: "ur_exclusive", priceFish: 180, requiredCatCodes: ["pixel_mibo"] },
];

const ACCESSORY_MAP = new Map(MOBILE_ACCESSORY_CATALOG.map((item) => [item.id, item]));
const SCENE_MAP = new Map(MOBILE_SCENE_CATALOG.map((item) => [item.id, item]));

function isSafeRecordKey(key: string): boolean {
  return (
    key.length > 0 &&
    !FORBIDDEN_KEYS.has(key) &&
    !Object.prototype.hasOwnProperty.call(Object.prototype, key)
  );
}

export function getMobileAccessoryById(id: string): MobileAccessoryCatalogItem | null {
  return ACCESSORY_MAP.get(id) ?? null;
}

export function getMobileSceneById(id: string): MobileSceneCatalogItem | null {
  return SCENE_MAP.get(id) ?? null;
}

export function canCatEquipMobileAccessory(
  rarity: CatRarity,
  item: MobileAccessoryCatalogItem,
): { ok: boolean; reason?: string } {
  const rules = SLOT_UNLOCK_RULES[rarity];
  if (!rules) {
    return { ok: false, reason: "小猫稀有度无效。" };
  }
  if (!rules.unlockedSlots.includes(item.slot)) {
    if (item.slot === "head") {
      return { ok: false, reason: "升至 SR 阶解锁头饰栏" };
    }
    if (item.slot === "aura") {
      return { ok: false, reason: "升至 SSR 阶解锁星眸光韵栏" };
    }
    return { ok: false, reason: "当前稀有度暂不可佩戴该饰品" };
  }
  if (item.exclusive && item.slot === "neck" && !rules.allowExclusiveInNeck) {
    return { ok: false, reason: "升至 R 阶开放专属颈饰" };
  }
  return { ok: true };
}

export function hasRequiredCatForMobileCosmetic(
  requiredCatCodes: readonly string[] | undefined,
  ownedTemplateCodes: ReadonlySet<string>,
): boolean {
  if (!requiredCatCodes || requiredCatCodes.length === 0) {
    return true;
  }
  return requiredCatCodes.some((code) => ownedTemplateCodes.has(code));
}

export function normalizeMobileCosmetics(
  raw: unknown,
  validCatIds?: ReadonlySet<string>,
): MobileCosmeticsState {
  const baseOwnedScenes = new Set<string>([DEFAULT_MOBILE_SCENE_ID]);
  const ownedAcc = new Set<string>();
  const loadoutsByCatId: Record<string, MobileCatAccessoryLoadout> = {};
  let selectedSceneId = DEFAULT_MOBILE_SCENE_ID;
  let autoMatchUr = true;

  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>;

    if (Array.isArray(rec.ownedAccessoryIds)) {
      for (const candidate of rec.ownedAccessoryIds) {
        if (typeof candidate === "string" && ACCESSORY_MAP.has(candidate)) {
          ownedAcc.add(candidate);
        }
      }
    }

    if (Array.isArray(rec.ownedSceneIds)) {
      for (const candidate of rec.ownedSceneIds) {
        if (typeof candidate === "string" && SCENE_MAP.has(candidate)) {
          baseOwnedScenes.add(candidate);
        }
      }
    }

    if (typeof rec.selectedSceneId === "string" && baseOwnedScenes.has(rec.selectedSceneId)) {
      selectedSceneId = rec.selectedSceneId;
    }

    if (typeof rec.autoMatchUr === "boolean") {
      autoMatchUr = rec.autoMatchUr;
    }

    if (rec.loadoutsByCatId && typeof rec.loadoutsByCatId === "object" && !Array.isArray(rec.loadoutsByCatId)) {
      for (const [catId, value] of Object.entries(rec.loadoutsByCatId as Record<string, unknown>)) {
        if (!isSafeRecordKey(catId)) {
          continue;
        }
        if (validCatIds && !validCatIds.has(catId)) {
          continue;
        }
        if (!value || typeof value !== "object" || Array.isArray(value)) {
          continue;
        }
        const entry = value as Record<string, unknown>;
        const clean: MobileCatAccessoryLoadout = {};
        let hasAny = false;
        for (const slot of ACCESSORY_SLOTS) {
          if (!Object.prototype.hasOwnProperty.call(entry, slot)) {
            continue;
          }
          const choice = entry[slot];
          if (choice === "default" || choice === "none") {
            clean[slot] = choice;
            hasAny = true;
          } else if (typeof choice === "string") {
            const item = ACCESSORY_MAP.get(choice);
            if (item && item.slot === slot && ownedAcc.has(item.id)) {
              clean[slot] = item.id;
              hasAny = true;
            }
          }
        }
        if (hasAny) {
          loadoutsByCatId[catId] = clean;
        }
      }
    }
  }

  return {
    ownedAccessoryIds: [...ownedAcc],
    ownedSceneIds: [...baseOwnedScenes],
    loadoutsByCatId,
    selectedSceneId,
    autoMatchUr,
  };
}
