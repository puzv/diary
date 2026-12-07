"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { GachaRevealModal } from "@/components/companion/holo-cat-card";
import { NookThumbSvg } from "@/components/companion/nook-decor-art";
import { useThemeMode } from "@/components/edition/edition";
import {
  advanceCafeRegularAction,
  buyNookShopEntryAction,
  claimCafeTipJarAction,
  claimCompanionLetterGiftAction,
  dispatchCompanionCatAction,
  feedStudyCatsAction,
  openCompanionLetterAction,
  promoteCatCardAction,
  pullCatBoosterPackAction,
  renameCompanionCatAction,
  saveNookRoomStateAction,
  serveCafeRegularAction,
  upgradeCafeEquipAction,
} from "@/lib/actions/companion";
import { clearClientPrefetchCache } from "@/lib/client-prefetch";
import type { CompanionSummary } from "@/lib/companion-data";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  ALL_CAFE_RECIPES,
  CAFE_DAILY_ORDER_LIMIT,
  CAFE_EQUIP_META,
  CAFE_REGULARS,
  type CafeEquipId,
  type CafeState,
  type CompanionLetter,
  DEFAULT_NOTE_TEXT,
  DUPLICATE_CAT_FISH_BONUS,
  type FlooringId,
  MAX_COMPANION_LETTERS,
  MAX_NOTE_LENGTH,
  MAX_STUDY_CATS,
  NookCatalog,
  type NookInventory,
  type NookItemKind,
  type NookPlacedItem,
  type NookRoomState,
  type OwnedCompanionCat,
  PREVIEW_RESIDENT_CAT,
  STAMP_PACK_COST,
  STUDY_DAILY_FEED_LIMIT,
  STUDY_FEED_BASE_BOND,
  STUDY_FEED_BOWL_BONUS,
  STUDY_FEED_FISH_COST,
  type StudyFeedState,
  type WallpaperId,
  bankCafeTipJar,
  buildCafeMilestoneLetter,
  buildPromotionLetter,
  buildReadCornerPreset,
  buildStudyCornerPreset,
  canPromoteCat,
  computeCafeTipJar,
  computeRegularOrderReward,
  findAutoSpot,
  getNextPromotionSpec,
  getStudyFeedAvailability,
  rollCatCardTemplate,
  sanitizeCatNickname,
  toRoamingCatSpec,
} from "@/lib/nook-catalog";
import { CafeBarStage } from "./cafe-bar-stage";
import {
  type HachimiSandboxSnapshot,
  IS_DEV_SANDBOX_AVAILABLE,
  buildDevSandboxSnapshot,
} from "./dev-sandbox";
import styles from "./hachimi.module.css";
import { NookCompendiumBook } from "./nook-compendium-book";
import { NookDeskCurios } from "./nook-desk-curios";
import { NookHudBar } from "./nook-hud-bar";
import { NookLettersDesk } from "./nook-letters-desk";
import { NookIcon, cleanCopy } from "./nook-moments";
import { NookStage } from "./nook-stage";
import { NookTrayDrawer } from "./nook-tray-drawer";
import { type HachimiScene, NookCafeBackbarRail } from "./nook-workbench";
import { useStudyCats } from "./use-companion-cat";
import { useNookCamera } from "./use-nook-camera";
import { newPlacedId, newRequestId, useNookDrag } from "./use-nook-drag";

type TearModalState = {
  key: number;
  catId: string;
  fallbackCat: OwnedCompanionCat;
  isDuplicate: boolean;
  fishBonus: number;
};

type ActiveModule = "none" | "book" | "atelier" | "letters";

function formatCooldownShort(ms: number): string {
  const mins = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h${m > 0 ? `${m}m` : ""}` : `${m}m`;
}

export function HachimiShell({
  userId,
  initial,
}: {
  userId: string;
  initial: CompanionSummary;
}) {
  const { theme } = useThemeMode();
  const isDark = theme === "dark";

  // Currency & companion collection state
  const [stamps, setStamps] = useState(initial.stamps);
  const [fish, setFish] = useState(initial.fish);
  const [unopenedPacks, setUnopenedPacks] = useState(initial.unopenedPacks);
  const [cats, setCats] = useState<OwnedCompanionCat[]>(initial.cats);
  const [studyCatIds, setStudyCatIds] = useState<string[]>(initial.studyCatIds);
  const [studyFeedState, setStudyFeedState] = useState<StudyFeedState>(initial.studyFeedState);
  const [cafeState, setCafeState] = useState<CafeState>(initial.cafeState);
  const [letters, setLetters] = useState<CompanionLetter[]>(initial.letters);
  const [nowMs, setNowMs] = useState<number>(initial.serverNowMs);

  // Strictly dev-only in-memory sandbox state (never touches PostgreSQL)
  const [sandboxMode, setSandboxMode] = useState(false);
  const realSnapshotRef = useRef<(HachimiSandboxSnapshot & { roomState: NookRoomState }) | null>(null);

  // Dual scene & 3 bespoke modules navigation
  const [scene, setScene] = useState<HachimiScene>("study");
  const [activeModule, setActiveModule] = useState<ActiveModule>("none");
  const [focusCatCode, setFocusCatCode] = useState<string | undefined>(undefined);

  // Action busy flags
  const [pullingPack, setPullingPack] = useState(false);
  const [dispatchingCatId, setDispatchingCatId] = useState<string | null>(null);
  const [feedBusy, setFeedBusy] = useState(false);
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [renameBusy, setRenameBusy] = useState(false);
  const [cafeBusy, setCafeBusy] = useState(false);
  const [upgradingEquipId, setUpgradingEquipId] = useState<CafeEquipId | null>(null);
  const [claimingLetterGift, setClaimingLetterGift] = useState(false);
  const [tearModal, setTearModal] = useState<TearModalState | null>(null);

  const pullReqIdRef = useRef<{ payMode: "pack" | "stamps"; id: string } | null>(null);
  const modalSeqRef = useRef(0);

  // Room & furniture state
  const [inventory, setInventory] = useState<NookInventory>(initial.inventory);
  const [roomState, setRoomState] = useState<NookRoomState>(initial.roomState);
  const roomStateRef = useRef<NookRoomState>(initial.roomState);
  const saveSeqRef = useRef(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [buyingKey, setBuyingKey] = useState<string | null>(null);
  const buyReqMapRef = useRef<Record<string, string>>({});

  const arranging = scene === "study" && activeModule === "atelier";

  // Stage toast state
  const [toast, setToast] = useState<{ msg: string; tone: "neutral" | "ok" | "error" } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const showToast = useCallback((msg: string, tone: "neutral" | "ok" | "error" = "neutral") => {
    setToast({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const noopBump = useCallback(() => {}, []);

  useEffect(() => {
    roomStateRef.current = roomState;
  }, [roomState]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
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

  const persistRoomState = useCallback(
    async (nextState: NookRoomState) => {
      if (sandboxMode) {
        setSaveStatus("saved");
        return;
      }
      const seq = ++saveSeqRef.current;
      setSaveStatus("saving");
      try {
        const res = await saveNookRoomStateAction(nextState);
        if (seq !== saveSeqRef.current) return;
        if (!res.ok) {
          setSaveStatus("error");
          showToast(res.message, "error");
          return;
        }
        clearClientPrefetchCache();
        setSaveStatus("saved");
      } catch {
        if (seq === saveSeqRef.current) {
          setSaveStatus("error");
          showToast("保存失败，请检查网络后重试", "error");
        }
      }
    },
    [sandboxMode, showToast],
  );

  const commitRoomState = useCallback(
    (nextState: NookRoomState, persist = true) => {
      roomStateRef.current = nextState;
      setRoomState(nextState);
      if (persist) {
        void persistRoomState(nextState);
      }
    },
    [persistRoomState],
  );

  const selectPlacedItem = useCallback((item: NookPlacedItem) => {
    setScene("study");
    setActiveModule("atelier");
    setSelectedId(item.id);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedId(null);
  }, []);

  const toggleLampLit = useCallback(
    (id: string) => {
      let nextLit = true;
      const nextPlaced = roomStateRef.current.placed.map((item) => {
        if (item.id !== id) return item;
        nextLit = item.lit === false;
        return { ...item, lit: nextLit };
      });
      commitRoomState({ ...roomStateRef.current, placed: nextPlaced });
      showToast(nextLit ? "已点亮暖灯（黑夜模式下投射光晕）" : "已关灯");
    },
    [commitRoomState, showToast],
  );

  const {
    registerCatGroupRef,
    visual: catsVisual,
    fxItems,
    petCat,
    triggerTeaser,
    animateFeedStudy,
  } = useStudyCats({
    cats: displayStudyCats,
    placed: roomState.placed,
    showToast,
  });

  const handleFeedStudy = useCallback(async () => {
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
    if (!feedAvailability.canFeed) {
      showToast(
        feedAvailability.reason === "daily_limit"
          ? "今日 3 次投喂已满，明天再来吧"
          : "小猫还在消化上一顿鱼饼，每 4 小时可投喂 1 次",
        "error",
      );
      return;
    }

    if (sandboxMode) {
      if (fish < STUDY_FEED_FISH_COST) {
        showToast(`小鱼干不足 ${STUDY_FEED_FISH_COST}`, "error");
        return;
      }
      const hasBowl = roomStateRef.current.placed.some(
        (p) => p.kind === "ceramic_bowl" && p.layer === "floor",
      );
      const bondGain = STUDY_FEED_BASE_BOND + (hasBowl ? STUDY_FEED_BOWL_BONUS : 0);
      const fedNow = Date.now();
      const studySet = new Set(studyCatIds);
      setFish((prev) => prev - STUDY_FEED_FISH_COST);
      setStudyFeedState({
        date: initial.today,
        count: feedAvailability.usedToday + 1,
        lastFedAtMs: fedNow,
      });
      setCats((prev) =>
        prev.map((c) => (studySet.has(c.id) ? { ...c, affection: c.affection + bondGain } : c)),
      );
      setNowMs(fedNow);
      animateFeedStudy(bondGain);
      showToast(`沙盒：投喂成功，书房 ${studyOwnedCats.length} 只小猫各 +${bondGain} 好感`, "ok");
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
  }, [
    animateFeedStudy,
    cats.length,
    feedAvailability,
    feedBusy,
    fish,
    initial.today,
    sandboxMode,
    showToast,
    studyCatIds,
    studyOwnedCats.length,
  ]);

  const {
    stageRef,
    zoomMode,
    selectZoomMode,
    worldStyle,
    animating: cameraAnimating,
    canPan,
    panThumbRatio,
    onStagePointerDown,
    panBy,
  } = useNookCamera({
    disabled:
      Boolean(tearModal) ||
      activeModule === "book" ||
      activeModule === "letters" ||
      scene !== "study",
    onBackgroundTap: clearSelection,
  });

  const { svgRef, dragUi, startMoveDrag, startTrayDrag } = useNookDrag({
    arranging,
    ownedItems: inventory.ownedItems,
    roomStateRef,
    stageRef,
    setRoomState,
    commitRoomState,
    onSelectPlacedItem: selectPlacedItem,
    onToggleLampLit: toggleLampLit,
    onTapBowl: () => {
      void handleFeedStudy();
    },
    onEdgePan: panBy,
    showToast,
  });

  function handleSwitchScene(nextScene: HachimiScene) {
    setScene(nextScene);
    setSelectedId(null);
    if (activeModule === "atelier") {
      setActiveModule("none");
    }
  }

  function handleToggleModule(mod: Exclude<ActiveModule, "none">) {
    setActiveModule((prev) => {
      const next = prev === mod ? "none" : mod;
      if (next !== "atelier") {
        setSelectedId(null);
      }
      return next;
    });
  }

  function handleStartTrayDrag(e: React.PointerEvent<HTMLDivElement>, kind: NookItemKind) {
    if (!arranging) {
      setScene("study");
      setActiveModule("atelier");
    }
    startTrayDrag(e, kind);
  }

  async function handlePullPack(payMode: "pack" | "stamps") {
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
      const drawn = rollCatCardTemplate(payMode, Math.floor(Math.random() * 100));
      const existing = cats.find((c) => c.templateCode === drawn.templateCode);
      const isDuplicate = Boolean(existing);
      const fishBonus = isDuplicate ? DUPLICATE_CAT_FISH_BONUS : 0;
      const nextCat: OwnedCompanionCat = existing
        ? { ...existing, copies: existing.copies + 1, affection: existing.affection + 15 }
        : {
            id: `sandbox-cat-${drawn.templateCode}-${Date.now()}`,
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
            createdAt: new Date().toISOString(),
          };
      if (payMode === "pack") {
        setUnopenedPacks((prev) => Math.max(0, prev - 1));
      } else {
        setStamps((prev) => Math.max(0, prev - STAMP_PACK_COST));
      }
      if (fishBonus > 0) setFish((prev) => prev + fishBonus);
      setCats((prev) =>
        isDuplicate
          ? prev.map((c) => (c.templateCode === nextCat.templateCode ? nextCat : c))
          : [...prev, nextCat],
      );
      if (!isDuplicate && studyCatIds.length < MAX_STUDY_CATS) {
        setStudyCatIds((prev) => [...prev, nextCat.id]);
      }
      setFocusCatCode(nextCat.templateCode);
      setTearModal({
        key: ++modalSeqRef.current,
        catId: nextCat.id,
        fallbackCat: nextCat,
        isDuplicate,
        fishBonus,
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
  }

  async function handleDispatchCat(
    catId: string | null,
    target: "study" | "cafe_0" | "cafe_1" | "cafe_auto" | "rest",
    options?: { keepScene?: boolean },
  ) {
    if (dispatchingCatId || cafeBusy) return;
    const keepScene = Boolean(options?.keepScene);

    if (sandboxMode) {
      const now = Date.now();
      const banked = bankCafeTipJar(cafeState, cats, now);
      const nextStudy = studyCatIds.filter((id) => id !== catId);
      const nextSlots: [string | null, string | null] = [
        banked.barSlots[0] === catId ? null : banked.barSlots[0],
        banked.barSlots[1] === catId ? null : banked.barSlots[1],
      ];

      if (target === "study" && catId) {
        if (!studyCatIds.includes(catId) && nextStudy.length >= MAX_STUDY_CATS) {
          showToast(`书房最多同住 ${MAX_STUDY_CATS} 只小猫，请先让一只去休息或上吧台`, "error");
          return;
        }
        nextStudy.push(catId);
      } else if (target === "cafe_0") {
        nextSlots[0] = catId;
      } else if (target === "cafe_1") {
        nextSlots[1] = catId;
      } else if (target === "cafe_auto" && catId) {
        if (nextSlots[0] === null) nextSlots[0] = catId;
        else nextSlots[1] = catId;
      }

      setStudyCatIds(nextStudy);
      setCafeState({ ...banked, barSlots: nextSlots, jarUpdatedAtMs: now });
      setNowMs(now);
      const targetCat = catId ? cats.find((c) => c.id === catId) : null;
      if (target === "study" && targetCat) {
        if (!keepScene) setScene("study");
        showToast(`沙盒：「${targetCat.name}」已回书房伴读`, "ok");
      } else if ((target === "cafe_0" || target === "cafe_1" || target === "cafe_auto") && targetCat) {
        if (!keepScene) setScene("cafe");
        showToast(`沙盒：「${targetCat.name}」站上猫咖吧台当班`, "ok");
      } else if (targetCat) {
        showToast(`沙盒：已让「${targetCat.name}」歇息`);
      } else {
        showToast("沙盒：已清空该吧台位置");
      }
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
  }

  async function handlePromoteCat(catId: string): Promise<OwnedCompanionCat | null> {
    if (promoteBusy) return null;
    if (sandboxMode) {
      const target = cats.find((c) => c.id === catId);
      const spec = target ? getNextPromotionSpec(target) : null;
      if (!target || !spec) {
        showToast("这只小猫已臻 UR 传世火漆满阶", "error");
        return null;
      }
      if (target.affection < spec.current.nextBond) {
        showToast(`还差 ${spec.current.nextBond - target.affection} 好感`, "error");
        return null;
      }
      if (fish < spec.current.nextFish) {
        showToast(`小鱼干不足，需要 ${spec.current.nextFish}`, "error");
        return null;
      }
      const promoted: OwnedCompanionCat = {
        ...target,
        rarity: spec.next.rarity,
        craft: spec.next.craft,
        hasWaxSeal: spec.next.hasWaxSeal,
        affection: target.affection - spec.current.nextBond,
      };
      setFish((prev) => prev - spec.current.nextFish);
      setCats((prev) => prev.map((c) => (c.id === promoted.id ? promoted : c)));
      const newLetter = buildPromotionLetter(promoted, spec.next.label, spec.next.hasWaxSeal, initial.today);
      setLetters((prev) =>
        prev.some((l) => l.id === newLetter.id)
          ? prev
          : [newLetter, ...prev].slice(0, MAX_COMPANION_LETTERS),
      );
      showToast(`沙盒：恭喜！「${promoted.name}」已装裱晋升为 ${spec.next.label}`, "ok");
      return promoted;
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
  }

  async function handleRenameCat(catId: string, nextName: string): Promise<boolean> {
    if (renameBusy) return false;
    if (sandboxMode) {
      const clean = sanitizeCatNickname(nextName);
      if (!clean) {
        showToast("请输入 1–10 个字的小猫署名", "error");
        return false;
      }
      setCats((prev) => prev.map((c) => (c.id === catId ? { ...c, name: clean } : c)));
      showToast(`沙盒：已为小猫题名为「${clean}」`, "ok");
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
  }

  async function handleServeCafeRecipe(recipeId: string) {
    if (cafeBusy) return;
    if (sandboxMode) {
      const rec = ALL_CAFE_RECIPES.find((r) => r.id === recipeId);
      const reg = CAFE_REGULARS[cafeState.customerIdx % CAFE_REGULARS.length];
      if (!rec || !reg) return;
      if (cafeState.orderCount >= CAFE_DAILY_ORDER_LIMIT) {
        showToast(`今日 ${CAFE_DAILY_ORDER_LIMIT} 位熟客已招待完`, "error");
        return;
      }
      const barCats = cafeState.barSlots
        .map((id) => (id ? cats.find((c) => c.id === id) : undefined))
        .filter((c): c is OwnedCompanionCat => Boolean(c));
      const { isPerfect, fishEarned } = computeRegularOrderReward(rec, reg, barCats, cafeState.equipLevels);
      const nextTotal = cafeState.totalOrdersServed + 1;
      setFish((prev) => prev + fishEarned);
      setCafeState((prev) => ({
        ...prev,
        customerServed: true,
        customerReply: isPerfect
          ? reg.happyReply
          : `“谢谢小猫！虽然和本来想的有点不一样，但这杯${rec.name}也很暖心~”`,
        orderCount: prev.orderCount + 1,
        totalOrdersServed: nextTotal,
      }));
      if (nextTotal === 3) {
        const letter = buildCafeMilestoneLetter(barCats[0]?.name ?? "吧台小猫", initial.today);
        setLetters((prev) => (prev.some((l) => l.id === letter.id) ? prev : [letter, ...prev]));
      }
      showToast(
        isPerfect
          ? `沙盒：心意相通！获双倍小鱼干打赏 +${fishEarned}`
          : `沙盒：递出特调，获小鱼干打赏 +${fishEarned}`,
        "ok",
      );
      return;
    }
    setCafeBusy(true);
    try {
      const res = await serveCafeRegularAction(newRequestId(), recipeId);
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
      showToast("招待熟客失败，请稍后重试", "error");
    } finally {
      setCafeBusy(false);
    }
  }

  async function handleAdvanceCafeRegular() {
    if (cafeBusy) return;
    if (sandboxMode) {
      if (cafeState.orderCount >= CAFE_DAILY_ORDER_LIMIT) {
        showToast(`今日 ${CAFE_DAILY_ORDER_LIMIT} 位熟客已招待完`, "error");
        return;
      }
      const nextIdx = (cafeState.customerIdx + 1) % CAFE_REGULARS.length;
      setCafeState((prev) => ({
        ...prev,
        customerIdx: nextIdx,
        customerServed: false,
        customerReply: "",
      }));
      showToast(`沙盒：${CAFE_REGULARS[nextIdx].name} 推门坐到了吧台前`);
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
  }

  async function handleClaimCafeJar() {
    if (cafeBusy) return;
    if (sandboxMode) {
      const now = Date.now();
      const jar = computeCafeTipJar(cafeState, cats, now);
      if (jar.totalFish <= 0) return;
      setFish((prev) => prev + jar.totalFish);
      setCafeState((prev) => ({ ...prev, bankedFish: 0, jarUpdatedAtMs: now }));
      setNowMs(now);
      showToast(`沙盒：收下玻璃罐小费 +${jar.totalFish}`, "ok");
      return;
    }
    setCafeBusy(true);
    try {
      const res = await claimCafeTipJarAction(newRequestId());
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
      showToast("收取小费罐失败，请稍后重试", "error");
    } finally {
      setCafeBusy(false);
    }
  }

  async function handleUpgradeCafeEquip(equipId: CafeEquipId) {
    if (upgradingEquipId || cafeBusy) return;
    if (sandboxMode) {
      const meta = CAFE_EQUIP_META.find((m) => m.id === equipId);
      const curLv = cafeState.equipLevels[equipId];
      if (!meta || curLv >= 3) return;
      const cost = curLv === 1 ? meta.costs[1] : meta.costs[2];
      if (fish < cost) {
        showToast(`小鱼干不足 ${cost}`, "error");
        return;
      }
      const now = Date.now();
      const banked = bankCafeTipJar(cafeState, cats, now);
      const nextLv = (curLv + 1) as 2 | 3;
      setFish((prev) => prev - cost);
      setCafeState({
        ...banked,
        equipLevels: { ...banked.equipLevels, [equipId]: nextLv },
        jarUpdatedAtMs: now,
      });
      setNowMs(now);
      showToast(`沙盒：已升级「${meta.name}」为 ${meta.levelNames[nextLv - 1]}`, "ok");
      return;
    }
    setUpgradingEquipId(equipId);
    setCafeBusy(true);
    try {
      const res = await upgradeCafeEquipAction(newRequestId(), equipId);
      if (!res.ok) {
        showToast(res.message, "error");
        return;
      }
      clearClientPrefetchCache();
      setFish(res.fish);
      setCafeState(res.cafeState);
      setNowMs(res.serverNowMs);
      const meta = CAFE_EQUIP_META.find((m) => m.id === equipId);
      showToast(`已升级「${meta?.name ?? equipId}」为 ${meta?.levelNames[res.newLevel - 1] ?? `Lv.${res.newLevel}`}`, "ok");
    } catch {
      showToast("升级吧台器物失败，请重试", "error");
    } finally {
      setUpgradingEquipId(null);
      setCafeBusy(false);
    }
  }

  const handleMarkLetterRead = useCallback(
    (letterId: string) => {
      const target = letters.find((l) => l.id === letterId);
      if (target?.unread) {
        setLetters((prev) => prev.map((l) => (l.id === letterId ? { ...l, unread: false } : l)));
        if (!sandboxMode) {
          void openCompanionLetterAction(letterId);
        }
      }
    },
    [letters, sandboxMode],
  );

  async function handleClaimLetterGift(letterId: string) {
    if (claimingLetterGift) return;
    if (sandboxMode) {
      const target = letters.find((l) => l.id === letterId);
      if (!target || target.giftClaimed || target.giftFish <= 0) return;
      setFish((prev) => prev + target.giftFish);
      setLetters((prev) =>
        prev.map((l) => (l.id === letterId ? { ...l, unread: false, giftClaimed: true } : l)),
      );
      showToast(`沙盒：已撕下礼券收好小鱼干 +${target.giftFish}`, "ok");
      return;
    }
    setClaimingLetterGift(true);
    try {
      const res = await claimCompanionLetterGiftAction(newRequestId(), letterId);
      if (!res.ok) {
        showToast(res.message, "error");
        return;
      }
      clearClientPrefetchCache();
      setFish(res.fish);
      setLetters(res.letters);
      showToast(`已撕下礼券收好小鱼干 +${res.giftFish}`, "ok");
    } catch {
      showToast("领取随信小鱼干失败，请重试", "error");
    } finally {
      setClaimingLetterGift(false);
    }
  }

  async function handleBuyEntry(
    targetType: "wall" | "floor" | "item",
    targetId: string,
    displayName: string,
    price: number,
  ) {
    const mapKey = `${targetType}:${targetId}`;
    if (buyingKey) return;
    if (fish < price) {
      showToast(`小鱼干不足，还差 ${price - fish}`, "error");
      return;
    }

    if (sandboxMode) {
      setFish((prev) => prev - price);
      if (targetType === "wall") {
        const wId = targetId as WallpaperId;
        setInventory((prev) => ({
          ...prev,
          ownedWalls: prev.ownedWalls.includes(wId) ? prev.ownedWalls : [...prev.ownedWalls, wId],
        }));
        commitRoomState({ ...roomStateRef.current, activePreset: "custom", wallpaperId: wId });
        showToast(`沙盒：已添置并换上「${displayName}」`, "ok");
      } else if (targetType === "floor") {
        const fId = targetId as FlooringId;
        setInventory((prev) => ({
          ...prev,
          ownedFloors: prev.ownedFloors.includes(fId) ? prev.ownedFloors : [...prev.ownedFloors, fId],
        }));
        commitRoomState({ ...roomStateRef.current, activePreset: "custom", flooringId: fId });
        showToast(`沙盒：已添置并换上「${displayName}」`, "ok");
      } else {
        const iKind = targetId as NookItemKind;
        setInventory((prev) => ({
          ...prev,
          ownedItems: prev.ownedItems.includes(iKind) ? prev.ownedItems : [...prev.ownedItems, iKind],
        }));
        showToast(`沙盒：已添置「${displayName}」，切回馆藏图样即可拖入房间`, "ok");
      }
      return;
    }

    const requestId = buyReqMapRef.current[mapKey] ?? newRequestId();
    buyReqMapRef.current[mapKey] = requestId;
    setBuyingKey(mapKey);

    try {
      const res = await buyNookShopEntryAction(requestId, targetType, targetId);
      if (!res.ok) {
        delete buyReqMapRef.current[mapKey];
        showToast(res.message, "error");
        return;
      }
      delete buyReqMapRef.current[mapKey];
      clearClientPrefetchCache();
      setFish(res.fish);
      setInventory(res.inventory);

      if (targetType === "wall") {
        commitRoomState({
          ...roomStateRef.current,
          activePreset: "custom",
          wallpaperId: targetId as WallpaperId,
        });
        showToast(`已添置并换上「${displayName}」`, "ok");
      } else if (targetType === "floor") {
        commitRoomState({
          ...roomStateRef.current,
          activePreset: "custom",
          flooringId: targetId as FlooringId,
        });
        showToast(`已添置并换上「${displayName}」`, "ok");
      } else {
        showToast(`已添置「${displayName}」，切回馆藏图样即可摆入房间`, "ok");
      }
    } catch {
      showToast("购买失败，请重试", "error");
    } finally {
      setBuyingKey(null);
    }
  }

  function applyPreset(preset: "read_corner" | "study_corner") {
    const next = preset === "read_corner" ? buildReadCornerPreset(inventory) : buildStudyCornerPreset(inventory);
    setSelectedId(null);
    commitRoomState(next);
    showToast(preset === "read_corner" ? "已切换为「窗边阅读角」" : "已切换为「书桌写作角」", "ok");
  }

  function clearRoom() {
    setSelectedId(null);
    commitRoomState({
      ...roomStateRef.current,
      activePreset: "custom",
      placed: [],
    });
    showToast("房间已清空，可从下方图样画架自由拖入");
  }

  function applyWallpaper(wallpaperId: WallpaperId, displayName: string) {
    if (roomStateRef.current.wallpaperId === wallpaperId) return;
    commitRoomState({
      ...roomStateRef.current,
      activePreset: "custom",
      wallpaperId,
    });
    showToast(`已换上「${displayName}」`, "ok");
  }

  function applyFlooring(flooringId: FlooringId, displayName: string) {
    if (roomStateRef.current.flooringId === flooringId) return;
    commitRoomState({
      ...roomStateRef.current,
      activePreset: "custom",
      flooringId,
    });
    showToast(`已换上「${displayName}」`, "ok");
  }

  function flipSelectedItem(id: string) {
    const nextPlaced = roomStateRef.current.placed.map((item) =>
      item.id === id ? { ...item, flipX: !item.flipX } : item,
    );
    commitRoomState({ ...roomStateRef.current, activePreset: "custom", placed: nextPlaced });
  }

  function saveWallNoteText(id: string, rawText: string) {
    const trimmed = rawText.trim().slice(0, MAX_NOTE_LENGTH) || DEFAULT_NOTE_TEXT;
    const nextPlaced = roomStateRef.current.placed.map((item) =>
      item.id === id ? { ...item, noteText: trimmed } : item,
    );
    commitRoomState({ ...roomStateRef.current, placed: nextPlaced });
    showToast(`已更新墙面便签「${trimmed}」`, "ok");
  }

  function stashItemById(id: string) {
    const target = roomStateRef.current.placed.find((p) => p.id === id);
    if (!target) return;
    const nextPlaced = roomStateRef.current.placed.filter((p) => p.id !== id && p.parentId !== id);
    if (selectedId === id) setSelectedId(null);
    commitRoomState({ ...roomStateRef.current, activePreset: "custom", placed: nextPlaced });
    showToast(`已收回「${NookCatalog[target.kind].name}」`);
  }

  function quickPlaceFromTray(kind: NookItemKind) {
    if (!inventory.ownedItems.includes(kind)) return;
    setScene("study");
    setActiveModule("atelier");

    if (roomStateRef.current.placed.some((p) => p.kind === kind)) {
      const existing = roomStateRef.current.placed.find((p) => p.kind === kind);
      if (existing) selectPlacedItem(existing);
      return;
    }

    const spot = findAutoSpot(roomStateRef.current.placed, kind);
    if (!spot || !spot.layer) {
      showToast("当前桌面或地面空位不足，可先挪开其他器物", "error");
      return;
    }

    const newItem: NookPlacedItem = {
      id: newPlacedId(kind),
      kind,
      layer: spot.layer,
      flipX: false,
      col: spot.col,
      wallY: spot.wallY,
      gx: spot.gx,
      gy: spot.gy,
      parentId: spot.parentId,
      slotIdx: spot.slotIdx,
      lit: NookCatalog[kind].isLamp ? true : undefined,
      noteText: NookCatalog[kind].isNote ? DEFAULT_NOTE_TEXT : undefined,
    };
    const nextPlaced = [...roomStateRef.current.placed, newItem];
    selectPlacedItem(newItem);
    commitRoomState({ ...roomStateRef.current, activePreset: "custom", placed: nextPlaced });
    showToast(
      spot.layer === "surface"
        ? `已将「${NookCatalog[kind].name}」叠放到桌面/隔板`
        : `已摆好「${NookCatalog[kind].name}」`,
      "ok",
    );
  }

  const selectedItem = useMemo(
    () => (selectedId ? roomState.placed.find((p) => p.id === selectedId) ?? null : null),
    [roomState.placed, selectedId],
  );

  const liveTearCat = useMemo(() => {
    if (!tearModal) return null;
    return cats.find((c) => c.id === tearModal.catId) ?? tearModal.fallbackCat;
  }, [cats, tearModal]);

  const canPullAnother = unopenedPacks > 0 || stamps >= STAMP_PACK_COST;
  const nextPullLabel =
    unopenedPacks > 0 ? "再拆一包" : `${STAMP_PACK_COST} 印章兑一包`;

  function handleEnterSandbox() {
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
  }

  function handleExitSandbox() {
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
  }

  const stageCopy = HACHIMI_STUDY_UI_COPY.stage;
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;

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

  return (
    <main className={styles.shell} data-arranging={arranging ? "true" : "false"} data-lit-scope="">
      <div className={styles.atelierDeskWrap}>
        <NookHudBar
          userId={userId}
          today={initial.today}
          newlyCheckedIn={initial.newlyCheckedIn}
          scene={scene}
          studyCatCount={studyOwnedCats.length}
          cafeJarFish={cafeJar.totalFish}
          stamps={stamps}
          fish={fish}
          unopenedPacks={unopenedPacks}
          sandboxMode={sandboxMode}
          onSwitchScene={handleSwitchScene}
          onBump={noopBump}
          onOpenCompendium={() => setActiveModule("book")}
          onEnterSandbox={handleEnterSandbox}
          onExitSandbox={handleExitSandbox}
          onBoostSandbox={() => {
            setFish((prev) => prev + 1000);
            setUnopenedPacks((prev) => prev + 2);
            setStamps((prev) => prev + 7);
            setCats((prev) => prev.map((c) => ({ ...c, affection: c.affection + 300 })));
            showToast("沙盒：全员 +300 好感 · +1000 鱼干 · +2 猫包", "ok");
          }}
          onResetSandboxCooldowns={() => {
            setStudyFeedState({ date: initial.today, count: 0, lastFedAtMs: 0 });
            setCafeState((prev) => ({
              ...prev,
              orderCount: 0,
              customerServed: false,
              customerReply: "",
              bankedFish: prev.bankedFish + 60,
            }));
            showToast("沙盒：已重置 4h 投喂冷却与猫咖熟客上限，小费罐 +60", "ok");
          }}
          onConverted={(res) => {
            setStamps(res.stamps);
            setFish(res.fish);
            setUnopenedPacks(res.unopenedPacks);
          }}
          showToast={showToast}
        />

        <div className={styles.atelierDeskGrid}>
          <div className={styles.primaryStageCol}>
            {/* Primary Gallery Canvas */}
            {scene === "study" ? (
              <NookStage
                stageRef={stageRef}
                svgRef={svgRef}
                registerCatGroupRef={registerCatGroupRef}
                roomState={roomState}
                displayCats={displayStudyCats}
                hasOwnedCats={cats.length > 0}
                studyCatCount={studyOwnedCats.length}
                unopenedPacks={unopenedPacks}
                catsVisual={catsVisual}
                fxItems={fxItems}
                isDark={isDark}
                arranging={arranging}
                saveStatus={saveStatus}
                worldStyle={worldStyle}
                cameraAnimating={cameraAnimating}
                canPan={canPan}
                panThumbRatio={panThumbRatio}
                selectedItem={selectedItem}
                dragUi={dragUi}
                toast={toast}
                onSwitchScene={handleSwitchScene}
                onStagePointerDown={onStagePointerDown}
                onClearSelection={clearSelection}
                onStartMoveDrag={startMoveDrag}
                onToggleLampLit={toggleLampLit}
                onFlipItem={flipSelectedItem}
                onStashItem={stashItemById}
                onSaveWallNote={saveWallNoteText}
                onPetCat={petCat}
                onQuickOpenPack={() => {
                  void handlePullPack("pack");
                }}
              />
            ) : (
              <CafeBarStage
                cats={cats}
                studyCatCount={studyOwnedCats.length}
                cafeState={cafeState}
                nowMs={nowMs}
                isDark={isDark}
                busy={cafeBusy}
                toast={toast}
                onSwitchScene={handleSwitchScene}
                onAssignBarSlot={(slotIdx, catId) => {
                  void handleDispatchCat(catId, slotIdx === 0 ? "cafe_0" : "cafe_1");
                }}
                onServeRecipe={(recipeId) => {
                  void handleServeCafeRecipe(recipeId);
                }}
                onAdvanceRegular={() => {
                  void handleAdvanceCafeRegular();
                }}
                onClaimTipJar={() => {
                  void handleClaimCafeJar();
                }}
              />
            )}

            {/* Module 2: Non-Occluding Horizontal Atelier Swatch Rail (Rises directly below Canvas) */}
            {scene === "study" ? (
              <NookTrayDrawer
                visible={activeModule === "atelier"}
                inventory={inventory}
                roomState={roomState}
                fish={fish}
                buyingKey={buyingKey}
                saveStatus={saveStatus}
                zoomMode={zoomMode}
                onSelectZoomMode={selectZoomMode}
                onApplyPreset={applyPreset}
                onClearRoom={clearRoom}
                onClose={() => {
                  setActiveModule("none");
                  setSelectedId(null);
                }}
                onBuyEntry={handleBuyEntry}
                onApplyWallpaper={applyWallpaper}
                onApplyFlooring={applyFlooring}
                onSelectPlacedItem={selectPlacedItem}
                onStashItem={stashItemById}
                onQuickPlace={quickPlaceFromTray}
                onStartTrayDrag={handleStartTrayDrag}
              />
            ) : (
              <NookCafeBackbarRail
                visible={activeModule === "atelier"}
                cats={cats}
                cafeState={cafeState}
                fish={fish}
                upgradingEquipId={upgradingEquipId}
                onUpgradeCafeEquip={(equipId) => {
                  void handleUpgradeCafeEquip(equipId);
                }}
                onClose={() => setActiveModule("none")}
              />
            )}

            {/* Dedicated Mobile / Tablet Native Touch Dock (Hidden on >= 960px Desktop) */}
            <nav
              className={styles.mobileTouchDock}
              aria-label={wbCopy.sectionAriaLabel}
            >
              {scene === "study" ? (
                <div className={styles.mobileCompanionRow}>
                  <button
                    type="button"
                    className={styles.mobileCareBtn}
                    disabled={feedDisabled}
                    onClick={() => {
                      void handleFeedStudy();
                    }}
                    title={stageCopy.feedTooltip}
                  >
                    <NookIcon name="bowl" size={16} />
                    <span>{cleanCopy(stageCopy.feedEmptyBtn)}</span>
                    {feedMetaBadge ? (
                      <span className={styles.mobileCareBadge}>{feedMetaBadge}</span>
                    ) : null}
                  </button>

                  <button
                    type="button"
                    className={styles.mobileCareBtn}
                    onClick={triggerTeaser}
                  >
                    <NookIcon name="feather" size={16} />
                    <span>{cleanCopy(stageCopy.teaserBtn)}</span>
                  </button>
                </div>
              ) : null}

              <div className={styles.mobilePillarGrid}>
                <button
                  type="button"
                  className={styles.mobilePillarBtn}
                  data-active={activeModule === "book" ? "true" : "false"}
                  onClick={() => handleToggleModule("book")}
                >
                  <div className={styles.mobilePillarTop}>
                    <NookIcon name="book" size={17} />
                    {unopenedPacks > 0 ? (
                      <span className={styles.mobileBadgeSage}>待拆 {unopenedPacks}</span>
                    ) : promotableCount > 0 ? (
                      <span className={styles.mobileBadgeGold}>可升阶</span>
                    ) : (
                      <span className={styles.mobilePillarCount}>{cats.length}/10</span>
                    )}
                  </div>
                  <strong className={styles.mobilePillarLabel}>图鉴</strong>
                </button>

                <button
                  type="button"
                  className={styles.mobilePillarBtn}
                  data-active={activeModule === "atelier" ? "true" : "false"}
                  onClick={() => handleToggleModule("atelier")}
                >
                  <div className={styles.mobilePillarTop}>
                    <NookIcon name="atelier" size={17} />
                    <span className={styles.mobilePillarCount}>
                      {scene === "cafe" ? "特调" : `${roomState.placed.length} 件`}
                    </span>
                  </div>
                  <strong className={styles.mobilePillarLabel}>
                    {scene === "cafe" ? "吧台" : activeModule === "atelier" ? "收起营造" : "营造"}
                  </strong>
                </button>

                <button
                  type="button"
                  className={styles.mobilePillarBtn}
                  data-active={activeModule === "letters" ? "true" : "false"}
                  onClick={() => handleToggleModule("letters")}
                >
                  <div className={styles.mobilePillarTop}>
                    <NookIcon name="letter" size={17} />
                    {unreadLettersCount > 0 ? (
                      <span className={styles.mobileBadgeMark}>{unreadLettersCount} 未读</span>
                    ) : (
                      <span className={styles.mobilePillarCount}>{letters.length} 封</span>
                    )}
                  </div>
                  <strong className={styles.mobilePillarLabel}>书信</strong>
                </button>
              </div>
            </nav>
          </div>

          {/* Desktop Right Column: 3 Physical 3D Desk Curios (Hidden on < 960px) */}
          <NookDeskCurios
            scene={scene}
            atelierOpen={activeModule === "atelier"}
            cats={cats}
            studyOwnedCats={studyOwnedCats}
            unopenedPacks={unopenedPacks}
            promotableCount={promotableCount}
            letters={letters}
            unreadLettersCount={unreadLettersCount}
            roomState={roomState}
            feedDisabled={feedDisabled}
            feedMetaBadge={feedMetaBadge}
            onOpenBook={() => setActiveModule("book")}
            onToggleAtelier={() => handleToggleModule("atelier")}
            onOpenLetters={() => setActiveModule("letters")}
            onFeedStudy={() => {
              void handleFeedStudy();
            }}
            onTriggerTeaser={triggerTeaser}
          />
        </div>
      </div>

      {/* Module 1: Bespoke Open Hardcover Cat Compendium Book */}
      {activeModule === "book" ? (
        <NookCompendiumBook
          initialTemplateCode={focusCatCode}
          stamps={stamps}
          fish={fish}
          unopenedPacks={unopenedPacks}
          cats={cats}
          studyCatIds={studyCatIds}
          barSlots={cafeState.barSlots}
          pullingPack={pullingPack}
          dispatchingCatId={dispatchingCatId}
          promoteBusy={promoteBusy}
          renameBusy={renameBusy}
          onPullPack={(payMode) => {
            void handlePullPack(payMode);
          }}
          onDispatchCat={(catId, target) => {
            void handleDispatchCat(catId, target, { keepScene: true });
          }}
          onPromoteCat={handlePromoteCat}
          onRenameCat={handleRenameCat}
          onClose={() => setActiveModule("none")}
        />
      ) : null}

      {/* Module 3: Bespoke Split Correspondence Desk */}
      {activeModule === "letters" ? (
        <NookLettersDesk
          today={initial.today}
          stamps={stamps}
          fish={fish}
          unopenedPacks={unopenedPacks}
          cats={cats}
          studyCatIds={studyCatIds}
          cafeState={cafeState}
          roomState={roomState}
          letters={letters}
          claimingGift={claimingLetterGift}
          onMarkRead={handleMarkLetterRead}
          onClaimGift={(letterId) => {
            void handleClaimLetterGift(letterId);
          }}
          onClose={() => setActiveModule("none")}
        />
      ) : null}

      {/* 3D WebGL Volumetric Foil Pack Tear & Reveal Ceremony (Tear Mode Only) */}
      {tearModal && liveTearCat ? (
        <GachaRevealModal
          key={tearModal.key}
          mode="tear"
          cat={liveTearCat}
          isDuplicate={tearModal.isDuplicate}
          fishBonus={tearModal.fishBonus}
          isEquipped={studyCatIds.includes(liveTearCat.id)}
          canPullAnother={canPullAnother}
          nextPullLabel={nextPullLabel}
          pullBusy={pullingPack}
          equipBusy={dispatchingCatId === liveTearCat.id}
          onClose={() => setTearModal(null)}
          onCollectAndClose={() => {
            const inStudy = studyCatIds.includes(liveTearCat.id);
            setTearModal(null);
            showToast(
              inStudy
                ? `已收下「${liveTearCat.name}」，正在书房陪你`
                : `已将「${liveTearCat.name}」收录进《图鉴书》`,
              "ok",
            );
          }}
          onEquip={(catId) => {
            void handleDispatchCat(catId, "study", { keepScene: true });
            setTearModal(null);
          }}
          onPullAnother={() => {
            if (unopenedPacks > 0) {
              void handlePullPack("pack");
            } else if (stamps >= STAMP_PACK_COST) {
              void handlePullPack("stamps");
            }
          }}
        />
      ) : null}

      {dragUi?.ghost ? (
        <div
          className={styles.dragGhost}
          style={{ left: `${dragUi.ghost.x}px`, top: `${dragUi.ghost.y}px` }}
          aria-hidden="true"
        >
          <NookThumbSvg kind={dragUi.ghost.kind} className={styles.trayThumbSvg} />
        </div>
      ) : null}
    </main>
  );
}
