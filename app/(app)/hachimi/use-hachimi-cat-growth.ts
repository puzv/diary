"use client";

import type React from "react";
import { useCallback, useRef, useState } from "react";

import {
  feedStudyCatsAction,
  promoteCatCardAction,
  renameCompanionCatAction,
} from "@/lib/actions/companion";
import { clearClientPrefetchCache } from "@/lib/client-prefetch";
import {
  type CafeState,
  type CompanionLetter,
  type NookRoomState,
  type OwnedCompanionCat,
  type StudyFeedState,
  getStudyFeedAvailability,
} from "@/lib/nook-catalog";
import {
  simulateSandboxFeedStudy,
  simulateSandboxPromoteCat,
  simulateSandboxRenameCat,
} from "./dev-sandbox";
import { newRequestId } from "./use-nook-drag";

export function useHachimiCatGrowth({
  today,
  sandboxMode,
  fish,
  setFish,
  cats,
  setCats,
  studyCatIds,
  studyOwnedCount,
  studyFeedState,
  setStudyFeedState,
  cafeState,
  setCafeState,
  letters,
  setLetters,
  roomStateRef,
  setNowMs,
  showToast,
}: {
  today: string;
  sandboxMode: boolean;
  fish: number;
  setFish: React.Dispatch<React.SetStateAction<number>>;
  cats: OwnedCompanionCat[];
  setCats: React.Dispatch<React.SetStateAction<OwnedCompanionCat[]>>;
  studyCatIds: string[];
  studyOwnedCount: number;
  studyFeedState: StudyFeedState;
  setStudyFeedState: React.Dispatch<React.SetStateAction<StudyFeedState>>;
  cafeState: CafeState;
  setCafeState: React.Dispatch<React.SetStateAction<CafeState>>;
  letters: CompanionLetter[];
  setLetters: React.Dispatch<React.SetStateAction<CompanionLetter[]>>;
  roomStateRef: React.MutableRefObject<NookRoomState>;
  setNowMs: React.Dispatch<React.SetStateAction<number>>;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
}) {
  const [feedBusy, setFeedBusy] = useState(false);
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [renameBusy, setRenameBusy] = useState(false);

  const feedReqIdRef = useRef<string | null>(null);
  const promoteReqRef = useRef<{ catId: string; id: string } | null>(null);

  const runFeedStudy = useCallback(
    async (animateFeedStudy: (bondGain: number) => void) => {
      if (cats.length === 0) {
        animateFeedStudy(0);
        showToast("试住小猫尝了口鱼饼，打开图鉴书拆开首包即可正式结缘");
        return;
      }
      if (feedBusy) return;
      if (studyOwnedCount === 0) {
        showToast("书房暂时空着，先从图鉴书请小猫回书房再投喂吧", "error");
        return;
      }
      const liveAvailability = getStudyFeedAvailability(studyFeedState, today, Date.now());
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
          today,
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

      const reqId = feedReqIdRef.current ?? newRequestId();
      feedReqIdRef.current = reqId;
      setFeedBusy(true);
      try {
        const res = await feedStudyCatsAction(reqId);
        feedReqIdRef.current = null;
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
        showToast("投喂请求超时，请重试（不会重复扣鱼干）", "error");
      } finally {
        setFeedBusy(false);
      }
    },
    [
      cats,
      feedBusy,
      fish,
      roomStateRef,
      sandboxMode,
      setCats,
      setFish,
      setNowMs,
      setStudyFeedState,
      showToast,
      studyCatIds,
      studyFeedState,
      studyOwnedCount,
      today,
    ],
  );

  const handlePromoteCat = useCallback(
    async (catId: string): Promise<OwnedCompanionCat | null> => {
      if (promoteBusy) return null;
      if (sandboxMode) {
        const now = Date.now();
        const sim = simulateSandboxPromoteCat({
          catId,
          fish,
          cats,
          letters,
          today,
          cafeState,
          nowMs: now,
        });
        if (!sim.ok) {
          showToast(sim.toast.msg, sim.toast.tone);
          return null;
        }
        setFish(sim.fish);
        setCats(sim.cats);
        setLetters(sim.letters);
        if (sim.cafeState) setCafeState(sim.cafeState);
        setNowMs(now);
        showToast(sim.toast.msg, sim.toast.tone);
        return sim.promoted;
      }
      const reqId =
        promoteReqRef.current && promoteReqRef.current.catId === catId
          ? promoteReqRef.current.id
          : newRequestId();
      promoteReqRef.current = { catId, id: reqId };
      setPromoteBusy(true);
      try {
        const res = await promoteCatCardAction(reqId, catId);
        promoteReqRef.current = null;
        if (!res.ok) {
          showToast(res.message, "error");
          return null;
        }
        clearClientPrefetchCache();
        setFish(res.fish);
        setCats((prev) => prev.map((c) => (c.id === res.cat.id ? res.cat : c)));
        setLetters(res.letters);
        if (res.cafeState) setCafeState(res.cafeState);
        if (typeof res.serverNowMs === "number") setNowMs(res.serverNowMs);
        showToast(`恭喜！「${res.cat.name}」已装裱晋升为 ${res.nextLabel}`, "ok");
        return res.cat;
      } catch {
        showToast("装裱晋升超时，请重试（不会重复扣费）", "error");
        return null;
      } finally {
        setPromoteBusy(false);
      }
    },
    [
      cafeState,
      cats,
      fish,
      letters,
      promoteBusy,
      sandboxMode,
      setCafeState,
      setCats,
      setFish,
      setLetters,
      setNowMs,
      showToast,
      today,
    ],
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
    [cats, renameBusy, sandboxMode, setCats, showToast],
  );

  return {
    feedBusy,
    promoteBusy,
    renameBusy,
    runFeedStudy,
    handlePromoteCat,
    handleRenameCat,
  };
}
