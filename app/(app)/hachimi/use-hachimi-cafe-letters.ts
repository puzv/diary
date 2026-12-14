"use client";

import type React from "react";
import { useCallback, useRef, useState } from "react";

import {
  advanceCafeRegularAction,
  claimCafeTipJarAction,
  claimCompanionLetterGiftAction,
  openCompanionLetterAction,
  serveCafeRegularAction,
  upgradeCafeEquipAction,
} from "@/lib/actions/companion";
import { clearClientPrefetchCache } from "@/lib/client-prefetch";
import {
  CAFE_EQUIP_META,
  CAFE_REGULARS,
  type CafeEquipId,
  type CafeState,
  type CompanionLetter,
  type OwnedCompanionCat,
} from "@/lib/nook-catalog";
import {
  simulateSandboxAdvanceCafeRegular,
  simulateSandboxClaimCafeJar,
  simulateSandboxClaimLetterGift,
  simulateSandboxServeCafe,
  simulateSandboxUpgradeCafeEquip,
} from "./dev-sandbox";
import { newRequestId } from "./use-nook-drag";

export function useHachimiCafeAndLetters({
  today,
  sandboxMode,
  fish,
  setFish,
  cats,
  cafeState,
  setCafeState,
  letters,
  setLetters,
  setNowMs,
  cafeBusy,
  setCafeBusy,
  showToast,
}: {
  today: string;
  sandboxMode: boolean;
  fish: number;
  setFish: React.Dispatch<React.SetStateAction<number>>;
  cats: readonly OwnedCompanionCat[];
  cafeState: CafeState;
  setCafeState: React.Dispatch<React.SetStateAction<CafeState>>;
  letters: readonly CompanionLetter[];
  setLetters: React.Dispatch<React.SetStateAction<CompanionLetter[]>>;
  setNowMs: React.Dispatch<React.SetStateAction<number>>;
  cafeBusy: boolean;
  setCafeBusy: React.Dispatch<React.SetStateAction<boolean>>;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
}) {
  const [upgradingEquipId, setUpgradingEquipId] = useState<CafeEquipId | null>(null);
  const [claimingLetterGift, setClaimingLetterGift] = useState(false);

  const serveReqRef = useRef<{ recipeId: string; id: string } | null>(null);
  const claimJarReqIdRef = useRef<string | null>(null);
  const upgradeReqRef = useRef<{ equipId: CafeEquipId; id: string } | null>(null);
  const claimLetterReqRef = useRef<{ letterId: string; id: string } | null>(null);

  const handleServeCafeRecipe = useCallback(
    async (recipeId: string) => {
      if (cafeBusy) return;
      if (sandboxMode) {
        const sim = simulateSandboxServeCafe({
          recipeId,
          fish,
          cats,
          cafeState,
          letters,
          today,
        });
        if (!sim.ok) {
          if (sim.toast) showToast(sim.toast.msg, sim.toast.tone);
          return;
        }
        setFish(sim.fish);
        setCafeState(sim.cafeState);
        setLetters(sim.letters);
        showToast(sim.toast.msg, sim.toast.tone);
        return;
      }
      const reqId =
        serveReqRef.current && serveReqRef.current.recipeId === recipeId
          ? serveReqRef.current.id
          : newRequestId();
      serveReqRef.current = { recipeId, id: reqId };
      setCafeBusy(true);
      try {
        const res = await serveCafeRegularAction(reqId, recipeId);
        serveReqRef.current = null;
        if (!res.ok) {
          showToast(res.message, "error");
          return;
        }
        clearClientPrefetchCache();
        setFish(res.fish);
        setCafeState(res.cafeState);
        setLetters(res.letters);
        setNowMs(res.serverNowMs);
        showToast(
          res.isPerfect
            ? `心意相通！熟客给出双倍小鱼干打赏 +${res.fishEarned}`
            : `递出特调成功，收到小鱼干打赏 +${res.fishEarned}`,
          "ok",
        );
      } catch {
        showToast("招待熟客失败，请重试（不会重复出杯）", "error");
      } finally {
        setCafeBusy(false);
      }
    },
    [
      cafeBusy,
      cafeState,
      cats,
      fish,
      letters,
      sandboxMode,
      setCafeBusy,
      setCafeState,
      setFish,
      setLetters,
      setNowMs,
      showToast,
      today,
    ],
  );

  const handleAdvanceCafeRegular = useCallback(async () => {
    if (cafeBusy) return;
    if (sandboxMode) {
      const sim = simulateSandboxAdvanceCafeRegular(cafeState);
      if (!sim.ok) {
        showToast(sim.toast.msg, sim.toast.tone);
        return;
      }
      setCafeState(sim.cafeState);
      showToast(sim.toast.msg, sim.toast.tone);
      return;
    }
    setCafeBusy(true);
    try {
      const res = await advanceCafeRegularAction();
      if (!res.ok) {
        showToast(res.message, "error");
        return;
      }
      clearClientPrefetchCache();
      setCafeState(res.cafeState);
      setNowMs(res.serverNowMs);
      const reg = CAFE_REGULARS[res.cafeState.customerIdx % CAFE_REGULARS.length];
      showToast(`${reg.name} 推门坐到了吧台前`);
    } catch {
      showToast("迎客失败，请稍后重试", "error");
    } finally {
      setCafeBusy(false);
    }
  }, [cafeBusy, cafeState, sandboxMode, setCafeBusy, setCafeState, setNowMs, showToast]);

  const handleClaimCafeJar = useCallback(async () => {
    if (cafeBusy) return;
    if (sandboxMode) {
      const now = Date.now();
      const sim = simulateSandboxClaimCafeJar({ fish, cats, cafeState, nowMs: now });
      if (!sim.ok) return;
      setFish(sim.fish);
      setCafeState(sim.cafeState);
      setNowMs(now);
      showToast(sim.toast.msg, sim.toast.tone);
      return;
    }
    const reqId = claimJarReqIdRef.current ?? newRequestId();
    claimJarReqIdRef.current = reqId;
    setCafeBusy(true);
    try {
      const res = await claimCafeTipJarAction(reqId);
      claimJarReqIdRef.current = null;
      if (!res.ok) {
        showToast(res.message, "error");
        return;
      }
      clearClientPrefetchCache();
      setFish(res.fish);
      setCafeState(res.cafeState);
      setNowMs(res.serverNowMs);
      showToast(`收下猫咖玻璃罐小费 +${res.claimedFish}`, "ok");
    } catch {
      showToast("收取小费罐失败，请重试（不会丢小费）", "error");
    } finally {
      setCafeBusy(false);
    }
  }, [cafeBusy, cafeState, cats, fish, sandboxMode, setCafeBusy, setCafeState, setFish, setNowMs, showToast]);

  const handleUpgradeCafeEquip = useCallback(
    async (equipId: CafeEquipId) => {
      if (upgradingEquipId || cafeBusy) return;
      if (sandboxMode) {
        const now = Date.now();
        const sim = simulateSandboxUpgradeCafeEquip({
          equipId,
          fish,
          cats,
          cafeState,
          nowMs: now,
        });
        if (!sim.ok) {
          if (sim.toast) showToast(sim.toast.msg, sim.toast.tone);
          return;
        }
        setFish(sim.fish);
        setCafeState(sim.cafeState);
        setNowMs(now);
        showToast(sim.toast.msg, sim.toast.tone);
        return;
      }
      const reqId =
        upgradeReqRef.current && upgradeReqRef.current.equipId === equipId
          ? upgradeReqRef.current.id
          : newRequestId();
      upgradeReqRef.current = { equipId, id: reqId };
      setUpgradingEquipId(equipId);
      setCafeBusy(true);
      try {
        const res = await upgradeCafeEquipAction(reqId, equipId);
        upgradeReqRef.current = null;
        if (!res.ok) {
          showToast(res.message, "error");
          return;
        }
        clearClientPrefetchCache();
        setFish(res.fish);
        setCafeState(res.cafeState);
        setNowMs(res.serverNowMs);
        const meta = CAFE_EQUIP_META.find((m) => m.id === equipId);
        showToast(
          `已升级「${meta?.name ?? equipId}」为 ${meta?.levelNames[res.newLevel - 1] ?? `Lv.${res.newLevel}`}`,
          "ok",
        );
      } catch {
        showToast("升级吧台器物失败，请重试（不会重复扣鱼干）", "error");
      } finally {
        setUpgradingEquipId(null);
        setCafeBusy(false);
      }
    },
    [
      cafeBusy,
      cafeState,
      cats,
      fish,
      sandboxMode,
      setCafeBusy,
      setCafeState,
      setFish,
      setNowMs,
      showToast,
      upgradingEquipId,
    ],
  );

  const handleMarkLetterRead = useCallback(
    (letterId: string) => {
      const target = letters.find((l) => l.id === letterId);
      if (target?.unread) {
        setLetters((prev) => prev.map((l) => (l.id === letterId ? { ...l, unread: false } : l)));
        if (!sandboxMode) {
          void openCompanionLetterAction(letterId).then((res) => {
            if (res.ok) clearClientPrefetchCache();
          });
        }
      }
    },
    [letters, sandboxMode, setLetters],
  );

  const handleClaimLetterGift = useCallback(
    async (letterId: string) => {
      if (claimingLetterGift) return;
      if (sandboxMode) {
        const sim = simulateSandboxClaimLetterGift({ letterId, fish, letters });
        if (!sim.ok) return;
        setFish(sim.fish);
        setLetters(sim.letters);
        showToast(sim.toast.msg, sim.toast.tone);
        return;
      }
      const reqId =
        claimLetterReqRef.current && claimLetterReqRef.current.letterId === letterId
          ? claimLetterReqRef.current.id
          : newRequestId();
      claimLetterReqRef.current = { letterId, id: reqId };
      setClaimingLetterGift(true);
      try {
        const res = await claimCompanionLetterGiftAction(reqId, letterId);
        claimLetterReqRef.current = null;
        if (!res.ok) {
          showToast(res.message, "error");
          return;
        }
        clearClientPrefetchCache();
        setFish(res.fish);
        setLetters(res.letters);
        showToast(`已撕下礼券收好小鱼干 +${res.giftFish}`, "ok");
      } catch {
        showToast("领取随信小鱼干失败，请重试（不会重复扣领）", "error");
      } finally {
        setClaimingLetterGift(false);
      }
    },
    [claimingLetterGift, fish, letters, sandboxMode, setFish, setLetters, showToast],
  );

  return {
    upgradingEquipId,
    claimingLetterGift,
    handleServeCafeRecipe,
    handleAdvanceCafeRegular,
    handleClaimCafeJar,
    handleUpgradeCafeEquip,
    handleMarkLetterRead,
    handleClaimLetterGift,
  };
}
