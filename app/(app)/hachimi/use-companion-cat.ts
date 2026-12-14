"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type {
  CatEyeState,
  CatPose,
  CatReactionPulse,
  CatRigFrame,
  CatRigHandle,
} from "@/components/companion/cat-rig-types";
import { isMotionEnabled } from "@/components/moments/spring";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  NookCatalog,
  type NookPlacedItem,
  OBLIQUE_GRID,
  type RoamingCatSpec,
  type StudyCamera3D,
  findCatWalkPath,
  gridFloorToWorld,
  isFloorPointBlockedForCat,
  pickNearestWalkableCatPoint,
  project3D,
} from "@/lib/nook-catalog";

export type FloatingFx = {
  id: number;
  gx: number;
  gy: number;
  liftY: number;
  text: string;
  tone?: "pet" | "feed" | "play" | "curious";
};

export type DustPuffFx = {
  id: number;
  gx: number;
  gy: number;
};

export type FloorTapRippleFx = {
  id: number;
  gx: number;
  gy: number;
};

export type SingleCatVisual = {
  id: string;
  pose: CatPose;
  eyeState: CatEyeState;
  dir: 1 | -1;
  teaserActive: boolean;
  reactionPulse?: CatReactionPulse | null;
};

export type StudyCatsVisualState = {
  byId: Record<string, SingleCatVisual>;
  bowlFishVisual: number;
};

export function formatStudyCatStatusText({
  displayCats,
  catsVisualById,
  hasOwnedCats,
  compact = false,
}: {
  displayCats: readonly RoamingCatSpec[];
  catsVisualById: Record<string, SingleCatVisual>;
  hasOwnedCats: boolean;
  compact?: boolean;
}): string {
  const stageCopy = HACHIMI_STUDY_UI_COPY.stage;
  if (!hasOwnedCats) {
    return `${displayCats[0]?.name ?? "糯米"} · ${stageCopy.catStatusPreviewSuffix}`;
  }
  if (displayCats.length === 0) {
    return stageCopy.catStatusEmptyStudy;
  }
  if (displayCats.length > 1) {
    const names = displayCats.map((c) => c.name).join(" · ");
    return compact
      ? `${names}（${displayCats.length} 只）`
      : `${names}（${displayCats.length} 只伴读中）`;
  }
  const lead = displayCats[0];
  const vis = catsVisualById[lead.id];
  if (vis?.eyeState === "happy" && vis.pose !== "play") {
    return `${lead.name} · ${stageCopy.catStatusPurring}`;
  }
  const poseLabel =
    vis?.pose === "sleep"
      ? stageCopy.catPoses.sleep
      : vis?.pose === "eat"
        ? stageCopy.catPoses.eat
        : vis?.pose === "play"
          ? stageCopy.catPoses.play
          : vis?.pose === "groom"
            ? stageCopy.catPoses.groom
            : vis?.pose === "stretch"
              ? stageCopy.catPoses.stretch
              : vis?.pose === "walk"
                ? stageCopy.catPoses.walk
                : stageCopy.catPoses.sit;
  return `${lead.name} · ${poseLabel}`;
}

const PURR_LINES = [
  "呼噜呼噜…好喜欢被摸头",
  "蹭蹭你的手心~",
  "今天也要记得写几句话哦",
  "窗台上的阳光暖烘烘的",
];

const INITIAL_SLOTS = [
  { gx: 3.15, gy: 3.18 },
  { gx: 5.15, gy: 2.68 },
  { gx: 1.95, gy: 2.24 },
] as const;

type Waypoint = { gx: number; gy: number };

type CushionHop = {
  fromGx: number;
  fromGy: number;
  toGx: number;
  toGy: number;
  fromYOffset: number;
  toYOffset: number;
  progress: number;
  duration: number;
  landingPose: CatPose;
};

type CatSim = {
  id: string;
  name: string;
  gx: number;
  gy: number;
  vx: number;
  vy: number;
  speedNorm: number;
  walkBlend: number;
  yOffset: number;
  walkCycle: number;
  lastStepIndex: number;
  dir: 1 | -1;
  lastTurnAt: number;
  hopZ: number;
  squash: number;
  squashVel: number;
  waypoints: Waypoint[];
  goalKind: "idle" | "cushion" | "bowl" | "summon";
  bowlTargetGx: number;
  pose: CatPose;
  poseStartedAt: number;
  poseUntil: number;
  happyUntil: number;
  blinkStartAt: number;
  blinkDuration: number;
  nextBlinkAt: number;
  earLeftAt: number;
  earRightAt: number;
  lookX: number;
  lookY: number;
  lookUntil: number;
  teaserUntil: number;
  eatUntil: number;
  nextDecisionAt: number;
  onCushion: boolean;
  cushionHop: CushionHop | null;
  phaseOffset: number;
  reactionKind: "pet" | "feed" | null;
  reactionParity: "a" | "b";
  reactionUntil: number;
};

function isPointOnFlatMat(placed: readonly NookPlacedItem[], gx: number, gy: number): boolean {
  for (const item of placed) {
    if (item.layer !== "floor" || typeof item.gx !== "number" || typeof item.gy !== "number") continue;
    const spec = NookCatalog[item.kind];
    if (!spec?.isFlatMat) continue;
    const gw = spec.gw ?? 1;
    const gh = spec.gh ?? 1;
    if (
      gx >= item.gx - 0.16 &&
      gx <= item.gx + gw + 0.16 &&
      gy >= item.gy - 0.14 &&
      gy <= item.gy + gh + 0.16
    ) {
      return true;
    }
  }
  return false;
}

function getCushionSleepCenter(cushion: NookPlacedItem): Waypoint {
  return {
    gx: (cushion.gx ?? 1.5) + 0.75,
    gy: (cushion.gy ?? 2.5) + 0.72,
  };
}

function pickCushionApproachEdge(
  placed: readonly NookPlacedItem[],
  cushion: NookPlacedItem,
  fromGx: number,
  fromGy: number,
): Waypoint {
  const center = getCushionSleepCenter(cushion);
  const candidates: Waypoint[] = [
    { gx: center.gx + 0.92, gy: center.gy + 0.12 },
    { gx: center.gx - 0.92, gy: center.gy + 0.12 },
    { gx: center.gx, gy: center.gy + 0.88 },
    { gx: center.gx, gy: center.gy - 0.85 },
  ];

  let best: Waypoint | null = null;
  let bestDist = Infinity;
  for (const cand of candidates) {
    if (isFloorPointBlockedForCat(placed, cand.gx, cand.gy)) continue;
    if (isPointOnFlatMat(placed, cand.gx, cand.gy)) continue;
    const d = Math.hypot(cand.gx - fromGx, cand.gy - fromGy);
    if (d < bestDist) {
      bestDist = d;
      best = cand;
    }
  }
  return best ?? pickNearestWalkableCatPoint(placed, center.gx + 0.9, center.gy);
}

function pickRandomWalkableTarget(
  placed: readonly NookPlacedItem[],
  others: readonly { gx: number; gy: number }[],
): Waypoint {
  const maxGxSpan = Math.max(2, OBLIQUE_GRID.cols - 1.44);
  const maxGySpan = Math.max(2, OBLIQUE_GRID.rows - 1.35);
  for (let attempt = 0; attempt < 36; attempt++) {
    const gx = 0.72 + Math.random() * maxGxSpan;
    const gy = 0.75 + Math.random() * maxGySpan;
    if (isFloorPointBlockedForCat(placed, gx, gy)) continue;
    if (isPointOnFlatMat(placed, gx, gy)) continue;
    const tooClose = others.some((o) => Math.hypot(o.gx - gx, o.gy - gy) < 0.85);
    if (!tooClose) return { gx, gy };
  }
  return pickNearestWalkableCatPoint(placed, 3.8, 3.0);
}

export function useStudyCats({
  cats,
  placed,
  camera3DRef,
  showToast,
}: {
  cats: readonly RoamingCatSpec[];
  placed: readonly NookPlacedItem[];
  camera3DRef: React.RefObject<StudyCamera3D>;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
}) {
  const catGroupMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const catRigMapRef = useRef<Map<string, CatRigHandle>>(new Map());
  const simsRef = useRef<Map<string, CatSim>>(new Map());
  const placedRef = useRef(placed);
  const bowlFishRef = useRef(0);
  const fxSeqRef = useRef(0);
  const dustSeqRef = useRef(0);
  const rippleSeqRef = useRef(0);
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
      const fallback = INITIAL_SLOTS[fallbackIdx % INITIAL_SLOTS.length];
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

  const spawnFx = useCallback(
    (
      gx: number,
      gy: number,
      liftY: number,
      text: string,
      tone: "pet" | "feed" | "play" | "curious" = "pet",
    ) => {
      const id = ++fxSeqRef.current;
      setFxItems((prev) => [...prev.slice(-6), { id, gx, gy, liftY, text, tone }]);
      const timerId = window.setTimeout(() => {
        fxTimersRef.current.delete(timerId);
        setFxItems((prev) => prev.filter((item) => item.id !== id));
      }, 1500);
      fxTimersRef.current.add(timerId);
    },
    [],
  );

  const spawnDust = useCallback((gx: number, gy: number) => {
    if (!isMotionEnabled()) return;
    const id = ++dustSeqRef.current;
    setDustPuffs((prev) => [...prev.slice(-7), { id, gx, gy }]);
    const timerId = window.setTimeout(() => {
      fxTimersRef.current.delete(timerId);
      setDustPuffs((prev) => prev.filter((item) => item.id !== id));
    }, 520);
    fxTimersRef.current.add(timerId);
  }, []);

  const spawnTapRipple = useCallback((gx: number, gy: number) => {
    if (!isMotionEnabled()) return;
    const id = ++rippleSeqRef.current;
    setTapRipples((prev) => [...prev.slice(-3), { id, gx, gy }]);
    const timerId = window.setTimeout(() => {
      fxTimersRef.current.delete(timerId);
      setTapRipples((prev) => prev.filter((item) => item.id !== id));
    }, 640);
    fxTimersRef.current.add(timerId);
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
      let onCushion = false;
      let yOffset = 0;

      const cushionTaken = Array.from(simsRef.current.values()).some((s) => s.onCushion || s.pose === "sleep");
      if (idx === 0 && cushion && !cushionTaken) {
        // Start sitting nicely near the rug/cushion or gently strolling if only 1 cat so animation is immediately visible
        const safeStart = pickCushionApproachEdge(items, cushion, 2.75, 3.05);
        gx = safeStart.gx;
        gy = safeStart.gy;
        pose = "sit";
        onCushion = false;
        yOffset = 0;
      } else if (isFloorPointBlockedForCat(items, gx, gy) || isPointOnFlatMat(items, gx, gy)) {
        const safe = pickRandomWalkableTarget(items, []);
        gx = safe.gx;
        gy = safe.gy;
      }

      const dir: 1 | -1 = idx % 2 === 0 ? 1 : -1;
      simsRef.current.set(cat.id, {
        id: cat.id,
        name: cat.name,
        gx,
        gy,
        vx: 0,
        vy: 0,
        speedNorm: 0,
        walkBlend: 0,
        yOffset,
        walkCycle: idx * 1.9,
        lastStepIndex: 0,
        dir,
        lastTurnAt: 0,
        hopZ: 0,
        squash: 0,
        squashVel: 0,
        waypoints: [],
        goalKind: onCushion ? "cushion" : "idle",
        bowlTargetGx: 4.5,
        pose,
        poseStartedAt: now,
        poseUntil: 0,
        happyUntil: 0,
        blinkStartAt: 0,
        blinkDuration: 150,
        nextBlinkAt: now + 1500 + idx * 850,
        earLeftAt: now + 2600 + idx * 900,
        earRightAt: now + 4100 + idx * 1100,
        lookX: 0,
        lookY: 0,
        lookUntil: 0,
        teaserUntil: 0,
        eatUntil: 0,
        nextDecisionAt: now + 1800 + idx * 1400,
        onCushion,
        cushionHop: null,
        phaseOffset: idx * 2.13 + Math.random() * 1.2,
        reactionKind: null,
        reactionParity: "a",
        reactionUntil: 0,
      });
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

  const startHopOffCushion = useCallback(
    (sim: CatSim, items: readonly NookPlacedItem[], nextWaypoints: Waypoint[], targetGoal: CatSim["goalKind"]) => {
      const cushion = items.find((p) => p.kind === "cat_cushion" && p.layer === "floor");
      const firstWp = nextWaypoints[0];
      const edge = cushion
        ? pickCushionApproachEdge(items, cushion, firstWp?.gx ?? sim.gx + 0.9, firstWp?.gy ?? sim.gy)
        : pickNearestWalkableCatPoint(items, sim.gx, sim.gy);
      sim.onCushion = false;
      sim.goalKind = targetGoal;
      sim.waypoints = nextWaypoints;
      sim.pose = "walk";
      if (Math.abs(edge.gx - sim.gx) > 0.04) {
        sim.dir = edge.gx >= sim.gx ? 1 : -1;
      }
      sim.cushionHop = {
        fromGx: sim.gx,
        fromGy: sim.gy,
        toGx: edge.gx,
        toGy: edge.gy,
        fromYOffset: sim.yOffset,
        toYOffset: 0,
        progress: 0,
        duration: 0.34,
        landingPose: nextWaypoints.length > 0 ? "walk" : "sit",
      };
    },
    [],
  );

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

      // Prefer the closest awake cat not currently eating; fall back to any closest cat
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
        startHopOffCushion(chosen, items, path, "summon");
      } else {
        chosen.goalKind = "summon";
        chosen.waypoints = path;
        chosen.pose = "walk";
        chosen.squashVel -= 2.4;
      }
    },
    [spawnFx, spawnTapRipple, startHopOffCushion],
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
        startHopOffCushion(sim, items, [], "idle");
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
  }, [showToast, spawnFx, startHopOffCushion]);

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
            startHopOffCushion(sim, items, path, "bowl");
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
        // Hand-feed cleanly in place when ceramic_bowl is stashed.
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
    [spawnFx, startHopOffCushion],
  );

  useEffect(() => {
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
        // Natural blink scheduler
        if (now > sim.nextBlinkAt) {
          sim.blinkStartAt = now;
          sim.blinkDuration = 140 + Math.random() * 55;
          sim.nextBlinkAt = now + 2400 + Math.random() * 2900;
        }
        const blinkElapsed = now - sim.blinkStartAt;
        const blinkAmt =
          blinkElapsed >= 0 && blinkElapsed < sim.blinkDuration
            ? Math.sin((blinkElapsed / sim.blinkDuration) * Math.PI)
            : 0;

        // Independent ear twitches
        let earTwitchL = 0;
        if (now >= sim.earLeftAt) {
          const e = (now - sim.earLeftAt) / 240;
          if (e < 1) {
            earTwitchL = Math.sin(e * Math.PI * 2) * -0.22;
          } else {
            sim.earLeftAt = now + 3400 + Math.random() * 4400;
          }
        }
        let earTwitchR = 0;
        if (now >= sim.earRightAt) {
          const e = (now - sim.earRightAt) / 220;
          if (e < 1) {
            earTwitchR = Math.sin(e * Math.PI * 2) * 0.21;
          } else {
            sim.earRightAt = now + 3900 + Math.random() * 4800;
          }
        }

        // Damped spring for squash & stretch
        const springK = 140;
        const springDamp = 15;
        sim.squashVel += (-springK * sim.squash - springDamp * sim.squashVel) * dt;
        sim.squash = Math.max(-0.26, Math.min(0.28, sim.squash + sim.squashVel * dt));

        // 1. Active cushion hop arc (eliminates rim-sliding clipping!)
        if (sim.cushionHop) {
          const hop = sim.cushionHop;
          hop.progress = Math.min(1, hop.progress + dt / hop.duration);
          const p = hop.progress;
          // Smoothstep horizontal interpolation + crisp parabolic arc
          const ease = p * p * (3 - 2 * p);
          sim.gx = hop.fromGx + (hop.toGx - hop.fromGx) * ease;
          sim.gy = hop.fromGy + (hop.toGy - hop.fromGy) * ease;
          sim.yOffset = hop.fromYOffset + (hop.toYOffset - hop.fromYOffset) * ease;
          sim.hopZ = Math.sin(p * Math.PI) * 14.5;
          sim.speedNorm = 0.55;
          sim.walkCycle += dt * 7;

          if (p >= 1) {
            sim.gx = hop.toGx;
            sim.gy = hop.toGy;
            sim.yOffset = hop.toYOffset;
            sim.hopZ = 0;
            sim.cushionHop = null;
            sim.squashVel += 3.2; // soft cushioned landing squash!
            spawnDust(sim.gx, sim.gy);
            if (hop.landingPose === "sleep") {
              sim.onCushion = true;
              sim.pose = "sleep";
              sim.poseStartedAt = now;
              sim.vx = 0;
              sim.vy = 0;
              sim.speedNorm = 0;
              sim.nextDecisionAt = now + 7600 + Math.random() * 4200;
            } else {
              sim.pose = hop.landingPose;
            }
          }
        } else if (sim.teaserUntil > now) {
          // Energetic feather-teaser pounce hops!
          sim.pose = "play";
          sim.vx *= Math.max(0, 1 - dt * 10);
          sim.vy *= Math.max(0, 1 - dt * 10);
          sim.speedNorm = 0;
          const playCycle = ((now - sim.poseStartedAt) / 680) % 1;
          sim.hopZ = Math.max(0, Math.sin(playCycle * Math.PI)) * 12;
        } else {
          sim.hopZ = Math.max(0, sim.hopZ - dt * 45);

          if (sim.waypoints.length > 0) {
            const nextWp = sim.waypoints[0];
            const finalWp = sim.waypoints[sim.waypoints.length - 1];
            const dx = nextWp.gx - sim.gx;
            const dy = nextWp.gy - sim.gy;
            const dist = Math.hypot(dx, dy);
            const distToFinal = Math.hypot(finalWp.gx - sim.gx, finalWp.gy - sim.gy);

            const maxSpeed =
              sim.goalKind === "bowl" || sim.goalKind === "summon" ? 1.32 : 0.88;
            // Smooth deceleration approaching the final target
            const decelFactor = Math.min(1, Math.max(0.28, distToFinal / 0.62));
            const targetSpeed = maxSpeed * decelFactor;

            if (dist <= 0.085) {
              sim.gx = nextWp.gx;
              sim.gy = nextWp.gy;
              sim.waypoints.shift();

              // Arrived at cushion edge -> hop cleanly into cushion hollow!
              if (sim.waypoints.length === 0 && sim.goalKind === "cushion" && cushion) {
                const center = getCushionSleepCenter(cushion);
                if (Math.abs(center.gx - sim.gx) > 0.04) {
                  sim.dir = center.gx >= sim.gx ? 1 : -1;
                }
                sim.cushionHop = {
                  fromGx: sim.gx,
                  fromGy: sim.gy,
                  toGx: center.gx,
                  toGy: center.gy,
                  fromYOffset: sim.yOffset,
                  toYOffset: -11,
                  progress: 0,
                  duration: 0.36,
                  landingPose: "sleep",
                };
              } else if (sim.waypoints.length === 0 && sim.goalKind === "summon") {
                sim.pose = "sit";
                sim.poseStartedAt = now;
                sim.goalKind = "idle";
                sim.happyUntil = now + 1800;
                sim.squashVel += 2.4;
                spawnFx(sim.gx, sim.gy, -sim.yOffset, "♪ 喵~", "curious");
              }
            } else {
              sim.pose = "walk";
              const desiredVx = (dx / dist) * targetSpeed;
              const desiredVy = (dy / dist) * targetSpeed;
              // Smooth velocity steering (ease-in / curved corner transitions)
              const accelRate = Math.min(1, dt * 8.2);
              sim.vx += (desiredVx - sim.vx) * accelRate;
              sim.vy += (desiredVy - sim.vy) * accelRate;

              // Direction hysteresis + turn cooldown prevents rapid flipping during vertical/diagonal walks
              const absVx = Math.abs(sim.vx);
              const absVy = Math.abs(sim.vy);
              if (absVx > 0.14 && absVx > absVy * 0.28 && now - sim.lastTurnAt > 240) {
                const nextDir: 1 | -1 = sim.vx >= 0 ? 1 : -1;
                if (nextDir !== sim.dir) {
                  sim.dir = nextDir;
                  sim.lastTurnAt = now;
                  sim.squashVel += 2.2; // crisp elastic turn anticipation pulse (never flattens!)
                }
              }

              const prevGx = sim.gx;
              const prevGy = sim.gy;
              sim.gx += sim.vx * dt;
              sim.gy += sim.vy * dt;

              const traveled = Math.hypot(sim.gx - prevGx, sim.gy - prevGy);
              const curSpeed = Math.hypot(sim.vx, sim.vy);
              sim.speedNorm = Math.min(1, curSpeed / 1.25);

              // Advance walk phase strictly proportional to real ground movement
              sim.walkCycle += traveled * 12.2;
              const stepIdx = Math.floor(sim.walkCycle / Math.PI);
              if (stepIdx !== sim.lastStepIndex) {
                sim.lastStepIndex = stepIdx;
                if (sim.speedNorm > 0.62) {
                  spawnDust(sim.gx - sim.dir * 0.14, sim.gy);
                }
              }

              // Gently lift if an intermediate path segment passes over a flat cushion
              const overMat = isPointOnFlatMat(items, sim.gx, sim.gy);
              const targetYOff = overMat ? -8 : 0;
              sim.yOffset += (targetYOff - sim.yOffset) * Math.min(1, dt * 11);
            }
          } else {
            // Decelerate smoothly to rest
            sim.vx *= Math.max(0, 1 - dt * 11);
            sim.vy *= Math.max(0, 1 - dt * 11);
            sim.speedNorm = Math.max(0, sim.speedNorm - dt * 4.5);

            if (sim.goalKind === "bowl" && now < sim.eatUntil) {
              sim.dir = sim.bowlTargetGx >= sim.gx ? 1 : -1;
              if (sim.pose !== "eat") {
                sim.pose = "eat";
                sim.poseStartedAt = now;
                spawnFx(sim.gx, sim.gy, -sim.yOffset, "💛 真香~", "feed");
              }
            } else if (sim.pose === "eat" && now < sim.eatUntil) {
              // Continue eating happily
            } else if ((sim.pose === "groom" || sim.pose === "stretch") && now < sim.poseUntil) {
              // Complete timed micro-action gracefully
            } else if (now > sim.nextDecisionAt) {
              const cushionOccupied = allSims.some(
                (other) =>
                  other.id !== sim.id &&
                  (other.goalKind === "cushion" || other.onCushion || other.pose === "sleep"),
              );

              if (sim.onCushion && sim.pose === "sleep") {
                // Wake from cushion -> hop cleanly off, then stroll
                const others = allSims.filter((o) => o.id !== sim.id);
                const target = pickRandomWalkableTarget(items, others);
                const path = findCatWalkPath(items, sim.gx, sim.gy, target.gx, target.gy);
                startHopOffCushion(sim, items, path, "idle");
                sim.nextDecisionAt = now + 5400 + Math.random() * 2600;
              } else {
                const roll = Math.random();
                if (roll < 0.22 && sim.pose !== "groom") {
                  // Sit and groom cheek/paw
                  sim.pose = "groom";
                  sim.poseStartedAt = now;
                  sim.poseUntil = now + 2600 + Math.random() * 1100;
                  sim.nextDecisionAt = sim.poseUntil + 2200 + Math.random() * 1800;
                  sim.goalKind = "idle";
                } else if (roll < 0.38 && sim.pose !== "stretch") {
                  // Long satisfying feline stretch!
                  sim.pose = "stretch";
                  sim.poseStartedAt = now;
                  sim.poseUntil = now + 2200 + Math.random() * 650;
                  sim.nextDecisionAt = sim.poseUntil + 2000 + Math.random() * 1800;
                  sim.goalKind = "idle";
                } else if (cushion && !cushionOccupied && roll < 0.64) {
                  // Walk to cushion approach edge, then hop in to curl & sleep
                  const edge = pickCushionApproachEdge(items, cushion, sim.gx, sim.gy);
                  sim.goalKind = "cushion";
                  sim.waypoints = findCatWalkPath(items, sim.gx, sim.gy, edge.gx, edge.gy);
                  sim.nextDecisionAt = now + 8200;
                } else {
                  // Leisurely stroll to a clean non-cushion spot
                  const others = allSims.filter((o) => o.id !== sim.id);
                  const target = pickRandomWalkableTarget(items, others);
                  sim.goalKind = "idle";
                  sim.waypoints = findCatWalkPath(items, sim.gx, sim.gy, target.gx, target.gy);
                  sim.nextDecisionAt = now + 4600 + Math.random() * 2600;
                }
              }
            } else if (
              sim.pose === "walk" ||
              sim.pose === "eat" ||
              sim.pose === "play" ||
              sim.pose === "groom" ||
              sim.pose === "stretch"
            ) {
              sim.pose = "sit";
              sim.poseStartedAt = now;
              sim.goalKind = "idle";
              sim.squashVel += 1.4;
            }
          }
        }

        // Smooth sit <-> walk posture blend so transitions never snap abruptly
        const targetWalkBlend =
          sim.pose === "walk" || sim.speedNorm > 0.1 || Boolean(sim.cushionHop) ? 1 : 0;
        const blendRate = motionOn ? 9.5 : 40;
        sim.walkBlend += (targetWalkBlend - sim.walkBlend) * Math.min(1, dt * blendRate);

        // Idle curious gaze drift
        if (now > sim.lookUntil) {
          sim.lookX = (Math.random() - 0.5) * 0.5;
          sim.lookY = (Math.random() - 0.4) * 0.35;
          sim.lookUntil = now + 2600 + Math.random() * 2400;
        }

        // Imperatively update 2.5D projected cat standee DOM wrapper (60fps, zero React churn)
        const el = catGroupMapRef.current.get(sim.id);
        if (el) {
          const w = gridFloorToWorld(sim.gx, sim.gy, -sim.yOffset);
          const proj = project3D(w.x, w.y, w.z, camera3DRef.current);
          const overMat = sim.onCushion || isPointOnFlatMat(items, sim.gx, sim.gy);
          el.style.transform = `translate3d(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px, 0) scale(${proj.scale.toFixed(4)})`;
          el.style.zIndex = String(Math.round(3000 - proj.depth + (overMat ? 24 : 4)));
        }

        // Imperatively drive 60fps skeletal rig if registered for this cat
        const rigHandle = catRigMapRef.current.get(sim.id);
        if (rigHandle) {
          const nextEye: CatEyeState =
            sim.happyUntil > now ? "happy" : blinkAmt > 0.55 ? "blink" : "open";
          const duration = Math.max(600, sim.poseUntil - sim.poseStartedAt);
          const posePhase =
            sim.pose === "groom" || sim.pose === "stretch"
              ? Math.max(0, Math.min(1, (now - sim.poseStartedAt) / duration))
              : ((now - sim.poseStartedAt) / 1000) % 1;

          const frame: CatRigFrame = {
            time: nowTs / 1000 + sim.phaseOffset,
            pose: sim.pose,
            eyeState: nextEye,
            dir: sim.dir,
            speedNorm: sim.speedNorm,
            walkBlend: sim.walkBlend,
            walkCycle: sim.walkCycle,
            hopZ: sim.hopZ,
            squash: sim.squash,
            blinkAmt,
            earTwitchL,
            earTwitchR,
            lookX: sim.lookX,
            lookY: sim.lookY,
            posePhase,
            onCushion: sim.onCushion,
            reducedMotion: !motionOn,
          };
          rigHandle.apply(frame);
        }
      }

      setVisual((prev) => {
        let changed = prev.bowlFishVisual !== bowlFishRef.current;
        const prevKeys = Object.keys(prev.byId);
        if (prevKeys.length !== allSims.length) changed = true;

        const nextById: Record<string, SingleCatVisual> = {};
        for (const sim of allSims) {
          // Rigged cats (StudyRiveCat) consume 60fps blink & facing imperatively via registerRigHandle;
          // skipping transient blink/dir churn here avoids full HachimiShell React tree re-renders.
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
  }, [camera3DRef, spawnDust, spawnFx, startHopOffCushion]);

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
