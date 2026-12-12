"use client";

import React, { useEffect, useId, useRef } from "react";

import type { CatEyeState, CatPose, CatRigFrame, CatRigHandle } from "./cat-rig-types";
import artStyles from "./nook-art.module.css";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function makeDefaultFrame(pose: CatPose, eyeState: CatEyeState, dir: 1 | -1): CatRigFrame {
  return {
    time: 0,
    pose,
    eyeState,
    dir,
    speedNorm: pose === "walk" ? 0.65 : 0,
    walkBlend: pose === "walk" ? 1 : 0,
    walkCycle: 0,
    hopZ: 0,
    squash: 0,
    blinkAmt: eyeState === "blink" ? 1 : 0,
    earTwitchL: 0,
    earTwitchR: 0,
    lookX: 0,
    lookY: 0,
    posePhase: 0,
    onCushion: pose === "sleep",
    reducedMotion: false,
  };
}

/**
 * Computes articulated 2D skeletal bone kinematics shared by the smooth 60fps rigs
 * (`journal_nuomi` watercolor & `collage_zhituan` torn-paper sticker).
 * Horizontal facing is strictly +/-1 (never interpolates through 0) so the cat can
 * never squash flat at any display refresh rate.
 */
function solveOrganicKinematics(f: CatRigFrame) {
  const t = f.reducedMotion ? 0 : f.time;
  const pose = f.pose;
  const wb = clamp(f.walkBlend, 0, 1);
  const isWalk = pose === "walk" || wb > 0.25;
  const isSit = pose === "sit" && wb <= 0.5;
  const isGroom = pose === "groom" && wb <= 0.5;
  const isStretch = pose === "stretch" && wb <= 0.5;
  const isEat = pose === "eat" && wb <= 0.5;
  const isPlay = pose === "play" && wb <= 0.5;

  const sp = clamp(f.speedNorm, 0, 1);
  const breathe = f.reducedMotion ? 0 : Math.sin(t * 2.4) * 0.028;
  const hopFactor = clamp(f.hopZ / 14, 0, 1);

  // Stretch envelope: smooth bell curve rising into a long feline bow & relaxing back
  const stretchEnv = isStretch
    ? Math.sin(clamp(f.posePhase, 0, 1) * Math.PI)
    : 0;
  // Groom rhythmic paw-to-cheek cycle
  const groomWave = isGroom && !f.reducedMotion ? 0.5 - 0.5 * Math.cos(t * 7.6) : 0;
  // Play pounce wave
  const playWave = isPlay && !f.reducedMotion ? Math.sin(t * 9.5) : 0;
  // Eat gentle head bob
  const eatWave = isEat && !f.reducedMotion ? 0.5 - 0.5 * Math.cos(t * 10.5) : 0;

  // Root squash & stretch (strictly bounded so silhouette stays lush and plump!)
  const strideBounce = wb * -Math.abs(Math.sin(f.walkCycle)) * 4.4 * Math.max(0.4, sp);
  const sitLift = (1 - wb) * (isSit || isGroom ? 1.0 : 0);
  const stretchDrop = stretchEnv * 4.2;
  const bodyY = strideBounce + sitLift + stretchDrop - f.hopZ;

  const stretchX = clamp(1 + f.squash * 0.34 + stretchEnv * 0.18 - hopFactor * 0.07, 0.88, 1.2);
  const stretchY = clamp(
    1 - f.squash * 0.3 + breathe * (1 - wb * 0.65) - stretchEnv * 0.12 + hopFactor * 0.11,
    0.86,
    1.16,
  );

  // Spine pitch (degrees) with smooth walk/sit blending
  const walkPitch = Math.cos(f.walkCycle) * 5.2 * Math.max(0.35, sp);
  let idlePitch = -8;
  if (isStretch) idlePitch = 18 * stretchEnv;
  else if (isEat) idlePitch = 12 + eatWave * 5;
  else if (isPlay) idlePitch = -13 * hopFactor + playWave * 4.5;
  const bodyTilt = lerp(idlePitch, walkPitch, wb);

  // 4-beat feline diagonal leg angles + subtle paw lift on forward swing
  const walkAmp = 36 * clamp(sp * 1.15, 0.35, 1);
  const wFL = Math.sin(f.walkCycle) * walkAmp;
  const wBR = Math.sin(f.walkCycle + 0.55) * walkAmp * 0.94;
  const wFR = Math.sin(f.walkCycle + Math.PI) * walkAmp;
  const wBL = Math.sin(f.walkCycle + Math.PI + 0.55) * walkAmp * 0.94;
  const wFLLift = Math.max(0, Math.cos(f.walkCycle)) * -2.8 * Math.max(0.35, sp);
  const wBRLift = Math.max(0, Math.cos(f.walkCycle + 0.55)) * -2.2 * Math.max(0.35, sp);

  let idleFL = -4;
  let idleFR = 4;
  let idleBL = -16;
  let idleBR = -12;
  let idleFLLift = 0;

  if (isStretch) {
    idleFL = -50 * stretchEnv;
    idleFR = -40 * stretchEnv;
    idleBL = 14 * stretchEnv;
    idleBR = 18 * stretchEnv;
  } else if (isGroom) {
    idleFL = -62 - groomWave * 30;
    idleFLLift = -8 - groomWave * 6;
    idleFR = 6;
    idleBL = -14;
    idleBR = -10;
  } else if (isPlay) {
    idleFL = -48 - Math.max(0, playWave) * 30;
    idleFLLift = -4.5 - Math.max(0, playWave) * 5.5;
    idleFR = -28 + Math.min(0, playWave) * 18;
    idleBL = 22 * hopFactor;
    idleBR = 28 * hopFactor;
  } else if (isEat) {
    idleFL = -10;
    idleFR = -6;
    idleBL = 6;
    idleBR = 10;
  }

  const legFL = lerp(idleFL, wFL, wb);
  const legFR = lerp(idleFR, wFR, wb);
  const legBL = lerp(idleBL, wBL, wb);
  const legBR = lerp(idleBR, wBR, wb);
  const legFLLiftY = lerp(idleFLLift, wFLLift, wb);
  const legBRLiftY = wb * wBRLift;

  // Articulated head position & tilt (smooth sit <-> walk interpolation)
  const wHeadX = 14.8;
  const wHeadY = -26.2 + Math.sin(f.walkCycle * 2) * 1.9 * Math.max(0.35, sp);
  const wHeadTilt = Math.sin(f.walkCycle) * 4.5 * Math.max(0.35, sp) + f.lookY * 5;

  let iHeadX = 7.8;
  let iHeadY = -31.2 + (f.reducedMotion ? 0 : Math.sin(t * 2.4) * 0.75);
  let iHeadTilt = f.lookX * 6 + f.lookY * 8;

  if (isGroom) {
    iHeadX = 8.6;
    iHeadY = -29.2 + groomWave * 2.8;
    iHeadTilt = 11 + groomWave * 12;
  } else if (isStretch) {
    iHeadX = 15.5 + stretchEnv * 5.5;
    iHeadY = -24.5 + stretchEnv * 6.5;
    iHeadTilt = -14 * stretchEnv;
  } else if (isEat) {
    iHeadX = 16.5;
    iHeadY = -19.2 + eatWave * 3.6;
    iHeadTilt = 21 + eatWave * 8;
  } else if (isPlay) {
    iHeadX = 11.8;
    iHeadY = -31.5 - hopFactor * 2.8;
    iHeadTilt = -11 + playWave * 7.5;
  }

  const headX = lerp(iHeadX, wHeadX, wb);
  const headY = lerp(iHeadY, wHeadY, wb);
  const headTilt = lerp(iHeadTilt, wHeadTilt, wb);

  // Multi-segment smooth Bezier tail kinematics with lively S-wave lag
  const tailFreq = isPlay ? 8.2 : isWalk ? 5.6 : 2.3;
  const tailAmp = f.reducedMotion ? 0 : isPlay ? 11.5 : isWalk ? 7.4 * sp + 2.6 : isStretch ? 4 : 5.4;
  const w1 = Math.sin(t * tailFreq) * tailAmp;
  const w2 = Math.sin(t * tailFreq - 0.95) * tailAmp * 1.42;

  const tailStartX = lerp(isStretch ? -16 : -11, -13.5, wb);
  const tailStartY = lerp(isStretch ? -20 : -9.5, -15.8, wb);
  const tailMidX = lerp(isStretch ? -20 + w1 * 0.45 : -24 + w1 * 0.55, -24.5 + w1 * 0.7, wb);
  const tailMidY = lerp(isStretch ? -35 : -13 - Math.abs(w1) * 0.35, -25.5, wb);
  const tailTipX = lerp(isStretch ? -13 + w2 * 0.6 : -23 + w2 * 0.85, -20.5 + w2, wb);
  const tailTipY = lerp(isStretch ? -47 : -26.5 + w1 * 0.45, -39.5, wb);

  const tailPath = `M ${tailStartX.toFixed(1)} ${tailStartY.toFixed(1)} Q ${tailMidX.toFixed(1)} ${tailMidY.toFixed(1)} ${tailTipX.toFixed(1)} ${tailTipY.toFixed(1)}`;

  // Smooth torso morph (plump loaf <-> sleek walking stride)
  const idleRx = isStretch ? 19.5 + stretchEnv * 3.5 : 15.0;
  const idleRy = isStretch ? 10.2 : 13.8;
  const torsoRx = lerp(idleRx, 17.6, wb);
  const torsoRy = lerp(idleRy, 11.5, wb);
  const torsoCx = lerp(0, -1.5, wb);
  const torsoCy = lerp(-15, -16.5, wb);

  const backHipX = lerp(-8.2, -10.8, wb);
  const frontHipX = lerp(6.2, 10.8, wb);

  // Collar pendulum sway (for Zhituan)
  const collarSway = f.reducedMotion
    ? 0
    : lerp(Math.sin(t * 2.4 - 0.4) * 2.5, Math.sin(f.walkCycle - 0.6) * 9.5 * Math.max(0.35, sp), wb);

  // Eyes & expressions
  const showHappyEyes =
    f.eyeState === "happy" ||
    isEat ||
    (isGroom && groomWave > 0.32) ||
    (isStretch && stretchEnv > 0.45);
  const eyeScaleY = showHappyEyes ? 0 : clamp(1 - f.blinkAmt * 0.92, 0.08, 1);
  const pupilDx = clamp(f.lookX * 1.15, -1.2, 1.2);
  const pupilDy = clamp(f.lookY * 0.85, -0.9, 0.9);

  // Ears
  const earLRot = (f.earTwitchL * 180) / Math.PI + (isPlay ? -7 : isEat ? 8 : 0);
  const earRRot = (f.earTwitchR * 180) / Math.PI + (isPlay ? 7 : isEat ? -8 : 0);

  // Shadow scale (shrinks slightly when jumping/hopping)
  const shadowScaleX = clamp(
    lerp(isStretch ? 1.18 : 0.94, 1.06, wb) * (1 - hopFactor * 0.28),
    0.62,
    1.3,
  );
  const shadowOpacity = clamp(0.2 - hopFactor * 0.08, 0.08, 0.22);

  // Sleep breathing
  const sleepBreatheY = f.reducedMotion ? 1 : 1 + Math.sin(t * 1.7) * 0.044;
  const sleepBreatheX = f.reducedMotion ? 1 : 1 - Math.sin(t * 1.7) * 0.018;
  const sleepTailWave = f.reducedMotion ? 0 : Math.sin(t * 1.1) * 2.4;

  // Strictly +/-1 horizontal facing: impossible to flatten!
  const facingSafe = f.dir < 0 ? -1 : 1;

  return {
    facingSafe,
    bodyY,
    bodyTilt,
    stretchX,
    stretchY,
    legFL,
    legFR,
    legBL,
    legBR,
    legFLLiftY,
    legBRLiftY,
    backHipX,
    frontHipX,
    headX,
    headY,
    headTilt,
    tailPath,
    tailMidX,
    tailMidY,
    tailTipX,
    tailTipY,
    torsoRx,
    torsoRy,
    torsoCx,
    torsoCy,
    collarSway,
    showHappyEyes,
    eyeScaleY,
    pupilDx,
    pupilDy,
    earLRot,
    earRRot,
    shadowScaleX,
    shadowOpacity,
    sleepBreatheX,
    sleepBreatheY,
    sleepTailWave,
  };
}

/**
 * 1. Watercolor Storybook Rig — `journal_nuomi` (糯米 · 手账水彩)
 * Soft gouache washes, caramel forehead bangs, warm saddle patch, striped fluffy tail,
 * rosy cheeks, big glossy espresso eyes — zero harsh ink lines.
 */
function NuomiWatercolorRig({
  catId,
  initialPose,
  initialEyeState,
  initialDir,
  isDark,
  showTeaser,
  registerRigHandle,
}: {
  catId?: string;
  initialPose: CatPose;
  initialEyeState: CatEyeState;
  initialDir: 1 | -1;
  isDark: boolean;
  showTeaser: boolean;
  registerRigHandle?: (catId: string, handle: CatRigHandle | null) => void;
}) {
  const uid = useId().replace(/:/g, "");
  const awakeRef = useRef<SVGGElement | null>(null);
  const sleepRef = useRef<SVGGElement | null>(null);
  const shadowRef = useRef<SVGEllipseElement | null>(null);
  const bodyRootRef = useRef<SVGGElement | null>(null);
  const tailOutlineRef = useRef<SVGPathElement | null>(null);
  const tailBaseRef = useRef<SVGPathElement | null>(null);
  const tailStripeRef = useRef<SVGPathElement | null>(null);
  const legBLRef = useRef<SVGGElement | null>(null);
  const legFRRef = useRef<SVGGElement | null>(null);
  const torsoRef = useRef<SVGEllipseElement | null>(null);
  const saddleRef = useRef<SVGEllipseElement | null>(null);
  const bellyRef = useRef<SVGEllipseElement | null>(null);
  const legBRRef = useRef<SVGGElement | null>(null);
  const legFLRef = useRef<SVGGElement | null>(null);
  const headRef = useRef<SVGGElement | null>(null);
  const earLRef = useRef<SVGGElement | null>(null);
  const earRRef = useRef<SVGGElement | null>(null);
  const eyesOpenRef = useRef<SVGGElement | null>(null);
  const eyesHappyRef = useRef<SVGGElement | null>(null);
  const pupilsRef = useRef<SVGGElement | null>(null);
  const sleepBodyRef = useRef<SVGGElement | null>(null);
  const sleepTailRef = useRef<SVGGElement | null>(null);
  const teaserWrapRef = useRef<SVGGElement | null>(null);

  const applyFrame = useRef((f: CatRigFrame) => {
    const k = solveOrganicKinematics(f);
    const sleeping = f.pose === "sleep";

    if (awakeRef.current) awakeRef.current.style.display = sleeping ? "none" : "inline";
    if (sleepRef.current) sleepRef.current.style.display = sleeping ? "inline" : "none";

    if (sleeping) {
      if (sleepBodyRef.current) {
        sleepBodyRef.current.setAttribute(
          "transform",
          `scale(${k.sleepBreatheX.toFixed(3)} ${k.sleepBreatheY.toFixed(3)})`,
        );
      }
      if (sleepTailRef.current) {
        sleepTailRef.current.setAttribute("transform", `rotate(${k.sleepTailWave.toFixed(2)})`);
      }
      return;
    }

    if (shadowRef.current) {
      shadowRef.current.setAttribute("rx", (20 * k.shadowScaleX).toFixed(1));
      shadowRef.current.setAttribute("ry", (5.2 * k.shadowScaleX).toFixed(1));
      shadowRef.current.setAttribute("opacity", k.shadowOpacity.toFixed(2));
    }

    if (bodyRootRef.current) {
      bodyRootRef.current.setAttribute(
        "transform",
        `translate(0 ${k.bodyY.toFixed(2)}) scale(${(k.facingSafe * k.stretchX).toFixed(3)} ${k.stretchY.toFixed(3)}) rotate(${k.bodyTilt.toFixed(2)})`,
      );
    }

    if (tailOutlineRef.current) tailOutlineRef.current.setAttribute("d", k.tailPath);
    if (tailBaseRef.current) tailBaseRef.current.setAttribute("d", k.tailPath);
    if (tailStripeRef.current) tailStripeRef.current.setAttribute("d", k.tailPath);

    if (torsoRef.current) {
      torsoRef.current.setAttribute("cx", k.torsoCx.toFixed(1));
      torsoRef.current.setAttribute("cy", k.torsoCy.toFixed(1));
      torsoRef.current.setAttribute("rx", k.torsoRx.toFixed(1));
      torsoRef.current.setAttribute("ry", k.torsoRy.toFixed(1));
    }
    if (saddleRef.current) {
      saddleRef.current.setAttribute("cx", (k.torsoCx - 5.5).toFixed(1));
      saddleRef.current.setAttribute("cy", (k.torsoCy - 5.2).toFixed(1));
      saddleRef.current.setAttribute("rx", (k.torsoRx * 0.56).toFixed(1));
      saddleRef.current.setAttribute("ry", (k.torsoRy * 0.48).toFixed(1));
    }
    if (bellyRef.current) {
      bellyRef.current.setAttribute("cx", (k.torsoCx + 3).toFixed(1));
      bellyRef.current.setAttribute("cy", (k.torsoCy + 3.2).toFixed(1));
      bellyRef.current.setAttribute("rx", (k.torsoRx * 0.54).toFixed(1));
      bellyRef.current.setAttribute("ry", (k.torsoRy * 0.45).toFixed(1));
    }

    if (legBLRef.current) {
      legBLRef.current.setAttribute(
        "transform",
        `translate(${(k.backHipX + 2.5).toFixed(1)} -10.5) rotate(${k.legBL.toFixed(1)})`,
      );
    }
    if (legFRRef.current) {
      legFRRef.current.setAttribute(
        "transform",
        `translate(${(k.frontHipX - 2.5).toFixed(1)} -10.5) rotate(${k.legFR.toFixed(1)})`,
      );
    }
    if (legBRRef.current) {
      legBRRef.current.setAttribute(
        "transform",
        `translate(${k.backHipX.toFixed(1)} ${(-10 + k.legBRLiftY).toFixed(1)}) rotate(${k.legBR.toFixed(1)})`,
      );
    }
    if (legFLRef.current) {
      legFLRef.current.setAttribute(
        "transform",
        `translate(${k.frontHipX.toFixed(1)} ${(-10 + k.legFLLiftY).toFixed(1)}) rotate(${k.legFL.toFixed(1)})`,
      );
    }

    if (headRef.current) {
      headRef.current.setAttribute(
        "transform",
        `translate(${k.headX.toFixed(1)} ${k.headY.toFixed(1)}) rotate(${k.headTilt.toFixed(2)})`,
      );
    }
    if (earLRef.current) earLRef.current.setAttribute("transform", `translate(-9 -9.5) rotate(${k.earLRot.toFixed(1)})`);
    if (earRRef.current) earRRef.current.setAttribute("transform", `translate(8 -9.5) rotate(${k.earRRot.toFixed(1)})`);

    if (eyesOpenRef.current) {
      eyesOpenRef.current.style.display = k.showHappyEyes ? "none" : "inline";
      eyesOpenRef.current.setAttribute("transform", `translate(0 -0.5) scale(1 ${k.eyeScaleY.toFixed(3)})`);
    }
    if (eyesHappyRef.current) {
      eyesHappyRef.current.style.display = k.showHappyEyes ? "inline" : "none";
    }
    if (pupilsRef.current) {
      pupilsRef.current.setAttribute("transform", `translate(${k.pupilDx.toFixed(2)} ${k.pupilDy.toFixed(2)})`);
    }
    if (teaserWrapRef.current) {
      teaserWrapRef.current.setAttribute("transform", `scale(${f.dir < 0 ? -1 : 1} 1)`);
    }
  });

  useEffect(() => {
    if (registerRigHandle && catId) return;
    applyFrame.current(makeDefaultFrame(initialPose, initialEyeState, initialDir));
  }, [catId, initialDir, initialEyeState, initialPose, registerRigHandle]);

  useEffect(() => {
    if (!registerRigHandle || !catId) return;
    applyFrame.current(makeDefaultFrame(initialPose, initialEyeState, initialDir));
    const handle: CatRigHandle = { apply: (frame) => applyFrame.current(frame) };
    registerRigHandle(catId, handle);
    return () => registerRigHandle(catId, null);
    // Initial mount registration only; subsequent 60fps pose/eye updates arrive via `handle.apply(frame)`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catId, registerRigHandle]);

  const nightFilter = isDark ? "brightness(0.84) saturate(0.92)" : undefined;

  return (
    <g stroke="none" style={nightFilter ? { filter: nightFilter } : undefined}>
      <defs>
        <radialGradient id={`nuomi-cream-${uid}`} cx="42%" cy="35%" r="68%">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="72%" stopColor="#faebd0" />
          <stop offset="100%" stopColor="#edd5b0" />
        </radialGradient>
        <linearGradient id={`nuomi-caramel-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e5a668" />
          <stop offset="58%" stopColor="#d58e4d" />
          <stop offset="100%" stopColor="#be7639" />
        </linearGradient>
        <radialGradient id={`nuomi-blush-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f3a895" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#f3a895" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Awake articulated puppet */}
      <g ref={awakeRef}>
        <ellipse ref={shadowRef} cx="0" cy="1.8" rx="20" ry="5.2" fill="#6b5239" opacity="0.2" />
        <g ref={bodyRootRef}>
          {/* Fluffy striped watercolor tail */}
          <path
            ref={tailOutlineRef}
            d="M -11 -9 Q -24 -12 -23 -25"
            fill="none"
            stroke="#c99e70"
            strokeWidth="11.2"
            strokeLinecap="round"
            opacity="0.34"
          />
          <path
            ref={tailBaseRef}
            d="M -11 -9 Q -24 -12 -23 -25"
            fill="none"
            stroke={`url(#nuomi-caramel-${uid})`}
            strokeWidth="9.4"
            strokeLinecap="round"
          />
          <path
            ref={tailStripeRef}
            d="M -11 -9 Q -24 -12 -23 -25"
            fill="none"
            stroke="#f7e2be"
            strokeWidth="7.4"
            strokeLinecap="round"
            strokeDasharray="4.5 5.5"
            opacity="0.65"
          />

          {/* Far legs */}
          <g ref={legBLRef} transform="translate(-6 -10.5)">
            <rect x="-3.8" y="-1" width="7.6" height="11.8" rx="3.8" fill="#ecd5b2" />
            <ellipse cx="0.6" cy="10.8" rx="4.4" ry="2.7" fill="#f3dfc0" />
          </g>
          <g ref={legFRRef} transform="translate(4 -10.5)">
            <rect x="-3.6" y="-1" width="7.2" height="11.8" rx="3.6" fill="#ecd5b2" />
            <ellipse cx="0.6" cy="10.8" rx="4.2" ry="2.7" fill="#f3dfc0" />
          </g>

          {/* Plump cream gouache torso + caramel back patch */}
          <ellipse
            ref={torsoRef}
            cx="0"
            cy="-15"
            rx="14.8"
            ry="13.8"
            fill={`url(#nuomi-cream-${uid})`}
            stroke="#cfa97c"
            strokeOpacity="0.36"
            strokeWidth="1.2"
          />
          <ellipse ref={saddleRef} cx="-5.5" cy="-20.2" rx="8.3" ry="6.6" fill={`url(#nuomi-caramel-${uid})`} opacity="0.92" />
          <ellipse ref={bellyRef} cx="3" cy="-11.8" rx="8" ry="6.2" fill="#fffdf6" opacity="0.55" />

          {/* Near legs */}
          <g ref={legBRRef} transform="translate(-8.5 -10)">
            <rect x="-4" y="-1" width="8" height="12.2" rx="4" fill={`url(#nuomi-cream-${uid})`} stroke="#cfa97c" strokeOpacity="0.32" strokeWidth="1" />
            <ellipse cx="0.8" cy="11.2" rx="4.6" ry="2.9" fill="#fff6e6" />
          </g>
          <g ref={legFLRef} transform="translate(6.5 -10)">
            <rect x="-3.8" y="-1" width="7.6" height="12.2" rx="3.8" fill={`url(#nuomi-cream-${uid})`} stroke="#cfa97c" strokeOpacity="0.32" strokeWidth="1" />
            <ellipse cx="0.8" cy="11.2" rx="4.5" ry="2.9" fill="#fff6e6" />
          </g>

          {/* Articulated Head */}
          <g ref={headRef} transform="translate(7.5 -31.5)">
            {/* Left ear */}
            <g ref={earLRef} transform="translate(-9 -9.5)">
              <path d="M -5 5 Q -6 -8 0 -10.5 Q 6 -7 6 4 Z" fill={`url(#nuomi-caramel-${uid})`} />
              <path d="M -2.5 3 Q -2.6 -4.5 0.5 -6.2 Q 3.6 -3.8 3.5 3 Z" fill="#f5c6b3" opacity="0.85" />
            </g>
            {/* Right ear */}
            <g ref={earRRef} transform="translate(8 -9.5)">
              <path d="M -6 4 Q -6 -7 0 -10.5 Q 6 -8 5 5 Z" fill={`url(#nuomi-caramel-${uid})`} />
              <path d="M -3.5 3 Q -3.6 -3.8 -0.5 -6.2 Q 2.6 -4.5 2.5 3 Z" fill="#f5c6b3" opacity="0.85" />
            </g>

            {/* Chubby round watercolor head */}
            <ellipse
              cx="0.5"
              cy="0"
              rx="15.8"
              ry="13.2"
              fill={`url(#nuomi-cream-${uid})`}
              stroke="#cfa97c"
              strokeOpacity="0.36"
              strokeWidth="1.1"
            />
            {/* Signature split caramel forehead bangs (exact Nuomi look!) */}
            <path
              d="M -14.2 -3.2 C -12.5 -11.5 -5.2 -13.6 -0.8 -12.8 C -1.8 -8.6 -6.2 -5.5 -14.2 -3.2 Z"
              fill={`url(#nuomi-caramel-${uid})`}
              opacity="0.94"
            />
            <path
              d="M 14.8 -3.5 C 13 -11.2 6.8 -13.5 2.2 -12.6 C 3.4 -8.8 7.5 -5.8 14.8 -3.5 Z"
              fill={`url(#nuomi-caramel-${uid})`}
              opacity="0.92"
            />

            {/* Rosy watercolor blush cheeks */}
            <ellipse cx="-7.5" cy="4.2" rx="4.4" ry="2.7" fill={`url(#nuomi-blush-${uid})`} />
            <ellipse cx="9.6" cy="4.2" rx="4.4" ry="2.7" fill={`url(#nuomi-blush-${uid})`} />

            {/* Open glossy eyes (scaleY driven smoothly by blinkAmt) */}
            <g ref={eyesOpenRef} transform="translate(0 -0.5)">
              <g ref={pupilsRef}>
                <circle cx="-4.2" cy="0" r="2.65" fill="#462d1c" />
                <circle cx="6.2" cy="0" r="2.65" fill="#462d1c" />
                <circle cx="-5.0" cy="-0.9" r="0.95" fill="#ffffff" />
                <circle cx="5.4" cy="-0.9" r="0.95" fill="#ffffff" />
                <circle cx="-3.3" cy="1.1" r="0.45" fill="#f7dcb8" opacity="0.7" />
                <circle cx="7.1" cy="1.1" r="0.45" fill="#f7dcb8" opacity="0.7" />
              </g>
            </g>

            {/* Happy / purring / grooming crescent eyes */}
            <g ref={eyesHappyRef} style={{ display: "none" }} fill="none" stroke="#4d3221" strokeWidth="1.7" strokeLinecap="round">
              <path d="M -6.8 0.2 Q -4.2 -2.6 -1.6 0.2" />
              <path d="M 3.6 0.2 Q 6.2 -2.6 8.8 0.2" />
            </g>

            {/* Soft coral nose + :3 smile */}
            <path d="M -0.1 2.2 Q 1.1 1.4 2.3 2.2 Q 1.1 3.7 -0.1 2.2 Z" fill="#e9907d" />
            <path
              d="M -2.2 4.3 Q -0.6 5.9 1.1 4.2 Q 2.8 5.9 4.4 4.3"
              fill="none"
              stroke="#8c5d3c"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </g>
        </g>

        {showTeaser ? (
          <g ref={teaserWrapRef}>
            <g transform="translate(22 -48)" className={artStyles.teaserSwing}>
              <path d="M22-18L0 0" stroke="#8c6a4a" strokeWidth={1.3} />
              <path d="M0 0q-6 6-10 3 2-6 8-7Z" fill="#d97f5c" />
              <path d="M-2 2q-4 8-8 6 1-5 6-7Z" fill="#e9b86b" />
            </g>
          </g>
        ) : null}
      </g>

      {/* Cozy curled-up sleeping Nuomi loaf */}
      <g ref={sleepRef} style={{ display: "none" }} transform="translate(0 2)">
        <ellipse cx="0" cy="-1" rx="22" ry="6.2" fill="#6b5239" opacity="0.16" />
        <g ref={sleepBodyRef}>
          <g ref={sleepTailRef} transform="translate(14 -6)">
            <path
              d="M -2 0 C 8 -2 12 4 4 8 C -4 11 -16 9 -24 5"
              fill="none"
              stroke={`url(#nuomi-caramel-${uid})`}
              strokeWidth="8.2"
              strokeLinecap="round"
            />
            <path
              d="M -2 0 C 8 -2 12 4 4 8 C -4 11 -16 9 -24 5"
              fill="none"
              stroke="#f7e2be"
              strokeWidth="6.2"
              strokeLinecap="round"
              strokeDasharray="4 5"
              opacity="0.6"
            />
          </g>
          <ellipse cx="2" cy="-12" rx="21.5" ry="12.5" fill={`url(#nuomi-cream-${uid})`} stroke="#cfa97c" strokeOpacity="0.34" strokeWidth="1.1" />
          <ellipse cx="5" cy="-19" rx="11.5" ry="5.8" fill={`url(#nuomi-caramel-${uid})`} opacity="0.9" />
          {/* Tucked sleeping head */}
          <g transform="translate(-11.5 -14.5)">
            <path d="M -8 -7 Q -9 -17 -2 -16 Q 2 -12 0 -5 Z" fill={`url(#nuomi-caramel-${uid})`} />
            <path d="M 3 -8 Q 7 -17 11 -13 Q 11 -6 6 -4 Z" fill={`url(#nuomi-caramel-${uid})`} />
            <ellipse cx="0" cy="0" rx="12.2" ry="10.2" fill={`url(#nuomi-cream-${uid})`} />
            <path d="M -11 -2 C -9.5 -9 -3 -10.5 0 -9.5 C -1.5 -6 -5 -3.5 -11 -2 Z" fill={`url(#nuomi-caramel-${uid})`} opacity="0.9" />
            <ellipse cx="-6.5" cy="3.2" rx="3.4" ry="2" fill={`url(#nuomi-blush-${uid})`} />
            <ellipse cx="6.2" cy="3.2" rx="3.4" ry="2" fill={`url(#nuomi-blush-${uid})`} />
            <path d="M -6.2 0.2 Q -3.8 2.4 -1.4 0.2 M 1.4 0.2 Q 3.8 2.4 6.2 0.2" fill="none" stroke="#5c3e2a" strokeWidth="1.45" strokeLinecap="round" />
            <path d="M -1.1 2.2 Q 0 1.4 1.1 2.2 Q 0 3.4 -1.1 2.2 Z" fill="#e9907d" />
          </g>
        </g>
        <text x="14" y="-24" fontSize="8.5" fontStyle="italic" fontWeight="700" fill={isDark ? "#d8cbb8" : "#7c6752"} className={artStyles.catSleepZ1}>z</text>
        <text x="20" y="-30" fontSize="10" fontStyle="italic" fontWeight="700" fill={isDark ? "#d8cbb8" : "#7c6752"} className={artStyles.catSleepZ2}>Z</text>
      </g>
    </g>
  );
}

/**
 * 2. Torn-Paper Collage Sticker Rig — `collage_zhituan` (纸团 · 剪纸拼贴)
 * Layered warm kraft/cream cut-paper geometry, walnut saddle & upturned tail, signature
 * botanical floral collar + scalloped postage-stamp charm, unified real-time white
 * die-cut sticker rim + soft drop shadow via fixed-bounds SVG filter.
 */
function ZhituanCollageRig({
  catId,
  initialPose,
  initialEyeState,
  initialDir,
  isDark,
  showTeaser,
  registerRigHandle,
}: {
  catId?: string;
  initialPose: CatPose;
  initialEyeState: CatEyeState;
  initialDir: 1 | -1;
  isDark: boolean;
  showTeaser: boolean;
  registerRigHandle?: (catId: string, handle: CatRigHandle | null) => void;
}) {
  const uid = useId().replace(/:/g, "");
  const awakeRef = useRef<SVGGElement | null>(null);
  const sleepRef = useRef<SVGGElement | null>(null);
  const shadowRef = useRef<SVGEllipseElement | null>(null);
  const bodyRootRef = useRef<SVGGElement | null>(null);
  const tailBaseRef = useRef<SVGPathElement | null>(null);
  const tailCreaseRef = useRef<SVGPathElement | null>(null);
  const legBLRef = useRef<SVGGElement | null>(null);
  const legFRRef = useRef<SVGGElement | null>(null);
  const torsoRef = useRef<SVGEllipseElement | null>(null);
  const saddleRef = useRef<SVGEllipseElement | null>(null);
  const legBRRef = useRef<SVGGElement | null>(null);
  const legFLRef = useRef<SVGGElement | null>(null);
  const collarGroupRef = useRef<SVGGElement | null>(null);
  const charmRef = useRef<SVGGElement | null>(null);
  const headRef = useRef<SVGGElement | null>(null);
  const earLRef = useRef<SVGGElement | null>(null);
  const earRRef = useRef<SVGGElement | null>(null);
  const eyesOpenRef = useRef<SVGGElement | null>(null);
  const eyesHappyRef = useRef<SVGGElement | null>(null);
  const pupilsRef = useRef<SVGGElement | null>(null);
  const sleepBodyRef = useRef<SVGGElement | null>(null);
  const sleepTailRef = useRef<SVGGElement | null>(null);
  const teaserWrapRef = useRef<SVGGElement | null>(null);

  const applyFrame = useRef((f: CatRigFrame) => {
    const k = solveOrganicKinematics(f);
    const sleeping = f.pose === "sleep";

    if (awakeRef.current) awakeRef.current.style.display = sleeping ? "none" : "inline";
    if (sleepRef.current) sleepRef.current.style.display = sleeping ? "inline" : "none";

    if (sleeping) {
      if (sleepBodyRef.current) {
        sleepBodyRef.current.setAttribute(
          "transform",
          `scale(${k.sleepBreatheX.toFixed(3)} ${k.sleepBreatheY.toFixed(3)})`,
        );
      }
      if (sleepTailRef.current) {
        sleepTailRef.current.setAttribute("transform", `rotate(${k.sleepTailWave.toFixed(2)})`);
      }
      return;
    }

    if (shadowRef.current) {
      shadowRef.current.setAttribute("rx", (20 * k.shadowScaleX).toFixed(1));
      shadowRef.current.setAttribute("ry", (5 * k.shadowScaleX).toFixed(1));
      shadowRef.current.setAttribute("opacity", k.shadowOpacity.toFixed(2));
    }

    if (bodyRootRef.current) {
      bodyRootRef.current.setAttribute(
        "transform",
        `translate(0 ${k.bodyY.toFixed(2)}) scale(${(k.facingSafe * k.stretchX).toFixed(3)} ${k.stretchY.toFixed(3)}) rotate(${k.bodyTilt.toFixed(2)})`,
      );
    }

    if (tailBaseRef.current) tailBaseRef.current.setAttribute("d", k.tailPath);
    if (tailCreaseRef.current) tailCreaseRef.current.setAttribute("d", k.tailPath);

    if (torsoRef.current) {
      torsoRef.current.setAttribute("cx", k.torsoCx.toFixed(1));
      torsoRef.current.setAttribute("cy", k.torsoCy.toFixed(1));
      torsoRef.current.setAttribute("rx", (k.torsoRx * 0.96).toFixed(1));
      torsoRef.current.setAttribute("ry", (k.torsoRy * 0.93).toFixed(1));
    }
    if (saddleRef.current) {
      saddleRef.current.setAttribute("cx", (k.torsoCx - 5.2).toFixed(1));
      saddleRef.current.setAttribute("cy", (k.torsoCy - 4.8).toFixed(1));
      saddleRef.current.setAttribute("rx", (k.torsoRx * 0.6).toFixed(1));
      saddleRef.current.setAttribute("ry", (k.torsoRy * 0.44).toFixed(1));
    }

    if (legBLRef.current) {
      legBLRef.current.setAttribute(
        "transform",
        `translate(${(k.backHipX + 2.5).toFixed(1)} -10.5) rotate(${k.legBL.toFixed(1)})`,
      );
    }
    if (legFRRef.current) {
      legFRRef.current.setAttribute(
        "transform",
        `translate(${(k.frontHipX - 2.5).toFixed(1)} -10.5) rotate(${k.legFR.toFixed(1)})`,
      );
    }
    if (legBRRef.current) {
      legBRRef.current.setAttribute(
        "transform",
        `translate(${k.backHipX.toFixed(1)} ${(-10 + k.legBRLiftY).toFixed(1)}) rotate(${k.legBR.toFixed(1)})`,
      );
    }
    if (legFLRef.current) {
      legFLRef.current.setAttribute(
        "transform",
        `translate(${k.frontHipX.toFixed(1)} ${(-10 + k.legFLLiftY).toFixed(1)}) rotate(${k.legFL.toFixed(1)})`,
      );
    }

    if (collarGroupRef.current) {
      collarGroupRef.current.setAttribute(
        "transform",
        `translate(${(k.headX - 3.5).toFixed(1)} ${(k.headY + 9.2).toFixed(1)})`,
      );
    }
    if (charmRef.current) {
      charmRef.current.setAttribute("transform", `translate(4.8 1.5) rotate(${k.collarSway.toFixed(1)})`);
    }

    if (headRef.current) {
      headRef.current.setAttribute(
        "transform",
        `translate(${k.headX.toFixed(1)} ${k.headY.toFixed(1)}) rotate(${k.headTilt.toFixed(2)})`,
      );
    }
    if (earLRef.current) earLRef.current.setAttribute("transform", `translate(-8.2 -9) rotate(${k.earLRot.toFixed(1)})`);
    if (earRRef.current) earRRef.current.setAttribute("transform", `translate(7.5 -9) rotate(${k.earRRot.toFixed(1)})`);

    if (eyesOpenRef.current) {
      eyesOpenRef.current.style.display = k.showHappyEyes ? "none" : "inline";
      eyesOpenRef.current.setAttribute("transform", `translate(0 -0.5) scale(1 ${k.eyeScaleY.toFixed(3)})`);
    }
    if (eyesHappyRef.current) {
      eyesHappyRef.current.style.display = k.showHappyEyes ? "inline" : "none";
    }
    if (pupilsRef.current) {
      pupilsRef.current.setAttribute("transform", `translate(${k.pupilDx.toFixed(2)} ${k.pupilDy.toFixed(2)})`);
    }
    if (teaserWrapRef.current) {
      teaserWrapRef.current.setAttribute("transform", `scale(${f.dir < 0 ? -1 : 1} 1)`);
    }
  });

  useEffect(() => {
    if (registerRigHandle && catId) return;
    applyFrame.current(makeDefaultFrame(initialPose, initialEyeState, initialDir));
  }, [catId, initialDir, initialEyeState, initialPose, registerRigHandle]);

  useEffect(() => {
    if (!registerRigHandle || !catId) return;
    applyFrame.current(makeDefaultFrame(initialPose, initialEyeState, initialDir));
    const handle: CatRigHandle = { apply: (frame) => applyFrame.current(frame) };
    registerRigHandle(catId, handle);
    return () => registerRigHandle(catId, null);
    // Initial mount registration only; subsequent 60fps pose/eye updates arrive via `handle.apply(frame)`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catId, registerRigHandle]);

  const stickerFilterId = `zhituan-sticker-${uid}`;
  const paperPatternId = `zhituan-paper-${uid}`;
  const nightFilter = isDark ? "brightness(0.84) saturate(0.92)" : undefined;

  return (
    <g stroke="none" style={nightFilter ? { filter: nightFilter } : undefined}>
      <defs>
        {/* Fixed-bounds unified die-cut white paper sticker rim + soft elevation shadow */}
        <filter
          id={stickerFilterId}
          filterUnits="userSpaceOnUse"
          x="-64"
          y="-86"
          width="128"
          height="104"
        >
          <feMorphology in="SourceAlpha" operator="dilate" radius="2.1" result="dilated" />
          <feFlood floodColor="#fffdf7" result="whiteRim" />
          <feComposite in="whiteRim" in2="dilated" operator="in" result="stickerOutline" />
          <feDropShadow
            in="stickerOutline"
            dx="0.8"
            dy="1.8"
            stdDeviation="1.4"
            floodColor="#3b2c1d"
            floodOpacity="0.28"
            result="stickerShadow"
          />
          <feMerge>
            <feMergeNode in="stickerShadow" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Subtle torn-washi paper fiber pattern */}
        <pattern id={paperPatternId} width="14" height="14" patternUnits="userSpaceOnUse">
          <rect width="14" height="14" fill="#f6ebd6" />
          <path d="M 0 5 L 7 3 L 14 6 L 14 14 L 0 14 Z" fill="#efe0c5" opacity="0.52" />
          <path d="M 2 11 L 9 9 L 13 12" stroke="#fffbf2" strokeWidth="0.7" fill="none" opacity="0.65" />
        </pattern>

        <linearGradient id={`zhituan-walnut-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ad7949" />
          <stop offset="55%" stopColor="#946238" />
          <stop offset="100%" stopColor="#7c502c" />
        </linearGradient>
      </defs>

      {/* Awake articulated paper-collage sticker puppet */}
      <g ref={awakeRef}>
        <ellipse ref={shadowRef} cx="0" cy="1.8" rx="20" ry="5" fill="#59432d" opacity="0.18" />
        <g filter={`url(#${stickerFilterId})`}>
          <g ref={bodyRootRef}>
            {/* Upturned walnut torn-paper tail */}
            <path
              ref={tailBaseRef}
              d="M -11 -9 Q -24 -12 -23 -25"
              fill="none"
              stroke={`url(#zhituan-walnut-${uid})`}
              strokeWidth="7.8"
              strokeLinecap="round"
            />
            <path
              ref={tailCreaseRef}
              d="M -11 -9 Q -24 -12 -23 -25"
              fill="none"
              stroke="#c99a6c"
              strokeWidth="2.2"
              strokeDasharray="3 5"
              strokeLinecap="round"
              opacity="0.55"
            />

            {/* Far legs */}
            <g ref={legBLRef} transform="translate(-5.5 -10.5)">
              <path d="M -3.5 -1 L 3.2 -1 L 2.8 10.6 L -3.2 10.6 Z" fill="#e8d6b7" />
              <ellipse cx="0.6" cy="10.8" rx="4.2" ry="2.6" fill="#dfb98b" />
            </g>
            <g ref={legFRRef} transform="translate(3.5 -10.5)">
              <path d="M -3.2 -1 L 3.2 -1 L 2.8 10.6 L -3.0 10.6 Z" fill="#e8d6b7" />
              <ellipse cx="0.6" cy="10.8" rx="4.0" ry="2.6" fill="#dfb98b" />
            </g>

            {/* Layered torn-paper torso + walnut saddle */}
            <ellipse ref={torsoRef} cx="0" cy="-15" rx="14.2" ry="12.8" fill={`url(#${paperPatternId})`} />
            <ellipse ref={saddleRef} cx="-5.2" cy="-19.8" rx="8.6" ry="5.6" fill={`url(#zhituan-walnut-${uid})`} />
            {/* Torn-paper neck ruff triangle */}
            <path d="M -3 -22 L 10 -22 L 5 -11 L -1 -15 Z" fill="#fbf3e4" opacity="0.88" />

            {/* Near legs */}
            <g ref={legBRRef} transform="translate(-8 -10)">
              <path d="M -3.8 -1 L 3.8 -1 L 3.2 11 L -3.4 11 Z" fill={`url(#${paperPatternId})`} />
              <ellipse cx="0.8" cy="11.2" rx="4.4" ry="2.8" fill="#e5c092" />
            </g>
            <g ref={legFLRef} transform="translate(6 -10)">
              <path d="M -3.5 -1 L 3.5 -1 L 3.0 11 L -3.2 11 Z" fill={`url(#${paperPatternId})`} />
              <ellipse cx="0.8" cy="11.2" rx="4.3" ry="2.8" fill="#e5c092" />
            </g>

            {/* Signature floral collar + swinging scalloped postage-stamp charm! */}
            <g ref={collarGroupRef} transform="translate(4 -22.3)">
              <path d="M -8 -2 Q 2 3.2 11 -1.5" fill="none" stroke="#c3955d" strokeWidth="3.3" strokeLinecap="round" />
              <path d="M -6 -1.1 Q 2 2.6 9.5 -0.9" fill="none" stroke="#6f8754" strokeWidth="1.2" strokeDasharray="2 3" />
              <g ref={charmRef} transform="translate(4.8 1.5)">
                <rect x="-4.4" y="0" width="8.8" height="9.4" rx="1.2" fill="#fbf3df" stroke="#c79e6a" strokeWidth="1.05" strokeDasharray="1.8 0.9" />
                <path d="M 0 7.6 L 0 4.4 M 0 6.2 L -1.8 4.8 M 0 5.8 L 1.8 4.6" stroke="#66804e" strokeWidth="0.9" strokeLinecap="round" />
                <circle cx="-1.3" cy="3.1" r="1.15" fill="#cf5a45" />
                <circle cx="1.3" cy="3.4" r="1.05" fill="#cf5a45" />
              </g>
            </g>

            {/* Articulated paper-cut Head */}
            <g ref={headRef} transform="translate(7.5 -31.5)">
              {/* Left walnut ear (layered torn paper) */}
              <g ref={earLRef} transform="translate(-8.2 -9)">
                <polygon points="-4.5,5 -4.2,-12.5 6.2,-0.5" fill={`url(#zhituan-walnut-${uid})`} />
                <path d="M -4 -3 L 3 -1" stroke="#c59465" strokeWidth="0.9" opacity="0.6" />
              </g>
              {/* Right sandy-cream ear */}
              <g ref={earRRef} transform="translate(7.5 -9)">
                <polygon points="-5.8,-0.5 4.2,-12.5 4.8,5" fill="#ead8bc" />
                <polygon points="-3.4,1 2.6,-8.8 3.1,3.5" fill="#d9b489" opacity="0.72" />
              </g>

              {/* Faceted cream paper head */}
              <path
                d="M -14.2 1.2 L -12.6 -7.5 L -5.5 -11.8 L 4.5 -12 L 12.2 -7.5 L 14.4 0.5 L 11.4 8.5 L 2.2 11.2 L -8.6 9.4 Z"
                fill={`url(#${paperPatternId})`}
              />
              {/* Sandy forehead diamond & cheek patches (exact Zhituan markings!) */}
              <polygon points="-4.5,-11.6 3.5,-11.8 1.5,-4.2 -1.8,-5.5" fill="#dfb685" opacity="0.9" />
              <polygon points="-13.6,0.8 -6.2,-0.5 -5.2,6.2 -10.8,7.4" fill="#dcb384" opacity="0.82" />
              <polygon points="8.6,-0.2 13.8,0.6 11.4,6.8 7.4,5.8" fill="#dcb384" opacity="0.78" />

              {/* Expressive almond eyes */}
              <g ref={eyesOpenRef} transform="translate(0 -0.5)">
                <g ref={pupilsRef}>
                  <path d="M -7.5 -1.4 Q -4 -3.6 -0.6 -0.8 Q -3.8 1.6 -7.5 -1.4 Z" fill="#462f1d" />
                  <path d="M 3.4 -0.9 Q 6.4 -3.4 9.2 -1.0 Q 6.4 1.5 3.4 -0.9 Z" fill="#462f1d" />
                  <circle cx="-4.6" cy="-1.2" r="0.85" fill="#ffffff" />
                  <circle cx="5.8" cy="-1.1" r="0.8" fill="#ffffff" />
                </g>
              </g>

              {/* Happy crescent eyes */}
              <g ref={eyesHappyRef} style={{ display: "none" }} fill="none" stroke="#462f1d" strokeWidth="1.65" strokeLinecap="round">
                <path d="M -6.8 0 Q -4 -2.6 -1.2 0" />
                <path d="M 3.6 0 Q 6.2 -2.6 8.8 0" />
              </g>

              {/* Coral nose, sleek mouth & delicate white whiskers */}
              <polygon points="0.6,1.6 3.2,1.6 1.9,3.4" fill="#dc7a62" />
              <path d="M 1.9 3.3 L 1.9 4.7 M 0.3 5.2 Q 1.9 4.7 3.6 5.3" fill="none" stroke="#5b3f2b" strokeWidth="1.05" strokeLinecap="round" />
              <path
                d="M -6.4 2.8 L -14.2 1.8 M -6.2 4.6 L -13.6 5.2 M 8.8 2.8 L 15.6 2.0 M 8.6 4.5 L 15.0 5.0"
                stroke="#fffdf7"
                strokeWidth="1.15"
                strokeLinecap="round"
              />
            </g>
          </g>
        </g>

        {showTeaser ? (
          <g ref={teaserWrapRef}>
            <g transform="translate(22 -48)" className={artStyles.teaserSwing}>
              <path d="M22-18L0 0" stroke="#8c6a4a" strokeWidth={1.3} />
              <path d="M0 0q-6 6-10 3 2-6 8-7Z" fill="#d97f5c" />
              <path d="M-2 2q-4 8-8 6 1-5 6-7Z" fill="#e9b86b" />
            </g>
          </g>
        ) : null}
      </g>

      {/* Sleeping Zhituan paper-collage sticker */}
      <g ref={sleepRef} style={{ display: "none" }} transform="translate(0 2)">
        <ellipse cx="0" cy="-1" rx="22" ry="5.8" fill="#59432d" opacity="0.16" />
        <g filter={`url(#${stickerFilterId})`}>
          <g ref={sleepBodyRef}>
            <g ref={sleepTailRef} transform="translate(13 -6)">
              <path
                d="M -2 0 C 8 -2 12 4 4 8 C -4 11 -16 9 -24 5"
                fill="none"
                stroke={`url(#zhituan-walnut-${uid})`}
                strokeWidth="7.4"
                strokeLinecap="round"
              />
            </g>
            <ellipse cx="2" cy="-12" rx="20.5" ry="11.8" fill={`url(#${paperPatternId})`} />
            <ellipse cx="5.5" cy="-18" rx="11.2" ry="5.2" fill={`url(#zhituan-walnut-${uid})`} />
            <g transform="translate(-11 -14)">
              <polygon points="-8,-4 -8,-15 0,-7" fill={`url(#zhituan-walnut-${uid})`} />
              <polygon points="2,-7 10,-15 9,-3" fill="#ead8bc" />
              <ellipse cx="0" cy="0" rx="11.6" ry="9.6" fill={`url(#${paperPatternId})`} />
              <polygon points="-3.5,-9 3,-9 0,-3" fill="#dfb685" opacity="0.88" />
              <path d="M -6.2 0.2 Q -3.8 2.2 -1.4 0.2 M 1.4 0.2 Q 3.8 2.2 6.2 0.2" fill="none" stroke="#462f1d" strokeWidth="1.4" strokeLinecap="round" />
              <polygon points="-1,2 1.2,2 0.1,3.4" fill="#dc7a62" />
            </g>
          </g>
        </g>
        <text x="14" y="-24" fontSize="8.5" fontStyle="italic" fontWeight="700" fill={isDark ? "#d8cbb8" : "#7c6752"} className={artStyles.catSleepZ1}>z</text>
        <text x="20" y="-30" fontSize="10" fontStyle="italic" fontWeight="700" fill={isDark ? "#d8cbb8" : "#7c6752"} className={artStyles.catSleepZ2}>Z</text>
      </g>
    </g>
  );
}

/**
 * 3. Crisp Quantized Pixel-Grid Rig — `pixel_mantou` (馒头 · 像素风格)
 * Authentic chubby cream pixel mochi cat driven on an integer pixel grid (`shapeRendering="crispEdges"`)
 * quantized to snappy 14fps integer pixel steps so edges NEVER blur or rotate obliquely.
 */
function MantouPixelRig({
  catId,
  initialPose,
  initialEyeState,
  initialDir,
  isDark,
  showTeaser,
  registerRigHandle,
}: {
  catId?: string;
  initialPose: CatPose;
  initialEyeState: CatEyeState;
  initialDir: 1 | -1;
  isDark: boolean;
  showTeaser: boolean;
  registerRigHandle?: (catId: string, handle: CatRigHandle | null) => void;
}) {
  const awakeRef = useRef<SVGGElement | null>(null);
  const sleepRef = useRef<SVGGElement | null>(null);
  const shadowRef = useRef<SVGRectElement | null>(null);
  const facingRef = useRef<SVGGElement | null>(null);
  const bodyWrapRef = useRef<SVGGElement | null>(null);
  const tailSeg1Ref = useRef<SVGGElement | null>(null);
  const tailSeg2Ref = useRef<SVGGElement | null>(null);
  const legBLRef = useRef<SVGGElement | null>(null);
  const legBRRef = useRef<SVGGElement | null>(null);
  const legFLRef = useRef<SVGGElement | null>(null);
  const legFRRef = useRef<SVGGElement | null>(null);
  const headWrapRef = useRef<SVGGElement | null>(null);
  const earLRef = useRef<SVGGElement | null>(null);
  const earRRef = useRef<SVGGElement | null>(null);
  const eyesOpenRef = useRef<SVGGElement | null>(null);
  const eyesClosedRef = useRef<SVGGElement | null>(null);
  const eyesHappyRef = useRef<SVGGElement | null>(null);
  const sleepBodyRef = useRef<SVGGElement | null>(null);
  const teaserWrapRef = useRef<SVGGElement | null>(null);

  const applyFrame = useRef((f: CatRigFrame) => {
    const sleeping = f.pose === "sleep";
    if (awakeRef.current) awakeRef.current.style.display = sleeping ? "none" : "inline";
    if (sleepRef.current) sleepRef.current.style.display = sleeping ? "inline" : "none";

    // Quantize clock to crisp 14fps stepped pixel cadence (1 pixel cell = 2 SVG units)
    const P = 2;
    const qt = f.reducedMotion ? 0 : Math.floor(f.time * 14) / 14;

    if (sleeping) {
      const breathePx = f.reducedMotion ? 0 : Math.sin(qt * 1.8) > 0.35 ? -P : 0;
      if (sleepBodyRef.current) {
        sleepBodyRef.current.setAttribute("transform", `translate(0 ${breathePx})`);
      }
      return;
    }

    const isWalk = f.pose === "walk" || f.speedNorm > 0.08;
    const isGroom = f.pose === "groom" && !isWalk;
    const isStretch = f.pose === "stretch" && !isWalk;
    const isEat = f.pose === "eat" && !isWalk;
    const isPlay = f.pose === "play" && !isWalk;

    // Integer pixel offsets only (no diagonal sub-pixel blur!)
    const hopPx = Math.round(f.hopZ / P) * P;
    const qStep = Math.floor((f.walkCycle / (Math.PI * 2)) * 8);
    const walkSin = isWalk ? Math.sin((qStep / 8) * Math.PI * 2) : 0;
    const walkCos = isWalk ? Math.cos((qStep / 8) * Math.PI * 2) : 0;
    const bobPx = isWalk
      ? (Math.abs(walkSin) > 0.45 ? -P : 0)
      : isPlay
        ? -Math.round(Math.abs(Math.sin(qt * 7)) * 2) * P
        : (Math.sin(qt * 2.4) > 0.55 ? -P : 0);

    const stretchShift = isStretch && f.posePhase > 0.15 && f.posePhase < 0.85 ? P : 0;
    const groomLift = isGroom && Math.sin(qt * 8) > 0 ? 1 : 0;
    const eatDip = isEat ? (Math.sin(qt * 9) > 0 ? 2 * P : P) : 0;

    if (shadowRef.current) {
      const sw = hopPx > 4 ? 24 : 32;
      shadowRef.current.setAttribute("x", String(-sw / 2));
      shadowRef.current.setAttribute("width", String(sw));
    }

    if (facingRef.current) {
      facingRef.current.setAttribute("transform", `scale(${f.dir < 0 ? -1 : 1} 1)`);
    }

    if (bodyWrapRef.current) {
      bodyWrapRef.current.setAttribute("transform", `translate(0 ${bobPx - hopPx + stretchShift})`);
    }

    // Alternating integer-stepped stubby pixel paws
    const flX = isWalk ? Math.round(walkSin * 2) * P : isStretch ? 3 * P : isGroom ? P : 0;
    const flY = isWalk ? (walkCos > 0.35 ? -P : 0) : isGroom ? (-4 - groomLift) * P : isPlay ? -2 * P : 0;
    const frX = isWalk ? Math.round(-walkSin * 2) * P : isStretch ? 2 * P : 0;
    const frY = isWalk ? (walkCos < -0.35 ? -P : 0) : isPlay ? -P : 0;
    const blX = isWalk ? Math.round(-walkSin * 2) * P : isStretch ? -2 * P : 0;
    const blY = isWalk ? (walkCos < -0.35 ? -P : 0) : 0;
    const brX = isWalk ? Math.round(walkSin * 2) * P : isStretch ? -P : 0;
    const brY = isWalk ? (walkCos > 0.35 ? -P : 0) : 0;

    if (legFLRef.current) legFLRef.current.setAttribute("transform", `translate(${flX} ${flY})`);
    if (legFRRef.current) legFRRef.current.setAttribute("transform", `translate(${frX} ${frY})`);
    if (legBLRef.current) legBLRef.current.setAttribute("transform", `translate(${blX} ${blY})`);
    if (legBRRef.current) legBRRef.current.setAttribute("transform", `translate(${brX} ${brY})`);

    // Pixel tail shifts crisply pixel-by-pixel!
    const tailWave = f.reducedMotion ? 0 : Math.round(Math.sin(qt * (isWalk ? 6.5 : 2.6)));
    const tailTipWave = f.reducedMotion ? 0 : Math.round(Math.sin(qt * (isWalk ? 6.5 : 2.6) - 0.9));
    if (tailSeg1Ref.current) {
      tailSeg1Ref.current.setAttribute("transform", `translate(${tailWave * P} ${isStretch ? -2 * P : 0})`);
    }
    if (tailSeg2Ref.current) {
      tailSeg2Ref.current.setAttribute(
        "transform",
        `translate(${(tailWave + tailTipWave) * P} ${isStretch ? -4 * P : -Math.abs(tailTipWave) * P})`,
      );
    }

    // Head bob & ear twitch pixel shifts
    const headDx = isStretch ? 2 * P : isEat ? P : 0;
    const headDy = eatDip + (isGroom && groomLift ? P : 0) + (isStretch ? P : 0);
    if (headWrapRef.current) {
      headWrapRef.current.setAttribute("transform", `translate(${headDx} ${headDy})`);
    }
    const earLDy = Math.abs(f.earTwitchL) > 0.08 ? P : 0;
    const earRDy = Math.abs(f.earTwitchR) > 0.08 ? P : 0;
    if (earLRef.current) earLRef.current.setAttribute("transform", `translate(0 ${earLDy})`);
    if (earRRef.current) earRRef.current.setAttribute("transform", `translate(0 ${earRDy})`);

    const showHappy = f.eyeState === "happy" || isEat || (isGroom && groomLift === 1) || isStretch;
    const showBlink = !showHappy && f.blinkAmt > 0.45;
    if (eyesOpenRef.current) eyesOpenRef.current.style.display = !showHappy && !showBlink ? "inline" : "none";
    if (eyesClosedRef.current) eyesClosedRef.current.style.display = showBlink ? "inline" : "none";
    if (eyesHappyRef.current) eyesHappyRef.current.style.display = showHappy ? "inline" : "none";

    if (teaserWrapRef.current) {
      teaserWrapRef.current.setAttribute("transform", `scale(${f.dir < 0 ? -1 : 1} 1)`);
    }
  });

  useEffect(() => {
    if (registerRigHandle && catId) return;
    applyFrame.current(makeDefaultFrame(initialPose, initialEyeState, initialDir));
  }, [catId, initialDir, initialEyeState, initialPose, registerRigHandle]);

  useEffect(() => {
    if (!registerRigHandle || !catId) return;
    applyFrame.current(makeDefaultFrame(initialPose, initialEyeState, initialDir));
    const handle: CatRigHandle = { apply: (frame) => applyFrame.current(frame) };
    registerRigHandle(catId, handle);
    return () => registerRigHandle(catId, null);
    // Initial mount registration only; subsequent 60fps pose/eye updates arrive via `handle.apply(frame)`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catId, registerRigHandle]);

  const nightFilter = isDark ? "brightness(0.86) saturate(0.94)" : undefined;
  const ink = "#2e231a";
  const cream = "#faf5e8";
  const shade = "#ebe0c9";
  const tan = "#c7a680";

  return (
    <g shapeRendering="crispEdges" stroke="none" style={nightFilter ? { filter: nightFilter } : undefined}>
      {/* Awake plump pixel mochi cat */}
      <g ref={awakeRef}>
        <rect ref={shadowRef} x="-16" y="-1" width="32" height="4" fill="#6f5841" opacity="0.2" />
        <g ref={facingRef}>
          <g ref={bodyWrapRef}>
            {/* Pixel tail (2 crisp stepped segments with tan tip!) */}
            <g ref={tailSeg1Ref}>
              <rect x="-22" y="-20" width="8" height="10" fill={ink} />
              <rect x="-20" y="-18" width="6" height="6" fill={cream} />
              <rect x="-20" y="-14" width="6" height="2" fill={shade} />
            </g>
            <g ref={tailSeg2Ref}>
              <rect x="-24" y="-30" width="8" height="12" fill={ink} />
              <rect x="-22" y="-28" width="4" height="8" fill={tan} />
              <rect x="-22" y="-22" width="4" height="2" fill={cream} />
            </g>

            {/* Far pixel legs */}
            <g ref={legBLRef}>
              <rect x="-12" y="-8" width="8" height="8" fill={ink} />
              <rect x="-10" y="-8" width="4" height="6" fill={shade} />
            </g>
            <g ref={legFRRef}>
              <rect x="6" y="-8" width="8" height="8" fill={ink} />
              <rect x="8" y="-8" width="4" height="6" fill={shade} />
            </g>

            {/* Plump mochi-ball pixel torso */}
            <rect x="-16" y="-28" width="32" height="20" fill={ink} />
            <rect x="-18" y="-24" width="36" height="14" fill={ink} />
            <rect x="-14" y="-30" width="28" height="22" fill={ink} />
            <rect x="-14" y="-26" width="28" height="16" fill={cream} />
            <rect x="-16" y="-22" width="32" height="10" fill={cream} />
            <rect x="-12" y="-28" width="24" height="18" fill={cream} />
            {/* Soft mochi underside shading + crisp specular highlight */}
            <rect x="-14" y="-12" width="28" height="4" fill={shade} />
            <rect x="-12" y="-24" width="4" height="4" fill="#ffffff" />
            <rect x="-14" y="-20" width="2" height="4" fill="#ffffff" />

            {/* Near pixel legs */}
            <g ref={legBRRef}>
              <rect x="-14" y="-8" width="8" height="8" fill={ink} />
              <rect x="-12" y="-8" width="4" height="6" fill={cream} />
            </g>
            <g ref={legFLRef}>
              <rect x="4" y="-8" width="8" height="8" fill={ink} />
              <rect x="6" y="-8" width="4" height="6" fill={cream} />
            </g>

            {/* Pixel Head + Tan Ears + Expressive Eyes */}
            <g ref={headWrapRef}>
              {/* Left tan ear */}
              <g ref={earLRef}>
                <rect x="-8" y="-44" width="8" height="10" fill={ink} />
                <rect x="-6" y="-46" width="4" height="4" fill={ink} />
                <rect x="-6" y="-42" width="4" height="8" fill={tan} />
              </g>
              {/* Right tan ear */}
              <g ref={earRRef}>
                <rect x="8" y="-44" width="8" height="10" fill={ink} />
                <rect x="10" y="-46" width="4" height="4" fill={ink} />
                <rect x="10" y="-42" width="4" height="8" fill={tan} />
              </g>

              {/* Round chubby pixel face */}
              <rect x="-10" y="-38" width="28" height="18" fill={ink} />
              <rect x="-12" y="-36" width="32" height="14" fill={ink} />
              <rect x="-8" y="-36" width="24" height="14" fill={cream} />
              <rect x="-10" y="-34" width="28" height="10" fill={cream} />
              {/* Top forehead gleam */}
              <rect x="6" y="-36" width="4" height="4" fill="#ffffff" />

              {/* Peachy pixel blush marks */}
              <rect x="-4" y="-26" width="4" height="2" fill="#f4a88e" />
              <rect x="12" y="-26" width="4" height="2" fill="#f4a88e" />

              {/* Open 2x3 pixel eyes with crisp white glint */}
              <g ref={eyesOpenRef}>
                <rect x="0" y="-32" width="4" height="6" fill={ink} />
                <rect x="10" y="-32" width="4" height="6" fill={ink} />
                <rect x="0" y="-32" width="2" height="2" fill="#ffffff" />
                <rect x="10" y="-32" width="2" height="2" fill="#ffffff" />
              </g>
              {/* Blinking 1px horizontal eyes */}
              <g ref={eyesClosedRef} style={{ display: "none" }}>
                <rect x="0" y="-28" width="4" height="2" fill={ink} />
                <rect x="10" y="-28" width="4" height="2" fill={ink} />
              </g>
              {/* Happy pixel ^ ^ eyes */}
              <g ref={eyesHappyRef} style={{ display: "none" }}>
                <rect x="0" y="-30" width="2" height="2" fill={ink} />
                <rect x="2" y="-32" width="2" height="2" fill={ink} />
                <rect x="4" y="-30" width="2" height="2" fill={ink} />
                <rect x="10" y="-30" width="2" height="2" fill={ink} />
                <rect x="12" y="-32" width="2" height="2" fill={ink} />
                <rect x="14" y="-30" width="2" height="2" fill={ink} />
              </g>

              {/* Cute pink T-shaped pixel nose */}
              <rect x="5" y="-28" width="4" height="2" fill="#eb8b99" />
              <rect x="6" y="-26" width="2" height="2" fill="#eb8b99" />
            </g>
          </g>
        </g>

        {showTeaser ? (
          <g ref={teaserWrapRef}>
            <g transform="translate(20 -48)" className={artStyles.teaserSwing}>
              <rect x="0" y="-2" width="16" height="2" fill="#8c6a4a" />
              <rect x="-6" y="0" width="8" height="6" fill="#d97f5c" />
              <rect x="-4" y="4" width="6" height="4" fill="#e9b86b" />
            </g>
          </g>
        ) : null}
      </g>

      {/* Sleeping pixel mochi dumpling */}
      <g ref={sleepRef} style={{ display: "none" }} transform="translate(0 2)">
        <rect x="-18" y="-3" width="36" height="4" fill="#6f5841" opacity="0.2" />
        <g ref={sleepBodyRef}>
          <rect x="-18" y="-16" width="36" height="14" fill={ink} />
          <rect x="-16" y="-18" width="32" height="16" fill={ink} />
          <rect x="-16" y="-14" width="32" height="10" fill={cream} />
          <rect x="-14" y="-16" width="28" height="12" fill={cream} />
          <rect x="-14" y="-6" width="28" height="2" fill={shade} />
          {/* Tan ears & curled tail tip */}
          <rect x="-14" y="-22" width="6" height="6" fill={ink} />
          <rect x="-12" y="-20" width="2" height="4" fill={tan} />
          <rect x="-4" y="-22" width="6" height="6" fill={ink} />
          <rect x="-2" y="-20" width="2" height="4" fill={tan} />
          <rect x="10" y="-10" width="6" height="4" fill={tan} />
          {/* Closed sleepy pixel eyes & pink nose */}
          <rect x="-12" y="-11" width="4" height="2" fill={ink} />
          <rect x="-4" y="-11" width="4" height="2" fill={ink} />
          <rect x="-7" y="-9" width="2" height="2" fill="#eb8b99" />
        </g>
        <text x="14" y="-20" fontSize="8.5" fontFamily="monospace" fontWeight="700" fill={isDark ? "#d8cbb8" : "#6f5841"} className={artStyles.catSleepZ1}>z</text>
        <text x="20" y="-26" fontSize="10" fontFamily="monospace" fontWeight="700" fill={isDark ? "#d8cbb8" : "#6f5841"} className={artStyles.catSleepZ2}>Z</text>
      </g>
    </g>
  );
}

/**
 * Dispatches one of the 3 V1 representative cats (`journal_nuomi`, `collage_zhituan`,
 * `pixel_mantou`) to its style-authentic 60fps articulated skeletal rig.
 */
export function NookCatRigGraphic({
  catId,
  templateCode,
  pose,
  eyeState,
  dir,
  isDark = false,
  showTeaser = false,
  registerRigHandle,
}: {
  catId?: string;
  templateCode: string;
  pose: CatPose;
  eyeState: CatEyeState;
  dir: 1 | -1;
  isDark?: boolean;
  showTeaser?: boolean;
  registerRigHandle?: (catId: string, handle: CatRigHandle | null) => void;
}) {
  if (templateCode === "collage_zhituan") {
    return (
      <ZhituanCollageRig
        catId={catId}
        initialPose={pose}
        initialEyeState={eyeState}
        initialDir={dir}
        isDark={isDark}
        showTeaser={showTeaser}
        registerRigHandle={registerRigHandle}
      />
    );
  }
  if (templateCode === "pixel_mantou") {
    return (
      <MantouPixelRig
        catId={catId}
        initialPose={pose}
        initialEyeState={eyeState}
        initialDir={dir}
        isDark={isDark}
        showTeaser={showTeaser}
        registerRigHandle={registerRigHandle}
      />
    );
  }
  return (
    <NuomiWatercolorRig
      catId={catId}
      initialPose={pose}
      initialEyeState={eyeState}
      initialDir={dir}
      isDark={isDark}
      showTeaser={showTeaser}
      registerRigHandle={registerRigHandle}
    />
  );
}
