"use client";

import type React from "react";
import { useCallback, useMemo, useRef, useState } from "react";

import {
  dispatchCompanionCatAction,
  pullCatBoosterPackAction,
} from "@/lib/actions/companion";
import { clearClientPrefetchCache } from "@/lib/client-prefetch";
import type { CompanionSummary } from "@/lib/companion-data";
import {
  type CafeState,
  type CompanionLetter,
  type NookInventory,
  type NookRoomState,
  type OwnedCompanionCat,
  PREVIEW_RESIDENT_CAT,
  STAMP_PACK_COST,
  STUDY_DAILY_FEED_LIMIT,
  type StudyFeedState,
  canPromoteCat,
  computeCafeTipJar,
  getStudyFeedAvailability,
  toRoamingCatSpec,
} from "@/lib/nook-catalog";
import {
  simulateSandboxDispatchCat,
  simulateSandboxPullPack,
} from "./dev-sandbox";
import type { HachimiScene } from "./nook-workbench";
import { useHachimiCafeAndLetters } from "./use-hachimi-cafe-letters";
import { useHachimiCatGrowth } from "./use-hachimi-cat-growth";
import { formatCooldownShort, useHachimiClock } from "./use-hachimi-clock";
import { useHachimiSandbox } from "./use-hachimi-sandbox";
import { newRequestId } from "./use-nook-drag";

export type TearModalState = {
  key: number;
  catId: string;
  fallbackCat: OwnedCompanionCat;
  isDuplicate: boolean;
  fishBonus: number;
};

export function useHachimiCompanion({
  initial,
  sandboxMode,
  setSandboxMode,
  fish,
  setFish,
  inventory,
  setInventory,
  roomStateRef,
  setRoomState,
  setScene,
  showToast,
}: {
  initial: CompanionSummary;
  sandboxMode: boolean;
  setSandboxMode: React.Dispatch<React.SetStateAction<boolean>>;
  fish: number;
  setFish: React.Dispatch<React.SetStateAction<number>>;
  inventory: NookInventory;
  setInventory: React.Dispatch<React.SetStateAction<NookInventory>>;
  roomStateRef: React.MutableRefObject<NookRoomState>;
  setRoomState: React.Dispatch<React.SetStateAction<NookRoomState>>;
  setScene: React.Dispatch<React.SetStateAction<HachimiScene>>;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
}) {
  const [stamps, setStamps] = useState(initial.stamps);
  const [unopenedPacks, setUnopenedPacks] = useState(initial.unopenedPacks);
  const [cats, setCats] = useState<OwnedCompanionCat[]>(initial.cats);
  const [studyCatIds, setStudyCatIds] = useState<string[]>(initial.studyCatIds);
  const [studyFeedState, setStudyFeedState] = useState<StudyFeedState>(initial.studyFeedState);
  const [cafeState, setCafeState] = useState<CafeState>(initial.cafeState);
  const [letters, setLetters] = useState<CompanionLetter[]>(initial.letters);

  const [pullingPack, setPullingPack] = useState(false);
  const [dispatchingCatId, setDispatchingCatId] = useState<string | null>(null);
  const [cafeBusy, setCafeBusy] = useState(false);
  const [tearModal, setTearModal] = useState<TearModalState | null>(null);

  const pullReqIdRef = useRef<{ payMode: "pack" | "stamps"; id: string } | null>(null);
  const modalSeqRef = useRef(0);

  const { nowMs, setNowMs } = useHachimiClock({
    initialNowMs: initial.serverNowMs,
    today: initial.today,
    studyFeedState,
    cafeState,
    cats,
  });

  const clearTearModal = useCallback(() => {
    setTearModal(null);
  }, []);

  const studyOwnedCats = useMemo(
    () =>
      studyCatIds
        .map((id) => cats.find((c) => c.id === id))
        .filter((c): c is OwnedCompanionCat => Boolean(c)),
    [cats, studyCatIds],
  );

  const displayStudyCats = useMemo(() => {
    if (cats.length === 0) return [PREVIEW_RESIDENT_CAT];
    return studyOwnedCats.map(toRoamingCatSpec);
  }, [cats.length, studyOwnedCats]);

  const feedAvailability = useMemo(
    () => getStudyFeedAvailability(studyFeedState, initial.today, nowMs),
    [initial.today, nowMs, studyFeedState],
  );

  const cafeJar = useMemo(
    () => computeCafeTipJar(cafeState, cats, nowMs),
    [cafeState, cats, nowMs],
  );

  const unreadLettersCount = useMemo(
    () => letters.filter((l) => l.unread || (!l.giftClaimed && l.giftFish > 0)).length,
    [letters],
  );

  const promotableCount = useMemo(
    () => cats.filter((c) => canPromoteCat(c, fish)).length,
    [cats, fish],
  );

  const growthControls = useHachimiCatGrowth({
    today: initial.today,
    sandboxMode,
    fish,
    setFish,
    cats,
    setCats,
    studyCatIds,
    studyOwnedCount: studyOwnedCats.length,
    studyFeedState,
    setStudyFeedState,
    cafeState,
    setCafeState,
    letters,
    setLetters,
    roomStateRef,
    setNowMs,
    showToast,
  });

  const feedMetaBadge = useMemo(() => {
    if (cats.length === 0) return "试住";
    if (studyOwnedCats.length === 0) return "";
    if (growthControls.feedBusy) return "…";
    if (feedAvailability.reason === "daily_limit") {
      return `${STUDY_DAILY_FEED_LIMIT}/${STUDY_DAILY_FEED_LIMIT}`;
    }
    if (feedAvailability.reason === "cooldown") {
      return formatCooldownShort(feedAvailability.cooldownRemainingMs);
    }
    return `${feedAvailability.usedToday}/${STUDY_DAILY_FEED_LIMIT}`;
  }, [cats.length, feedAvailability, growthControls.feedBusy, studyOwnedCats.length]);

  const feedDisabled =
    growthControls.feedBusy ||
    (cats.length > 0 && (studyOwnedCats.length === 0 || !feedAvailability.canFeed));

  const handlePullPack = useCallback(
    async (payMode: "pack" | "stamps") => {
      if (pullingPack) return;
      if (payMode === "pack" && unopenedPacks < 1) {
        showToast("暂无待拆猫包，攒满 7 枚印章即可兑换", "error");
        return;
      }
      if (payMode === "stamps" && stamps < STAMP_PACK_COST) {
        showToast(`印章不足 ${STAMP_PACK_COST} 枚，还差 ${STAMP_PACK_COST - stamps} 枚`, "error");
        return;
      }

      if (sandboxMode) {
        const sim = simulateSandboxPullPack({
          payMode,
          rollPercent: Math.floor(Math.random() * 10000),
          intraRoll: Math.floor(Math.random() * 1_000_000),
          nowMs: Date.now(),
          stamps,
          fish,
          unopenedPacks,
          cats,
          studyCatIds,
        });
        setStamps(sim.stamps);
        setUnopenedPacks(sim.unopenedPacks);
        setFish(sim.fish);
        setCats(sim.cats);
        setStudyCatIds(sim.studyCatIds);
        setTearModal({
          key: ++modalSeqRef.current,
          catId: sim.cat.id,
          fallbackCat: sim.cat,
          isDuplicate: sim.isDuplicate,
          fishBonus: sim.fishBonus,
        });
        return;
      }

      const reqId =
        pullReqIdRef.current && pullReqIdRef.current.payMode === payMode
          ? pullReqIdRef.current.id
          : newRequestId();
      pullReqIdRef.current = { payMode, id: reqId };
      setPullingPack(true);

      try {
        const res = await pullCatBoosterPackAction(reqId, payMode);
        pullReqIdRef.current = null;
        if (!res.ok) {
          showToast(res.message, "error");
          return;
        }

        clearClientPrefetchCache();
        setStamps(res.stamps);
        setFish(res.fish);
        setUnopenedPacks(res.unopenedPacks);
        if (res.studyCatIds.length > 0) {
          setStudyCatIds(res.studyCatIds);
        }
        setCats((prev) => {
          const exists = prev.some((c) => c.templateCode === res.cat.templateCode);
          if (!exists) return [...prev, res.cat];
          return prev.map((c) => (c.templateCode === res.cat.templateCode ? res.cat : c));
        });
        setTearModal({
          key: ++modalSeqRef.current,
          catId: res.cat.id,
          fallbackCat: res.cat,
          isDuplicate: res.isDuplicate,
          fishBonus: res.fishBonus,
        });
      } catch {
        showToast("拆包连接超时，请重试（不会重复扣费）", "error");
      } finally {
        setPullingPack(false);
      }
    },
    [
      cats,
      fish,
      pullingPack,
      sandboxMode,
      setFish,
      showToast,
      stamps,
      studyCatIds,
      unopenedPacks,
    ],
  );

  const handleDispatchCat = useCallback(
    async (
      catId: string | null,
      target: "study" | "cafe_0" | "cafe_1" | "cafe_auto" | "rest",
      options?: { keepScene?: boolean },
    ) => {
      if (dispatchingCatId || cafeBusy) return;
      const keepScene = Boolean(options?.keepScene);

      if (sandboxMode) {
        const now = Date.now();
        const sim = simulateSandboxDispatchCat({
          catId,
          target,
          cats,
          studyCatIds,
          cafeState,
          nowMs: now,
        });
        if (!sim.ok) {
          showToast(sim.toast.msg, sim.toast.tone);
          return;
        }
        setStudyCatIds(sim.studyCatIds);
        setCafeState(sim.cafeState);
        setNowMs(now);
        if (!keepScene && sim.nextScene) {
          setScene(sim.nextScene);
        }
        showToast(sim.toast.msg, sim.toast.tone);
        return;
      }

      setDispatchingCatId(catId ?? "__slot__");
      setCafeBusy(true);
      try {
        const res = await dispatchCompanionCatAction(catId, target);
        if (!res.ok) {
          showToast(res.message, "error");
          return;
        }
        clearClientPrefetchCache();
        setStudyCatIds(res.studyCatIds);
        setCafeState(res.cafeState);
        setNowMs(res.serverNowMs);

        const targetCat = catId ? cats.find((c) => c.id === catId) : null;
        if (target === "study" && targetCat) {
          if (!keepScene) setScene("study");
          showToast(`「${targetCat.name}」已回书房伴读`, "ok");
        } else if ((target === "cafe_0" || target === "cafe_1" || target === "cafe_auto") && targetCat) {
          if (!keepScene) setScene("cafe");
          showToast(`「${targetCat.name}」站上猫咖吧台当班`, "ok");
        } else if (targetCat) {
          showToast(`已让「${targetCat.name}」先歇息一会儿`);
        } else {
          showToast("已清空该吧台位置");
        }
      } catch {
        showToast("调度小猫失败，请稍后重试", "error");
      } finally {
        setDispatchingCatId(null);
        setCafeBusy(false);
      }
    },
    [cafeBusy, cafeState, cats, dispatchingCatId, sandboxMode, setNowMs, setScene, showToast, studyCatIds],
  );

  const cafeAndLetters = useHachimiCafeAndLetters({
    today: initial.today,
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
  });

  const sandboxControls = useHachimiSandbox({
    today: initial.today,
    sandboxMode,
    setSandboxMode,
    stamps,
    setStamps,
    fish,
    setFish,
    unopenedPacks,
    setUnopenedPacks,
    cats,
    setCats,
    studyCatIds,
    setStudyCatIds,
    studyFeedState,
    setStudyFeedState,
    cafeState,
    setCafeState,
    letters,
    setLetters,
    inventory,
    setInventory,
    roomStateRef,
    setRoomState,
    setNowMs,
    clearTearModal,
    showToast,
  });

  const liveTearCat = useMemo(() => {
    if (!tearModal) return null;
    return cats.find((c) => c.id === tearModal.catId) ?? tearModal.fallbackCat;
  }, [cats, tearModal]);

  return {
    stamps,
    setStamps,
    unopenedPacks,
    setUnopenedPacks,
    cats,
    studyCatIds,
    cafeState,
    letters,
    nowMs,
    pullingPack,
    dispatchingCatId,
    cafeBusy,
    tearModal,
    setTearModal,
    liveTearCat,
    studyOwnedCats,
    displayStudyCats,
    cafeJar,
    unreadLettersCount,
    promotableCount,
    feedMetaBadge,
    feedDisabled,
    handlePullPack,
    handleDispatchCat,
    ...growthControls,
    ...sandboxControls,
    ...cafeAndLetters,
  };
}
