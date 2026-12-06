"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { CatEyeState, CatPose } from "@/components/companion/nook-cat-art";
import {
  type NookPlacedItem,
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
};

export type CatVisualState = {
  pose: CatPose;
  eyeState: CatEyeState;
  dir: 1 | -1;
  teaserActive: boolean;
  depthGx: number;
  depthGy: number;
  bowlFishVisual: number;
};

const PURR_LINES = [
  "呼噜呼噜…好喜欢被摸头",
  "蹭蹭你的手心~",
  "今天也要记得写几句话哦",
  "窗台上的阳光暖烘烘的",
];

export const INITIAL_CAT_POS = { gx: 2.25, gy: 3.22 } as const;

type Waypoint = { gx: number; gy: number };

function pickRandomWalkableTarget(placed: readonly NookPlacedItem[]): Waypoint {
  for (let attempt = 0; attempt < 24; attempt++) {
    const gx = 0.75 + Math.random() * 4.5;
    const gy = 0.8 + Math.random() * 3.1;
    if (!isFloorPointBlockedForCat(placed, gx, gy)) {
      return { gx, gy };
    }
  }
  return pickNearestWalkableCatPoint(placed, 2.5, 3.0);
}

function getCushionSleepCenter(cushion: NookPlacedItem): Waypoint {
  return {
    gx: (cushion.gx ?? 1.5) + 0.75,
    gy: (cushion.gy ?? 2.5) + 0.72,
  };
}

export function useCompanionCat({
  catName,
  placed,
  showToast,
}: {
  catName: string;
  placed: readonly NookPlacedItem[];
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
}) {
  const catGroupRef = useRef<SVGGElement | null>(null);
  const placedRef = useRef(placed);
  const fxSeqRef = useRef(0);

  const simRef = useRef({
    gx: INITIAL_CAT_POS.gx as number,
    gy: INITIAL_CAT_POS.gy as number,
    waypoints: [] as Waypoint[],
    goalKind: "idle" as "idle" | "cushion" | "bowl",
    bowlTargetGx: 4.5,
    pose: "sit" as CatPose,
    dir: 1 as 1 | -1,
    happyUntil: 0,
    blinkUntil: 0,
    nextBlinkAt: 0,
    teaserUntil: 0,
    eatUntil: 0,
    bowlFish: 0,
    nextDecisionAt: 0,
  });

  const [visual, setVisual] = useState<CatVisualState>({
    pose: "sit",
    eyeState: "open",
    dir: 1,
    teaserActive: false,
    depthGx: INITIAL_CAT_POS.gx,
    depthGy: INITIAL_CAT_POS.gy,
    bowlFishVisual: 0,
  });
  const [fxItems, setFxItems] = useState<FloatingFx[]>([]);

  useEffect(() => {
    placedRef.current = placed;
    const sim = simRef.current;

    // If furniture moved onto the cat's current spot, wake up and trot to an open spot.
    if (isFloorPointBlockedForCat(placed, sim.gx, sim.gy)) {
      const safe = pickNearestWalkableCatPoint(placed, sim.gx, sim.gy);
      sim.waypoints = [safe];
      sim.goalKind = "idle";
      sim.pose = "walk";
      sim.nextDecisionAt = Date.now() + 3600;
      return;
    }

    // If the cushion moved out from under a sleeping cat, wake gently.
    if (sim.pose === "sleep") {
      const cushion = placed.find((p) => p.kind === "cat_cushion" && p.layer === "floor");
      if (!cushion) {
        sim.pose = "sit";
      } else {
        const center = getCushionSleepCenter(cushion);
        if (Math.hypot(center.gx - sim.gx, center.gy - sim.gy) > 0.25) {
          sim.pose = "sit";
          sim.nextDecisionAt = Date.now() + 1800;
        }
      }
    }
  }, [placed]);

  const spawnFx = useCallback((x: number, y: number, text: string) => {
    const id = ++fxSeqRef.current;
    setFxItems((prev) => [...prev.slice(-4), { id, x, y, text }]);
    window.setTimeout(() => {
      setFxItems((prev) => prev.filter((item) => item.id !== id));
    }, 1500);
  }, []);

  const petCat = useCallback(() => {
    const sim = simRef.current;
    sim.happyUntil = Date.now() + 2600;
    const pt = floorToSvg(sim.gx, sim.gy);
    spawnFx(pt.x, pt.y, "💛 呼噜~");
    const line = PURR_LINES[Math.floor(Math.random() * PURR_LINES.length)];
    showToast(`${catName}：「${line}」`, "ok");
    setVisual((prev) => ({ ...prev, eyeState: "happy" }));
  }, [catName, showToast, spawnFx]);

  const triggerTeaser = useCallback(() => {
    const sim = simRef.current;
    const now = Date.now();
    sim.teaserUntil = now + 3400;
    sim.happyUntil = now + 3400;
    sim.nextDecisionAt = now + 3800;
    sim.waypoints = [];
    sim.goalKind = "idle";
    sim.pose = "play";
    const pt = floorToSvg(sim.gx, sim.gy);
    spawnFx(pt.x, pt.y, "🪶 好耶！");
    setVisual((prev) => ({ ...prev, pose: "play", eyeState: "happy", teaserActive: true }));
  }, [spawnFx]);

  const feedPreviewBowl = useCallback(() => {
    const items = placedRef.current;
    const bowl = items.find((p) => p.kind === "ceramic_bowl" && p.layer === "floor");
    if (!bowl) {
      showToast("先把「青花小鱼陶瓷碗」摆在地板上就能喂鱼饼啦", "error");
      return;
    }

    const sim = simRef.current;
    const bowlGx = (bowl.gx ?? 4.0) + 0.5;
    const bowlGy = (bowl.gy ?? 2.0) + 0.55;
    // Stand beside the bowl on a guaranteed unblocked tile (never inside the bowl).
    const standSpot = pickNearestWalkableCatPoint(items, bowlGx - 0.85, bowlGy + 0.15);

    sim.bowlFish = 3;
    sim.bowlTargetGx = bowlGx;
    sim.goalKind = "bowl";
    sim.waypoints = findCatWalkPath(items, sim.gx, sim.gy, standSpot.gx, standSpot.gy);
    sim.pose = "walk";
    sim.eatUntil = Date.now() + 6500;
    sim.nextDecisionAt = Date.now() + 7200;

    const bowlPt = floorToSvg(bowlGx, (bowl.gy ?? 2.0) + 0.72);
    spawnFx(bowlPt.x, bowlPt.y, "🐟 小鱼饼");
    showToast(`添了一小把鱼饼，${catName}小跑过来啦`, "ok");
    setVisual((prev) => ({ ...prev, pose: "walk", bowlFishVisual: 3 }));
  }, [catName, showToast, spawnFx]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let clearBowlTimer: number | null = null;
    const sim = simRef.current;

    // Start on a valid unblocked tile (or right on cat_cushion if present).
    const initialItems = placedRef.current;
    const initCushion = initialItems.find((p) => p.kind === "cat_cushion" && p.layer === "floor");
    if (initCushion && sim.nextDecisionAt === 0) {
      const c = getCushionSleepCenter(initCushion);
      sim.gx = c.gx;
      sim.gy = c.gy;
      sim.pose = "sleep";
    } else if (isFloorPointBlockedForCat(initialItems, sim.gx, sim.gy)) {
      const safe = pickNearestWalkableCatPoint(initialItems, sim.gx, sim.gy);
      sim.gx = safe.gx;
      sim.gy = safe.gy;
    }

    if (sim.nextBlinkAt === 0) sim.nextBlinkAt = Date.now() + 2400;
    if (sim.nextDecisionAt === 0) sim.nextDecisionAt = Date.now() + 3600;

    const applyTransform = () => {
      const el = catGroupRef.current;
      if (!el) return;
      const pt = floorToSvg(sim.gx, sim.gy);
      // Offset -11 centers the curled sleeping cat cleanly inside cat_cushion's (0, -13) pad.
      const yOffset = sim.pose === "sleep" ? -11 : 0;
      el.setAttribute("transform", `translate(${pt.x.toFixed(1)} ${(pt.y + yOffset).toFixed(1)})`);
    };

    applyTransform();

    const step = (nowTs: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      const now = Date.now();

      if (now > sim.nextBlinkAt) {
        sim.blinkUntil = now + 150;
        sim.nextBlinkAt = now + 2600 + Math.random() * 2400;
      }

      const items = placedRef.current;
      const cushion = items.find((p) => p.kind === "cat_cushion" && p.layer === "floor");

      if (sim.teaserUntil <= now) {
        if (sim.waypoints.length > 0) {
          const nextWp = sim.waypoints[0];
          const dx = nextWp.gx - sim.gx;
          const dy = nextWp.gy - sim.gy;
          const dist = Math.hypot(dx, dy);
          const speed = sim.goalKind === "bowl" ? 1.25 : 0.9;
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
        } else if (sim.goalKind === "bowl" && sim.bowlFish > 0 && now < sim.eatUntil) {
          sim.dir = sim.bowlTargetGx >= sim.gx ? 1 : -1;
          if (sim.pose !== "eat") {
            sim.pose = "eat";
            const pt = floorToSvg(sim.gx, sim.gy);
            spawnFx(pt.x, pt.y, "💛 真香~");
            if (clearBowlTimer) window.clearTimeout(clearBowlTimer);
            clearBowlTimer = window.setTimeout(() => {
              simRef.current.bowlFish = 0;
              simRef.current.goalKind = "idle";
              setVisual((prev) => ({ ...prev, bowlFishVisual: 0 }));
            }, 2400);
          }
        } else if (now > sim.nextDecisionAt) {
          if (cushion && Math.random() < 0.5) {
            const center = getCushionSleepCenter(cushion);
            sim.goalKind = "cushion";
            sim.waypoints = findCatWalkPath(items, sim.gx, sim.gy, center.gx, center.gy);
            sim.nextDecisionAt = now + 6200;
          } else {
            const target = pickRandomWalkableTarget(items);
            sim.goalKind = "idle";
            sim.waypoints = findCatWalkPath(items, sim.gx, sim.gy, target.gx, target.gy);
            sim.nextDecisionAt = now + 4600;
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
        }
      }

      applyTransform();

      const nextEye: CatEyeState =
        sim.happyUntil > now ? "happy" : sim.blinkUntil > now ? "blink" : "open";
      const nextTeaser = sim.teaserUntil > now;
      const quantizedGx = Math.round(sim.gx * 10) / 10;
      const quantizedGy = Math.round(sim.gy * 10) / 10;

      setVisual((prev) => {
        if (
          prev.pose === sim.pose &&
          prev.eyeState === nextEye &&
          prev.dir === sim.dir &&
          prev.teaserActive === nextTeaser &&
          prev.depthGx === quantizedGx &&
          prev.depthGy === quantizedGy &&
          prev.bowlFishVisual === sim.bowlFish
        ) {
          return prev;
        }
        return {
          pose: sim.pose,
          eyeState: nextEye,
          dir: sim.dir,
          teaserActive: nextTeaser,
          depthGx: quantizedGx,
          depthGy: quantizedGy,
          bowlFishVisual: sim.bowlFish,
        };
      });

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (clearBowlTimer) window.clearTimeout(clearBowlTimer);
    };
  }, [spawnFx]);

  return {
    catGroupRef,
    visual,
    fxItems,
    petCat,
    triggerTeaser,
    feedPreviewBowl,
  };
}
