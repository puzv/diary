"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type {
  CatEyeState,
  CatReactionPulse,
  CatRigHandle,
} from "@/components/companion/cat-rig-types";
import { isMotionEnabled } from "@/components/moments/spring";
import {
  type NookPlacedItem,
  type RoamingCatSpec,
  type StudyCamera3D,
  findCatWalkPath,
  gridFloorToWorld,
  isFloorPointBlockedForCat,
  pickNearestWalkableCatPoint,
  project3D,
} from "@/lib/nook-catalog";
import {
  type CatSim,
  type DustPuffFx,
  type FloatingFx,
  type FloorTapRippleFx,
  INITIAL_CAT_SLOTS,
  PURR_LINES,
  type SingleCatVisual,
  type StudyCatsVisualState,
  type Waypoint,
  createCatSim,
  formatStudyCatStatusText,
  getCushionSleepCenter,
  isPointOnFlatMat,
  pickCushionApproachEdge,
  startCatHopOffCushion,
  stepSingleCatSim,
} from "./study-cat-sim";

export {
  formatStudyCatStatusText,
  type DustPuffFx,
  type FloatingFx,
  type FloorTapRippleFx,
  type SingleCatVisual,
  type StudyCatsVisualState,
};

export function useStudyCats({
  cats,
  placed,
  camera3DRef,
  showToast,
  paused = false,
}: {
  cats: readonly RoamingCatSpec[];
  placed: readonly NookPlacedItem[];
  camera3DRef: React.RefObject<StudyCamera3D>;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
  paused?: boolean;
}) {
  const catGroupMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const catRigMapRef = useRef<Map<string, CatRigHandle>>(new Map());
  const simsRef = useRef<Map<string, CatSim>>(new Map());
  const placedRef = useRef(placed);
  const bowlFishRef = useRef(0);
  const seqRef = useRef({ fx: 0, dust: 0, ripple: 0 });
  const clearBowlTimerRef = useRef<number | null>(null);
  const fxTimersRef = useRef<Set<number>>(new Set());

  const catIdsKey = useMemo(() => cats.map((c) => `${c.id}:${c.name}`).join("|"), [cats]);

  const [visual, setVisual] = useState<StudyCatsVisualState>(() => {
    const byId: Record<string, SingleCatVisual> = {};
    cats.forEach((c, idx) => {
      byId[c.id] = {
        id: c.id,
        pose: "sit",
        eyeState: "open",
        dir: idx % 2 === 0 ? 1 : -1,
        teaserActive: false,
      };
    });
    return { byId, bowlFishVisual: 0 };
  });

  const [fxItems, setFxItems] = useState<FloatingFx[]>([]);
  const [dustPuffs, setDustPuffs] = useState<DustPuffFx[]>([]);
  const [tapRipples, setTapRipples] = useState<FloorTapRippleFx[]>([]);

  const applyCatDomTransform = useCallback(
    (catId: string, node: HTMLDivElement, cam: StudyCamera3D, fallbackIdx = 0) => {
      const sim = simsRef.current.get(catId);
      const fallback = INITIAL_CAT_SLOTS[fallbackIdx % INITIAL_CAT_SLOTS.length];
      const gx = sim ? sim.gx : fallback.gx;
      const gy = sim ? sim.gy : fallback.gy;
      const yOffset = sim ? sim.yOffset : 0;
      const w = gridFloorToWorld(gx, gy, -yOffset);
      const proj = project3D(w.x, w.y, w.z, cam);
      const overMat = Boolean(sim?.onCushion) || isPointOnFlatMat(placedRef.current, gx, gy);
      node.style.transform = `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0) scale(${proj.scale.toFixed(4)})`;
      node.style.zIndex = String(Math.round(3000 - proj.depth + (overMat ? 24 : 4)));
    },
    [],
  );

  const syncCatsNow = useCallback(
    (cam?: StudyCamera3D) => {
      const activeCam = cam ?? camera3DRef.current;
      let idx = 0;
      for (const [catId, node] of catGroupMapRef.current.entries()) {
        applyCatDomTransform(catId, node, activeCam, idx);
        idx++;
      }
    },
    [applyCatDomTransform, camera3DRef],
  );

  const registerCatGroupRef = useCallback(
    (catId: string, node: HTMLDivElement | null, fallbackIdx = 0) => {
      if (node) {
        catGroupMapRef.current.set(catId, node);
        applyCatDomTransform(catId, node, camera3DRef.current, fallbackIdx);
      } else {
        catGroupMapRef.current.delete(catId);
      }
    },
    [applyCatDomTransform, camera3DRef],
  );

  const registerCatRigHandle = useCallback((catId: string, handle: CatRigHandle | null) => {
    if (handle) {
      catRigMapRef.current.set(catId, handle);
    } else {
      catRigMapRef.current.delete(catId);
    }
  }, []);

  const scheduleFxCleanup = useCallback((fn: () => void, ms: number) => {
    const timerId = window.setTimeout(() => {
      fxTimersRef.current.delete(timerId);
      fn();
    }, ms);
    fxTimersRef.current.add(timerId);
  }, []);

  const spawnFx = useCallback(
    (
      gx: number,
      gy: number,
      liftY: number,
      text: string,
      tone: "pet" | "feed" | "play" | "curious" = "pet",
    ) => {
      const id = ++seqRef.current.fx;
      setFxItems((prev) => [...prev.slice(-6), { id, gx, gy, liftY, text, tone }]);
      scheduleFxCleanup(() => setFxItems((prev) => prev.filter((item) => item.id !== id)), 1500);
    },
    [scheduleFxCleanup],
  );

  const spawnDust = useCallback(
    (gx: number, gy: number) => {
      if (!isMotionEnabled()) return;
      const id = ++seqRef.current.dust;
      setDustPuffs((prev) => [...prev.slice(-7), { id, gx, gy }]);
      scheduleFxCleanup(() => setDustPuffs((prev) => prev.filter((item) => item.id !== id)), 520);
    },
    [scheduleFxCleanup],
  );

  const spawnTapRipple = useCallback(
    (gx: number, gy: number) => {
      if (!isMotionEnabled()) return;
      const id = ++seqRef.current.ripple;
      setTapRipples((prev) => [...prev.slice(-3), { id, gx, gy }]);
      scheduleFxCleanup(() => setTapRipples((prev) => prev.filter((item) => item.id !== id)), 640);
    },
    [scheduleFxCleanup],
  );

  // Sync active simulation roster whenever cats list changes (0..3 co-living cats).
  useEffect(() => {
    const activeIds = new Set(cats.map((c) => c.id));
    for (const id of Array.from(simsRef.current.keys())) {
      if (!activeIds.has(id)) {
        simsRef.current.delete(id);
      }
    }

    const items = placedRef.current;
    const now = Date.now();
    cats.forEach((cat, idx) => {
      const existing = simsRef.current.get(cat.id);
      if (existing) {
        existing.name = cat.name;
        return;
      }
      simsRef.current.set(
        cat.id,
        createCatSim(cat, idx, items, Array.from(simsRef.current.values()), now),
      );
    });

    syncCatsNow();
  }, [catIdsKey, cats, syncCatsNow]);

  // React to furniture layout edits so cats politely step aside if covered.
  useEffect(() => {
    placedRef.current = placed;
    const cushion = placed.find((p) => p.kind === "cat_cushion" && p.layer === "floor");
    const now = Date.now();

    for (const sim of simsRef.current.values()) {
      if (isFloorPointBlockedForCat(placed, sim.gx, sim.gy)) {
        const safe = pickNearestWalkableCatPoint(placed, sim.gx, sim.gy);
        sim.waypoints = [safe];
        sim.goalKind = "idle";
        sim.onCushion = false;
        sim.cushionHop = null;
        sim.yOffset = 0;
        sim.pose = "walk";
        sim.nextDecisionAt = now + 3400;
        continue;
      }
      if (sim.onCushion || sim.pose === "sleep") {
        if (!cushion) {
          sim.pose = "sit";
          sim.onCushion = false;
          sim.yOffset = 0;
          sim.cushionHop = null;
        } else {
          const center = getCushionSleepCenter(cushion);
          if (Math.hypot(center.gx - sim.gx, center.gy - sim.gy) > 0.25) {
            sim.pose = "sit";
            sim.onCushion = false;
            sim.yOffset = 0;
            sim.cushionHop = null;
            sim.nextDecisionAt = now + 1800;
          }
        }
      }
    }
  }, [placed]);

  const petCat = useCallback(
    (catId: string) => {
      const sim = simsRef.current.get(catId);
      if (!sim) return;
      const now = Date.now();
      sim.happyUntil = now + 1150;
      sim.lookX = 0.25;
      sim.lookY = -0.35;
      sim.lookUntil = now + 2200;
      if (isMotionEnabled()) {
        sim.squashVel += 3.8;
        sim.reactionKind = "pet";
        sim.reactionParity = sim.reactionParity === "a" ? "b" : "a";
        sim.reactionUntil = now + 420;
      }
      spawnFx(sim.gx, sim.gy, -sim.yOffset, "💛 呼噜~", "pet");
      const line = PURR_LINES[Math.floor(Math.random() * PURR_LINES.length)];
      showToast(`${sim.name}：「${line}」`, "ok");
    },
    [showToast, spawnFx],
  );

  const summonCatToFloor = useCallback(
    (gx: number, gy: number) => {
      const all = Array.from(simsRef.current.values());
      if (all.length === 0) return;

      const items = placedRef.current;
      let target: Waypoint = { gx, gy };
      if (isFloorPointBlockedForCat(items, gx, gy) || isPointOnFlatMat(items, gx, gy)) {
        const nearest = pickNearestWalkableCatPoint(items, gx, gy);
        if (isPointOnFlatMat(items, nearest.gx, nearest.gy)) {
          const cushion = items.find((p) => p.kind === "cat_cushion" && p.layer === "floor");
          target = cushion ? pickCushionApproachEdge(items, cushion, gx, gy) : nearest;
        } else {
          target = nearest;
        }
      }

      spawnTapRipple(target.gx, target.gy);

      const candidates = all.filter((s) => s.pose !== "eat" && s.pose !== "sleep");
      const pool = candidates.length > 0 ? candidates : all.filter((s) => s.pose !== "eat");
      if (pool.length === 0) return;

      let chosen = pool[0];
      let bestDist = Infinity;
      for (const c of pool) {
        const d = Math.hypot(c.gx - target.gx, c.gy - target.gy);
        if (d < bestDist) {
          bestDist = d;
          chosen = c;
        }
      }

      const now = Date.now();
      chosen.teaserUntil = 0;
      chosen.poseUntil = 0;
      chosen.lookX = target.gx >= chosen.gx ? 0.55 : -0.55;
      chosen.lookY = 0.1;
      chosen.lookUntil = now + 2600;
      chosen.nextDecisionAt = now + 5200 + Math.random() * 2200;

      if (bestDist < 0.35) {
        chosen.happyUntil = now + 1800;
        chosen.squashVel += 2.6;
        spawnFx(chosen.gx, chosen.gy, -chosen.yOffset, "♪ 喵?", "curious");
        return;
      }

      const path = findCatWalkPath(items, chosen.gx, chosen.gy, target.gx, target.gy);
      spawnFx(chosen.gx, chosen.gy, -chosen.yOffset, "?", "curious");

      if (chosen.onCushion) {
        startCatHopOffCushion(chosen, items, path, "summon");
      } else {
        chosen.goalKind = "summon";
        chosen.waypoints = path;
        chosen.pose = "walk";
        chosen.squashVel -= 2.4;
      }
    },
    [spawnFx, spawnTapRipple],
  );

  const triggerTeaser = useCallback(() => {
    const all = Array.from(simsRef.current.values());
    if (all.length === 0) {
      showToast("书房现在空空的，先请小猫回书房再逗猫吧");
      return;
    }
    const now = Date.now();
    const motionOn = isMotionEnabled();
    const items = placedRef.current;
    all.forEach((sim, idx) => {
      if (sim.onCushion) {
        startCatHopOffCushion(sim, items, [], "idle");
      }
      sim.teaserUntil = now + 3400 + idx * 240;
      sim.nextDecisionAt = now + 4200 + idx * 650;
      sim.waypoints = [];
      sim.goalKind = "idle";
      sim.pose = "play";
      sim.poseStartedAt = now;
      sim.lookX = 0.45;
      sim.lookY = -0.55;
      sim.lookUntil = now + 3400;
      if (motionOn) {
        sim.squashVel -= 3.4;
        sim.reactionKind = "feed";
        sim.reactionParity = sim.reactionParity === "a" ? "b" : "a";
        sim.reactionUntil = now + 380;
      }
      spawnFx(sim.gx, sim.gy, -sim.yOffset, idx === 0 ? "🪶 好耶！" : "✨ 扑扑！", "play");
    });
  }, [showToast, spawnFx]);

  const animateFeedStudy = useCallback(
    (bondGain: number) => {
      const items = placedRef.current;
      const bowl = items.find((p) => p.kind === "ceramic_bowl" && p.layer === "floor");
      const all = Array.from(simsRef.current.values());
      const now = Date.now();
      const motionOn = isMotionEnabled();

      if (bowl) {
        const bowlGx = (bowl.gx ?? 4.0) + 0.5;
        const bowlGy = (bowl.gy ?? 2.0) + 0.55;
        const offsets = [
          { dx: -0.85, dy: 0.15 },
          { dx: 0.85, dy: 0.2 },
          { dx: -0.1, dy: 0.85 },
        ];
        bowlFishRef.current = 3;
        all.forEach((sim, idx) => {
          const off = offsets[idx % offsets.length];
          const standSpot = pickNearestWalkableCatPoint(items, bowlGx + off.dx, bowlGy + off.dy);
          sim.bowlTargetGx = bowlGx;
          sim.eatUntil = now + 6200;
          sim.nextDecisionAt = now + 7200 + idx * 700;
          const path = findCatWalkPath(items, sim.gx, sim.gy, standSpot.gx, standSpot.gy);
          if (sim.onCushion) {
            startCatHopOffCushion(sim, items, path, "bowl");
          } else {
            sim.goalKind = "bowl";
            sim.waypoints = path;
            sim.pose = "walk";
          }
          if (motionOn) {
            sim.squashVel -= 2.8;
            sim.reactionKind = "feed";
            sim.reactionParity = sim.reactionParity === "a" ? "b" : "a";
            sim.reactionUntil = now + 380;
          }
        });
        spawnFx(bowlGx, (bowl.gy ?? 2.0) + 0.62, 10, `+${bondGain}💛 鱼饼!`, "feed");
        if (clearBowlTimerRef.current) window.clearTimeout(clearBowlTimerRef.current);
        clearBowlTimerRef.current = window.setTimeout(() => {
          bowlFishRef.current = 0;
        }, 5600);
      } else {
        all.forEach((sim) => {
          sim.happyUntil = now + 3200;
          sim.pose = "eat";
          sim.poseStartedAt = now;
          sim.eatUntil = now + 2800;
          sim.waypoints = [];
          if (motionOn) {
            sim.squashVel += 2.6;
            sim.reactionKind = "feed";
            sim.reactionParity = sim.reactionParity === "a" ? "b" : "a";
            sim.reactionUntil = now + 380;
          }
          spawnFx(sim.gx, sim.gy, -sim.yOffset, `+${bondGain}💛 真香~`, "feed");
        });
      }
    },
    [spawnFx],
  );

  const hasCats = cats.length > 0;

  useEffect(() => {
    const fxTimers = fxTimersRef.current;
    return () => {
      if (clearBowlTimerRef.current) window.clearTimeout(clearBowlTimerRef.current);
      for (const timerId of fxTimers) {
        window.clearTimeout(timerId);
      }
      fxTimers.clear();
    };
  }, []);

  useEffect(() => {
    if (paused || !hasCats) return;

    syncCatsNow();
    let rafId = 0;
    let lastTs = performance.now();

    const step = (nowTs: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      const now = Date.now();
      const motionOn = isMotionEnabled();
      const items = placedRef.current;
      const cushion = items.find((p) => p.kind === "cat_cushion" && p.layer === "floor");
      const allSims = Array.from(simsRef.current.values());

      for (const sim of allSims) {
        const frame = stepSingleCatSim(sim, {
          dt,
          now,
          nowTs,
          motionOn,
          items,
          cushion,
          allSims,
          spawnDust,
          spawnFx,
        });

        const el = catGroupMapRef.current.get(sim.id);
        if (el) {
          const w = gridFloorToWorld(sim.gx, sim.gy, -sim.yOffset);
          const proj = project3D(w.x, w.y, w.z, camera3DRef.current);
          const overMat = sim.onCushion || isPointOnFlatMat(items, sim.gx, sim.gy);
          el.style.transform = `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0) scale(${proj.scale.toFixed(4)})`;
          el.style.zIndex = String(Math.round(3000 - proj.depth + (overMat ? 24 : 4)));
        }

        catRigMapRef.current.get(sim.id)?.apply(frame);
      }

      setVisual((prev) => {
        let changed = prev.bowlFishVisual !== bowlFishRef.current;
        if (Object.keys(prev.byId).length !== allSims.length) changed = true;

        const nextById: Record<string, SingleCatVisual> = {};
        for (const sim of allSims) {
          const hasImperativeRig = catRigMapRef.current.has(sim.id);
          const blinkActive =
            !hasImperativeRig &&
            now - sim.blinkStartAt >= 0 &&
            now - sim.blinkStartAt < sim.blinkDuration;
          const nextEye: CatEyeState =
            sim.happyUntil > now ? "happy" : blinkActive ? "blink" : "open";
          const nextTeaser = sim.teaserUntil > now;
          const nextPulse: CatReactionPulse | null =
            sim.reactionKind && sim.reactionUntil > now
              ? { kind: sim.reactionKind, parity: sim.reactionParity }
              : null;
          const old = prev.byId[sim.id];
          const nextDir: 1 | -1 = hasImperativeRig && old ? old.dir : sim.dir;
          if (
            !old ||
            old.pose !== sim.pose ||
            old.eyeState !== nextEye ||
            old.dir !== nextDir ||
            old.teaserActive !== nextTeaser ||
            old.reactionPulse?.kind !== nextPulse?.kind ||
            old.reactionPulse?.parity !== nextPulse?.parity
          ) {
            changed = true;
          }
          nextById[sim.id] = {
            id: sim.id,
            pose: sim.pose,
            eyeState: nextEye,
            dir: nextDir,
            teaserActive: nextTeaser,
            reactionPulse: nextPulse,
          };
        }

        if (!changed) return prev;
        return { byId: nextById, bowlFishVisual: bowlFishRef.current };
      });

      rafId = window.requestAnimationFrame(step);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (rafId === 0) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(step);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    if (!document.hidden) {
      rafId = window.requestAnimationFrame(step);
    }

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
  }, [camera3DRef, hasCats, paused, spawnDust, spawnFx, syncCatsNow]);

  return {
    registerCatGroupRef,
    registerCatRigHandle,
    syncCatsNow,
    visual,
    fxItems,
    dustPuffs,
    tapRipples,
    petCat,
    summonCatToFloor,
    triggerTeaser,
    animateFeedStudy,
  };
}
