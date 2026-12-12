"use client";

import React, { useEffect } from "react";

import {
  type CatArtStyle,
  type CatCoatPalette,
  type CatCraft,
  type CatPoseSpriteKey,
  type CatSpriteSpec,
  DEFAULT_CAT_POSE_BOXES,
  getCatTemplate,
} from "@/lib/nook-catalog";
import {
  type CatEyeState,
  type CatPose,
  type CatReactionPulse,
  type CatRigHandle,
  isRiggedCatTemplate,
} from "./cat-rig-types";
import artStyles from "./nook-art.module.css";
import { NookCatRigGraphic } from "./nook-cat-rig";

export type { CatEyeState, CatPose, CatReactionPulse, CatRigHandle };

const DEFAULT_COAT: CatCoatPalette = getCatTemplate("journal_nuomi").coat;

function hashPhaseSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getCatMotionStyle(phaseSeed?: string): React.CSSProperties | undefined {
  if (!phaseSeed) return undefined;
  const h = hashPhaseSeed(phaseSeed);
  const f1 = (h % 1000) / 1000;
  const f2 = ((h >>> 8) % 1000) / 1000;
  const f3 = ((h >>> 16) % 1000) / 1000;
  const f4 = ((h >>> 22) % 1000) / 1000;

  return {
    ["--cat-breathe-dur" as string]: `${(2.65 + f1 * 0.8).toFixed(2)}s`,
    ["--cat-sleep-dur" as string]: `${(3.8 + f2 * 0.85).toFixed(2)}s`,
    ["--cat-tail-dur" as string]: `${(2.45 + f3 * 1.05).toFixed(2)}s`,
    ["--cat-ear-dur" as string]: `${(5.2 + f4 * 2.6).toFixed(2)}s`,
    ["--cat-phase-delay" as string]: `${(-0.15 - f2 * 3.0).toFixed(2)}s`,
    ["--cat-tail-delay" as string]: `${(-0.25 - f4 * 2.7).toFixed(2)}s`,
    ["--cat-ear-delay" as string]: `${(-0.45 - f1 * 5.9).toFixed(2)}s`,
    ["--cat-walk-dur" as string]: `${(0.39 + f3 * 0.06).toFixed(2)}s`,
  };
}

/**
 * Hand-crafted foil-sealed booster pack illustration for the Workbench
 * ("🃏 猫包与猫册") pedestal trigger.
 */
export function NookBoosterPackSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 112 146"
      className={className}
      width="80"
      height="104"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hachimi-pack-foil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fdf9f0" />
          <stop offset="48%" stopColor="#f3e6cf" />
          <stop offset="76%" stopColor="#ead5b3" />
          <stop offset="100%" stopColor="#f8efde" />
        </linearGradient>
        <linearGradient id="hachimi-pack-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0.52" />
          <stop offset="56%" stopColor="#fff6d6" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g stroke="#46392e" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round">
        <ellipse cx="56" cy="138" rx="34" ry="5" fill="#6f5841" opacity=".16" stroke="none" />
        <path
          d="M16 14 L22 10 L28 14 L34 10 L40 14 L46 10 L52 14 L58 10 L64 14 L70 10 L76 14 L82 10 L88 14 L96 10 L96 132 L88 128 L82 132 L76 128 L70 132 L64 128 L58 132 L52 128 L46 132 L40 128 L34 132 L28 128 L22 132 L16 128 Z"
          fill="url(#hachimi-pack-foil)"
        />
        <path d="M17 22 H95 M17 120 H95" stroke="#b99c74" strokeWidth={1.1} />
        <path
          d="M22 16 v5 M30 16 v5 M38 16 v5 M46 16 v5 M54 16 v5 M62 16 v5 M70 16 v5 M78 16 v5 M86 16 v5"
          stroke="#c8ae88"
          strokeWidth={0.95}
        />
        <path d="M18 28 H94" stroke="#c84b38" strokeWidth={1.4} strokeDasharray="4 3" />
        <rect x="24" y="34" width="64" height="78" rx="9" fill="#faf5e9" stroke="#9e825f" strokeWidth={1.1} />
        <circle cx="56" cy="65" r="19" fill="#f2e4c9" stroke="none" />
        <path d="M44 59 l-3 -11 10 4.5 Z" fill="#b68158" strokeWidth={1.25} />
        <path d="M68 59 l3 -11 -10 4.5 Z" fill="#b68158" strokeWidth={1.25} />
        <ellipse cx="56" cy="67" rx="13.5" ry="11.2" fill="#fffaf0" strokeWidth={1.25} />
        <circle cx="51" cy="66" r="1.7" fill="#46392e" stroke="none" />
        <circle cx="61" cy="66" r="1.7" fill="#46392e" stroke="none" />
        <ellipse cx="47.5" cy="69.2" rx="2.1" ry="1.1" fill="#eab5a8" stroke="none" opacity=".72" />
        <ellipse cx="64.5" cy="69.2" rx="2.1" ry="1.1" fill="#eab5a8" stroke="none" opacity=".72" />
        <path d="M54.5 69.2 l1.5 1.3 1.5-1.3" fill="none" strokeWidth={1.1} />
        <rect x="33" y="92" width="46" height="14" rx="7" fill="#c84b38" stroke="none" />
        <text x="56" y="102" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#fffaf2" stroke="none">
          伴读猫卡
        </text>
        <polygon points="18,46 66,18 82,18 18,68" fill="url(#hachimi-pack-sheen)" stroke="none" />
      </g>
    </svg>
  );
}

function PixelCatGraphic({
  pose,
  eyeState,
  dir,
  showTeaser,
  coat,
  motionStyle,
  reactionAttr,
}: {
  pose: CatPose;
  eyeState: CatEyeState;
  dir: 1 | -1;
  showTeaser: boolean;
  coat: CatCoatPalette;
  motionStyle?: React.CSSProperties;
  reactionAttr?: string;
}) {
  const facing = dir < 0 ? -1 : 1;
  const animClass =
    pose === "walk"
      ? artStyles.catWalk
      : pose === "play"
        ? artStyles.catPlay
        : artStyles.catBreathe;
  if (pose === "sleep") {
    return (
      <g shapeRendering="crispEdges" stroke="none" transform="translate(0 2)">
        <g className={artStyles.catMotion} data-reaction={reactionAttr} style={motionStyle}>
          <rect x="-18" y="-4" width="36" height="5" fill="#6f5841" opacity=".18" />
          <g className={artStyles.catSleepBreathe}>
            <rect x="-18" y="-14" width="36" height="12" fill={coat.body} />
            <rect x="-20" y="-12" width="2" height="8" fill="#18161a" />
            <rect x="18" y="-12" width="2" height="8" fill="#18161a" />
            <rect x="-16" y="-16" width="32" height="2" fill="#18161a" />
            <rect x="-16" y="-2" width="32" height="2" fill="#18161a" />
            <rect x="0" y="-14" width="12" height="6" fill={coat.patch} />
            <rect x="-16" y="-20" width="4" height="4" fill={coat.ear} />
            <rect x="-6" y="-20" width="4" height="4" fill={coat.ear} />
            <rect x="-14" y="-10" width="4" height="2" fill={coat.eye} />
            <rect x="-8" y="-10" width="4" height="2" fill={coat.eye} />
          </g>
          <text
            x="14"
            y="-20"
            fontSize="8.5"
            fontFamily="monospace"
            fontWeight="700"
            fill="#6f5841"
            className={artStyles.catSleepZ1}
          >
            z
          </text>
          <text
            x="20"
            y="-26"
            fontSize="10"
            fontFamily="monospace"
            fontWeight="700"
            fill="#6f5841"
            className={artStyles.catSleepZ2}
          >
            Z
          </text>
        </g>
      </g>
    );
  }
  return (
    <g transform={`scale(${facing} 1)`} shapeRendering="crispEdges" stroke="none">
      <g className={artStyles.catMotion} data-reaction={reactionAttr} style={motionStyle}>
        <rect x="-15" y="-2" width="30" height="4" fill="#6f5841" opacity=".2" />
        <g className={animClass}>
          <rect
            x="-18"
            y="-24"
            width="4"
            height="14"
            fill={coat.tail}
            className={pose === "play" ? artStyles.catTailPlay : artStyles.catTail}
          />
          <rect x="-14" y="-24" width="28" height="20" fill={coat.body} />
          <rect x="-16" y="-22" width="2" height="16" fill="#18161a" />
          <rect x="14" y="-22" width="2" height="16" fill="#18161a" />
          <rect x="-2" y="-20" width="10" height="8" fill={coat.patch} />
          <rect x="-12" y="-4" width="6" height="4" fill={coat.ear} />
          <rect x="6" y="-4" width="6" height="4" fill={coat.ear} />
          <g transform={pose === "eat" ? "translate(2 4)" : undefined}>
            <rect x="-14" y="-40" width="28" height="16" fill={coat.body} />
            <rect x="-16" y="-38" width="2" height="12" fill="#18161a" />
            <rect x="14" y="-38" width="2" height="12" fill="#18161a" />
            <rect x="-12" y="-46" width="6" height="6" fill={coat.ear} className={artStyles.catEarLeft} />
            <rect x="6" y="-46" width="6" height="6" fill={coat.ear} className={artStyles.catEarRight} />
            {coat.stripes ? (
              <>
                <rect x="-5" y="-40" width="2" height="4" fill={coat.ear} />
                <rect x="-1" y="-40" width="2" height="5" fill={coat.ear} />
                <rect x="3" y="-40" width="2" height="4" fill={coat.ear} />
              </>
            ) : null}
            {eyeState === "open" && pose !== "eat" ? (
              <>
                <rect x="-8" y="-34" width="4" height="4" fill={coat.eye} />
                <rect x="4" y="-34" width="4" height="4" fill={coat.eye} />
              </>
            ) : (
              <>
                <rect x="-9" y="-33" width="6" height="2" fill={coat.eye} />
                <rect x="3" y="-33" width="6" height="2" fill={coat.eye} />
              </>
            )}
            <rect x="-2" y="-28" width="4" height="2" fill="#c84b38" />
          </g>
        </g>
      </g>
      {showTeaser ? (
        <g transform="translate(18 -46)" className={artStyles.teaserSwing}>
          <rect x="0" y="-2" width="16" height="2" fill="#8c6a4a" />
          <rect x="-6" y="0" width="8" height="6" fill="#d97f5c" />
        </g>
      ) : null}
    </g>
  );
}

const PRELOADED_CAT_SPRITE_URLS = new Set<string>();

function preloadCatSpriteUrls(urls: readonly (string | undefined)[]) {
  if (typeof window === "undefined") return;
  for (const url of urls) {
    if (!url || PRELOADED_CAT_SPRITE_URLS.has(url)) continue;
    PRELOADED_CAT_SPRITE_URLS.add(url);
    const img = new window.Image();
    img.decoding = "async";
    img.src = url;
  }
}

function resolveCatSpritePose(
  pose: CatPose,
  eyeState: CatEyeState,
  sprites: CatSpriteSpec | undefined,
  fallbackUrl: string | undefined,
): {
  primaryKey: CatPoseSpriteKey;
  primaryUrl: string;
  secondaryKey?: CatPoseSpriteKey;
  secondaryUrl?: string;
} | null {
  const poses = sprites?.poses;
  const baseSit = poses?.sit ?? sprites?.spriteUrl ?? fallbackUrl;
  if (!baseSit && !poses) return null;

  const pick = (...keys: CatPoseSpriteKey[]): { key: CatPoseSpriteKey; url: string } | null => {
    for (const k of keys) {
      const url = poses?.[k];
      if (url) return { key: k, url };
    }
    if (baseSit) return { key: keys[0], url: baseSit };
    return null;
  };

  if (pose === "sleep") {
    const res = pick("sleep", "sit");
    return res ? { primaryKey: res.key, primaryUrl: res.url } : null;
  }

  if (pose === "walk") {
    const f1 = pick("walk1", "sit");
    if (!f1) return null;
    const f2Url = poses?.walk2;
    return {
      primaryKey: f1.key,
      primaryUrl: f1.url,
      secondaryKey: f2Url ? "walk2" : undefined,
      secondaryUrl: f2Url,
    };
  }

  if (pose === "eat") {
    const res = pick("eat", "walk1", "sit");
    return res ? { primaryKey: res.key, primaryUrl: res.url } : null;
  }

  if (pose === "play") {
    const res = pick("play", "sit");
    return res ? { primaryKey: res.key, primaryUrl: res.url } : null;
  }

  if (pose === "groom" || pose === "stretch") {
    const res = pick("happy", "sit");
    return res ? { primaryKey: res.key, primaryUrl: res.url } : null;
  }

  if (eyeState === "happy") {
    const res = pick("happy", "sit");
    return res ? { primaryKey: res.key, primaryUrl: res.url } : null;
  }

  const res = pick("sit");
  return res ? { primaryKey: res.key, primaryUrl: res.url } : null;
}

/**
 * Multi-style cross-dimensional roaming cat renderer. Supports `journal | pixel | collage`,
 * custom coat palettes, UR golden crown, and multi-pose WebP sprites (`sit`, `happy`, `sleep`,
 * `walk1`/`walk2`, `eat`, `play`) with graceful SVG fallback.
 */
export function NookCatGraphic({
  pose,
  eyeState,
  dir,
  templateCode,
  artStyle = "journal",
  coat = DEFAULT_COAT,
  craft = "paper",
  showTeaser = false,
  spriteUrl,
  sprites,
  isDark = false,
  phaseSeed,
  reactionPulse = null,
  useRig = false,
  rigCatId,
  registerRigHandle,
}: {
  pose: CatPose;
  eyeState: CatEyeState;
  dir: 1 | -1;
  templateCode?: string;
  artStyle?: CatArtStyle;
  coat?: CatCoatPalette;
  craft?: CatCraft;
  showTeaser?: boolean;
  spriteUrl?: string;
  sprites?: CatSpriteSpec;
  isDark?: boolean;
  phaseSeed?: string;
  reactionPulse?: CatReactionPulse | null;
  useRig?: boolean;
  rigCatId?: string;
  registerRigHandle?: (catId: string, handle: CatRigHandle | null) => void;
}) {
  const motionStyle = getCatMotionStyle(phaseSeed);
  const reactionAttr = reactionPulse ? `${reactionPulse.kind}-${reactionPulse.parity}` : undefined;
  const shouldUseRig = Boolean(useRig && templateCode && isRiggedCatTemplate(templateCode));

  useEffect(() => {
    if (shouldUseRig || (!sprites && !spriteUrl)) return;
    const p = sprites?.poses;
    preloadCatSpriteUrls([
      spriteUrl,
      sprites?.spriteUrl,
      p?.sit,
      p?.happy,
      p?.sleep,
      p?.walk1,
      p?.walk2,
      p?.eat,
      p?.play,
    ]);
  }, [shouldUseRig, sprites, spriteUrl]);

  if (shouldUseRig && templateCode) {
    return (
      <NookCatRigGraphic
        catId={rigCatId}
        templateCode={templateCode}
        pose={pose}
        eyeState={eyeState}
        dir={dir}
        isDark={isDark}
        showTeaser={showTeaser}
        registerRigHandle={registerRigHandle}
      />
    );
  }

  const resolvedSprite = resolveCatSpritePose(pose, eyeState, sprites, spriteUrl);

  if (resolvedSprite) {
    const isPixel = Boolean(sprites?.pixelated || artStyle === "pixel");
    const box = sprites?.poseBoxes?.[resolvedSprite.primaryKey] ?? DEFAULT_CAT_POSE_BOXES[resolvedSprite.primaryKey];
    const box2 = resolvedSprite.secondaryKey
      ? (sprites?.poseBoxes?.[resolvedSprite.secondaryKey] ?? DEFAULT_CAT_POSE_BOXES[resolvedSprite.secondaryKey])
      : box;
    const nightFilter = isDark
      ? (sprites?.nightFilter ?? "brightness(0.84) saturate(0.92)")
      : undefined;
    const imgClass = isPixel
      ? `${artStyles.catSpriteImage} ${artStyles.catSpritePixel}`
      : artStyles.catSpriteImage;
    const facing = pose === "sleep" ? 1 : dir < 0 ? -1 : 1;
    const spriteAnim =
      pose === "sleep"
        ? artStyles.catSleepBreathe
        : pose === "walk"
          ? artStyles.catWalk
          : pose === "play"
            ? artStyles.catPlay
            : pose === "eat"
              ? artStyles.catEatSprite
              : artStyles.catBreathe;

    return (
      <g transform={pose === "sleep" ? "translate(0 2)" : `scale(${facing} 1)`}>
        <g className={artStyles.catMotion} data-reaction={reactionAttr} style={motionStyle}>
          <g className={spriteAnim}>
            <image
              href={resolvedSprite.primaryUrl}
              x={box.x}
              y={box.y}
              width={box.width}
              height={box.height}
              preserveAspectRatio="xMidYMax meet"
              className={
                resolvedSprite.secondaryUrl
                  ? `${imgClass} ${artStyles.catWalkFrameA}`
                  : imgClass
              }
              style={nightFilter ? { filter: nightFilter } : undefined}
            />
            {resolvedSprite.secondaryUrl ? (
              <image
                href={resolvedSprite.secondaryUrl}
                x={box2.x}
                y={box2.y}
                width={box2.width}
                height={box2.height}
                preserveAspectRatio="xMidYMax meet"
                className={`${imgClass} ${artStyles.catWalkFrameB}`}
                style={nightFilter ? { filter: nightFilter } : undefined}
              />
            ) : null}
          </g>
          {pose === "sleep" ? (
            <>
              <text
                x="14"
                y="-24"
                fontSize="8.5"
                fontFamily={isPixel ? "monospace" : undefined}
                fontStyle={isPixel ? undefined : "italic"}
                fontWeight="700"
                fill={isDark ? "#d8cbb8" : "#7c6752"}
                stroke="none"
                className={artStyles.catSleepZ1}
              >
                z
              </text>
              <text
                x="20"
                y="-30"
                fontSize="10"
                fontFamily={isPixel ? "monospace" : undefined}
                fontStyle={isPixel ? undefined : "italic"}
                fontWeight="700"
                fill={isDark ? "#d8cbb8" : "#7c6752"}
                stroke="none"
                className={artStyles.catSleepZ2}
              >
                Z
              </text>
            </>
          ) : null}
        </g>
        {showTeaser && pose !== "sleep" ? (
          isPixel ? (
            <g transform="translate(20 -48)" className={artStyles.teaserSwing} shapeRendering="crispEdges" stroke="none">
              <rect x="0" y="-2" width="16" height="2" fill="#8c6a4a" />
              <rect x="-6" y="0" width="8" height="6" fill="#d97f5c" />
              <rect x="-4" y="4" width="6" height="4" fill="#e9b86b" />
            </g>
          ) : (
            <g transform="translate(22 -48)" className={artStyles.teaserSwing}>
              <path d="M22-18L0 0" stroke="#8c6a4a" strokeWidth={1.3} />
              <path d="M0 0q-6 6-10 3 2-6 8-7Z" fill="#d97f5c" />
              <path d="M-2 2q-4 8-8 6 1-5 6-7Z" fill="#e9b86b" />
            </g>
          )
        ) : null}
      </g>
    );
  }

  if (artStyle === "pixel") {
    return (
      <PixelCatGraphic
        pose={pose}
        eyeState={eyeState}
        dir={dir}
        showTeaser={showTeaser}
        coat={coat}
        motionStyle={motionStyle}
        reactionAttr={reactionAttr}
      />
    );
  }

  const isCollage = artStyle === "collage";
  const rimStroke = isCollage
    ? craft === "gold"
      ? "#fde047"
      : craft === "linen"
        ? "#f5efe2"
        : "#ffffff"
    : undefined;
  const rimWidth = isCollage ? 4.2 : undefined;
  const collageStyle = isCollage
    ? { filter: "drop-shadow(1.4px 2.2px 1.4px rgba(59, 47, 35, 0.34))" }
    : undefined;

  if (pose === "sleep") {
    return (
      <g style={collageStyle} transform="translate(0 2)">
        <g className={artStyles.catMotion} data-reaction={reactionAttr} style={motionStyle}>
          <ellipse cx="0" cy="-2" rx="22" ry="6" fill="#6f5841" opacity=".14" stroke="none" />
          <g className={artStyles.catSleepBreathe}>
            <path
              d="M-17-6c9 5 24 4 29-2 3-3 1-7-3-6-5 1-14 4-23 0Z"
              fill={coat.tail}
              stroke={rimStroke}
              strokeWidth={rimWidth}
              paintOrder={isCollage ? "stroke" : undefined}
            />
            <path
              d="M-19-8c-2-15 14-18 22-14 7 3 11 11 7 16-3 4-10 4-21 4-5 0-8-2-8-6Z"
              fill={coat.body}
              stroke={rimStroke}
              strokeWidth={rimWidth}
              paintOrder={isCollage ? "stroke" : undefined}
            />
            <path d="M-8-22c7-3 14 0 16 4-4 5-12 5-17 0Z" fill={coat.patch} stroke="none" opacity=".62" />
            <ellipse
              cx="-11"
              cy="-16"
              rx="11.5"
              ry="10"
              fill={coat.body}
              stroke={rimStroke}
              strokeWidth={rimWidth}
              paintOrder={isCollage ? "stroke" : undefined}
            />
            <path d="M-20-22l-2-9 8 4Z" fill={coat.ear} />
            <path d="M-4-23l5-8 2 9Z" fill={coat.ear} />
            {coat.crown ? (
              <path d="M-16-25l-1-6 4 3 3-4 3 4 4-3-1 6Z" fill="#fbbf24" stroke="#92400e" strokeWidth={0.95} />
            ) : null}
            <path d="M-17-16q2.3 2 4.5 0m2.2 0q2.3 2 4.5 0" fill="none" stroke="#46392e" strokeWidth={1.35} />
            <ellipse cx="-18" cy="-13" rx="2.1" ry="1.2" fill="#eab5a8" stroke="none" opacity=".68" />
            <ellipse cx="-5.5" cy="-13" rx="2.1" ry="1.2" fill="#eab5a8" stroke="none" opacity=".68" />
            <path d="M-13-13l1.2 1.1 1.2-1.1" fill="none" stroke="#46392e" strokeWidth={1} />
          </g>
          <text
            x="10"
            y="-22"
            fontSize="8.5"
            fontStyle="italic"
            fontWeight="600"
            fill="#85705a"
            stroke="none"
            className={artStyles.catSleepZ1}
          >
            z
          </text>
          <text
            x="16"
            y="-28"
            fontSize="10"
            fontStyle="italic"
            fontWeight="600"
            fill="#85705a"
            stroke="none"
            className={artStyles.catSleepZ2}
          >
            Z
          </text>
        </g>
      </g>
    );
  }

  const facing = dir < 0 ? -1 : 1;
  const animClass =
    pose === "walk"
      ? artStyles.catWalk
      : pose === "play"
        ? artStyles.catPlay
        : artStyles.catBreathe;

  if (pose === "sit" || pose === "play" || pose === "groom" || pose === "stretch") {
    return (
      <g style={collageStyle} transform={`scale(${facing} 1)`}>
        <g className={artStyles.catMotion} data-reaction={reactionAttr} style={motionStyle}>
          <ellipse cx="0" cy="1" rx="18" ry="4.5" fill="#6f5841" opacity=".16" stroke="none" />
          <g className={animClass}>
            <path
              d="M-12-8c-11-3-16-14-12-23 1-3 6-2 5 3-2 6 0 12 8 15Z"
              fill={coat.tail}
              stroke={rimStroke}
              strokeWidth={rimWidth}
              paintOrder={isCollage ? "stroke" : undefined}
              className={pose === "play" ? artStyles.catTailPlay : artStyles.catTail}
            />
            <path
              d="M-13-22c-4 11-1 22 4 23h18c5-1 8-12 4-23Z"
              fill={coat.body}
              stroke={rimStroke}
              strokeWidth={rimWidth}
              paintOrder={isCollage ? "stroke" : undefined}
            />
            <ellipse cx="0" cy="-11" rx="6" ry="5" fill={coat.patch} stroke="none" opacity=".62" />
            <ellipse cx="-8" cy="1" rx="3.8" ry="2.1" fill="#fff" />
            <ellipse cx="7" cy="1" rx="3.8" ry="2.1" fill="#fff" />
            <ellipse
              cx="0"
              cy="-34"
              rx="14.5"
              ry="12"
              fill={coat.body}
              stroke={rimStroke}
              strokeWidth={rimWidth}
              paintOrder={isCollage ? "stroke" : undefined}
            />
            <path d="M-12-42l-4-11 10 4.5Z" fill={coat.ear} className={artStyles.catEarLeft} />
            <path d="M12-42l4-11-10 4.5Z" fill={coat.ear} className={artStyles.catEarRight} />
            {coat.stripes ? (
              <path d="M-4-43v4 M0-44v5 M4-43v4" stroke={coat.ear} strokeWidth={1.4} fill="none" />
            ) : null}
            {coat.crown ? (
              <path d="M-7-44l-2-8 5 4 4-6 4 6 5-4-2 8Z" fill="#fbbf24" stroke="#92400e" strokeWidth={1} />
            ) : null}
            {eyeState === "happy" ? (
              <path d="M-8-35q2.2-2.6 4.4 0m6.6 0q2.2-2.6 4.4 0" fill="none" stroke="#46392e" strokeWidth={1.45} />
            ) : eyeState === "blink" ? (
              <path d="M-8-35h4.2m6.6 0h4.2" fill="none" stroke="#46392e" strokeWidth={1.4} />
            ) : (
              <>
                <circle cx="-5.5" cy="-35.5" r="2" fill={coat.eye} stroke="none" />
                <circle cx="5.5" cy="-35.5" r="2" fill={coat.eye} stroke="none" />
                <circle cx="-6.1" cy="-36.2" r=".7" fill="#fff" stroke="none" />
                <circle cx="4.9" cy="-36.2" r=".7" fill="#fff" stroke="none" />
              </>
            )}
            <ellipse cx="-8.8" cy="-31.5" rx="2.1" ry="1.2" fill="#eab5a8" stroke="none" opacity=".68" />
            <ellipse cx="8.8" cy="-31.5" rx="2.1" ry="1.2" fill="#eab5a8" stroke="none" opacity=".68" />
            <path
              d="M-1.3-31.5l1.3 1.2 1.3-1.2m-1.3 1.2q-1.7 1.8-3.2.8m3.2-.8q1.7 1.8 3.2.8"
              fill="none"
              stroke="#46392e"
              strokeWidth={1.1}
            />
          </g>
        </g>
        {showTeaser ? (
          <g transform="translate(20 -46)" className={artStyles.teaserSwing}>
            <path d="M22-18L0 0" stroke="#8c6a4a" strokeWidth={1.3} />
            <path d="M0 0q-6 6-10 3 2-6 8-7Z" fill="#d97f5c" />
            <path d="M-2 2q-4 8-8 6 1-5 6-7Z" fill="#e9b86b" />
          </g>
        ) : null}
      </g>
    );
  }

  return (
    <g style={collageStyle} transform={`scale(${facing} 1)`}>
      <g className={artStyles.catMotion} data-reaction={reactionAttr} style={motionStyle}>
        <ellipse cx="0" cy="0" rx="18" ry="4.5" fill="#6f5841" opacity=".16" stroke="none" />
        <g className={animClass}>
          <path
            d="M-13-16c-11-3-12-13-8-18 2-2 6 0 4 4-2 4-1 9 6 11Z"
            fill={coat.tail}
            stroke={rimStroke}
            strokeWidth={rimWidth}
            paintOrder={isCollage ? "stroke" : undefined}
            className={artStyles.catTail}
          />
          <path
            d="M-14-14c-1-10 8-12 18-11 9 1 13 6 12 13v12h-4.5v-7h-4.5v7h-4v-6h-6.5v6h-4.5v-7h-3.5v7H-14Z"
            fill={coat.body}
            stroke={rimStroke}
            strokeWidth={rimWidth}
            paintOrder={isCollage ? "stroke" : undefined}
          />
          <ellipse cx="-1" cy="-21" rx="8.5" ry="4.5" fill={coat.patch} stroke="none" opacity=".62" />
          <g
            transform={pose === "eat" ? "translate(4 9) rotate(16)" : undefined}
            className={pose === "eat" ? artStyles.catEatHead : undefined}
          >
            <ellipse
              cx="11"
              cy="-28"
              rx="12.5"
              ry="10.5"
              fill={coat.body}
              stroke={rimStroke}
              strokeWidth={rimWidth}
              paintOrder={isCollage ? "stroke" : undefined}
            />
            <path d="M2-36l-3-10 9 4.5Z" fill={coat.ear} className={artStyles.catEarLeft} />
            <path d="M19-36l4-10-9 4.5Z" fill={coat.ear} className={artStyles.catEarRight} />
            {coat.crown ? (
              <path d="M5-37l-1-7 4 3 3-5 3 5 4-3-1 7Z" fill="#fbbf24" stroke="#92400e" strokeWidth={0.95} />
            ) : null}
            {pose === "eat" ? (
              <path d="M7-28.5q2 1.8 4 0m4 0q2 1.8 4 0" fill="none" stroke="#46392e" strokeWidth={1.35} />
            ) : (
              <>
                <circle cx="8.5" cy="-28.5" r="1.85" fill={coat.eye} stroke="none" />
                <circle cx="16.8" cy="-28.5" r="1.85" fill={coat.eye} stroke="none" />
                <circle cx="8" cy="-29.1" r=".6" fill="#fff" stroke="none" />
                <circle cx="16.3" cy="-29.1" r=".6" fill="#fff" stroke="none" />
              </>
            )}
            <path d="M12.5-25l1.1 1.1 1.1-1.1" fill="none" stroke="#46392e" strokeWidth={1} />
          </g>
        </g>
      </g>
    </g>
  );
}
