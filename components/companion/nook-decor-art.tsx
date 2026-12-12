import React from "react";

import {
  NOOK_ITEM_SPRITES,
  NookCatalog,
  type NookItemKind,
} from "@/lib/nook-catalog";
import artStyles from "./nook-art.module.css";

export function NookItemGraphic({
  kind,
  isDark = false,
  lit = true,
  bowlFish = 0,
  animated = false,
}: {
  kind: NookItemKind;
  isDark?: boolean;
  lit?: boolean;
  bowlFish?: number;
  animated?: boolean;
}) {
  const spec = NookCatalog[kind];
  const spriteSpec = NOOK_ITEM_SPRITES[kind];
  const spriteBox = spec.spriteBox ?? spriteSpec?.spriteBox;
  const baseSpriteUrl = spec.spriteUrl || spriteSpec?.spriteUrl;
  const activeSpriteUrl =
    (kind === "ceramic_bowl" && bowlFish > 0 && spriteSpec?.spriteFullUrl) ||
    (spec.isLamp && !lit && spriteSpec?.spriteLitOffUrl) ||
    (isDark && spriteSpec?.spriteNightUrl) ||
    baseSpriteUrl;
  const needsNightTint = Boolean(isDark && activeSpriteUrl && !spriteSpec?.spriteNightUrl);

  if (animated && baseSpriteUrl && spriteBox) {
    const nightFilter = spec.isLamp
      ? isDark
        ? lit
          ? "brightness(0.96) saturate(1.06)"
          : "brightness(0.72) saturate(0.84)"
        : "brightness(1) saturate(1)"
      : isDark && !spriteSpec?.spriteNightUrl
        ? "brightness(0.76) saturate(0.88)"
        : "brightness(1) saturate(1)";

    // Dual-layer opacity cross-fade for window (Day / Night)
    if (spriteSpec?.spriteNightUrl) {
      return (
        <g>
          <image
            href={baseSpriteUrl}
            x={spriteBox.x}
            y={spriteBox.y}
            width={spriteBox.width}
            height={spriteBox.height}
            preserveAspectRatio="xMidYMax meet"
          />
          <image
            href={spriteSpec.spriteNightUrl}
            x={spriteBox.x}
            y={spriteBox.y}
            width={spriteBox.width}
            height={spriteBox.height}
            preserveAspectRatio="xMidYMax meet"
            className={artStyles.spriteOverlay}
            style={{ opacity: isDark ? 1 : 0 }}
          />
        </g>
      );
    }

    // Dual-layer opacity cross-fade for lamps (Lit / Off)
    if (spec.isLamp && spriteSpec?.spriteLitOffUrl) {
      return (
        <g>
          <image
            href={baseSpriteUrl}
            x={spriteBox.x}
            y={spriteBox.y}
            width={spriteBox.width}
            height={spriteBox.height}
            preserveAspectRatio="xMidYMax meet"
            className={artStyles.spriteLayer}
            style={{ filter: nightFilter }}
          />
          <image
            href={spriteSpec.spriteLitOffUrl}
            x={spriteBox.x}
            y={spriteBox.y}
            width={spriteBox.width}
            height={spriteBox.height}
            preserveAspectRatio="xMidYMax meet"
            className={artStyles.spriteOverlay}
            style={{ opacity: lit ? 0 : 1, filter: nightFilter }}
          />
        </g>
      );
    }

    // Dual-layer opacity cross-fade + active fish steam/shimmer for ceramic_bowl
    if (kind === "ceramic_bowl" && spriteSpec?.spriteFullUrl) {
      const hasFish = bowlFish > 0;
      return (
        <g>
          <image
            href={baseSpriteUrl}
            x={spriteBox.x}
            y={spriteBox.y}
            width={spriteBox.width}
            height={spriteBox.height}
            preserveAspectRatio="xMidYMax meet"
            className={artStyles.spriteLayer}
            style={{ filter: nightFilter }}
          />
          <image
            href={spriteSpec.spriteFullUrl}
            x={spriteBox.x}
            y={spriteBox.y}
            width={spriteBox.width}
            height={spriteBox.height}
            preserveAspectRatio="xMidYMax meet"
            className={artStyles.spriteOverlay}
            style={{ opacity: hasFish ? 1 : 0, filter: nightFilter }}
          />
          {hasFish ? (
            <g pointerEvents="none" fill="none">
              <path
                d="M-6 -14.5 q-2.2 -4 0.5 -7.5"
                stroke="#fff6e2"
                strokeWidth={1.15}
                strokeLinecap="round"
                className={artStyles.bowlSteam1}
              />
              <path
                d="M0.5 -15.5 q2 -4.2 -0.6 -8"
                stroke="#fff2d6"
                strokeWidth={1.2}
                strokeLinecap="round"
                className={artStyles.bowlSteam2}
              />
              <path
                d="M6.5 -14 q-1.8 -3.6 0.8 -6.8"
                stroke="#fff6e2"
                strokeWidth={1.05}
                strokeLinecap="round"
                className={artStyles.bowlSteam3}
              />
              <path
                d="M-7.5 -12 l1.3 -2.2 l1.3 2.2 l-1.3 2.2 Z"
                fill="#ffe6a8"
                stroke="none"
                className={artStyles.bowlShimmer1}
              />
              <path
                d="M6.8 -11.5 l1.1 -1.9 l1.1 1.9 l-1.1 1.9 Z"
                fill="#fff2c8"
                stroke="none"
                className={artStyles.bowlShimmer2}
              />
            </g>
          ) : null}
        </g>
      );
    }

    // All other matte gouache sprites: completely still at rest, smooth Day/Night filter
    return (
      <image
        href={baseSpriteUrl}
        x={spriteBox.x}
        y={spriteBox.y}
        width={spriteBox.width}
        height={spriteBox.height}
        preserveAspectRatio="xMidYMax meet"
        className={artStyles.spriteLayer}
        style={{ filter: nightFilter }}
      />
    );
  }

  if (activeSpriteUrl && spriteBox) {
    return (
      <image
        href={activeSpriteUrl}
        x={spriteBox.x}
        y={spriteBox.y}
        width={spriteBox.width}
        height={spriteBox.height}
        preserveAspectRatio="xMidYMax meet"
        style={needsNightTint ? { filter: "brightness(0.76) saturate(0.88)" } : undefined}
      />
    );
  }

  // Procedural SVG art for ceiling hangings without WebP sprites
  switch (kind) {
    case "ceiling_pendant":
      return (
        <g>
          {/* Brass ceiling canopy & braided fabric cord */}
          <ellipse cx="0" cy="2" rx="9" ry="3.2" fill="#b88e52" stroke="#5c4529" strokeWidth={1.1} />
          <path d="M0 4v32" stroke="#6b543a" strokeWidth={2.1} fill="none" />
          <rect x="-4.5" y="34" width="9" height="7" rx="2.5" fill="#c99c5d" stroke="#5c4529" strokeWidth={1} />
          {/* Warm inner glow cone when lit */}
          <ellipse
            cx="0"
            cy="63"
            rx="24"
            ry="6.5"
            fill={lit ? "#ffe7a0" : "#cfc4ac"}
            stroke="#6e5232"
            strokeWidth={1.1}
          />
          {/* Woven rattan dome shade */}
          <path
            d="M-5 40 C-20 42 -28 52 -27 63 Q0 70 27 63 C28 52 20 42 5 40 Z"
            fill={lit ? "#e6bd7c" : "#c8b38f"}
            stroke="#6b4d2b"
            strokeWidth={1.3}
          />
          {/* Woven basket ribs */}
          <g fill="none" stroke="#9e7442" strokeWidth={0.85} opacity={0.75}>
            <path d="M-16 47 Q0 52 16 47" />
            <path d="M-23 55 Q0 61 23 55" />
            <path d="M-3 41 Q-12 52 -16 64" />
            <path d="M3 41 Q12 52 16 64" />
            <path d="M0 41 V65" />
          </g>
          {/* Glowing frosted bulb */}
          <circle
            cx="0"
            cy="65"
            r="6.2"
            fill={lit ? "#fff8d6" : "#dfd8c7"}
            stroke={lit ? "#d4a448" : "#8b7f6c"}
            strokeWidth={1}
          />
          {/* Brass pull-cord bead */}
          <path d="M13 64 v10" stroke="#7c5e3a" strokeWidth={0.9} fill="none" />
          <circle cx="13" cy="75.5" r="2" fill="#d4a456" stroke="#6b4d2b" strokeWidth={0.8} />
        </g>
      );

    case "ceiling_ivy":
      return (
        <g>
          {/* Brass ring & macrame cotton cords */}
          <circle cx="0" cy="3" r="3" fill="none" stroke="#a67c46" strokeWidth={1.4} />
          <g fill="none" stroke="#e4d6bb" strokeWidth={1.25}>
            <path d="M0 6 L-13 42" />
            <path d="M0 6 L0 41" />
            <path d="M0 6 L13 42" />
            <path d="M-9 32 Q0 36 9 32" strokeWidth={1} />
          </g>
          {/* Terracotta hanging pot */}
          <path d="M-14 42 h28 l-3.2 15 q-10.8 5.2 -21.6 0 Z" fill="#c77b5c" stroke="#6c402c" strokeWidth={1.2} />
          <ellipse cx="0" cy="42" rx="14.5" ry="4" fill="#d99172" stroke="#6c402c" strokeWidth={1.1} />
          <ellipse cx="0" cy="42" rx="11.2" ry="2.4" fill="#7c684f" stroke="none" />
          {/* Lush cascading ivy vines & leaves */}
          <g fill="none" stroke="#5b7352" strokeWidth={1.25}>
            <path d="M-8 42 Q-18 56 -15 74" />
            <path d="M2 43 Q10 60 6 79" />
            <path d="M9 42 Q20 53 18 69" />
            <path d="M-2 41 Q-7 54 -5 68" />
          </g>
          <g stroke="#4e6446" strokeWidth={0.85}>
            <ellipse cx="-14" cy="52" rx="5.4" ry="3.4" transform="rotate(-24 -14 52)" fill="#7d9d6f" />
            <ellipse cx="-17" cy="63" rx="4.8" ry="3" transform="rotate(-14 -17 63)" fill="#93b080" />
            <ellipse cx="-14" cy="74" rx="4.2" ry="2.6" transform="rotate(12 -14 74)" fill="#759469" />
            <ellipse cx="-5" cy="56" rx="4.8" ry="3" transform="rotate(18 -5 56)" fill="#89a87a" />
            <ellipse cx="-6" cy="67" rx="4.2" ry="2.7" transform="rotate(-12 -6 67)" fill="#9db689" />
            <ellipse cx="7" cy="57" rx="5.2" ry="3.2" transform="rotate(24 7 57)" fill="#7d9d6f" />
            <ellipse cx="8" cy="69" rx="4.6" ry="2.9" transform="rotate(-16 8 69)" fill="#95b182" />
            <ellipse cx="5" cy="79" rx="4" ry="2.5" transform="rotate(10 5 79)" fill="#76966a" />
            <ellipse cx="17" cy="51" rx="5" ry="3.1" transform="rotate(28 17 51)" fill="#8aa879" />
            <ellipse cx="19" cy="62" rx="4.5" ry="2.8" transform="rotate(15 19 62)" fill="#9eb88c" />
            <ellipse cx="16" cy="70" rx="3.8" ry="2.4" transform="rotate(-18 16 70)" fill="#7d9c70" />
            <ellipse cx="0" cy="40" rx="6" ry="3.6" fill="#89a778" />
          </g>
        </g>
      );

    case "ceiling_garland":
      return (
        <g>
          {/* Twin ceiling pins + draped linen twine */}
          <circle cx="-58" cy="3" r="2.2" fill="#a8804a" stroke="#5c4529" strokeWidth={0.9} />
          <circle cx="58" cy="3" r="2.2" fill="#a8804a" stroke="#5c4529" strokeWidth={0.9} />
          <path d="M-58 4 Q0 38 58 4" fill="none" stroke="#8f7556" strokeWidth={1.35} />
          <path d="M-58 4 Q0 28 58 4" fill="none" stroke="#b99c72" strokeWidth={0.9} opacity={0.75} />
          {/* Tiny hand-cut paper pennants */}
          <polygon points="-42,12 -34,15 -39,23" fill="#e8cfa0" stroke="#7a6244" strokeWidth={0.85} />
          <polygon points="-16,20 -8,21 -12,30" fill="#d97b62" stroke="#7a4536" strokeWidth={0.85} />
          <polygon points="10,21 18,20 14,30" fill="#9eb28f" stroke="#536348" strokeWidth={0.85} />
          <polygon points="34,15 42,12 39,23" fill="#e8cfa0" stroke="#7a6244" strokeWidth={0.85} />
          {/* Hanging paper stars & glowing fairy bulbs */}
          {[
            { x: -46, y: 24, r: 5.2 },
            { x: -25, y: 34, r: 6.2 },
            { x: 0, y: 40, r: 7.4 },
            { x: 25, y: 34, r: 6.2 },
            { x: 46, y: 24, r: 5.2 },
          ].map((star, idx) => (
            <g key={idx}>
              <line
                x1={star.x}
                y1={star.y - 12}
                x2={star.x}
                y2={star.y - star.r * 0.5}
                stroke="#9a8263"
                strokeWidth={0.8}
              />
              <path
                d={`M${star.x} ${star.y - star.r} L${star.x + star.r * 0.28} ${star.y - star.r * 0.28} L${star.x + star.r} ${star.y} L${star.x + star.r * 0.28} ${star.y + star.r * 0.28} L${star.x} ${star.y + star.r} L${star.x - star.r * 0.28} ${star.y + star.r * 0.28} L${star.x - star.r} ${star.y} L${star.x - star.r * 0.28} ${star.y - star.r * 0.28} Z`}
                fill={lit ? "#ffeba0" : "#e3d6b8"}
                stroke={lit ? "#c78e34" : "#8b7a5e"}
                strokeWidth={0.9}
              />
            </g>
          ))}
        </g>
      );

    case "ceiling_mobile":
      return (
        <g>
          {/* Suspension cord & oak wooden hoop */}
          <circle cx="0" cy="2.5" r="2.6" fill="#a8804a" stroke="#5c4529" strokeWidth={1} />
          <path d="M0 5 v17" stroke="#8a7254" strokeWidth={1.3} fill="none" />
          <circle cx="0" cy="14" r="3.4" fill="#d9b37c" stroke="#6f5230" strokeWidth={0.95} />
          <path d="M0 22 L-22 33 M0 22 L22 33 M0 22 L0 36" stroke="#b59d7a" strokeWidth={0.95} fill="none" />
          <ellipse cx="0" cy="34" rx="24" ry="6" fill="none" stroke="#c38d50" strokeWidth={3.2} />
          <ellipse cx="0" cy="34" rx="24" ry="6" fill="none" stroke="#6d4a26" strokeWidth={0.85} />
          {/* 3 Hanging threads + beads + origami paper cranes */}
          <g fill="none" stroke="#b29b7a" strokeWidth={0.9}>
            <path d="M-19 36 v20" />
            <path d="M0 40 v26" />
            <path d="M19 36 v15" />
          </g>
          <circle cx="-19" cy="46" r="2.4" fill="#e5c898" stroke="#755a3b" strokeWidth={0.8} />
          <circle cx="0" cy="54" r="2.6" fill="#c84b38" stroke="#6e291e" strokeWidth={0.8} />
          <circle cx="19" cy="43" r="2.2" fill="#a2b494" stroke="#556549" strokeWidth={0.8} />
          {/* Left cream origami crane */}
          <g transform="translate(-19 60)">
            <path d="M-11 -2 L-1 -5 L11 -7 L3 2 L-5 4 Z" fill="#faf3df" stroke="#6e5e49" strokeWidth={0.95} />
            <path d="M-3 0 L-10 -9 L0 -4 Z" fill="#efe4c6" stroke="#6e5e49" strokeWidth={0.85} />
          </g>
          {/* Center vermilion origami crane */}
          <g transform="translate(0 71)">
            <path d="M-12 -3 L-1 -6 L12 -8 L4 3 L-6 5 Z" fill="#d45c46" stroke="#6e2e22" strokeWidth={0.95} />
            <path d="M-3 0 L-11 -10 L0 -5 Z" fill="#e27963" stroke="#6e2e22" strokeWidth={0.85} />
          </g>
          {/* Right sage origami crane */}
          <g transform="translate(19 55)">
            <path d="M-10 -2 L0 -5 L10 -6 L3 2 L-4 4 Z" fill="#9cb38e" stroke="#4f6346" strokeWidth={0.95} />
            <path d="M-2 0 L-9 -8 L1 -4 Z" fill="#b4c8a6" stroke="#4f6346" strokeWidth={0.85} />
          </g>
        </g>
      );

    default:
      return null;
  }
}

export function NookThumbSvg({ kind, className }: { kind: NookItemKind; className?: string }) {
  const spec = NookCatalog[kind];
  const spriteSpec = NOOK_ITEM_SPRITES[kind];
  const activeSpriteUrl = spec.spriteUrl ?? spriteSpec?.spriteUrl;
  const spriteBox = spec.spriteBox ?? spriteSpec?.spriteBox;
  const pad = 6;
  const viewBox =
    activeSpriteUrl && spriteBox
      ? `${spriteBox.x - pad} ${spriteBox.y - pad} ${spriteBox.width + pad * 2} ${spriteBox.height + pad * 2}`
      : spec.layer === "ceiling"
        ? kind === "ceiling_garland"
          ? "-70 -4 140 60"
          : "-40 -4 80 94"
        : "-48 -84 96 94";

  return (
    <svg
      className={className}
      viewBox={viewBox}
      stroke="#5c493a"
      strokeWidth={1.4}
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <NookItemGraphic kind={kind} isDark={false} lit />
    </svg>
  );
}
