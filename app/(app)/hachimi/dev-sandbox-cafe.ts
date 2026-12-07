import {
  ALL_CAFE_RECIPES,
  CAFE_DAILY_ORDER_LIMIT,
  CAFE_EQUIP_META,
  CAFE_REGULARS,
  type CafeEquipId,
  type CafeState,
  type CompanionLetter,
  type FlooringId,
  MAX_COMPANION_LETTERS,
  type NookInventory,
  type NookItemKind,
  type OwnedCompanionCat,
  type WallpaperId,
  bankCafeTipJar,
  buildCafeMilestoneLetter,
  computeCafeTipJar,
  computeRegularOrderReward,
} from "../../../lib/nook-catalog.ts";

export type SandboxToast = {
  msg: string;
  tone: "neutral" | "ok" | "error";
};

export function simulateSandboxServeCafe(args: {
  recipeId: string;
  fish: number;
  cats: readonly OwnedCompanionCat[];
  cafeState: CafeState;
  letters: readonly CompanionLetter[];
  today: string;
}):
  | { ok: false; toast?: SandboxToast }
  | {
      ok: true;
      fish: number;
      cafeState: CafeState;
      letters: CompanionLetter[];
      toast: SandboxToast;
    } {
  const rec = ALL_CAFE_RECIPES.find((r) => r.id === args.recipeId);
  const reg = CAFE_REGULARS[args.cafeState.customerIdx % CAFE_REGULARS.length];
  if (!rec || !reg) return { ok: false };
  if (args.cafeState.orderCount >= CAFE_DAILY_ORDER_LIMIT) {
    return {
      ok: false,
      toast: { msg: `今日 ${CAFE_DAILY_ORDER_LIMIT} 位熟客已招待完`, tone: "error" },
    };
  }
  const barCats = args.cafeState.barSlots
    .map((id) => (id ? args.cats.find((c) => c.id === id) : undefined))
    .filter((c): c is OwnedCompanionCat => Boolean(c));
  const { isPerfect, fishEarned } = computeRegularOrderReward(
    rec,
    reg,
    barCats,
    args.cafeState.equipLevels,
  );
  const nextTotal = args.cafeState.totalOrdersServed + 1;
  let nextLetters = [...args.letters];
  if (nextTotal === 3) {
    const letter = buildCafeMilestoneLetter(barCats[0]?.name ?? "吧台小猫", args.today);
    if (!nextLetters.some((l) => l.id === letter.id)) {
      nextLetters = [letter, ...nextLetters].slice(0, MAX_COMPANION_LETTERS);
    }
  }

  return {
    ok: true,
    fish: args.fish + fishEarned,
    cafeState: {
      ...args.cafeState,
      customerServed: true,
      customerReply: isPerfect
        ? reg.happyReply
        : `“谢谢小猫！虽然和本来想的有点不一样，但这杯${rec.name}也很暖心~”`,
      orderCount: args.cafeState.orderCount + 1,
      totalOrdersServed: nextTotal,
    },
    letters: nextLetters,
    toast: {
      msg: isPerfect
        ? `沙盒：心意相通！获双倍小鱼干打赏 +${fishEarned}`
        : `沙盒：递出特调，获小鱼干打赏 +${fishEarned}`,
      tone: "ok",
    },
  };
}

export function simulateSandboxAdvanceCafeRegular(cafeState: CafeState):
  | { ok: false; toast: SandboxToast }
  | { ok: true; cafeState: CafeState; toast: SandboxToast } {
  if (cafeState.orderCount >= CAFE_DAILY_ORDER_LIMIT) {
    return {
      ok: false,
      toast: { msg: `今日 ${CAFE_DAILY_ORDER_LIMIT} 位熟客已招待完`, tone: "error" },
    };
  }
  const nextIdx = (cafeState.customerIdx + 1) % CAFE_REGULARS.length;
  return {
    ok: true,
    cafeState: {
      ...cafeState,
      customerIdx: nextIdx,
      customerServed: false,
      customerReply: "",
    },
    toast: {
      msg: `沙盒：${CAFE_REGULARS[nextIdx].name} 推门坐到了吧台前`,
      tone: "neutral",
    },
  };
}

export function simulateSandboxClaimCafeJar(args: {
  fish: number;
  cats: readonly OwnedCompanionCat[];
  cafeState: CafeState;
  nowMs: number;
}):
  | { ok: false }
  | { ok: true; fish: number; cafeState: CafeState; toast: SandboxToast } {
  const jar = computeCafeTipJar(args.cafeState, args.cats, args.nowMs);
  if (jar.totalFish <= 0) return { ok: false };
  return {
    ok: true,
    fish: args.fish + jar.totalFish,
    cafeState: { ...args.cafeState, bankedFish: 0, jarUpdatedAtMs: args.nowMs },
    toast: { msg: `沙盒：收下玻璃罐小费 +${jar.totalFish}`, tone: "ok" },
  };
}

export function simulateSandboxUpgradeCafeEquip(args: {
  equipId: CafeEquipId;
  fish: number;
  cats: readonly OwnedCompanionCat[];
  cafeState: CafeState;
  nowMs: number;
}):
  | { ok: false; toast?: SandboxToast }
  | { ok: true; fish: number; cafeState: CafeState; toast: SandboxToast } {
  const meta = CAFE_EQUIP_META.find((m) => m.id === args.equipId);
  const curLv = args.cafeState.equipLevels[args.equipId];
  if (!meta || curLv >= 3) return { ok: false };
  const cost = curLv === 1 ? meta.costs[1] : meta.costs[2];
  if (args.fish < cost) {
    return { ok: false, toast: { msg: `小鱼干不足 ${cost}`, tone: "error" } };
  }
  const banked = bankCafeTipJar(args.cafeState, args.cats, args.nowMs);
  const nextLv = (curLv + 1) as 2 | 3;
  return {
    ok: true,
    fish: args.fish - cost,
    cafeState: {
      ...banked,
      equipLevels: { ...banked.equipLevels, [args.equipId]: nextLv },
      jarUpdatedAtMs: args.nowMs,
    },
    toast: {
      msg: `沙盒：已升级「${meta.name}」为 ${meta.levelNames[nextLv - 1]}`,
      tone: "ok",
    },
  };
}

export function simulateSandboxClaimLetterGift(args: {
  letterId: string;
  fish: number;
  letters: readonly CompanionLetter[];
}):
  | { ok: false }
  | { ok: true; fish: number; letters: CompanionLetter[]; toast: SandboxToast } {
  const target = args.letters.find((l) => l.id === args.letterId);
  if (!target || target.giftClaimed || target.giftFish <= 0) return { ok: false };
  return {
    ok: true,
    fish: args.fish + target.giftFish,
    letters: args.letters.map((l) =>
      l.id === args.letterId ? { ...l, unread: false, giftClaimed: true } : l,
    ),
    toast: { msg: `沙盒：已撕下礼券收好小鱼干 +${target.giftFish}`, tone: "ok" },
  };
}

export function simulateSandboxBuyEntry(args: {
  targetType: "wall" | "floor" | "item";
  targetId: string;
  displayName: string;
  price: number;
  fish: number;
  inventory: NookInventory;
}): {
  fish: number;
  inventory: NookInventory;
  toast: SandboxToast;
} {
  let nextInv = args.inventory;
  let msg = "";
  if (args.targetType === "wall") {
    const wId = args.targetId as WallpaperId;
    nextInv = {
      ...args.inventory,
      ownedWalls: args.inventory.ownedWalls.includes(wId)
        ? args.inventory.ownedWalls
        : [...args.inventory.ownedWalls, wId],
    };
    msg = `沙盒：已添置并换上「${args.displayName}」`;
  } else if (args.targetType === "floor") {
    const fId = args.targetId as FlooringId;
    nextInv = {
      ...args.inventory,
      ownedFloors: args.inventory.ownedFloors.includes(fId)
        ? args.inventory.ownedFloors
        : [...args.inventory.ownedFloors, fId],
    };
    msg = `沙盒：已添置并换上「${args.displayName}」`;
  } else {
    const iKind = args.targetId as NookItemKind;
    nextInv = {
      ...args.inventory,
      ownedItems: args.inventory.ownedItems.includes(iKind)
        ? args.inventory.ownedItems
        : [...args.inventory.ownedItems, iKind],
    };
    msg = `沙盒：已添置「${args.displayName}」，切回馆藏图样即可拖入房间`;
  }
  return {
    fish: args.fish - args.price,
    inventory: nextInv,
    toast: { msg, tone: "ok" },
  };
}
