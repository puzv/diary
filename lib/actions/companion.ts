"use server";

import type { CafeEquipId } from "@/lib/nook-catalog";

import {
  runClaimCafeTipJar,
  runUpgradeCafeEquip,
} from "./companion/cafe-jar-and-equip";
import {
  runAdvanceCafeRegular,
  runServeCafeRegular,
} from "./companion/cafe-regulars";
import {
  runFeedStudyCats,
  runPromoteCatCard,
  runRenameCompanionCat,
} from "./companion/cat-growth";
import {
  runDispatchCompanionCat,
  runPullCatBoosterPack,
} from "./companion/gacha-and-dispatch";
import {
  runClaimCompanionLetterGift,
  runOpenCompanionLetter,
} from "./companion/letters";
import type {
  AdvanceRegularResult,
  BuyNookEntryResult,
  ClaimCafeJarResult,
  ClaimLetterGiftResult,
  ConvertStampResult,
  DailyCheckinResult,
  DispatchCatResult,
  DispatchCatTarget,
  FeedStudyCatsResult,
  PromoteCatCardResult,
  PullCatPackResult,
  RenameCatResult,
  SaveNookRoomResult,
  ServeCafeRegularResult,
  UpgradeCafeEquipResult,
} from "./companion/shared";
import {
  runBuyNookShopEntry,
  runClaimDailySupply,
  runConvertStampToFish,
  runSaveNookRoomState,
} from "./companion/supply-and-room";

export type {
  AdvanceRegularResult,
  BuyNookEntryResult,
  ClaimCafeJarResult,
  ClaimLetterGiftResult,
  ConvertStampResult,
  DailyCheckinResult,
  DispatchCatResult,
  DispatchCatTarget,
  FeedStudyCatsResult,
  PromoteCatCardResult,
  PullCatPackResult,
  RenameCatResult,
  SaveNookRoomResult,
  ServeCafeRegularResult,
  UpgradeCafeEquipResult,
};

export async function claimDailySupplyAction(): Promise<DailyCheckinResult> {
  return runClaimDailySupply();
}

export async function convertStampToFishAction(requestId: string): Promise<ConvertStampResult> {
  return runConvertStampToFish(requestId);
}

export async function buyNookShopEntryAction(
  requestId: string,
  targetType: "wall" | "floor" | "item",
  targetId: string,
): Promise<BuyNookEntryResult> {
  return runBuyNookShopEntry(requestId, targetType, targetId);
}

export async function saveNookRoomStateAction(rawState: unknown): Promise<SaveNookRoomResult> {
  return runSaveNookRoomState(rawState);
}

export async function pullCatBoosterPackAction(
  requestId: string,
  payMode: "pack" | "stamps",
): Promise<PullCatPackResult> {
  return runPullCatBoosterPack(requestId, payMode);
}

export async function dispatchCompanionCatAction(
  catId: string | null,
  target: DispatchCatTarget,
): Promise<DispatchCatResult> {
  return runDispatchCompanionCat(catId, target);
}

export async function feedStudyCatsAction(requestId: string): Promise<FeedStudyCatsResult> {
  return runFeedStudyCats(requestId);
}

export async function promoteCatCardAction(
  requestId: string,
  catId: string,
): Promise<PromoteCatCardResult> {
  return runPromoteCatCard(requestId, catId);
}

export async function renameCompanionCatAction(
  catId: string,
  rawName: string,
): Promise<RenameCatResult> {
  return runRenameCompanionCat(catId, rawName);
}

export async function claimCafeTipJarAction(requestId: string): Promise<ClaimCafeJarResult> {
  return runClaimCafeTipJar(requestId);
}

export async function serveCafeRegularAction(
  requestId: string,
  recipeId: string,
): Promise<ServeCafeRegularResult> {
  return runServeCafeRegular(requestId, recipeId);
}

export async function advanceCafeRegularAction(): Promise<AdvanceRegularResult> {
  return runAdvanceCafeRegular();
}

export async function upgradeCafeEquipAction(
  requestId: string,
  equipId: CafeEquipId,
): Promise<UpgradeCafeEquipResult> {
  return runUpgradeCafeEquip(requestId, equipId);
}

export async function openCompanionLetterAction(letterId: string): Promise<{ ok: boolean }> {
  return runOpenCompanionLetter(letterId);
}

export async function claimCompanionLetterGiftAction(
  requestId: string,
  letterId: string,
): Promise<ClaimLetterGiftResult> {
  return runClaimCompanionLetterGift(requestId, letterId);
}
