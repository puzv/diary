"use client";

import type React from "react";
import { useCallback, useEffect, useRef } from "react";

import type {
  CafeState,
  CompanionLetter,
  NookInventory,
  NookRoomState,
  OwnedCompanionCat,
  StudyFeedState,
} from "@/lib/nook-catalog";
import {
  type HachimiSandboxSnapshot,
  IS_DEV_SANDBOX_AVAILABLE,
  buildDevSandboxSnapshot,
} from "./dev-sandbox";

/**
 * Isolates the development-only in-memory sandbox snapshot/enter/exit/boost/reset
 * controls from production companion ledger actions.
 */
export function useHachimiSandbox({
  today,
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
}: {
  today: string;
  sandboxMode: boolean;
  setSandboxMode: React.Dispatch<React.SetStateAction<boolean>>;
  stamps: number;
  setStamps: React.Dispatch<React.SetStateAction<number>>;
  fish: number;
  setFish: React.Dispatch<React.SetStateAction<number>>;
  unopenedPacks: number;
  setUnopenedPacks: React.Dispatch<React.SetStateAction<number>>;
  cats: OwnedCompanionCat[];
  setCats: React.Dispatch<React.SetStateAction<OwnedCompanionCat[]>>;
  studyCatIds: string[];
  setStudyCatIds: React.Dispatch<React.SetStateAction<string[]>>;
  studyFeedState: StudyFeedState;
  setStudyFeedState: React.Dispatch<React.SetStateAction<StudyFeedState>>;
  cafeState: CafeState;
  setCafeState: React.Dispatch<React.SetStateAction<CafeState>>;
  letters: CompanionLetter[];
  setLetters: React.Dispatch<React.SetStateAction<CompanionLetter[]>>;
  inventory: NookInventory;
  setInventory: React.Dispatch<React.SetStateAction<NookInventory>>;
  roomStateRef: React.MutableRefObject<NookRoomState>;
  setRoomState: React.Dispatch<React.SetStateAction<NookRoomState>>;
  setNowMs: React.Dispatch<React.SetStateAction<number>>;
  clearTearModal: () => void;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
}) {
  const realSnapshotRef = useRef<(HachimiSandboxSnapshot & { roomState: NookRoomState }) | null>(null);

  const liveRef = useRef({
    stamps,
    fish,
    unopenedPacks,
    cats,
    studyCatIds,
    studyFeedState,
    cafeState,
    letters,
    inventory,
  });

  useEffect(() => {
    liveRef.current = {
      stamps,
      fish,
      unopenedPacks,
      cats,
      studyCatIds,
      studyFeedState,
      cafeState,
      letters,
      inventory,
    };
  }, [cafeState, cats, fish, inventory, letters, stamps, studyCatIds, studyFeedState, unopenedPacks]);

  const handleEnterSandbox = useCallback(() => {
    if (!IS_DEV_SANDBOX_AVAILABLE || sandboxMode) return;
    realSnapshotRef.current = {
      ...liveRef.current,
      roomState: roomStateRef.current,
    };
    const now = Date.now();
    const snap = buildDevSandboxSnapshot(today, now);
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
    clearTearModal();
    showToast("已开启本地内存沙盒（不写数据库，棉棉可直接连续晋升至 UR 火漆章）", "ok");
  }, [
    clearTearModal,
    roomStateRef,
    sandboxMode,
    setCafeState,
    setCats,
    setFish,
    setInventory,
    setLetters,
    setNowMs,
    setSandboxMode,
    setStamps,
    setStudyCatIds,
    setStudyFeedState,
    setUnopenedPacks,
    showToast,
    today,
  ]);

  const handleExitSandbox = useCallback(() => {
    const real = realSnapshotRef.current;
    setSandboxMode(false);
    clearTearModal();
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
  }, [
    clearTearModal,
    roomStateRef,
    setCafeState,
    setCats,
    setFish,
    setInventory,
    setLetters,
    setRoomState,
    setSandboxMode,
    setStamps,
    setStudyCatIds,
    setStudyFeedState,
    setUnopenedPacks,
    showToast,
  ]);

  const handleBoostSandbox = useCallback(() => {
    setFish((prev) => prev + 1000);
    setUnopenedPacks((prev) => prev + 2);
    setStamps((prev) => prev + 7);
    setCats((prev) => prev.map((c) => ({ ...c, affection: c.affection + 300 })));
    showToast("沙盒：全员 +300 好感 · +1000 鱼干 · +2 猫包", "ok");
  }, [setCats, setFish, setStamps, setUnopenedPacks, showToast]);

  const handleResetSandboxCooldowns = useCallback(() => {
    setStudyFeedState({ date: today, count: 0, lastFedAtMs: 0 });
    setCafeState((prev) => ({
      ...prev,
      orderCount: 0,
      customerServed: false,
      customerReply: "",
      bankedFish: prev.bankedFish + 60,
    }));
    showToast("沙盒：已重置 4h 投喂冷却与猫咖熟客上限，小费罐 +60", "ok");
  }, [setCafeState, setStudyFeedState, showToast, today]);

  return {
    handleEnterSandbox,
    handleExitSandbox,
    handleBoostSandbox,
    handleResetSandboxCooldowns,
  };
}
