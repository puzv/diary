import {
  type CafeState,
  type CompanionLetter,
  type NookInventory,
  type OwnedCompanionCat,
  type StudyFeedState,
  buildCafeMilestoneLetter,
  buildReunionLetter,
  buildWelcomeLetter,
  getCatTemplate,
  normalizeInventory,
} from "@/lib/nook-catalog";

/**
 * Strictly development-only in-memory testing sandbox.
 * Completely stripped/hidden in production builds (`NODE_ENV !== "development"`)
 * and never calls any Server Action or writes to PostgreSQL.
 */
export const IS_DEV_SANDBOX_AVAILABLE = process.env.NODE_ENV === "development";

export type HachimiSandboxSnapshot = {
  stamps: number;
  fish: number;
  unopenedPacks: number;
  cats: OwnedCompanionCat[];
  studyCatIds: string[];
  studyFeedState: StudyFeedState;
  cafeState: CafeState;
  letters: CompanionLetter[];
  inventory: NookInventory;
};

export function buildDevSandboxSnapshot(today: string, nowMs: number): HachimiSandboxSnapshot {
  const mianmianTpl = getCatTemplate("journal_mianmian");
  const nuomiTpl = getCatTemplate("journal_nuomi");
  const mantouTpl = getCatTemplate("pixel_mantou");
  const yunduoTpl = getCatTemplate("collage_yunduo");

  const cats: OwnedCompanionCat[] = [
    {
      id: "sandbox-cat-mianmian",
      templateCode: mianmianTpl.templateCode,
      name: mianmianTpl.defaultName,
      artStyle: mianmianTpl.artStyle,
      rarity: "N",
      craft: "linen",
      hasWaxSeal: false,
      natureLabel: mianmianTpl.natureLabel,
      favoriteFood: mianmianTpl.favoriteFood,
      solarTerm: "大雪",
      copies: 1,
      affection: 900, // Ready for 5 consecutive promotions: N -> R -> SR -> SSR -> UR -> UR + Wax Seal
      createdAt: new Date(nowMs).toISOString(),
    },
    {
      id: "sandbox-cat-nuomi",
      templateCode: nuomiTpl.templateCode,
      name: nuomiTpl.defaultName,
      artStyle: nuomiTpl.artStyle,
      rarity: "R",
      craft: "paper",
      hasWaxSeal: false,
      natureLabel: nuomiTpl.natureLabel,
      favoriteFood: nuomiTpl.favoriteFood,
      solarTerm: "大雪",
      copies: 2,
      affection: 300,
      createdAt: new Date(nowMs).toISOString(),
    },
    {
      id: "sandbox-cat-mantou",
      templateCode: mantouTpl.templateCode,
      name: mantouTpl.defaultName,
      artStyle: mantouTpl.artStyle,
      rarity: "SR",
      craft: "silver",
      hasWaxSeal: false,
      natureLabel: mantouTpl.natureLabel,
      favoriteFood: mantouTpl.favoriteFood,
      solarTerm: "小雪",
      copies: 1,
      affection: 300,
      createdAt: new Date(nowMs).toISOString(),
    },
    {
      id: "sandbox-cat-yunduo",
      templateCode: yunduoTpl.templateCode,
      name: yunduoTpl.defaultName,
      artStyle: yunduoTpl.artStyle,
      rarity: "SSR",
      craft: "holo",
      hasWaxSeal: false,
      natureLabel: yunduoTpl.natureLabel,
      favoriteFood: yunduoTpl.favoriteFood,
      solarTerm: "立冬",
      copies: 1,
      affection: 300,
      createdAt: new Date(nowMs).toISOString(),
    },
  ];

  const letters: CompanionLetter[] = [
    buildWelcomeLetter(cats[0], today),
    buildReunionLetter(cats[1], today, 4),
    buildCafeMilestoneLetter(cats[1].name, today),
  ];

  return {
    stamps: 21,
    fish: 2000,
    unopenedPacks: 3,
    cats,
    studyCatIds: [cats[0].id, cats[2].id], // 2 cats co-living in Study (room for a 3rd)
    studyFeedState: { date: today, count: 0, lastFedAtMs: 0 },
    cafeState: {
      barSlots: [cats[1].id, cats[3].id], // 2 cats on Cafe Bar -> unlocks signature + dual-cat combo immediately
      equipLevels: { espresso: 1, dome: 1, vinyl: 1 },
      jarUpdatedAtMs: nowMs,
      bankedFish: 48,
      customerIdx: 0,
      customerServed: false,
      customerReply: "",
      orderDate: today,
      orderCount: 0,
      totalOrdersServed: 0,
    },
    letters,
    inventory: normalizeInventory(null),
  };
}
