import {
  type CafeState,
  type CompanionLetter,
  DUPLICATE_CAT_FISH_BONUS,
  MAX_COMPANION_LETTERS,
  MAX_STUDY_CATS,
  type NookInventory,
  type NookPlacedItem,
  type OwnedCompanionCat,
  STAMP_PACK_COST,
  STUDY_FEED_BASE_BOND,
  STUDY_FEED_BOWL_BONUS,
  STUDY_FEED_FISH_COST,
  type StudyFeedState,
  bankCafeTipJar,
  buildCafeMilestoneLetter,
  buildPromotionLetter,
  buildReunionLetter,
  buildWelcomeLetter,
  getCatTemplate,
  getNextPromotionSpec,
  normalizeInventory,
  rollCatCardTemplate,
  sanitizeCatNickname,
} from "../../../lib/nook-catalog.ts";
import type { SandboxToast } from "./dev-sandbox-cafe.ts";

export * from "./dev-sandbox-cafe.ts";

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
  const zhituanTpl = getCatTemplate("collage_zhituan");
  const nuomiTpl = getCatTemplate("journal_nuomi");
  const mantouTpl = getCatTemplate("pixel_mantou");
  const yunduoTpl = getCatTemplate("collage_yunduo");
  const meiqiuTpl = getCatTemplate("pixel_meiqiu");
  const hupoTpl = getCatTemplate("collage_hupo");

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
    {
      id: "sandbox-cat-meiqiu",
      templateCode: meiqiuTpl.templateCode,
      name: meiqiuTpl.defaultName,
      artStyle: meiqiuTpl.artStyle,
      rarity: "SSR",
      craft: "holo",
      hasWaxSeal: false,
      natureLabel: meiqiuTpl.natureLabel,
      favoriteFood: meiqiuTpl.favoriteFood,
      solarTerm: "霜降",
      copies: 1,
      affection: 300,
      createdAt: new Date(nowMs).toISOString(),
    },
    {
      id: "sandbox-cat-hupo",
      templateCode: hupoTpl.templateCode,
      name: hupoTpl.defaultName,
      artStyle: hupoTpl.artStyle,
      rarity: "UR",
      craft: "gold",
      hasWaxSeal: true,
      natureLabel: hupoTpl.natureLabel,
      favoriteFood: hupoTpl.favoriteFood,
      solarTerm: "秋分",
      copies: 1,
      affection: 300,
      createdAt: new Date(nowMs).toISOString(),
    },
    {
      id: "sandbox-cat-zhituan",
      templateCode: zhituanTpl.templateCode,
      name: zhituanTpl.defaultName,
      artStyle: zhituanTpl.artStyle,
      rarity: "N",
      craft: "linen",
      hasWaxSeal: false,
      natureLabel: zhituanTpl.natureLabel,
      favoriteFood: zhituanTpl.favoriteFood,
      solarTerm: "大雪",
      copies: 1,
      affection: 120,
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
    studyCatIds: ["sandbox-cat-zhituan", cats[2].id], // 2 representative rigged cats in Study (room for Nuomi as 3rd!)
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

export function simulateSandboxFeedStudy(args: {
  fish: number;
  cats: readonly OwnedCompanionCat[];
  studyCatIds: readonly string[];
  placed: readonly NookPlacedItem[];
  usedToday: number;
  today: string;
  nowMs: number;
}):
  | { ok: false; toast: SandboxToast }
  | {
      ok: true;
      fish: number;
      cats: OwnedCompanionCat[];
      studyFeedState: StudyFeedState;
      bondGain: number;
      toast: SandboxToast;
    } {
  if (args.fish < STUDY_FEED_FISH_COST) {
    return { ok: false, toast: { msg: `小鱼干不足 ${STUDY_FEED_FISH_COST}`, tone: "error" } };
  }
  const hasBowl = args.placed.some((p) => p.kind === "ceramic_bowl" && p.layer === "floor");
  const bondGain = STUDY_FEED_BASE_BOND + (hasBowl ? STUDY_FEED_BOWL_BONUS : 0);
  const studySet = new Set(args.studyCatIds);
  const fedCount = args.cats.filter((c) => studySet.has(c.id)).length;
  return {
    ok: true,
    fish: args.fish - STUDY_FEED_FISH_COST,
    studyFeedState: {
      date: args.today,
      count: args.usedToday + 1,
      lastFedAtMs: args.nowMs,
    },
    cats: args.cats.map((c) =>
      studySet.has(c.id) ? { ...c, affection: c.affection + bondGain } : c,
    ),
    bondGain,
    toast: {
      msg: `沙盒：投喂成功，书房 ${fedCount} 只小猫各 +${bondGain} 好感`,
      tone: "ok",
    },
  };
}

export function simulateSandboxPullPack(args: {
  payMode: "pack" | "stamps";
  rollPercent: number;
  nowMs: number;
  stamps: number;
  fish: number;
  unopenedPacks: number;
  cats: readonly OwnedCompanionCat[];
  studyCatIds: readonly string[];
}): {
  stamps: number;
  fish: number;
  unopenedPacks: number;
  cats: OwnedCompanionCat[];
  studyCatIds: string[];
  cat: OwnedCompanionCat;
  isDuplicate: boolean;
  fishBonus: number;
} {
  const drawn = rollCatCardTemplate(args.payMode, args.rollPercent);
  const existing = args.cats.find((c) => c.templateCode === drawn.templateCode);
  const isDuplicate = Boolean(existing);
  const fishBonus = isDuplicate ? DUPLICATE_CAT_FISH_BONUS : 0;
  const nextCat: OwnedCompanionCat = existing
    ? { ...existing, copies: existing.copies + 1, affection: existing.affection + 15 }
    : {
        id: `sandbox-cat-${drawn.templateCode}-${args.nowMs}`,
        templateCode: drawn.templateCode,
        name: drawn.defaultName,
        artStyle: drawn.artStyle,
        rarity: drawn.rarity,
        craft: drawn.craft,
        hasWaxSeal: false,
        natureLabel: drawn.natureLabel,
        favoriteFood: drawn.favoriteFood,
        solarTerm: "大雪",
        copies: 1,
        affection: 0,
        createdAt: new Date(args.nowMs).toISOString(),
      };

  const cats = isDuplicate
    ? args.cats.map((c) => (c.templateCode === nextCat.templateCode ? nextCat : c))
    : [...args.cats, nextCat];
  const studyCatIds =
    !isDuplicate && args.studyCatIds.length < MAX_STUDY_CATS
      ? [...args.studyCatIds, nextCat.id]
      : [...args.studyCatIds];

  return {
    stamps:
      args.payMode === "stamps" ? Math.max(0, args.stamps - STAMP_PACK_COST) : args.stamps,
    unopenedPacks:
      args.payMode === "pack" ? Math.max(0, args.unopenedPacks - 1) : args.unopenedPacks,
    fish: args.fish + fishBonus,
    cats,
    studyCatIds,
    cat: nextCat,
    isDuplicate,
    fishBonus,
  };
}

export function simulateSandboxDispatchCat(args: {
  catId: string | null;
  target: "study" | "cafe_0" | "cafe_1" | "cafe_auto" | "rest";
  cats: readonly OwnedCompanionCat[];
  studyCatIds: readonly string[];
  cafeState: CafeState;
  nowMs: number;
}):
  | { ok: false; toast: SandboxToast }
  | {
      ok: true;
      studyCatIds: string[];
      cafeState: CafeState;
      nextScene?: "study" | "cafe";
      toast: SandboxToast;
    } {
  const banked = bankCafeTipJar(args.cafeState, args.cats, args.nowMs);
  const nextStudy = args.studyCatIds.filter((id) => id !== args.catId);
  const nextSlots: [string | null, string | null] = [
    banked.barSlots[0] === args.catId ? null : banked.barSlots[0],
    banked.barSlots[1] === args.catId ? null : banked.barSlots[1],
  ];

  if (args.target === "study" && args.catId) {
    if (!args.studyCatIds.includes(args.catId) && nextStudy.length >= MAX_STUDY_CATS) {
      return {
        ok: false,
        toast: {
          msg: `书房最多同住 ${MAX_STUDY_CATS} 只小猫，请先让一只去休息或上吧台`,
          tone: "error",
        },
      };
    }
    nextStudy.push(args.catId);
  } else if (args.target === "cafe_0") {
    nextSlots[0] = args.catId;
  } else if (args.target === "cafe_1") {
    nextSlots[1] = args.catId;
  } else if (args.target === "cafe_auto" && args.catId) {
    if (nextSlots[0] === null) nextSlots[0] = args.catId;
    else nextSlots[1] = args.catId;
  }

  const targetCat = args.catId ? args.cats.find((c) => c.id === args.catId) : null;
  let nextScene: "study" | "cafe" | undefined;
  let toast: SandboxToast;

  if (args.target === "study" && targetCat) {
    nextScene = "study";
    toast = { msg: `沙盒：「${targetCat.name}」已回书房伴读`, tone: "ok" };
  } else if (
    (args.target === "cafe_0" || args.target === "cafe_1" || args.target === "cafe_auto") &&
    targetCat
  ) {
    nextScene = "cafe";
    toast = { msg: `沙盒：「${targetCat.name}」站上猫咖吧台当班`, tone: "ok" };
  } else if (targetCat) {
    toast = { msg: `沙盒：已让「${targetCat.name}」歇息`, tone: "neutral" };
  } else {
    toast = { msg: "沙盒：已清空该吧台位置", tone: "neutral" };
  }

  return {
    ok: true,
    studyCatIds: nextStudy,
    cafeState: { ...banked, barSlots: nextSlots, jarUpdatedAtMs: args.nowMs },
    nextScene,
    toast,
  };
}

export function simulateSandboxPromoteCat(args: {
  catId: string;
  fish: number;
  cats: readonly OwnedCompanionCat[];
  letters: readonly CompanionLetter[];
  today: string;
}):
  | { ok: false; toast: SandboxToast }
  | {
      ok: true;
      fish: number;
      cats: OwnedCompanionCat[];
      letters: CompanionLetter[];
      promoted: OwnedCompanionCat;
      toast: SandboxToast;
    } {
  const target = args.cats.find((c) => c.id === args.catId);
  const spec = target ? getNextPromotionSpec(target) : null;
  if (!target || !spec) {
    return { ok: false, toast: { msg: "这只小猫已臻 UR 传世火漆满阶", tone: "error" } };
  }
  if (target.affection < spec.current.nextBond) {
    return {
      ok: false,
      toast: { msg: `还差 ${spec.current.nextBond - target.affection} 好感`, tone: "error" },
    };
  }
  if (args.fish < spec.current.nextFish) {
    return {
      ok: false,
      toast: { msg: `小鱼干不足，需要 ${spec.current.nextFish}`, tone: "error" },
    };
  }
  const promoted: OwnedCompanionCat = {
    ...target,
    rarity: spec.next.rarity,
    craft: spec.next.craft,
    hasWaxSeal: spec.next.hasWaxSeal,
    affection: target.affection - spec.current.nextBond,
  };
  const newLetter = buildPromotionLetter(promoted, spec.next.label, spec.next.hasWaxSeal, args.today);
  const nextLetters = args.letters.some((l) => l.id === newLetter.id)
    ? [...args.letters]
    : [newLetter, ...args.letters].slice(0, MAX_COMPANION_LETTERS);

  return {
    ok: true,
    fish: args.fish - spec.current.nextFish,
    cats: args.cats.map((c) => (c.id === promoted.id ? promoted : c)),
    letters: nextLetters,
    promoted,
    toast: { msg: `沙盒：恭喜！「${promoted.name}」已装裱晋升为 ${spec.next.label}`, tone: "ok" },
  };
}

export function simulateSandboxRenameCat(args: {
  catId: string;
  rawName: string;
  cats: readonly OwnedCompanionCat[];
}):
  | { ok: false; toast: SandboxToast }
  | { ok: true; cats: OwnedCompanionCat[]; toast: SandboxToast } {
  const clean = sanitizeCatNickname(args.rawName);
  if (!clean) {
    return { ok: false, toast: { msg: "请输入 1–10 个字的小猫署名", tone: "error" } };
  }
  return {
    ok: true,
    cats: args.cats.map((c) => (c.id === args.catId ? { ...c, name: clean } : c)),
    toast: { msg: `沙盒：已为小猫题名为「${clean}」`, tone: "ok" },
  };
}
