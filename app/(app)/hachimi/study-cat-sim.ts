import type {
  CatEyeState,
  CatPose,
  CatReactionPulse,
  CatRigFrame,
} from "../../../components/companion/cat-rig-types.ts";
import { HACHIMI_STUDY_UI_COPY } from "../../../lib/copy/hachimi.ts";
import {
  NookCatalog,
  type NookPlacedItem,
  OBLIQUE_GRID,
  type RoamingCatSpec,
  findCatWalkPath,
  isFloorPointBlockedForCat,
  pickNearestWalkableCatPoint,
} from "../../../lib/nook-catalog.ts";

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

export type Waypoint = { gx: number; gy: number };

export type CushionHop = {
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

export type CatSim = {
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

export const PURR_LINES = [
  "呼噜呼噜…好喜欢被摸头",
  "蹭蹭你的手心~",
  "今天也要记得写几句话哦",
  "窗台上的阳光暖烘烘的",
] as const;

export const INITIAL_CAT_SLOTS = [
  { gx: 3.15, gy: 3.18 },
  { gx: 5.15, gy: 2.68 },
  { gx: 1.95, gy: 2.24 },
] as const;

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

export function isPointOnFlatMat(placed: readonly NookPlacedItem[], gx: number, gy: number): boolean {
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

export function getCushionSleepCenter(cushion: NookPlacedItem): Waypoint {
  return {
    gx: (cushion.gx ?? 1.5) + 0.75,
    gy: (cushion.gy ?? 2.5) + 0.72,
  };
}

export function pickCushionApproachEdge(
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

export function createCatSim(
  cat: Pick<RoamingCatSpec, "id" | "name">,
  idx: number,
  items: readonly NookPlacedItem[],
  existingSims: readonly CatSim[],
  now: number,
): CatSim {
  const cushion = items.find((p) => p.kind === "cat_cushion" && p.layer === "floor");
  const slot = INITIAL_CAT_SLOTS[idx % INITIAL_CAT_SLOTS.length];
  let gx: number = slot.gx;
  let gy: number = slot.gy;
  const pose: CatPose = "sit";
  const onCushion = false;
  const yOffset = 0;

  const cushionTaken = existingSims.some((s) => s.onCushion || s.pose === "sleep");
  if (idx === 0 && cushion && !cushionTaken) {
    const safeStart = pickCushionApproachEdge(items, cushion, 2.75, 3.05);
    gx = safeStart.gx;
    gy = safeStart.gy;
  } else if (isFloorPointBlockedForCat(items, gx, gy) || isPointOnFlatMat(items, gx, gy)) {
    const safe = pickRandomWalkableTarget(items, []);
    gx = safe.gx;
    gy = safe.gy;
  }

  return {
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
    dir: idx % 2 === 0 ? 1 : -1,
    lastTurnAt: 0,
    hopZ: 0,
    squash: 0,
    squashVel: 0,
    waypoints: [],
    goalKind: "idle",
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
  };
}

export function startCatHopOffCushion(
  sim: CatSim,
  items: readonly NookPlacedItem[],
  nextWaypoints: Waypoint[],
  targetGoal: CatSim["goalKind"],
): void {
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
}

export function stepSingleCatSim(
  sim: CatSim,
  ctx: {
    dt: number;
    now: number;
    nowTs: number;
    motionOn: boolean;
    items: readonly NookPlacedItem[];
    cushion: NookPlacedItem | undefined;
    allSims: readonly CatSim[];
    spawnDust: (gx: number, gy: number) => void;
    spawnFx: (
      gx: number,
      gy: number,
      liftY: number,
      text: string,
      tone?: "pet" | "feed" | "play" | "curious",
    ) => void;
  },
): CatRigFrame {
  const { dt, now, nowTs, motionOn, items, cushion, allSims, spawnDust, spawnFx } = ctx;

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
  sim.squashVel += (-140 * sim.squash - 15 * sim.squashVel) * dt;
  sim.squash = Math.max(-0.26, Math.min(0.28, sim.squash + sim.squashVel * dt));

  if (sim.cushionHop) {
    const hop = sim.cushionHop;
    hop.progress = Math.min(1, hop.progress + dt / hop.duration);
    const p = hop.progress;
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
      sim.squashVel += 3.2;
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
      const maxSpeed = sim.goalKind === "bowl" || sim.goalKind === "summon" ? 1.32 : 0.88;
      const decelFactor = Math.min(1, Math.max(0.28, distToFinal / 0.62));
      const targetSpeed = maxSpeed * decelFactor;

      if (dist <= 0.085) {
        sim.gx = nextWp.gx;
        sim.gy = nextWp.gy;
        sim.waypoints.shift();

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
        const accelRate = Math.min(1, dt * 8.2);
        sim.vx += (desiredVx - sim.vx) * accelRate;
        sim.vy += (desiredVy - sim.vy) * accelRate;

        const absVx = Math.abs(sim.vx);
        const absVy = Math.abs(sim.vy);
        if (absVx > 0.14 && absVx > absVy * 0.28 && now - sim.lastTurnAt > 240) {
          const nextDir: 1 | -1 = sim.vx >= 0 ? 1 : -1;
          if (nextDir !== sim.dir) {
            sim.dir = nextDir;
            sim.lastTurnAt = now;
            sim.squashVel += 2.2;
          }
        }

        const prevGx = sim.gx;
        const prevGy = sim.gy;
        sim.gx += sim.vx * dt;
        sim.gy += sim.vy * dt;

        const traveled = Math.hypot(sim.gx - prevGx, sim.gy - prevGy);
        const curSpeed = Math.hypot(sim.vx, sim.vy);
        sim.speedNorm = Math.min(1, curSpeed / 1.25);

        sim.walkCycle += traveled * 12.2;
        const stepIdx = Math.floor(sim.walkCycle / Math.PI);
        if (stepIdx !== sim.lastStepIndex) {
          sim.lastStepIndex = stepIdx;
          if (sim.speedNorm > 0.62) {
            spawnDust(sim.gx - sim.dir * 0.14, sim.gy);
          }
        }

        const overMat = isPointOnFlatMat(items, sim.gx, sim.gy);
        const targetYOff = overMat ? -8 : 0;
        sim.yOffset += (targetYOff - sim.yOffset) * Math.min(1, dt * 11);
      }
    } else {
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
        // Continue eating
      } else if ((sim.pose === "groom" || sim.pose === "stretch") && now < sim.poseUntil) {
        // Continue timed micro-action
      } else if (now > sim.nextDecisionAt) {
        const cushionOccupied = allSims.some(
          (other) =>
            other.id !== sim.id &&
            (other.goalKind === "cushion" || other.onCushion || other.pose === "sleep"),
        );

        if (sim.onCushion && sim.pose === "sleep") {
          const others = allSims.filter((o) => o.id !== sim.id);
          const target = pickRandomWalkableTarget(items, others);
          const path = findCatWalkPath(items, sim.gx, sim.gy, target.gx, target.gy);
          startCatHopOffCushion(sim, items, path, "idle");
          sim.nextDecisionAt = now + 5400 + Math.random() * 2600;
        } else {
          const roll = Math.random();
          if (roll < 0.22 && sim.pose !== "groom") {
            sim.pose = "groom";
            sim.poseStartedAt = now;
            sim.poseUntil = now + 2600 + Math.random() * 1100;
            sim.nextDecisionAt = sim.poseUntil + 2200 + Math.random() * 1800;
            sim.goalKind = "idle";
          } else if (roll < 0.38 && sim.pose !== "stretch") {
            sim.pose = "stretch";
            sim.poseStartedAt = now;
            sim.poseUntil = now + 2200 + Math.random() * 650;
            sim.nextDecisionAt = sim.poseUntil + 2000 + Math.random() * 1800;
            sim.goalKind = "idle";
          } else if (cushion && !cushionOccupied && roll < 0.64) {
            const edge = pickCushionApproachEdge(items, cushion, sim.gx, sim.gy);
            sim.goalKind = "cushion";
            sim.waypoints = findCatWalkPath(items, sim.gx, sim.gy, edge.gx, edge.gy);
            sim.nextDecisionAt = now + 8200;
          } else {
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

  const targetWalkBlend =
    sim.pose === "walk" || sim.speedNorm > 0.1 || Boolean(sim.cushionHop) ? 1 : 0;
  const blendRate = motionOn ? 9.5 : 40;
  sim.walkBlend += (targetWalkBlend - sim.walkBlend) * Math.min(1, dt * blendRate);

  if (now > sim.lookUntil) {
    sim.lookX = (Math.random() - 0.5) * 0.5;
    sim.lookY = (Math.random() - 0.4) * 0.35;
    sim.lookUntil = now + 2600 + Math.random() * 2400;
  }

  const nextEye: CatEyeState =
    sim.happyUntil > now ? "happy" : blinkAmt > 0.55 ? "blink" : "open";
  const duration = Math.max(600, sim.poseUntil - sim.poseStartedAt);
  const posePhase =
    sim.pose === "groom" || sim.pose === "stretch"
      ? Math.max(0, Math.min(1, (now - sim.poseStartedAt) / duration))
      : ((now - sim.poseStartedAt) / 1000) % 1;

  return {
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
}
