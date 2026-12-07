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
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import type { CompanionSummary } from "@/lib/companion-data";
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
import { NookHudBar } from "./nook-hud-bar";
import { NookStage } from "./nook-stage";
import { type HachimiScene, NookWorkbench, type WorkbenchTab } from "./nook-workbench";
import { useStudyCats } from "./use-companion-cat";
import { useNookCamera } from "./use-nook-camera";
import { newPlacedId, newRequestId, useNookDrag } from "./use-nook-drag";

type GachaModalState = {
  key: number;
  mode: "tear" | "inspect";
  catId: string;
  fallbackCat: OwnedCompanionCat;
  isDuplicate: boolean;
  fishBonus: number;
  initialPromoteOpen?: boolean;
};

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
  const [bumpKey, setBumpKey] = useState(0);

  // Strictly dev-only in-memory sandbox state (never touches PostgreSQL)
  const [sandboxMode, setSandboxMode] = useState(false);
  const realSnapshotRef = useRef<(HachimiSandboxSnapshot & { roomState: NookRoomState }) | null>(null);

  // Dual scene & workbench navigation
  const [scene, setScene] = useState<HachimiScene>("study");
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("packs");

  // Modal & action busy flags
  const [pullingPack, setPullingPack] = useState(false);
  const [dispatchingCatId, setDispatchingCatId] = useState<string | null>(null);
  const [feedBusy, setFeedBusy] = useState(false);
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [renameBusy, setRenameBusy] = useState(false);
  const [cafeBusy, setCafeBusy] = useState(false);
  const [upgradingEquipId, setUpgradingEquipId] = useState<CafeEquipId | null>(null);
  const [readingLetterId, setReadingLetterId] = useState<string | null>(null);
  const [claimingLetterGift, setClaimingLetterGift] = useState(false);
  const [gachaModal, setGachaModal] = useState<GachaModalState | null>(null);

  const pullReqIdRef = useRef<{ payMode: "pack" | "stamps"; id: string } | null>(null);
  const modalSeqRef = useRef(0);

  // Room & furniture state
  const [inventory, setInventory] = useState<NookInventory>(initial.inventory);
  const [roomState, setRoomState] = useState<NookRoomState>(initial.roomState);
  const roomStateRef = useRef<NookRoomState>(initial.roomState);
  const saveSeqRef = useRef(0);

  const [arranging, setArranging] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [buyingKey, setBuyingKey] = useState<string | null>(null);
  const buyReqMapRef = useRef<Record<string, string>>({});

  // Stage toast state
  const [toast, setToast] = useState<{ msg: string; tone: "neutral" | "ok" | "error" } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Keep tip jar & feeding cooldown timer fresh every 30s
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

  const triggerBump = useCallback(() => {
    setBumpKey((k) => k + 1);
  }, []);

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
    setArranging(true);
    setActiveTab("decor");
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
      showToast(nextLit ? "💡 已点亮暖灯（切黑夜查看暖光）" : "已关灯");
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
      showToast("试住小猫尝了口鱼饼~ 拆开猫包结缘正式小猫就能攒好感升级啦");
      return;
    }
    if (feedBusy) return;
    if (studyOwnedCats.length === 0) {
      showToast("书房现在空空的，先请小猫回书房再喂鱼饼吧", "error");
      return;
    }
    if (!feedAvailability.canFeed) {
      showToast(
        feedAvailability.reason === "daily_limit"
          ? "今天 3 次鱼饼都喂饱啦，明天再来吧"
          : "小猫还在消化上一顿鱼饼，每 4 小时可投喂 1 次",
        "error",
      );
      return;
    }

    if (sandboxMode) {
      if (fish < STUDY_FEED_FISH_COST) {
        showToast(`小鱼干不足 ${STUDY_FEED_FISH_COST} 🐟`, "error");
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
      triggerBump();
      animateFeedStudy(bondGain);
      showToast(
        `🧪 沙盒：投喂成功！书房 ${studyOwnedCats.length} 只小猫各 +${bondGain} 💛（可点顶部按钮重置 4h 冷却）`,
        "ok",
      );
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
      triggerBump();
      animateFeedStudy(res.bondGain);
      showToast(
        res.usedBowlBonus
          ? `🐟 瓷碗添鱼饼成功！书房 ${res.fedCount} 只小猫各 +${res.bondGain} 💛 好感（含瓷碗 +3 加成）`
          : `🐟 投喂成功！书房 ${res.fedCount} 只小猫各 +${res.bondGain} 💛 好感`,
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
    triggerBump,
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
    disabled: Boolean(gachaModal) || Boolean(readingLetterId) || scene !== "study",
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
    if (nextScene === "cafe") {
      setArranging(false);
      setSelectedId(null);
    }
  }

  function handleTabChange(nextTab: WorkbenchTab) {
    setActiveTab(nextTab);
    if (nextTab !== "decor" || scene !== "study") {
      setArranging(false);
      setSelectedId(null);
    }
  }

  function handleToggleArrange() {
    setScene("study");
    setArranging((prev) => {
      const next = !prev;
      if (next) {
        setActiveTab("decor");
      } else {
        setSelectedId(null);
      }
      return next;
    });
  }

  function handleStartTrayDrag(e: React.PointerEvent<HTMLDivElement>, kind: NookItemKind) {
    if (!arranging) {
      setScene("study");
      setArranging(true);
      setActiveTab("decor");
    }
    startTrayDrag(e, kind);
  }

  async function handlePullPack(payMode: "pack" | "stamps") {
    if (pullingPack) return;
    if (payMode === "pack" && unopenedPacks < 1) {
      showToast("暂无待拆免费猫包，攒满 7 枚 🐾 印章即可再抽一包", "error");
      return;
    }
    if (payMode === "stamps" && stamps < STAMP_PACK_COST) {
      showToast(`猫猫印章不足 ${STAMP_PACK_COST} 枚，还差 ${STAMP_PACK_COST - stamps} 🐾`, "error");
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
      triggerBump();
      setGachaModal({
        key: ++modalSeqRef.current,
        mode: "tear",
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
      triggerBump();

      setGachaModal({
        key: ++modalSeqRef.current,
        mode: "tear",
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

  function handleInspectCat(cat: OwnedCompanionCat, openPromote = false) {
    setGachaModal({
      key: ++modalSeqRef.current,
      mode: "inspect",
      catId: cat.id,
      fallbackCat: cat,
      isDuplicate: false,
      fishBonus: 0,
      initialPromoteOpen: openPromote,
    });
  }

  async function handleDispatchCat(
    catId: string | null,
    target: "study" | "cafe_0" | "cafe_1" | "cafe_auto" | "rest",
  ) {
    if (dispatchingCatId || cafeBusy) return;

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
          showToast(`书房最多同住 ${MAX_STUDY_CATS} 只伴读小猫，请先让一只去休息或上吧台。`, "error");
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
        setScene("study");
        showToast(`🧪 沙盒：「${targetCat.name}」已回书房伴读`, "ok");
      } else if ((target === "cafe_0" || target === "cafe_1" || target === "cafe_auto") && targetCat) {
        setScene("cafe");
        showToast(`🧪 沙盒：「${targetCat.name}」站上猫咖吧台当班！`, "ok");
      } else if (targetCat) {
        showToast(`🧪 沙盒：已让「${targetCat.name}」先歇息一会儿`);
      } else {
        showToast("🧪 沙盒：已清空该吧台位置");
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
        setScene("study");
        showToast(`🏡「${targetCat.name}」已回书房伴读`, "ok");
      } else if ((target === "cafe_0" || target === "cafe_1" || target === "cafe_auto") && targetCat) {
        setScene("cafe");
        showToast(`☕「${targetCat.name}」站上猫咖吧台当班，开始攒小鱼干啦！`, "ok");
      } else if (targetCat) {
        showToast(`🛋️ 已让「${targetCat.name}」先歇息一会儿`);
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
        showToast("这只小猫已臻 UR 传世火漆满阶啦。", "error");
        return null;
      }
      if (target.affection < spec.current.nextBond) {
        showToast(`还差 ${spec.current.nextBond - target.affection} 💛 好感。`, "error");
        return null;
      }
      if (fish < spec.current.nextFish) {
        showToast(`小鱼干不足，需要 ${spec.current.nextFish} 🐟。`, "error");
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
      triggerBump();
      showToast(`🧪 沙盒：恭喜！「${promoted.name}」已装裱晋升为 ${spec.next.label}！`, "ok");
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
      triggerBump();
      showToast(`✨ 恭喜！「${res.cat.name}」已装裱晋升为 ${res.nextLabel}！`, "ok");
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
        showToast("请输入 1–10 个字的小猫昵称。", "error");
        return false;
      }
      setCats((prev) => prev.map((c) => (c.id === catId ? { ...c, name: clean } : c)));
      showToast(`🧪 沙盒：已为小猫改名为「${clean}」`, "ok");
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
      showToast(`✏️ 已为小猫改名为「${res.name}」`, "ok");
      return true;
    } catch {
      showToast("改名失败，请稍后重试", "error");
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
        showToast(`今日 ${CAFE_DAILY_ORDER_LIMIT} 位熟客已招待完（可点顶部按钮重置）`, "error");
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
      triggerBump();
      showToast(
        isPerfect
          ? `🧪 沙盒：★ 心意相通！获双倍小鱼干打赏 +${fishEarned} 🐟`
          : `🧪 沙盒：递出特调，获小鱼干打赏 +${fishEarned} 🐟`,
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
      triggerBump();
      showToast(
        res.isPerfect
          ? `★ 心意相通！熟客给出双倍小鱼干打赏 +${res.fishEarned} 🐟`
          : `☕ 递出特调成功，收到小鱼干打赏 +${res.fishEarned} 🐟`,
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
        showToast(`今日 ${CAFE_DAILY_ORDER_LIMIT} 位熟客已招待完（可点顶部按钮重置）`, "error");
        return;
      }
      const nextIdx = (cafeState.customerIdx + 1) % CAFE_REGULARS.length;
      setCafeState((prev) => ({
        ...prev,
        customerIdx: nextIdx,
        customerServed: false,
        customerReply: "",
      }));
      showToast(`🧪 沙盒：🛎️ ${CAFE_REGULARS[nextIdx].name} 推门坐到了吧台前`);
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
      showToast(`🛎️ 叮当！${reg.name} 推门坐到了吧台前`);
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
      triggerBump();
      showToast(`🧪 沙盒：收下玻璃罐小费 +${jar.totalFish} 🐟！`, "ok");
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
      triggerBump();
      showToast(`🍯 收下猫咖玻璃罐小费 +${res.claimedFish} 🐟！`, "ok");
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
        showToast(`小鱼干不足 ${cost} 🐟`, "error");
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
      triggerBump();
      showToast(`🧪 沙盒：已升级「${meta.name}」为 ${meta.levelNames[nextLv - 1]}！`, "ok");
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
      triggerBump();
      const meta = CAFE_EQUIP_META.find((m) => m.id === equipId);
      showToast(`✨ 已升级「${meta?.name ?? equipId}」为 ${meta?.levelNames[res.newLevel - 1] ?? `Lv.${res.newLevel}`}！`, "ok");
    } catch {
      showToast("升级吧台器物失败，请重试", "error");
    } finally {
      setUpgradingEquipId(null);
      setCafeBusy(false);
    }
  }

  function handleOpenLetter(letterId: string) {
    setReadingLetterId(letterId);
    const target = letters.find((l) => l.id === letterId);
    if (target?.unread) {
      setLetters((prev) => prev.map((l) => (l.id === letterId ? { ...l, unread: false } : l)));
      if (!sandboxMode) {
        void openCompanionLetterAction(letterId);
      }
    }
  }

  async function handleClaimLetterGift(letterId: string) {
    if (claimingLetterGift) return;
    if (sandboxMode) {
      const target = letters.find((l) => l.id === letterId);
      if (!target || target.giftClaimed || target.giftFish <= 0) return;
      setFish((prev) => prev + target.giftFish);
      setLetters((prev) =>
        prev.map((l) => (l.id === letterId ? { ...l, unread: false, giftClaimed: true } : l)),
      );
      triggerBump();
      showToast(`🧪 沙盒：已收下随信小鱼干 +${target.giftFish} 🐟！`, "ok");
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
      triggerBump();
      showToast(`🎁 已收下随信小鱼干 +${res.giftFish} 🐟！`, "ok");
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
      showToast(`小鱼干不足，还差 ${price - fish} 🐟`, "error");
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
        showToast(`🧪 沙盒：已买下并换上「${displayName}」`, "ok");
      } else if (targetType === "floor") {
        const fId = targetId as FlooringId;
        setInventory((prev) => ({
          ...prev,
          ownedFloors: prev.ownedFloors.includes(fId) ? prev.ownedFloors : [...prev.ownedFloors, fId],
        }));
        commitRoomState({ ...roomStateRef.current, activePreset: "custom", flooringId: fId });
        showToast(`🧪 沙盒：已买下并换上「${displayName}」`, "ok");
      } else {
        const iKind = targetId as NookItemKind;
        setInventory((prev) => ({
          ...prev,
          ownedItems: prev.ownedItems.includes(iKind) ? prev.ownedItems : [...prev.ownedItems, iKind],
        }));
        showToast(`🧪 沙盒：已买下「${displayName}」，可点击或拖进房间摆放`, "ok");
      }
      triggerBump();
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
      triggerBump();

      if (targetType === "wall") {
        commitRoomState({
          ...roomStateRef.current,
          activePreset: "custom",
          wallpaperId: targetId as WallpaperId,
        });
        showToast(`已买下并换上「${displayName}」`, "ok");
      } else if (targetType === "floor") {
        commitRoomState({
          ...roomStateRef.current,
          activePreset: "custom",
          flooringId: targetId as FlooringId,
        });
        showToast(`已买下并换上「${displayName}」`, "ok");
      } else {
        showToast(`已买下「${displayName}」，拖进房间或点击即可摆放`, "ok");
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
    showToast("房间已清空，可以从家具与小铺自由摆放");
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
    showToast(`📝 已更新便签「${trimmed}」`, "ok");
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
    setArranging(true);
    setActiveTab("decor");

    if (roomStateRef.current.placed.some((p) => p.kind === kind)) {
      const existing = roomStateRef.current.placed.find((p) => p.kind === kind);
      if (existing) selectPlacedItem(existing);
      return;
    }

    const spot = findAutoSpot(roomStateRef.current.placed, kind);
    if (!spot || !spot.layer) {
      showToast("当前桌面或地面空位不足，可先挪开其他物品", "error");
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

  const handleCloseGachaModal = useCallback(() => {
    setGachaModal(null);
  }, []);

  const handleCollectModalClose = useCallback(() => {
    if (!gachaModal) return;
    const liveCat = cats.find((c) => c.id === gachaModal.catId) ?? gachaModal.fallbackCat;
    const inStudy = studyCatIds.includes(liveCat.id);
    setGachaModal(null);
    showToast(
      inStudy
        ? `已收下「${liveCat.name}」，正在书房陪你啦`
        : `已将「${liveCat.name}」收纳进猫咪图鉴卡册`,
      "ok",
    );
  }, [cats, gachaModal, showToast, studyCatIds]);

  const selectedItem = useMemo(
    () => (selectedId ? roomState.placed.find((p) => p.id === selectedId) ?? null : null),
    [roomState.placed, selectedId],
  );

  const liveModalCat = useMemo(() => {
    if (!gachaModal) return null;
    return cats.find((c) => c.id === gachaModal.catId) ?? gachaModal.fallbackCat;
  }, [cats, gachaModal]);

  const readingLetter = useMemo(
    () => (readingLetterId ? letters.find((l) => l.id === readingLetterId) ?? null : null),
    [letters, readingLetterId],
  );

  const canPullAnother = unopenedPacks > 0 || stamps >= STAMP_PACK_COST;
  const nextPullLabel = unopenedPacks > 0 ? "🎁 再拆一包" : `🐾 ${STAMP_PACK_COST} 印章兑一包`;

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
    setGachaModal(null);
    setReadingLetterId(null);
    triggerBump();
    showToast("🧪 已进入本地测试沙盒（完全不写数据库，棉棉好感已满可直接 5 连晋升至 UR 火漆章！）", "ok");
  }

  function handleExitSandbox() {
    const real = realSnapshotRef.current;
    setSandboxMode(false);
    setGachaModal(null);
    setReadingLetterId(null);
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
    showToast("已退出测试沙盒，恢复你的真实账号存档");
  }

  return (
    <main className={styles.shell} data-arranging={arranging ? "true" : "false"} data-lit-scope="">
      {IS_DEV_SANDBOX_AVAILABLE ? (
        <div className={styles.devSandboxBar} data-active={sandboxMode ? "true" : "false"}>
          <span className={styles.devSandboxLabel}>
            {sandboxMode
              ? "🧪 本地测试沙盒已开启（纯内存试玩，不会修改真实数据库）"
              : "🧪 本地开发模式 · 想零污染测试多猫、3D 拆包与 N→UR 火漆晋升？"}
          </span>
          <div className={styles.devSandboxBtns}>
            {sandboxMode ? (
              <>
                <button
                  type="button"
                  className={styles.devSandboxBtn}
                  onClick={() => {
                    setFish((prev) => prev + 1000);
                    setUnopenedPacks((prev) => prev + 2);
                    setStamps((prev) => prev + 7);
                    setCats((prev) => prev.map((c) => ({ ...c, affection: c.affection + 300 })));
                    triggerBump();
                    showToast("🧪 沙盒：全员 +300💛 好感 · +1000🐟 · +2🎁 猫包！", "ok");
                  }}
                >
                  💛 全员+300好感 & +1000🐟 & +2🎁
                </button>
                <button
                  type="button"
                  className={styles.devSandboxBtn}
                  onClick={() => {
                    setStudyFeedState({ date: initial.today, count: 0, lastFedAtMs: 0 });
                    setCafeState((prev) => ({
                      ...prev,
                      orderCount: 0,
                      customerServed: false,
                      customerReply: "",
                      bankedFish: prev.bankedFish + 60,
                    }));
                    showToast("🧪 沙盒：已重置今日投喂 4h 冷却与熟客上限，小费罐 +60🐟", "ok");
                  }}
                >
                  ⏳ 重置 4h 冷却 & 熟客
                </button>
                <button
                  type="button"
                  className={`${styles.devSandboxBtn} ${styles.devSandboxPrimary}`}
                  onClick={handleExitSandbox}
                >
                  ✕ 退出沙盒
                </button>
              </>
            ) : (
              <button
                type="button"
                className={`${styles.devSandboxBtn} ${styles.devSandboxPrimary}`}
                onClick={handleEnterSandbox}
              >
                🧪 开启本地测试沙盒（不写库）
              </button>
            )}
          </div>
        </div>
      ) : null}

      <NookHudBar
        userId={userId}
        today={initial.today}
        newlyCheckedIn={initial.newlyCheckedIn}
        stamps={stamps}
        fish={fish}
        unopenedPacks={unopenedPacks}
        bumpKey={bumpKey}
        sandboxMode={sandboxMode}
        onBump={triggerBump}
        onSelectPacksTab={() => handleTabChange("packs")}
        onConverted={(res) => {
          setStamps(res.stamps);
          setFish(res.fish);
          setUnopenedPacks(res.unopenedPacks);
          triggerBump();
        }}
        showToast={showToast}
      />

      <div className={styles.workspace}>
        {scene === "study" ? (
          <NookStage
            stageRef={stageRef}
            svgRef={svgRef}
            registerCatGroupRef={registerCatGroupRef}
            roomState={roomState}
            displayCats={displayStudyCats}
            hasOwnedCats={cats.length > 0}
            studyCatCount={studyOwnedCats.length}
            cafeJarFish={cafeJar.totalFish}
            unopenedPacks={unopenedPacks}
            catsVisual={catsVisual}
            fxItems={fxItems}
            feedAvailability={feedAvailability}
            feedBusy={feedBusy}
            isDark={isDark}
            arranging={arranging}
            saveStatus={saveStatus}
            zoomMode={zoomMode}
            worldStyle={worldStyle}
            cameraAnimating={cameraAnimating}
            canPan={canPan}
            panThumbRatio={panThumbRatio}
            selectedItem={selectedItem}
            dragUi={dragUi}
            toast={toast}
            onSwitchScene={handleSwitchScene}
            onStagePointerDown={onStagePointerDown}
            onSelectZoomMode={selectZoomMode}
            onToggleArrange={handleToggleArrange}
            onStartMoveDrag={startMoveDrag}
            onToggleLampLit={toggleLampLit}
            onFlipItem={flipSelectedItem}
            onStashItem={stashItemById}
            onSaveWallNote={saveWallNoteText}
            onPetCat={petCat}
            onFeedStudy={() => {
              void handleFeedStudy();
            }}
            onTriggerTeaser={triggerTeaser}
            onInspectActiveCat={() => {
              const target = studyOwnedCats[0] ?? cats[0];
              if (target) handleInspectCat(target, false);
            }}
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

        <NookWorkbench
          scene={scene}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          today={initial.today}
          stamps={stamps}
          fish={fish}
          unopenedPacks={unopenedPacks}
          cats={cats}
          studyCatIds={studyCatIds}
          cafeState={cafeState}
          letters={letters}
          pullingPack={pullingPack}
          dispatchingCatId={dispatchingCatId}
          upgradingEquipId={upgradingEquipId}
          arranging={arranging}
          saveStatus={saveStatus}
          inventory={inventory}
          roomState={roomState}
          buyingKey={buyingKey}
          onPullPack={(payMode) => {
            void handlePullPack(payMode);
          }}
          onInspectCat={handleInspectCat}
          onDispatchCat={(catId, target) => {
            void handleDispatchCat(catId, target);
          }}
          onUpgradeCafeEquip={(equipId) => {
            void handleUpgradeCafeEquip(equipId);
          }}
          onOpenLetter={handleOpenLetter}
          onToggleArrange={handleToggleArrange}
          onApplyPreset={applyPreset}
          onClearRoom={clearRoom}
          onBuyEntry={handleBuyEntry}
          onApplyWallpaper={applyWallpaper}
          onApplyFlooring={applyFlooring}
          onSelectPlacedItem={selectPlacedItem}
          onStashItem={stashItemById}
          onQuickPlace={quickPlaceFromTray}
          onStartTrayDrag={handleStartTrayDrag}
        />
      </div>

      {/* Unified Stage 2/3 3D Cat Card + On-Demand Promotion & Nickname Modal */}
      {gachaModal && liveModalCat ? (
        <GachaRevealModal
          key={gachaModal.key}
          mode={gachaModal.mode}
          cat={liveModalCat}
          isDuplicate={gachaModal.isDuplicate}
          fishBonus={gachaModal.fishBonus}
          isEquipped={studyCatIds.includes(liveModalCat.id)}
          catLocation={
            studyCatIds.includes(liveModalCat.id)
              ? "study"
              : cafeState.barSlots.includes(liveModalCat.id)
                ? "cafe"
                : "rest"
          }
          initialPromoteOpen={gachaModal.initialPromoteOpen}
          fish={fish}
          canPullAnother={canPullAnother}
          nextPullLabel={nextPullLabel}
          pullBusy={pullingPack}
          equipBusy={dispatchingCatId === liveModalCat.id}
          promoteBusy={promoteBusy}
          renameBusy={renameBusy}
          onPromote={handlePromoteCat}
          onRename={handleRenameCat}
          onClose={handleCloseGachaModal}
          onCollectAndClose={handleCollectModalClose}
          onEquip={(catId) => {
            void handleDispatchCat(catId, "study");
            setGachaModal(null);
          }}
          onDispatchCafe={(catId) => {
            void handleDispatchCat(catId, "cafe_auto");
            setGachaModal(null);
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

      {/* Paw-Print Typo Postcard Reader Modal */}
      {readingLetter ? (
        <div
          className={styles.postcardBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label={HACHIMI_STUDY_UI_COPY.postcardModal.dialogAriaLabel}
          onClick={() => setReadingLetterId(null)}
        >
          <div className={styles.postcardCloseBar}>
            <button
              type="button"
              className={styles.postcardCloseBtn}
              onClick={() => setReadingLetterId(null)}
            >
              {HACHIMI_STUDY_UI_COPY.postcardModal.closeBtn}
            </button>
          </div>
          <article className={styles.postcardPaper} onClick={(e) => e.stopPropagation()}>
            <div className={styles.postcardHeader}>
              <div>
                <div className={styles.postcardTag}>{readingLetter.tag}</div>
                <h3 className={styles.postcardTitle}>{readingLetter.title}</h3>
                <div className={styles.postcardDate}>{readingLetter.date}</div>
              </div>
              <div className={styles.postcardStamp}>
                <span style={{ fontSize: 18 }}>🐾</span>
                <span>{HACHIMI_STUDY_UI_COPY.postcardModal.stampLabel}</span>
              </div>
            </div>
            <div className={styles.postcardBody}>{readingLetter.body}</div>
            <div className={styles.postcardSign}>
              <span className={styles.pawInkMark}>
                {HACHIMI_STUDY_UI_COPY.postcardModal.formatSignLine(readingLetter.fromCatName)}
              </span>
              {readingLetter.giftFish > 0 ? (
                <button
                  type="button"
                  className={styles.cafeUpgradeBtn}
                  disabled={readingLetter.giftClaimed || claimingLetterGift}
                  onClick={() => {
                    void handleClaimLetterGift(readingLetter.id);
                  }}
                >
                  {readingLetter.giftClaimed
                    ? HACHIMI_STUDY_UI_COPY.postcardModal.claimedBtn
                    : claimingLetterGift
                      ? HACHIMI_STUDY_UI_COPY.postcardModal.claimingBtn
                      : HACHIMI_STUDY_UI_COPY.postcardModal.formatClaimBtn(readingLetter.giftFish)}
                </button>
              ) : null}
            </div>
          </article>
        </div>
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
