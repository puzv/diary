"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { CatEyeState, CatPose, CatReactionPulse } from "@/components/companion/nook-cat-art";
import { isMotionEnabled } from "@/components/moments/spring";
import {
  type NookPlacedItem,
  type RoamingCatSpec,
  findCatWalkPath,
  floorToSvg,
  isFloorPointBlockedForCat,
  pickNearestWalkableCatPoint,
} from "@/lib/nook-catalog";

export type FloatingFx = {
  id: number;
  x: number;
  y: number;
  text: string;
  tone?: "pet" | "feed" | "play";
};

export type SingleCatVisual = {
  id: string;
  pose: CatPose;
  eyeState: CatEyeState;
  dir: 1 | -1;
  teaserActive: boolean;
  depthGx: number;
  depthGy: number;
  reactionPulse?: CatReactionPulse | null;
};

export type StudyCatsVisualState = {
  byId: Record<string, SingleCatVisual>;
  bowlFishVisual: number;
};

const PURR_LINES = [
  "呼噜呼噜…好喜欢被摸头",
  "蹭蹭你的手心~",
  "今天也要记得写几句话哦",
  "窗台上的阳光暖烘烘的",
];

const INITIAL_SLOTS = [
  { gx: 2.25, gy: 3.22 },
  { gx: 3.65, gy: 2.78 },
  { gx: 1.35, gy: 2.15 },
] as const;

type Waypoint = { gx: number; gy: number };

type CatSim = {
  id: string;
  name: string;
  gx: number;
  gy: number;
  waypoints: Waypoint[];
  goalKind: "idle" | "cushion" | "bowl";
  bowlTargetGx: number;
  pose: CatPose;
  dir: 1 | -1;
  happyUntil: number;
  blinkUntil: number;
  nextBlinkAt: number;
  teaserUntil: number;
  eatUntil: number;
  nextDecisionAt: number;
  reactionKind: "pet" | "feed" | null;
  reactionParity: "a" | "b";
  reactionUntil: number;
};

function pickRandomWalkableTarget(
  placed: readonly NookPlacedItem[],
  others: readonly { gx: number; gy: number }[],
): Waypoint {
  for (let attempt = 0; attempt < 28; attempt++) {
    const gx = 0.75 + Math.random() * 4.5;
    const gy = 0.8 + Math.random() * 3.1;
    if (isFloorPointBlockedForCat(placed, gx, gy)) continue;
    const tooClose = others.some((o) => Math.hypot(o.gx - gx, o.gy - gy) < 0.75);
    if (!tooClose) return { gx, gy };
  }
  return pickNearestWalkableCatPoint(placed, 2.5, 3.0);
}

function getCushionSleepCenter(cushion: NookPlacedItem): Waypoint {
  return {
    gx: (cushion.gx ?? 1.5) + 0.75,
    gy: (cushion.gy ?? 2.5) + 0.72,
  };
}

export function useStudyCats({
  cats,
  placed,
  showToast,
}: {
  cats: readonly RoamingCatSpec[];
  placed: readonly NookPlacedItem[];
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
}) {
  const catGroupMapRef = useRef<Map<string, SVGGElement>>(new Map());
  const simsRef = useRef<Map<string, CatSim>>(new Map());
  const placedRef = useRef(placed);
  const bowlFishRef = useRef(0);
  const fxSeqRef = useRef(0);
  const clearBowlTimerRef = useRef<number | null>(null);
  const fxTimersRef = useRef<Set<number>>(new Set());

  const catIdsKey = useMemo(() => cats.map((c) => `${c.id}:${c.name}`).join("|"), [cats]);

  const [visual, setVisual] = useState<StudyCatsVisualState>(() => {
    const byId: Record<string, SingleCatVisual> = {};
    cats.forEach((c, idx) => {
      const slot = INITIAL_SLOTS[idx % INITIAL_SLOTS.length];
      byId[c.id] = {
        id: c.id,
        pose: "sit",
        eyeState: "open",
        dir: idx % 2 === 0 ? 1 : -1,
        teaserActive: false,
        depthGx: slot.gx,
        depthGy: slot.gy,
      };
    });
    return { byId, bowlFishVisual: 0 };
  });

  const [fxItems, setFxItems] = useState<FloatingFx[]>([]);

  const registerCatGroupRef = useCallback((catId: string, node: SVGGElement | null) => {
    if (node) {
      catGroupMapRef.current.set(catId, node);
      const sim = simsRef.current.get(catId);
      if (sim) {
        const pt = floorToSvg(sim.gx, sim.gy);
        const yOffset = sim.pose === "sleep" ? -11 : 0;
        node.setAttribute("transform", `translate(${pt.x.toFixed(1)} ${(pt.y + yOffset).toFixed(1)})`);
      }
    } else {
      catGroupMapRef.current.delete(catId);
    }
  }, []);

  // Sync active simulation roster whenever cats list changes (0..3 co-living cats).
  useEffect(() => {
    const activeIds = new Set(cats.map((c) => c.id));
    for (const id of Array.from(simsRef.current.keys())) {
      if (!activeIds.has(id)) {
        simsRef.current.delete(id);
      }
    }

    const items = placedRef.current;
    const cushion = items.find((p) => p.kind === "cat_cushion" && p.layer === "floor");
    const now = Date.now();

    cats.forEach((cat, idx) => {
      const existing = simsRef.current.get(cat.id);
      if (existing) {
        existing.name = cat.name;
        return;
      }
      const slot = INITIAL_SLOTS[idx % INITIAL_SLOTS.length];
      let gx: number = slot.gx;
      let gy: number = slot.gy;
      let pose: CatPose = "sit";

      const cushionTaken = Array.from(simsRef.current.values()).some((s) => s.pose === "sleep");
      if (idx === 0 && cushion && !cushionTaken) {
        const c = getCushionSleepCenter(cushion);
        gx = c.gx;
        gy = c.gy;
        pose = "sleep";
      } else if (isFloorPointBlockedForCat(items, gx, gy)) {
        const safe = pickNearestWalkableCatPoint(items, gx, gy);
        gx = safe.gx;
        gy = safe.gy;
      }

      simsRef.current.set(cat.id, {
        id: cat.id,
        name: cat.name,
        gx,
        gy,
        waypoints: [],
        goalKind: pose === "sleep" ? "cushion" : "idle",
        bowlTargetGx: 4.5,
        pose,
        dir: idx % 2 === 0 ? 1 : -1,
        happyUntil: 0,
        blinkUntil: 0,
        nextBlinkAt: now + 1800 + idx * 900,
        teaserUntil: 0,
        eatUntil: 0,
        nextDecisionAt: now + 3200 + idx * 1700,
        reactionKind: null,
        reactionParity: "a",
        reactionUntil: 0,
      });
    });
  }, [catIdsKey, cats]);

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
        sim.pose = "walk";
        sim.nextDecisionAt = now + 3400;
        continue;
      }
      if (sim.pose === "sleep") {
        if (!cushion) {
          sim.pose = "sit";
        } else {
          const center = getCushionSleepCenter(cushion);
          if (Math.hypot(center.gx - sim.gx, center.gy - sim.gy) > 0.25) {
            sim.pose = "sit";
            sim.nextDecisionAt = now + 1800;
          }
        }
      }
    }
  }, [placed]);

  const spawnFx = useCallback((x: number, y: number, text: string, tone: "pet" | "feed" | "play" = "pet") => {
    const id = ++fxSeqRef.current;
    setFxItems((prev) => [...prev.slice(-6), { id, x, y, text, tone }]);
    const timerId = window.setTimeout(() => {
      fxTimersRef.current.delete(timerId);
      setFxItems((prev) => prev.filter((item) => item.id !== id));
    }, 1500);
    fxTimersRef.current.add(timerId);
  }, []);

  const petCat = useCallback(
    (catId: string) => {
      const sim = simsRef.current.get(catId);
      if (!sim) return;
      const now = Date.now();
      sim.happyUntil = now + 2600;
      if (isMotionEnabled()) {
        sim.reactionKind = "pet";
        sim.reactionParity = sim.reactionParity === "a" ? "b" : "a";
        sim.reactionUntil = now + 420;
      }
      const pt = floorToSvg(sim.gx, sim.gy);
      spawnFx(pt.x, pt.y, "💛 呼噜~", "pet");
      const line = PURR_LINES[Math.floor(Math.random() * PURR_LINES.length)];
      showToast(`${sim.name}：「${line}」`, "ok");
    },
    [showToast, spawnFx],
  );

  const triggerTeaser = useCallback(() => {
    const all = Array.from(simsRef.current.values());
    if (all.length === 0) {
      showToast("书房现在空空的，先请小猫回书房再逗猫吧");
      return;
    }
    const now = Date.now();
    const motionOn = isMotionEnabled();
    all.forEach((sim, idx) => {
      sim.teaserUntil = now + 3300 + idx * 240;
      sim.happyUntil = now + 3300 + idx * 240;
      sim.nextDecisionAt = now + 3900 + idx * 650;
      sim.waypoints = [];
      sim.goalKind = "idle";
      sim.pose = "play";
      if (motionOn) {
        sim.reactionKind = "feed";
        sim.reactionParity = sim.reactionParity === "a" ? "b" : "a";
        sim.reactionUntil = now + 380;
      }
      const pt = floorToSvg(sim.gx, sim.gy);
      spawnFx(pt.x, pt.y, idx === 0 ? "🪶 好耶！" : "✨ 扑扑！", "play");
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
          sim.goalKind = "bowl";
          sim.waypoints = findCatWalkPath(items, sim.gx, sim.gy, standSpot.gx, standSpot.gy);
          sim.pose = "walk";
          sim.eatUntil = now + 6200;
          sim.nextDecisionAt = now + 7000 + idx * 700;
          if (motionOn) {
            sim.reactionKind = "feed";
            sim.reactionParity = sim.reactionParity === "a" ? "b" : "a";
            sim.reactionUntil = now + 380;
          }
        });
        const bowlPt = floorToSvg(bowlGx, (bowl.gy ?? 2.0) + 0.72);
        spawnFx(bowlPt.x, bowlPt.y, `+${bondGain}💛 鱼饼!`, "feed");
        if (clearBowlTimerRef.current) window.clearTimeout(clearBowlTimerRef.current);
        clearBowlTimerRef.current = window.setTimeout(() => {
          bowlFishRef.current = 0;
        }, 5600);
      } else {
        // Hand-feed cleanly in place when ceramic_bowl is stashed.
        all.forEach((sim) => {
          sim.happyUntil = now + 3200;
          sim.pose = "eat";
          sim.eatUntil = now + 2600;
          sim.waypoints = [];
          if (motionOn) {
            sim.reactionKind = "feed";
            sim.reactionParity = sim.reactionParity === "a" ? "b" : "a";
            sim.reactionUntil = now + 380;
          }
          const pt = floorToSvg(sim.gx, sim.gy);
          spawnFx(pt.x, pt.y, `+${bondGain}💛 真香~`, "feed");
        });
      }
    },
    [spawnFx],
  );

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const step = (nowTs: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      const now = Date.now();
      const items = placedRef.current;
      const cushion = items.find((p) => p.kind === "cat_cushion" && p.layer === "floor");
      const allSims = Array.from(simsRef.current.values());

      for (const sim of allSims) {
        if (now > sim.nextBlinkAt) {
          sim.blinkUntil = now + 150;
          sim.nextBlinkAt = now + 2600 + Math.random() * 2600;
        }

        if (sim.teaserUntil <= now) {
          if (sim.waypoints.length > 0) {
            const nextWp = sim.waypoints[0];
            const dx = nextWp.gx - sim.gx;
            const dy = nextWp.gy - sim.gy;
            const dist = Math.hypot(dx, dy);
            const speed = sim.goalKind === "bowl" ? 1.25 : 0.86;
            if (dist <= 0.08) {
              sim.gx = nextWp.gx;
              sim.gy = nextWp.gy;
              sim.waypoints.shift();
            } else {
              sim.pose = "walk";
              if (Math.abs(dx) > 0.02) sim.dir = dx >= 0 ? 1 : -1;
              sim.gx += (dx / dist) * speed * dt;
              sim.gy += (dy / dist) * speed * dt;
            }
          } else if (sim.goalKind === "bowl" && now < sim.eatUntil) {
            sim.dir = sim.bowlTargetGx >= sim.gx ? 1 : -1;
            if (sim.pose !== "eat") {
              sim.pose = "eat";
              const pt = floorToSvg(sim.gx, sim.gy);
              spawnFx(pt.x, pt.y, "💛 真香~", "feed");
            }
          } else if (sim.pose === "eat" && now < sim.eatUntil) {
            // Keep hand-fed eating animation briefly
          } else if (now > sim.nextDecisionAt) {
            const cushionOccupied = allSims.some(
              (other) => other.id !== sim.id && (other.goalKind === "cushion" || other.pose === "sleep"),
            );
            if (cushion && !cushionOccupied && Math.random() < 0.45) {
              const center = getCushionSleepCenter(cushion);
              sim.goalKind = "cushion";
              sim.waypoints = findCatWalkPath(items, sim.gx, sim.gy, center.gx, center.gy);
              sim.nextDecisionAt = now + 6800;
            } else {
              const others = allSims.filter((o) => o.id !== sim.id);
              const target = pickRandomWalkableTarget(items, others);
              sim.goalKind = "idle";
              sim.waypoints = findCatWalkPath(items, sim.gx, sim.gy, target.gx, target.gy);
              sim.nextDecisionAt = now + 4800 + Math.random() * 2200;
            }
          } else if (
            cushion &&
            Math.hypot(
              getCushionSleepCenter(cushion).gx - sim.gx,
              getCushionSleepCenter(cushion).gy - sim.gy,
            ) < 0.16
          ) {
            sim.pose = "sleep";
          } else if (sim.pose === "walk" || sim.pose === "eat" || sim.pose === "play") {
            sim.pose = "sit";
            sim.goalKind = "idle";
          }
        }

        const el = catGroupMapRef.current.get(sim.id);
        if (el) {
          const pt = floorToSvg(sim.gx, sim.gy);
          const yOffset = sim.pose === "sleep" ? -11 : 0;
          el.setAttribute("transform", `translate(${pt.x.toFixed(1)} ${(pt.y + yOffset).toFixed(1)})`);
        }
      }

      setVisual((prev) => {
        let changed = prev.bowlFishVisual !== bowlFishRef.current;
        const prevKeys = Object.keys(prev.byId);
        if (prevKeys.length !== allSims.length) changed = true;

        const nextById: Record<string, SingleCatVisual> = {};
        for (const sim of allSims) {
          const nextEye: CatEyeState =
            sim.happyUntil > now ? "happy" : sim.blinkUntil > now ? "blink" : "open";
          const nextTeaser = sim.teaserUntil > now;
          const depthGx = Math.round(sim.gx * 10) / 10;
          const depthGy = Math.round(sim.gy * 10) / 10;
          const nextPulse: CatReactionPulse | null =
            sim.reactionKind && sim.reactionUntil > now
              ? { kind: sim.reactionKind, parity: sim.reactionParity }
              : null;
          const old = prev.byId[sim.id];
          if (
            !old ||
            old.pose !== sim.pose ||
            old.eyeState !== nextEye ||
            old.dir !== sim.dir ||
            old.teaserActive !== nextTeaser ||
            old.depthGx !== depthGx ||
            old.depthGy !== depthGy ||
            old.reactionPulse?.kind !== nextPulse?.kind ||
            old.reactionPulse?.parity !== nextPulse?.parity
          ) {
            changed = true;
          }
          nextById[sim.id] = {
            id: sim.id,
            pose: sim.pose,
            eyeState: nextEye,
            dir: sim.dir,
            teaserActive: nextTeaser,
            depthGx,
            depthGy,
            reactionPulse: nextPulse,
          };
        }

        if (!changed) return prev;
        return { byId: nextById, bowlFishVisual: bowlFishRef.current };
      });

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    const fxTimers = fxTimersRef.current;
    return () => {
      window.cancelAnimationFrame(rafId);
      if (clearBowlTimerRef.current) window.clearTimeout(clearBowlTimerRef.current);
      for (const timerId of fxTimers) {
        window.clearTimeout(timerId);
      }
      fxTimers.clear();
    };
  }, [spawnFx]);

  return {
    registerCatGroupRef,
    visual,
    fxItems,
    petCat,
    triggerTeaser,
    animateFeedStudy,
  };
}
