"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  dispatchCompanionCatAction,
  feedStudyCatsAction,
  promoteCatCardAction,
  pullCatBoosterPackAction,
  renameCompanionCatAction,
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
  type HachimiSandboxSnapshot,
  IS_DEV_SANDBOX_AVAILABLE,
  buildDevSandboxSnapshot,
  simulateSandboxDispatchCat,
  simulateSandboxFeedStudy,
  simulateSandboxPromoteCat,
  simulateSandboxPullPack,
  simulateSandboxRenameCat,
} from "./dev-sandbox";
import type { HachimiScene } from "./nook-workbench";
import { useHachimiCafeAndLetters } from "./use-hachimi-cafe-letters";
import { newRequestId } from "./use-nook-drag";

export type TearModalState = {
  key: number;
  catId: string;
  fallbackCat: OwnedCompanionCat;
  isDuplicate: boolean;
  fishBonus: number;
};

export function formatCooldownShort(ms: number): string {
  const mins = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h${m > 0 ? `${m}m` : ""}` : `${m}m`;
}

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
  setFocusCatCode,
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
  setFocusCatCode: React.Dispatch<React.SetStateAction<string | undefined>>;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
}) {
  const [stamps, setStamps] = useState(initial.stamps);
  const [unopenedPacks, setUnopenedPacks] = useState(initial.unopenedPacks);
  const [cats, setCats] = useState<OwnedCompanionCat[]>(initial.cats);
  const [studyCatIds, setStudyCatIds] = useState<string[]>(initial.studyCatIds);
  const [studyFeedState, setStudyFeedState] = useState<StudyFeedState>(initial.studyFeedState);
  const [cafeState, setCafeState] = useState<CafeState>(initial.cafeState);
  const [letters, setLetters] = useState<CompanionLetter[]>(initial.letters);
  const [nowMs, setNowMs] = useState<number>(initial.serverNowMs);

  const realSnapshotRef = useRef<(HachimiSandboxSnapshot & { roomState: NookRoomState }) | null>(null);

  const [pullingPack, setPullingPack] = useState(false);
  const [dispatchingCatId, setDispatchingCatId] = useState<string | null>(null);
  const [feedBusy, setFeedBusy] = useState(false);
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [renameBusy, setRenameBusy] = useState(false);
  const [cafeBusy, setCafeBusy] = useState(false);
  const [tearModal, setTearModal] = useState<TearModalState | null>(null);

  const pullReqIdRef = useRef<{ payMode: "pack" | "stamps"; id: string } | null>(null);
  const modalSeqRef = useRef(0);

  // Latest-state ref so the 30s background clock skips re-rendering whenever
  // visible tip-jar / cooldown numbers haven't changed.
  const clockWatchRef = useRef({
    today: initial.today,
    studyFeedState,
    cafeState,
    cats,
  });

  useEffect(() => {
    clockWatchRef.current = {
      today: initial.today,
      studyFeedState,
      cafeState,
      cats,
    };
  }, [cafeState, cats, initial.today, studyFeedState]);

  useEffect(() => {
    const tickIfVisibleMetricChanged = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const nextNow = Date.now();
      setNowMs((prevNow) => {
        const w = clockWatchRef.current;
        const prevJar = computeCafeTipJar(w.cafeState, w.cats, prevNow);
        const nextJar = computeCafeTipJar(w.cafeState, w.cats, nextNow);
        if (
          prevJar.totalFish !== nextJar.totalFish ||
          prevJar.fillPct !== nextJar.fillPct
        ) {
          return nextNow;
        }
        const prevFeed = getStudyFeedAvailability(w.studyFeedState, w.today, prevNow);
        const nextFeed = getStudyFeedAvailability(w.studyFeedState, w.today, nextNow);
        if (prevFeed.canFeed !== nextFeed.canFeed || prevFeed.reason !== nextFeed.reason) {
          return nextNow;
        }
        if (
          prevFeed.reason === "cooldown" &&
          formatCooldownShort(prevFeed.cooldownRemainingMs) !==
            formatCooldownShort(nextFeed.cooldownRemainingMs)
        ) {
          return nextNow;
        }
        return prevNow;
      });
    };

    const timer = window.setInterval(tickIfVisibleMetricChanged, 30_000);
    document.addEventListener("visibilitychange", tickIfVisibleMetricChanged);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tickIfVisibleMetricChanged);
    };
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

  const feedMetaBadge = useMemo(() => {
    if (cats.length === 0) return "试住";
    if (studyOwnedCats.length === 0) return "";
    if (feedBusy) return "…";
    if (feedAvailability.reason === "daily_limit") {
      return `${STUDY_DAILY_FEED_LIMIT}/${STUDY_DAILY_FEED_LIMIT}`;
    }
    if (feedAvailability.reason === "cooldown") {
      return formatCooldownShort(feedAvailability.cooldownRemainingMs);
    }
    return `${feedAvailability.usedToday}/${STUDY_DAILY_FEED_LIMIT}`;
  }, [cats.length, feedAvailability, feedBusy, studyOwnedCats.length]);

  const feedDisabled =
    feedBusy || (cats.length > 0 && (studyOwnedCats.length === 0 || !feedAvailability.canFeed));

  const runFeedStudy = useCallback(
    async (animateFeedStudy: (bondGain: number) => void) => {
      if (cats.length === 0) {
        animateFeedStudy(0);
        showToast("试住小猫尝了口鱼饼，打开图鉴书拆开首包即可正式结缘");
        return;
      }
      if (feedBusy) return;
      if (studyOwnedCats.length === 0) {
        showToast("书房暂时空着，先从图鉴书请小猫回书房再投喂吧", "error");
        return;
      }
      const liveAvailability = getStudyFeedAvailability(studyFeedState, initial.today, Date.now());
      if (!liveAvailability.canFeed) {
        showToast(
          liveAvailability.reason === "daily_limit"
            ? "今日 3 次投喂已满，明天再来吧"
            : "小猫还在消化上一顿鱼饼，每 4 小时可投喂 1 次",
          "error",
        );
        return;
      }

      if (sandboxMode) {
        const fedNow = Date.now();
        const sim = simulateSandboxFeedStudy({
          fish,
          cats,
          studyCatIds,
          placed: roomStateRef.current.placed,
          usedToday: liveAvailability.usedToday,
          today: initial.today,
          nowMs: fedNow,
        });
        if (!sim.ok) {
          showToast(sim.toast.msg, sim.toast.tone);
          return;
        }
        setFish(sim.fish);
        setStudyFeedState(sim.studyFeedState);
        setCats(sim.cats);
        setNowMs(fedNow);
        animateFeedStudy(sim.bondGain);
        showToast(sim.toast.msg, sim.toast.tone);
        return;
      }

      setFeedBusy(true);
      try {
        const res = await feedStudyCatsAction(newRequestId());
        if (!res.ok) {
          showToast(res.message, "error");
          return;
        }
        clearClientPrefetchCache();
        setFish(res.fish);
        setStudyFeedState(res.studyFeedState);
        setCats(res.cats);
        setNowMs(res.serverNowMs);
        animateFeedStudy(res.bondGain);
        showToast(
          res.usedBowlBonus
            ? `瓷碗添鱼饼成功，书房 ${res.fedCount} 只小猫各 +${res.bondGain} 好感（含瓷碗 +3）`
            : `投喂成功，书房 ${res.fedCount} 只小猫各 +${res.bondGain} 好感`,
          "ok",
        );
      } catch {
        showToast("投喂请求超时，请稍后重试", "error");
      } finally {
        setFeedBusy(false);
      }
    },
    [
      cats,
      feedBusy,
      fish,
      initial.today,
      roomStateRef,
      sandboxMode,
      setFish,
      showToast,
      studyCatIds,
      studyFeedState,
      studyOwnedCats.length,
    ],
  );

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
          rollPercent: Math.floor(Math.random() * 100),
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
        setFocusCatCode(sim.cat.templateCode);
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
        setFocusCatCode(res.cat.templateCode);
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
      setFocusCatCode,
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
    [cafeBusy, cafeState, cats, dispatchingCatId, sandboxMode, setScene, showToast, studyCatIds],
  );

  const handlePromoteCat = useCallback(
    async (catId: string): Promise<OwnedCompanionCat | null> => {
      if (promoteBusy) return null;
      if (sandboxMode) {
        const sim = simulateSandboxPromoteCat({
          catId,
          fish,
          cats,
          letters,
          today: initial.today,
        });
        if (!sim.ok) {
          showToast(sim.toast.msg, sim.toast.tone);
          return null;
        }
        setFish(sim.fish);
        setCats(sim.cats);
        setLetters(sim.letters);
        showToast(sim.toast.msg, sim.toast.tone);
        return sim.promoted;
      }
      setPromoteBusy(true);
      try {
        const res = await promoteCatCardAction(newRequestId(), catId);
        if (!res.ok) {
          showToast(res.message, "error");
          return null;
        }
        clearClientPrefetchCache();
        setFish(res.fish);
        setCats((prev) => prev.map((c) => (c.id === res.cat.id ? res.cat : c)));
        setLetters(res.letters);
        showToast(`恭喜！「${res.cat.name}」已装裱晋升为 ${res.nextLabel}`, "ok");
        return res.cat;
      } catch {
        showToast("装裱晋升超时，请重试", "error");
        return null;
      } finally {
        setPromoteBusy(false);
      }
    },
    [cats, fish, initial.today, letters, promoteBusy, sandboxMode, setFish, showToast],
  );

  const handleRenameCat = useCallback(
    async (catId: string, nextName: string): Promise<boolean> => {
      if (renameBusy) return false;
      if (sandboxMode) {
        const sim = simulateSandboxRenameCat({ catId, rawName: nextName, cats });
        if (!sim.ok) {
          showToast(sim.toast.msg, sim.toast.tone);
          return false;
        }
        setCats(sim.cats);
        showToast(sim.toast.msg, sim.toast.tone);
        return true;
      }
      setRenameBusy(true);
      try {
        const res = await renameCompanionCatAction(catId, nextName);
        if (!res.ok) {
          showToast(res.message, "error");
          return false;
        }
        clearClientPrefetchCache();
        setCats((prev) => prev.map((c) => (c.id === res.catId ? { ...c, name: res.name } : c)));
        showToast(`已为小猫题名为「${res.name}」`, "ok");
        return true;
      } catch {
        showToast("题名保存失败，请稍后重试", "error");
        return false;
      } finally {
        setRenameBusy(false);
      }
    },
    [cats, renameBusy, sandboxMode, showToast],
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

  const handleEnterSandbox = useCallback(() => {
    if (!IS_DEV_SANDBOX_AVAILABLE || sandboxMode) return;
    realSnapshotRef.current = {
      stamps,
      fish,
      unopenedPacks,
      cats,
      studyCatIds,
      studyFeedState,
      cafeState,
      letters,
      inventory,
      roomState: roomStateRef.current,
    };
    const now = Date.now();
    const snap = buildDevSandboxSnapshot(initial.today, now);
    setSandboxMode(true);
    setStamps(snap.stamps);
    setFish(snap.fish);
    setUnopenedPacks(snap.unopenedPacks);
    setCats(snap.cats);
    setStudyCatIds(snap.studyCatIds);
    setStudyFeedState(snap.studyFeedState);
    setCafeState(snap.cafeState);
    setLetters(snap.letters);
    setInventory(snap.inventory);
    setNowMs(now);
    setTearModal(null);
    showToast("已开启本地内存沙盒（不写数据库，棉棉可直接连续晋升至 UR 火漆章）", "ok");
  }, [
    cafeState,
    cats,
    fish,
    initial.today,
    inventory,
    letters,
    roomStateRef,
    sandboxMode,
    setFish,
    setInventory,
    setSandboxMode,
    showToast,
    stamps,
    studyCatIds,
    studyFeedState,
    unopenedPacks,
  ]);

  const handleExitSandbox = useCallback(() => {
    const real = realSnapshotRef.current;
    setSandboxMode(false);
    setTearModal(null);
    if (real) {
      setStamps(real.stamps);
      setFish(real.fish);
      setUnopenedPacks(real.unopenedPacks);
      setCats(real.cats);
      setStudyCatIds(real.studyCatIds);
      setStudyFeedState(real.studyFeedState);
      setCafeState(real.cafeState);
      setLetters(real.letters);
      setInventory(real.inventory);
      roomStateRef.current = real.roomState;
      setRoomState(real.roomState);
      realSnapshotRef.current = null;
    }
    showToast("已退出内存沙盒，恢复真实账号存档");
  }, [roomStateRef, setFish, setInventory, setRoomState, setSandboxMode, showToast]);

  const handleBoostSandbox = useCallback(() => {
    setFish((prev) => prev + 1000);
    setUnopenedPacks((prev) => prev + 2);
    setStamps((prev) => prev + 7);
    setCats((prev) => prev.map((c) => ({ ...c, affection: c.affection + 300 })));
    showToast("沙盒：全员 +300 好感 · +1000 鱼干 · +2 猫包", "ok");
  }, [setFish, showToast]);

  const handleResetSandboxCooldowns = useCallback(() => {
    setStudyFeedState({ date: initial.today, count: 0, lastFedAtMs: 0 });
    setCafeState((prev) => ({
      ...prev,
      orderCount: 0,
      customerServed: false,
      customerReply: "",
      bankedFish: prev.bankedFish + 60,
    }));
    showToast("沙盒：已重置 4h 投喂冷却与猫咖熟客上限，小费罐 +60", "ok");
  }, [initial.today, showToast]);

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
    feedBusy,
    promoteBusy,
    renameBusy,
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
    runFeedStudy,
    handlePullPack,
    handleDispatchCat,
    handlePromoteCat,
    handleRenameCat,
    handleEnterSandbox,
    handleExitSandbox,
    handleBoostSandbox,
    handleResetSandboxCooldowns,
    ...cafeAndLetters,
  };
}
