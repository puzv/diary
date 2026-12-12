import React from "react";

import {
  FLOORINGS,
  type FlooringId,
  NOOK_ITEM_SPRITES,
  NOOK_SURFACE_SPRITES,
  NookCatalog,
  type NookItemKind,
  type NookPlacedItem,
  OBLIQUE_GRID,
  WALLPAPERS,
  type WallpaperId,
  floorToSvg,
  getItemRenderTransform,
} from "@/lib/nook-catalog";
import artStyles from "./nook-art.module.css";

function P(x: number, d: number, h: number): string {
  return `${(x + d * OBLIQUE_GRID.skew).toFixed(1)} ${(-d - h).toFixed(1)}`;
}

function ObliqueBox({
  xL,
  xR,
  d,
  h0,
  h1,
  frontFill,
  sideFill,
  topFill,
  stroke = "#46392e",
}: {
  xL: number;
  xR: number;
  d: number;
  h0: number;
  h1: number;
  frontFill: string;
  sideFill: string;
  topFill: string;
  stroke?: string;
}) {
  const topPoints = `${P(xL, 0, h1)} ${P(xR, 0, h1)} ${P(xR, d, h1)} ${P(xL, d, h1)}`;
  const frontPoints = `${P(xL, 0, h0)} ${P(xR, 0, h0)} ${P(xR, 0, h1)} ${P(xL, 0, h1)}`;
  const sidePoints = `${P(xR, 0, h0)} ${P(xR, d, h0)} ${P(xR, d, h1)} ${P(xR, 0, h1)}`;
  return (
    <g>
      <polygon points={topPoints} fill={topFill} stroke={stroke} strokeWidth={1.25} />
      <polygon points={frontPoints} fill={frontFill} stroke={stroke} strokeWidth={1.25} />
      <polygon points={sidePoints} fill={sideFill} stroke={stroke} strokeWidth={1.25} />
    </g>
  );
}

export function NookSvgDefs({ prefix = "nook" }: { prefix?: string }) {
  const id = (name: string) => `${prefix}-${name}`;
  return (
    <defs>
      <filter id={id("soft-shadow")} x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="1.4" />
      </filter>

      {/* Day & Night Wall Gradients */}
      <linearGradient id={id("wall-cream-day")} x2=".15" y2="1">
        <stop stopColor="#f2ead7" />
        <stop offset="1" stopColor="#e5dcc5" />
      </linearGradient>
      <linearGradient id={id("wall-cream-night")} x2=".15" y2="1">
        <stop stopColor="#3c4252" />
        <stop offset="1" stopColor="#2d3240" />
      </linearGradient>
      <linearGradient id={id("wall-sage-day")} x2=".1" y2="1">
        <stop stopColor="#dde4d5" />
        <stop offset="1" stopColor="#ced8c6" />
      </linearGradient>
      <linearGradient id={id("wall-sage-night")} x2=".1" y2="1">
        <stop stopColor="#323d3d" />
        <stop offset="1" stopColor="#273031" />
      </linearGradient>

      {/* Day & Night Floor Gradients */}
      <linearGradient id={id("floor-oak-day")} x1="0" y1="0" x2=".7" y2="1">
        <stop stopColor="#dfd1ad" />
        <stop offset=".68" stopColor="#efe0c0" />
        <stop offset="1" stopColor="#ebdbb7" />
      </linearGradient>
      <linearGradient id={id("floor-oak-night")} x1="0" y1="0" x2=".7" y2="1">
        <stop stopColor="#48433c" />
        <stop offset=".7" stopColor="#534d44" />
        <stop offset="1" stopColor="#423d36" />
      </linearGradient>
      <linearGradient id={id("floor-walnut-day")} x1="0" y1="0" x2=".7" y2="1">
        <stop stopColor="#b8936d" />
        <stop offset=".68" stopColor="#c6a17a" />
        <stop offset="1" stopColor="#b48d67" />
      </linearGradient>
      <linearGradient id={id("floor-walnut-night")} x1="0" y1="0" x2=".7" y2="1">
        <stop stopColor="#3a2f2a" />
        <stop offset=".7" stopColor="#443731" />
        <stop offset="1" stopColor="#332924" />
      </linearGradient>

      {/* Window Glass & Floor Light Cones */}
      <linearGradient id={id("glass-day")} x1="0" y1="0" x2=".3" y2="1">
        <stop stopColor="#b4c6bf" />
        <stop offset=".75" stopColor="#e4e6c9" />
        <stop offset="1" stopColor="#eae4c9" />
      </linearGradient>
      <linearGradient id={id("glass-night")} x1="0" y1="0" x2=".2" y2="1">
        <stop stopColor="#24304b" />
        <stop offset="1" stopColor="#3a4c6e" />
      </linearGradient>
      <linearGradient id={id("sun-beam")} x1="0" y1="0" x2=".8" y2="1">
        <stop stopColor="#fff5c8" stopOpacity=".68" />
        <stop offset="1" stopColor="#fff5c8" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={id("moon-beam")} x1="0" y1="0" x2=".8" y2="1">
        <stop stopColor="#b9d0ff" stopOpacity=".22" />
        <stop offset="1" stopColor="#b9d0ff" stopOpacity="0" />
      </linearGradient>
      <radialGradient id={id("lamp-halo")} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#ffe5a3" stopOpacity=".55" />
        <stop offset="52%" stopColor="#ffcf78" stopOpacity=".20" />
        <stop offset="100%" stopColor="#ffcf78" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id("lamp-day-glow")} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#ffebc0" stopOpacity=".46" />
        <stop offset="55%" stopColor="#ffd78a" stopOpacity=".16" />
        <stop offset="100%" stopColor="#ffd78a" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id("lamp-ignite-bloom")} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#fff6d6" stopOpacity=".85" />
        <stop offset="48%" stopColor="#ffda85" stopOpacity=".36" />
        <stop offset="100%" stopColor="#ffcf78" stopOpacity="0" />
      </radialGradient>

      {/* Furniture Materials */}
      <linearGradient id={id("oak-front")} x2="0" y2="1">
        <stop stopColor="#c39264" />
        <stop offset="1" stopColor="#9e744f" />
      </linearGradient>
      <linearGradient id={id("oak-top")} x2=".3" y2="1">
        <stop stopColor="#ddb988" />
        <stop offset="1" stopColor="#cba26f" />
      </linearGradient>
      <linearGradient id={id("chair-face")} x2="0" y2="1">
        <stop stopColor="#769b95" />
        <stop offset="1" stopColor="#587e78" />
      </linearGradient>

      {/* Hand-Drawn Surface Patterns */}
      <pattern id={id("plaster")} width="18" height="14" patternUnits="userSpaceOnUse">
        <circle cx="3" cy="3" r=".55" fill="#9c9273" />
        <circle cx="15" cy="11" r=".4" fill="#a99b7f" />
        <path d="m8 8 1.4-.4" stroke="#bfb49b" strokeWidth=".5" fill="none" />
      </pattern>
      <pattern id={id("sage-stripes")} width="24" height="24" patternUnits="userSpaceOnUse">
        <rect width="12" height="24" fill="#cdd8c3" opacity=".42" />
        <path d="M18 0v24" stroke="#8ea085" strokeWidth=".6" opacity=".38" />
        <path
          d="M18 6c-2.5-1.5-3-3.5-3-3.5M18 14c2.5-1.5 3-3.5 3-3.5"
          stroke="#7d8f75"
          strokeWidth=".75"
          fill="none"
          opacity=".55"
        />
      </pattern>
      <pattern id={id("rugweave")} width="4" height="3" patternUnits="userSpaceOnUse">
        <path d="m0 1 2.5 0M2 2.5h1" stroke="#f5dbb4" strokeWidth=".65" />
      </pattern>
      <pattern id={id("rope")} width="8" height="4" patternUnits="userSpaceOnUse">
        <path d="m-2 3 12-2" stroke="#987752" fill="none" strokeWidth=".95" />
      </pattern>

      <clipPath id={id("floor-clip")}>
        <path d="M176 212H584L480 472H72Z" />
      </clipPath>
      <clipPath id={id("floor-clip-fullbleed")}>
        <rect x="-520" y="212" width="1840" height="720" />
      </clipPath>
      <linearGradient id={id("wall-top-blend-day")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#e8c696" stopOpacity="1" />
        <stop offset="68%" stopColor="#eccba0" stopOpacity="0.96" />
        <stop offset="100%" stopColor="#eccba0" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={id("wall-top-blend-sage-day")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#d0dabf" stopOpacity="1" />
        <stop offset="68%" stopColor="#d6e0c7" stopOpacity="0.96" />
        <stop offset="100%" stopColor="#d6e0c7" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={id("wall-top-blend-night")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#262b37" stopOpacity="1" />
        <stop offset="68%" stopColor="#2d3341" stopOpacity="0.96" />
        <stop offset="100%" stopColor="#2d3341" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={id("floor-bot-blend-day")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#d5ab74" stopOpacity="0" />
        <stop offset="44%" stopColor="#cb9e64" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#be8f55" stopOpacity="1" />
      </linearGradient>
      <linearGradient id={id("floor-bot-blend-walnut-day")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#a77e56" stopOpacity="0" />
        <stop offset="44%" stopColor="#966f4a" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#85603e" stopOpacity="1" />
      </linearGradient>
      <linearGradient id={id("floor-bot-blend-night")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#24201c" stopOpacity="0" />
        <stop offset="46%" stopColor="#1b1916" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#141311" stopOpacity="1" />
      </linearGradient>
      <clipPath id={id("arch-glass-clip")}>
        <path d="M-34 0v-46a34 34 0 0 1 68 0v46Z" />
      </clipPath>
    </defs>
  );
}

const FLOORBOARD_STRIPS = Array.from({ length: 16 }, (_, i) => {
  const x = 44 + i * 40;
  const joints = [0, 1].map((j) => {
    const y = 232 + ((i * 37 + j * 79) % 150);
    const a = x + ((392 - y) * 72) / 180;
    const gx = a + 10 + ((i * 7 + j * 5) % 18);
    const gy = y - 6;
    return { key: `${i}-${j}`, a, y, gx, gy };
  });
  return { x, joints };
});

export function NookRoomShellGraphic({
  prefix = "nook",
  wallpaperId,
  flooringId,
  isDark,
  fullBleed = false,
}: {
  prefix?: string;
  wallpaperId: WallpaperId;
  flooringId: FlooringId;
  isDark: boolean;
  fullBleed?: boolean;
}) {
  const id = (name: string) => `${prefix}-${name}`;
  const wallGrad =
    wallpaperId === "wall_sage"
      ? isDark
        ? id("wall-sage-night")
        : id("wall-sage-day")
      : isDark
        ? id("wall-cream-night")
        : id("wall-cream-day");
  const floorGrad =
    flooringId === "floor_walnut"
      ? isDark
        ? id("floor-walnut-night")
        : id("floor-walnut-day")
      : isDark
        ? id("floor-oak-night")
        : id("floor-oak-day");

  const boardStroke = isDark ? "#2d2822" : flooringId === "floor_walnut" ? "#926e4e" : "#bbaa89";
  const edgeStroke = isDark ? "#2a2824" : "#9c8768";
  const baseboardFill = isDark ? "#4f4a40" : "#d5c7a6";

  const wallSprite = NOOK_SURFACE_SPRITES.wallpapers[wallpaperId];
  const wallSpriteUrl = isDark && wallSprite?.spriteNightUrl ? wallSprite.spriteNightUrl : wallSprite?.spriteUrl;
  const wallNeedsNightTint = Boolean(isDark && wallSpriteUrl && !wallSprite?.spriteNightUrl);

  const floorSprite = NOOK_SURFACE_SPRITES.floorings[flooringId];
  const floorSpriteUrl =
    isDark && floorSprite?.spriteNightUrl ? floorSprite.spriteNightUrl : floorSprite?.spriteUrl;
  const floorNeedsNightTint = Boolean(isDark && floorSpriteUrl && !floorSprite?.spriteNightUrl);

  if (fullBleed) {
    const wallTopBlend = isDark
      ? id("wall-top-blend-night")
      : wallpaperId === "wall_sage"
        ? id("wall-top-blend-sage-day")
        : id("wall-top-blend-day");
    const floorBotBlend = isDark
      ? id("floor-bot-blend-night")
      : flooringId === "floor_walnut"
        ? id("floor-bot-blend-walnut-day")
        : id("floor-bot-blend-day");
    const wallFilter = wallNeedsNightTint ? "brightness(0.76) saturate(0.88)" : "brightness(1) saturate(1)";
    const floorFilter = floorNeedsNightTint ? "brightness(0.76) saturate(0.88)" : "brightness(1) saturate(1)";

    return (
      <g strokeLinejoin="round" strokeLinecap="round">
        {/* Seamless edge-to-edge full-bleed wall covering wide desktop & tall mobile screens */}
        <rect x={-520} y={-420} width={1840} height={632} fill={`url(#${wallGrad})`} />
        {wallSpriteUrl ? (
          <g className={artStyles.surfaceSprite} style={{ filter: wallFilter }}>
            <image
              href={wallSpriteUrl}
              x={-360}
              y={-180}
              width={1560}
              height={392}
              preserveAspectRatio="xMidYMax slice"
            />
          </g>
        ) : (
          <rect
            x={-520}
            y={-420}
            width={1840}
            height={632}
            fill={`url(#${wallpaperId === "wall_sage" ? id("sage-stripes") : id("plaster")})`}
            opacity={isDark ? ".18" : ".42"}
          />
        )}
        {/* Smooth upper plaster atmosphere blend reaching behind floating top HUD */}
        <rect x={-520} y={-420} width={1840} height={310} fill={`url(#${wallTopBlend})`} />

        {/* Seamless edge-to-edge full-bleed wooden floor (continuous diagonal planks) */}
        <rect x={-520} y={212} width={1840} height={740} fill={`url(#${floorGrad})`} />
        {floorSpriteUrl ? (
          <g className={artStyles.surfaceSprite} style={{ filter: floorFilter }}>
            <image
              href={floorSpriteUrl}
              x={-380}
              y={212}
              width={1620}
              height={540}
              preserveAspectRatio="xMidYMin slice"
            />
          </g>
        ) : (
          FLOORBOARD_STRIPS.map((strip) => (
            <path
              key={strip.x}
              d={`M${strip.x + 72} 212l-160 400`}
              fill="none"
              stroke={boardStroke}
              strokeWidth={0.75}
            />
          ))
        )}
        {/* Lower floor depth blend behind bottom dock */}
        <rect x={-520} y={540} width={1840} height={412} fill={`url(#${floorBotBlend})`} />

        {/* Full-width architectural baseboard */}
        <rect
          x={-520}
          y={202}
          width={1840}
          height={10}
          fill={baseboardFill}
          stroke={edgeStroke}
          strokeWidth={0.85}
        />
        <line x1={-520} y1={205} x2={1320} y2={205} stroke={isDark ? "#666052" : "#f6ecd7"} strokeWidth={1.3} />
        <title>{`${WALLPAPERS[wallpaperId].name} · ${FLOORINGS[flooringId].name}`}</title>
      </g>
    );
  }

  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="344" cy="399" rx="220" ry="12" fill="#463e2e" opacity={isDark ? ".30" : ".10"} />
      <path
        d="M104 392h408l72-180v9l-72 180H104Z"
        fill={isDark ? "#5d503d" : "#d4b17f"}
        stroke={edgeStroke}
        strokeWidth={1.2}
      />
      <path d="M512 392v9l72-180v-9Z" fill={isDark ? "#473c2d" : "#b69c73"} stroke={edgeStroke} strokeWidth={1.2} />
      <path d="M176 212V66h408v146Z" fill={`url(#${wallGrad})`} stroke={edgeStroke} strokeWidth={1.25} />
      {wallSpriteUrl ? (
        <image
          href={wallSpriteUrl}
          x={176}
          y={66}
          width={408}
          height={146}
          preserveAspectRatio="xMidYMid slice"
          className={artStyles.surfaceSprite}
          style={{
            filter: wallNeedsNightTint ? "brightness(0.76) saturate(0.88)" : "brightness(1) saturate(1)",
          }}
        />
      ) : (
        <path
          d="M176 212V66h408v146Z"
          fill={`url(#${wallpaperId === "wall_sage" ? id("sage-stripes") : id("plaster")})`}
          opacity={isDark ? ".18" : ".42"}
        />
      )}
      <path
        d="M104 392v-60l28-72v-50l26-64v-30l18-50v146Z"
        fill={isDark ? "#2d3039" : "#d5d4bd"}
        stroke={edgeStroke}
        strokeWidth={1.3}
      />
      <path
        d="M104 332l28-72v-50l26-64v-30l18-50"
        fill="none"
        stroke={isDark ? "#4b4f5b" : "#f2ebd7"}
        strokeWidth={3}
      />
      <path d="M176 66h408" stroke={isDark ? "#4e5361" : "#f8f2e3"} strokeWidth={2.8} />
      <path d="M176 212H584L512 392H104Z" fill={`url(#${floorGrad})`} stroke={edgeStroke} strokeWidth={1.25} />
      <g clipPath={`url(#${id("floor-clip")})`}>
        {floorSpriteUrl ? (
          <image
            href={floorSpriteUrl}
            x={104}
            y={212}
            width={480}
            height={180}
            preserveAspectRatio="xMidYMid slice"
            className={artStyles.surfaceSprite}
            style={{
              filter: floorNeedsNightTint ? "brightness(0.76) saturate(0.88)" : "brightness(1) saturate(1)",
            }}
          />
        ) : (
          FLOORBOARD_STRIPS.map((strip) => (
            <g key={strip.x}>
              <path d={`M${strip.x + 72} 212l-72 180`} fill="none" stroke={boardStroke} strokeWidth={0.75} />
              {strip.joints.map((j) => (
                <g key={j.key}>
                  <path d={`M${j.a} ${j.y}h40`} fill="none" stroke={boardStroke} strokeWidth={0.65} />
                  <path
                    d={`M${j.gx} ${j.gy}q-3 7-5 14m6-9-1.6 4`}
                    fill="none"
                    stroke={boardStroke}
                    strokeWidth={0.5}
                    opacity=".45"
                  />
                </g>
              ))}
            </g>
          ))
        )}
      </g>
      <path d="M176 212V202h408v10Z" fill={baseboardFill} stroke={edgeStroke} strokeWidth={0.85} />
      <path d="M177 205h406" stroke={isDark ? "#666052" : "#f6ecd7"} strokeWidth={1.3} />
      <path d="M104 392v-8l72-182v10Z" fill={isDark ? "#3c3932" : "#c5b99b"} stroke={edgeStroke} strokeWidth={0.85} />
      <title>{`${WALLPAPERS[wallpaperId].name} · ${FLOORINGS[flooringId].name}`}</title>
    </g>
  );
}

const GRID_ROW_STOPS = [0, 1, 2, 3, 4, 5, 6, 6.5];

export function NookGridGuidesGraphic({ visible }: { visible: boolean }) {
  const colLines = Array.from({ length: OBLIQUE_GRID.cols + 1 }, (_, c) => {
    const p0 = floorToSvg(c, 0);
    const p1 = floorToSvg(c, OBLIQUE_GRID.rows);
    return (
      <line
        key={`c-${c}`}
        x1={p0.x}
        y1={p0.y}
        x2={p1.x}
        y2={p1.y}
        stroke="#6f5a44"
        strokeWidth={0.7}
        strokeDasharray="3 3"
        opacity=".42"
      />
    );
  });
  const rowLines = GRID_ROW_STOPS.map((r) => {
    const p0 = floorToSvg(0, r);
    const p1 = floorToSvg(OBLIQUE_GRID.cols, r);
    return (
      <line
        key={`r-${r}`}
        x1={p0.x}
        y1={p0.y}
        x2={p1.x}
        y2={p1.y}
        stroke="#6f5a44"
        strokeWidth={0.7}
        strokeDasharray="3 3"
        opacity=".42"
      />
    );
  });

  return (
    <g opacity={visible ? 1 : 0} style={{ transition: "opacity 0.22s ease" }} pointerEvents="none">
      {colLines}
      {rowLines}
      <path
        d="M176 180h408M176 132h408M176 84h408"
        stroke="#6f5a44"
        strokeWidth={0.6}
        strokeDasharray="3 4"
        opacity=".34"
      />
    </g>
  );
}

export function NookLightingGraphic({
  prefix = "nook",
  placed,
  isDark,
  mode,
  fullBleed = false,
  registerLampIgniteRef,
}: {
  prefix?: string;
  placed: readonly NookPlacedItem[];
  isDark: boolean;
  mode: "floor" | "halos";
  fullBleed?: boolean;
  registerLampIgniteRef?: (itemId: string, node: SVGCircleElement | null) => void;
}) {
  const id = (name: string) => `${prefix}-${name}`;
  if (mode === "floor") {
    return (
      <g
        clipPath={`url(#${fullBleed ? id("floor-clip-fullbleed") : id("floor-clip")})`}
        pointerEvents="none"
      >
        {placed.map((item) => {
          const spec = NookCatalog[item.kind];
          if (!spec?.emitsLight || item.layer !== "wall") return null;
          const pos = getItemRenderTransform(item, placed);
          if (!pos) return null;
          const xL = pos.x - 28;
          const xR = pos.x + 30;
          const beamPath = `M${xL} 212 L${xR} 212 L${xR - 64} 316 L${xL - 68} 316 Z`;
          return (
            <g key={`beam-${item.id}`}>
              <g className={artStyles.beamLayer} style={{ opacity: isDark ? 0 : 1 }}>
                <path
                  d={beamPath}
                  fill={`url(#${id("sun-beam")})`}
                  opacity=".62"
                  className={artStyles.sunBeam}
                />
                <circle cx={pos.x - 18} cy={248} r={1.4} fill="#fff9df" className={artStyles.dust1} />
                <circle cx={pos.x - 36} cy={276} r={1.2} fill="#fff9df" className={artStyles.dust2} />
                <circle cx={pos.x - 22} cy={296} r={1.6} fill="#fff9df" className={artStyles.dust3} />
                <circle cx={pos.x - 6} cy={264} r={1.1} fill="#fff4d1" className={artStyles.dust4} />
                <circle cx={pos.x - 46} cy={294} r={1.25} fill="#fff9df" className={artStyles.dust5} />
              </g>
              <g className={artStyles.beamLayer} style={{ opacity: isDark ? 1 : 0 }}>
                <path
                  d={beamPath}
                  fill={`url(#${id("moon-beam")})`}
                  opacity=".82"
                  className={artStyles.moonBeam}
                />
                <circle cx={pos.x - 24} cy={262} r={1.15} fill="#d9e7ff" className={artStyles.moonMote1} />
                <circle cx={pos.x - 40} cy={288} r={1.05} fill="#cfe0ff" className={artStyles.moonMote2} />
              </g>
            </g>
          );
        })}
      </g>
    );
  }

  return (
    <g pointerEvents="none">
      {placed.map((item) => {
        const spec = NookCatalog[item.kind];
        if (!spec?.isLamp) return null;
        const pos = getItemRenderTransform(item, placed);
        if (!pos) return null;
        const cy = item.layer === "wall" ? pos.y - 20 : pos.y - 24;
        const isLit = item.lit !== false;
        return (
          <g key={`halo-${item.id}`}>
            <g className={artStyles.lampHaloWrap} style={{ opacity: isDark && isLit ? 1 : 0 }}>
              <circle
                cx={pos.x}
                cy={cy}
                r={88}
                fill={`url(#${id("lamp-halo")})`}
                className={isDark && isLit ? artStyles.lampHalo : undefined}
              />
            </g>
            <circle
              cx={pos.x}
              cy={cy}
              r={46}
              fill={`url(#${id("lamp-day-glow")})`}
              className={artStyles.lampDayBloom}
              style={{ opacity: !isDark && isLit ? 0.56 : 0 }}
            />
            <g transform={`translate(${pos.x.toFixed(1)} ${cy.toFixed(1)})`}>
              <circle
                ref={registerLampIgniteRef ? (node) => registerLampIgniteRef(item.id, node) : undefined}
                cx={0}
                cy={0}
                r={68}
                fill={`url(#${id("lamp-ignite-bloom")})`}
                className={artStyles.lampIgnite}
              />
            </g>
          </g>
        );
      })}
    </g>
  );
}

const KILIM_FRINGES = Array.from({ length: 22 }, (_, i) => -72 + i * 6.8);
const SAGE_RUG_FRINGES = Array.from({ length: 16 }, (_, i) => -49 + i * 6.6);

export function NookItemGraphic({
  kind,
  prefix = "nook",
  isDark = false,
  lit = true,
  bowlFish = 0,
  animated = false,
}: {
  kind: NookItemKind;
  prefix?: string;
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

  const id = (name: string) => `${prefix}-${name}`;

  switch (kind) {
    case "win_arch":
      return (
        <g>
          <path d="M-40 5v-52a40 40 0 0 1 80 0v52Z" fill="#c9b896" stroke="#7d6d55" strokeWidth={1.3} />
          <path d="M-36 2v-47a36 36 0 0 1 72 0v47Z" fill="none" stroke="#efe4c9" strokeWidth={1} />
          <path
            d="M-34 0v-46a34 34 0 0 1 68 0v46Z"
            fill={`url(#${isDark ? id("glass-night") : id("glass-day")})`}
            stroke="#7d6d55"
            strokeWidth={1}
          />
          <g clipPath={`url(#${id("arch-glass-clip")})`}>
            {isDark ? (
              <>
                <circle cx="-13" cy="-54" r="6.5" fill="#f4e6b3" stroke="none" />
                <circle cx="-10.2" cy="-55.2" r="5.5" fill="#24304b" stroke="none" />
                <circle cx="14" cy="-58" r="1.1" fill="#f6eed0" stroke="none" />
                <circle cx="22" cy="-42" r=".9" fill="#f6eed0" stroke="none" />
                <circle cx="-22" cy="-34" r=".9" fill="#f6eed0" stroke="none" />
                <path d="M-46-12q19-18 33-10 18-24 37-8 14-12 28-8v46h-98Z" fill="#3a4c4b" stroke="none" className={artStyles.foliage} />
              </>
            ) : (
              <>
                <path d="M-46-11q19-20 33-12 18-25 37-9 14-13 28-9v49h-98Z" fill="#a9b79c" stroke="none" className={artStyles.foliage} />
                <path d="M-44-1q20-14 40-9 17-12 32-9 15-16 25-14v40h-97Z" fill="#8fa084" stroke="none" />
                <g fill="none" stroke="#f6f1d9" strokeWidth={1.2} opacity=".82">
                  <path d="m-27-47 11-10m-8 15 16-15m30 24 7-7" />
                </g>
              </>
            )}
          </g>
          <path d="M-1.5-80h3v80h-3ZM-34-36h68v3h-68Z" fill="#ebe1c8" stroke="#8f8068" strokeWidth={0.75} />
          <path d="M-44 0h88l-3 6h-88Z" fill="#e2d1ad" stroke="#7d6d55" strokeWidth={1.15} />
          <path d="M-42 1.5h82" stroke="#f7eed9" strokeWidth={0.85} fill="none" />
        </g>
      );

    case "shelf_wall":
      return (
        <g>
          <path d="M-30-2v12h5.5l2-12m41 0v12h5.5l2-12" fill="#8b6647" />
          <path d="M-41-3l6-9h78l-6 9Z" fill={`url(#${id("oak-top")})`} />
          <path d="M-41-3h78v5h-78Z" fill={`url(#${id("oak-front")})`} />
          <path d="M37-3l6-9v5l-6 9Z" fill="#876143" />
          <path d="M-38-1.5h72" stroke="#ebd0a4" fill="none" strokeWidth={0.85} />
        </g>
      );

    case "lamp_sconce":
      return (
        <g>
          <ellipse cx="0" cy="-26" rx="8" ry="11" fill="#c79f62" stroke="#6c5234" />
          <ellipse cx="0" cy="-26" rx="5.2" ry="7.5" fill="#e2c086" stroke="#8f7148" strokeWidth={0.8} />
          <path d="M0-26v-10q0-6 6-6h3q5 0 5 7" fill="none" stroke="#6c5234" strokeWidth={2.1} />
          <path d="M8-35h10l5 14H3Z" fill={lit ? "#f7e5b4" : "#d8ccb0"} stroke="#6c5234" />
          <path d="M10-34l-3 12m4.5-12l-1 12m4-12l1.5 12m3.5-12l3.5 12" stroke="#b6a078" strokeWidth={0.75} fill="none" />
          <ellipse cx="13" cy="-21" rx="10" ry="2.2" fill={lit ? "#ffe7a3" : "#b8ab92"} stroke="#6c5234" strokeWidth={0.85} />
          <path d="M6-19v11" stroke="#7d6443" strokeWidth={0.95} />
          <circle cx="6" cy="-7" r="1.8" fill="#c79f62" stroke="#6c5234" strokeWidth={0.85} />
        </g>
      );

    case "wall_note":
      return (
        <g>
          <path d="M-19-34h38v34h-38Z" fill="#fbf5e6" stroke="#85755c" strokeWidth={1.15} />
          <path d="M-8-38h16v6h-16Z" fill="#d98972" opacity=".84" stroke="#935c4b" strokeWidth={0.8} />
          <circle cx="-1" cy="-21" r="4.5" fill="#eab875" opacity=".75" stroke="none" />
          <path d="M-11-11h22m-22 5h16" stroke="#8a8171" strokeWidth={1.05} fill="none" />
          <circle cx="10" cy="-22" r="1.3" fill="#c84b38" stroke="none" />
        </g>
      );

    case "rug_kilim":
      return (
        <g transform="matrix(1 0 -.402 .58 0 0)">
          <rect x="-82" y="-60" width="164" height="120" rx="13" fill="#ae6a52" stroke="#825742" />
          <rect x="-78" y="-56" width="156" height="112" rx="10" fill={`url(#${id("rugweave")})`} opacity=".50" stroke="none" />
          <rect x="-72" y="-50" width="144" height="100" rx="8" fill="none" stroke="#e8c398" strokeWidth={2.1} />
          <rect x="-66" y="-44" width="132" height="88" rx="6" fill="none" stroke="#e8c398" strokeWidth={0.85} />
          <g stroke="#f3d6aa" fill="none" strokeWidth={2}>
            <path d="m-20 0 20-18 20 18L0 18Z" />
            <path d="m-8 0 8-8 8 8-8 8Z" />
            <path d="m-42 0 6-5 6 5-6 5Zm72 0 6-5 6 5-6 5Z" />
          </g>
          {KILIM_FRINGES.map((fx) => (
            <path key={fx} d={`M${fx} 60l-.8 4.4m.8-124.4-.8-4.2`} fill="none" stroke="#b69876" strokeWidth={1.4} />
          ))}
        </g>
      );

    case "rug_sage":
      return (
        <g transform="matrix(1 0 -.402 .58 0 0)">
          <rect x="-82" y="-60" width="164" height="120" rx="10" fill="#8ea18e" stroke="#627362" />
          <g opacity=".45" stroke="none">
            <rect x="-82" y="-36" width="164" height="16" fill="#f1ead8" />
            <rect x="-82" y="18" width="164" height="16" fill="#f1ead8" />
            <rect x="-44" y="-60" width="18" height="120" fill="#f1ead8" />
            <rect x="26" y="-60" width="18" height="120" fill="#f1ead8" />
            <rect x="-82" y="-12" width="164" height="4" fill="#c47d5e" />
            <rect x="-10" y="-60" width="4" height="120" fill="#c47d5e" />
          </g>
          <rect x="-82" y="-60" width="164" height="120" rx="10" fill="none" stroke="#627362" strokeWidth={1.4} />
          {SAGE_RUG_FRINGES.map((fy) => (
            <path key={fy} d={`M-82 ${fy}l-4.6.4m168.6-.4 4.5.4`} fill="none" stroke="#dcd3be" strokeWidth={1.4} />
          ))}
        </g>
      );

    case "bookcase":
      return (
        <g>
          <ellipse cx="-35" cy="1" rx="7" ry="2.6" fill="#6f5841" opacity=".18" stroke="none" />
          <ellipse cx="23" cy="1" rx="7" ry="2.6" fill="#6f5841" opacity=".18" stroke="none" />
          <ellipse cx="32" cy="-7" rx="6" ry="2.2" fill="#6f5841" opacity=".15" stroke="none" />
          <path d="M-38-5v7h5.5l2-7m50 0v7h5.5l2-7" fill="#77593f" />
          <ObliqueBox
            xL={-42}
            xR={26}
            d={16}
            h0={4}
            h1={84}
            frontFill={`url(#${id("oak-front")})`}
            sideFill="#8b6647"
            topFill={`url(#${id("oak-top")})`}
          />
          <rect x="-36" y="-78" width="56" height="67" rx="2" fill="#735743" stroke="#46392e" strokeWidth={1.15} />
          <path d="M-31-58q2-3.5 5.5 0l1 9h-7.5Z" fill="#ded3aa" strokeWidth={1} />
          <path
            d="M-26.5-60q-4.5-8.5-9-8.5 1 7.5 9 8.5Zm0-1.5q2.5-9.5 7-11 0 6-7 11Z"
            fill="#869779"
            stroke="#536853"
            strokeWidth={0.9}
          />
          <g strokeWidth={0.95}>
            <path d="M-12-73h5v24h-5Z" fill="#bb8067" />
            <path d="M-6-72h5v23h-5Z" fill="#debd89" />
            <path d="M0-69h5v20H0Z" fill="#88998b" />
            <path d="m7-70 4.5-2 6 22-4.5 1Z" fill="#b6a88b" />
          </g>
          <path d="M-36-49h56v4h-56Z" fill="#c99e70" strokeWidth={1} />
          <g strokeWidth={0.9}>
            <path d="M-31-41h6v25h-6Z" fill="#98a494" />
            <path d="M-24-38h5v22h-5Z" fill="#ddaf78" />
            <path d="M-18-42h5.5v26h-5.5Z" fill="#a76f59" />
            <path d="m-11-36 4.5-1 4.5 20-4.5 1Z" fill="#b9b6a0" />
            <path d="M0-21h16v4.5H0Z" fill="#c6bfa0" />
            <path d="M2-25.5h13v4.5H2Z" fill="#bf876c" />
          </g>
          <path d="M-36-16h56v4h-56Z" fill="#c99e70" strokeWidth={1} />
          <path d="M-40-82.5h64" stroke="#f0d7ac" fill="none" strokeWidth={0.85} />
        </g>
      );

    case "armchair":
      return (
        <g>
          <ellipse cx="-26" cy="2" rx="6" ry="2.3" fill="#6f5841" opacity=".18" stroke="none" />
          <ellipse cx="18" cy="2" rx="6" ry="2.3" fill="#6f5841" opacity=".18" stroke="none" />
          <ellipse cx="29" cy="-9" rx="5.5" ry="2" fill="#6f5841" opacity=".14" stroke="none" />
          <path d="M25-18l1 9h4.2l1-11" fill="#775639" />
          <path d="M-30-16l2 18h4.5l3.5-18m34 0l2 18h4.5l2-18" fill="#8f6744" />
          <path d="M-30-42v-22q0-12 13-13h30q11-1 14 5l4 5q2 3 2 10v19l-8 8Z" fill="#52756f" />
          <path d="M-31-40v-22q0-12 11-13h30q10 0 12 11l2 22Z" fill={`url(#${id("chair-face")})`} />
          <path d="M-27-68q12-2 22-2 10 0 21 2" fill="none" stroke="#9eb5ab" strokeWidth={0.9} />
          <rect x="-27" y="-66" width="21" height="25" rx="6" fill="#789c94" stroke="#4f726b" strokeWidth={0.95} />
          <rect x="-2" y="-66" width="21" height="25" rx="6" fill="#789c94" stroke="#4f726b" strokeWidth={0.95} />
          <circle cx="-16.5" cy="-54" r="1.4" fill="#4f726b" stroke="none" />
          <circle cx="8.5" cy="-54" r="1.4" fill="#4f726b" stroke="none" />
          <path d="M-26-38q1-10 8.5-11l7.5 1q3.5 3.5 2.5 12l-16.5 1Z" fill="#ede4cf" stroke="#857862" strokeWidth={1} />
          <path d="M-32-32h58l9-9v15l-9 9h-58Z" fill="#577d75" />
          <path d="M-33-34l8-8h48l7 8-3 10h-57Z" fill="#8aa79b" />
          <path d="M-32-31h58" stroke="#a6beb2" strokeWidth={0.9} fill="none" />
          <path d="M-37-19v-22q0-7 6-7h4q6 0 6 7v22q-8 3-16 0Z" fill="#6f9389" />
          <path d="M23-47l6-5q6-1 8 6v21l-7 7Z" fill="#54776f" />
          <path d="M18-19v-22q0-7 6-7h4q6 0 6 7v22q-8 3-16 0Z" fill="#688c82" />
          <path d="M-34-43q4-2 9 0m36 0q4-2 9 0" fill="none" stroke="#b2c5ba" strokeWidth={0.95} />
        </g>
      );

    case "desk_oak":
      return (
        <g>
          <ellipse cx="-49" cy="10" rx="6" ry="2.2" fill="#6f5841" opacity=".17" stroke="none" />
          <ellipse cx="33" cy="10" rx="6" ry="2.2" fill="#6f5841" opacity=".17" stroke="none" />
          <ellipse cx="-32" cy="-16" rx="5.5" ry="2" fill="#6f5841" opacity=".13" stroke="none" />
          <ellipse cx="50" cy="-16" rx="5.5" ry="2" fill="#6f5841" opacity=".13" stroke="none" />
          <path d={`M${P(-39, 23, 0)} L${P(-39, 23, 36)} L${P(-35, 23, 36)} L${P(-35, 23, 0)} Z`} fill="#8b6543" />
          <path d={`M${P(40, 23, 0)} L${P(40, 23, 36)} L${P(44, 23, 36)} L${P(44, 23, 0)} Z`} fill="#8b6543" />
          <ObliqueBox
            xL={-54}
            xR={38}
            d={28}
            h0={20}
            h1={36}
            frontFill={`url(#${id("oak-front")})`}
            sideFill="#8d6847"
            topFill={`url(#${id("oak-top")})`}
          />
          <ObliqueBox
            xL={-57}
            xR={41}
            d={30}
            h0={36}
            h1={42}
            frontFill="#c69666"
            sideFill="#946d4c"
            topFill={`url(#${id("oak-top")})`}
          />
          <path
            d={`M${P(-57, 0, 42)} L${P(41, 0, 42)} L${P(41, 30, 42)}`}
            fill="none"
            stroke="#f3dcc0"
            strokeWidth={0.9}
          />
          <path
            d={`M${P(-32, 12, 42)} L${P(14, 12, 42)} M${P(-12, 21, 42)} L${P(24, 21, 42)}`}
            stroke="#b88d60"
            strokeWidth={0.7}
            opacity=".65"
            fill="none"
          />
          <rect x="-49" y="-33" width="38" height="10" rx="1.5" fill="#b4855a" stroke="#6f5137" strokeWidth={0.95} />
          <circle cx="-30" cy="-28" r="1.9" fill="#dfc07b" stroke="#6f5137" strokeWidth={0.85} />
          <rect x="-3" y="-33" width="36" height="10" rx="1.5" fill="#b4855a" stroke="#6f5137" strokeWidth={0.95} />
          <circle cx="15" cy="-28" r="1.9" fill="#dfc07b" stroke="#6f5137" strokeWidth={0.85} />
          <path d="M-51-20l-1 30h4.5l2.5-30m78 0l-1 30h4.5l1.5-30" fill="#a87c53" />
        </g>
      );

    case "side_table":
      return (
        <g>
          <ellipse cx="-14" cy="1" rx="4.5" ry="1.8" fill="#6f5841" opacity=".17" stroke="none" />
          <ellipse cx="10" cy="1" rx="4.5" ry="1.8" fill="#6f5841" opacity=".17" stroke="none" />
          <ellipse cx="18" cy="-8" rx="4" ry="1.6" fill="#6f5841" opacity=".14" stroke="none" />
          <path d="M13-32l3 24h3.5l-1-25" fill="#8e6746" />
          <path d="M-12-32l-4.5 33h4l4.5-33m15 0l3 33h4l-2.5-33" fill="#aa7e55" />
          <path d="M-25-39v5q0 8 25 8t25-8v-5Z" fill="#9e744e" />
          <ellipse cx="0" cy="-39" rx="25" ry="10.5" fill={`url(#${id("oak-top")})`} />
          <ellipse cx="0" cy="-39.8" rx="21" ry="8" fill="none" stroke="#f1d7ae" strokeWidth={0.85} />
        </g>
      );

    case "cat_tower":
      return (
        <g>
          <ellipse cx="-26" cy="2" rx="14" ry="4" fill="#6f5841" opacity=".15" stroke="none" />
          <ellipse cx="22" cy="-2" rx="16" ry="4.5" fill="#6f5841" opacity=".15" stroke="none" />
          <ObliqueBox xL={-34} xR={24} d={22} h0={0} h1={5} frontFill="#b79973" sideFill="#987c5a" topFill="#dbc39e" />
          <path d="M10-12v-74h9.5v74Z" fill="#d8bf95" stroke="#5b4838" strokeWidth={1.2} />
          <path d="M10-12v-74h9.5v74Z" fill={`url(#${id("rope")})`} stroke="none" />
          <ObliqueBox xL={-29} xR={3} d={18} h0={5} h1={34} frontFill="#ccb68c" sideFill="#a58f6a" topFill="#dfaf85" />
          <ObliqueBox xL={-31} xR={5} d={20} h0={34} h1={37.5} frontFill="#be8c6a" sideFill="#9c7054" topFill="#e3b58d" />
          <path d="M-21-5v-14a8 8 0 0 1 16 0v14Z" fill="#665947" stroke="#46392e" strokeWidth={1.15} />
          <path d="M-19-5v-13a6 6 0 0 1 12 0v13" fill="#4f4436" stroke="none" />
          <path d="M-19-46v-23h8.5v23Z" fill="#d8bf95" stroke="#5b4838" strokeWidth={1.2} />
          <path d="M-19-46v-23h8.5v23Z" fill={`url(#${id("rope")})`} stroke="none" />
          <path d="M-30-72v5q0 6 15 6t15-6v-5Z" fill="#a88467" />
          <ellipse cx="-15" cy="-72" rx="15.5" ry="5.6" fill="#e5c8a2" />
          <ellipse cx="-15" cy="-72.5" rx="11.5" ry="3.4" fill="#d2b18b" stroke="#9e7f61" strokeWidth={0.75} />
          <path d="M-3-96v6q0 8 18 8t18-8v-6Z" fill="#b48c68" />
          <ellipse cx="15" cy="-96" rx="19" ry="7" fill="#e6cca6" />
          <ellipse cx="15" cy="-96.5" rx="13.5" ry="4.4" fill="#cbb08b" stroke="#9e7f61" strokeWidth={0.8} />
          <path d="M29-91q2 8-1.5 16" fill="none" stroke="#856e58" strokeWidth={1.1} />
          <circle cx="27.5" cy="-73" r="3.4" fill="#9ca886" stroke="#57634b" strokeWidth={1} />
        </g>
      );

    case "cat_cushion":
      return (
        <g>
          <ellipse cx="0" cy="1" rx="34" ry="7" fill="#6f5841" opacity=".14" stroke="none" />
          <path d="M-35-13q-2 15 30 17 31 2 40-11v-7Z" fill="#b2976d" />
          <ellipse cx="0" cy="-13" rx="35.5" ry="12.5" fill="#daca9c" />
          <ellipse cx="0" cy="-13" rx="26.5" ry="8.2" fill="#c7c39e" stroke="#9d9575" strokeWidth={0.95} />
          <path d="M-31-7q31 16 63-2m-60 6q28 12 56-1" fill="none" stroke="#e6d2a9" strokeWidth={1} />
          <path d="M-9-14q9 2.8 18 0M0-16.5v5.5" stroke="#a39c7d" strokeWidth={0.8} fill="none" />
        </g>
      );

    case "cardboard_box":
      return (
        <g>
          <ellipse cx="0" cy="1" rx="28" ry="6" fill="#6f5841" opacity=".14" stroke="none" />
          <ObliqueBox xL={-20} xR={14} d={16} h0={0} h1={20} frontFill="#d2ad81" sideFill="#b38c60" topFill="#8d6b47" />
          <path d="M-20-20l-9 5.5 27 3 9-8.5Z" fill="#e2c095" />
          <path d="M14-20l6.5-6.5 8.5 6-7 7Z" fill="#cba477" />
          <path d="M-20-20l6.5-6.5h34l-6.5 6.5Z" fill="#a88259" />
          <ellipse cx="-6" cy="-9.5" rx="2.8" ry="2" fill="#765a42" stroke="none" />
          <circle cx="-9.2" cy="-12.8" r=".9" fill="#765a42" stroke="none" />
          <circle cx="-6" cy="-13.6" r=".9" fill="#765a42" stroke="none" />
          <circle cx="-2.8" cy="-12.8" r=".9" fill="#765a42" stroke="none" />
        </g>
      );

    case "vermilion_diary":
      return (
        <g>
          <ellipse cx="1" cy="-1.5" rx="15" ry="3.2" fill="#7d6449" opacity=".12" stroke="none" />
          <path d="M-15-4l6.5-9h23.5l-6.5 9Z" fill="#a86e58" stroke="#5c4237" strokeWidth={1.05} />
          <path d="M-13.5-5l6-8q6-1.5 10.5.5l-6 8q-4.5-1.5-10.5-.5Z" fill="#f7eed7" stroke="#7c705b" strokeWidth={0.9} />
          <path d="M-3-4.5l6-8q5.5-1.2 10 .5l-6 8q-4.5-1.2-10-.5Z" fill="#fcf6e4" stroke="#7c705b" strokeWidth={0.9} />
          <path d="M-8-10.5l7.5 1m-9 1.8l7 1M2-10l6.5 1m-8 1.8l6.5 1" stroke="#b5a78f" strokeWidth={0.65} fill="none" />
          <path d="M-3-4.5q-1.5 3.8-4 6l2.8-.8 1.5 1.6q.8-3 1-6.5Z" fill="#c84b38" stroke="#7d3227" strokeWidth={0.75} />
        </g>
      );

    case "potted_plant":
      return (
        <g>
          <ellipse cx="0" cy="0" rx="15" ry="4.2" fill="#6f5841" opacity=".15" stroke="none" />
          <path d="m-11-20 2.8 17q7.5 6.5 16.5 0l3.5-17Z" fill="#bd8269" />
          <ellipse cx=".4" cy="-20" rx="12.5" ry="4.3" fill="#ce9776" />
          <ellipse cx=".4" cy="-20" rx="9.5" ry="2.7" fill="#827257" stroke="none" />
          <path d="m-6.5-15 1.8 11" stroke="#e0b294" fill="none" strokeWidth={0.95} />
          <g fill="none" stroke="#6f7d68" strokeWidth={1.4}>
            <path d="M0-21q-4-16-14-24m14 23q-2-19 7.5-33M1-23q5.5-11 14-14m-14 15q-4.5-23-6.5-33" />
          </g>
          <g stroke="#5d6f58" strokeWidth={0.95}>
            <path d="M-5-31q-17-2-18-18 11 0 19 17Z" fill="#8da181" />
            <path d="M0-36q2-17 14.5-23 2 10-14.5 23Z" fill="#809779" />
            <path d="M3-29q7-13 20-13-1 12-20 13Z" fill="#a3ac88" />
            <path d="M-4-42q-10-6.5-8-21 9 3.5 9 20Z" fill="#9da88b" />
            <path d="M-1-25q-14.5 1-19-8.5 10-2.5 19 8.5Z" fill="#a1ad8a" />
          </g>
        </g>
      );

    case "ceramic_bowl":
      return (
        <g>
          <ellipse cx="0" cy="-.5" rx="13.5" ry="3.5" fill="#6f5841" opacity=".15" stroke="none" />
          <path d="M-12-10q0 10 12 10t12-10Z" fill="#e9e1cc" />
          <ellipse cx="0" cy="-10" rx="12" ry="4.2" fill="#f6f0df" />
          <ellipse cx="0" cy="-10" rx="9.2" ry="2.8" fill="#e2d8be" stroke="#9e927a" strokeWidth={0.7} />
          {bowlFish > 0 ? (
            <g>
              <ellipse cx="-3" cy="-10.5" rx="3.4" ry="1.6" fill="#d9924c" stroke="#7d4f25" strokeWidth={0.7} />
              <ellipse cx="3.2" cy="-9.5" rx="3.2" ry="1.5" fill="#e5a75f" stroke="#7d4f25" strokeWidth={0.7} />
              {bowlFish > 1 ? (
                <ellipse cx="0" cy="-12" rx="3" ry="1.4" fill="#d1843e" stroke="#7d4f25" strokeWidth={0.7} />
              ) : null}
            </g>
          ) : null}
          <path d="M-2.8-4.5c1.8-1.6 4.2-1.6 5.6 0-1.4 1.6-3.8 1.6-5.6 0Zm5.6 0 2.3-1.3v2.6Z" fill="#6b8599" stroke="none" />
        </g>
      );

    case "yarn_ball":
      return (
        <g>
          <ellipse cx="0" cy="0" rx="10" ry="3" fill="#6f5841" opacity=".14" stroke="none" />
          <path d="M3-2q12-2.8 16 1.8t12 0q6.5-4.5 10 1" stroke="#9c7563" fill="none" strokeWidth={1.35} />
          <circle cx="0" cy="-8" r="9.6" fill="#be7b66" />
          <g fill="none" stroke="#ebc0a8" strokeWidth={1}>
            <path d="M-7.5-11.8q2.8 4.8 11.2 9.4m-9.2-12.2q4.8 5.6 12.2 9.4m-8.4-11.2q4.8 4.6 9.4 7.4m-12 6.5q1.8-1.8 3.6-2.8m-6.5 1 4.6-2.8" />
          </g>
        </g>
      );

    case "lamp_desk":
      return (
        <g>
          <ellipse cx="0" cy="-1" rx="9.5" ry="2.8" fill="#6f5841" opacity=".13" stroke="none" />
          <ellipse cx="0" cy="-3" rx="8.5" ry="3" fill="#b89056" stroke="#5c472e" strokeWidth={1.15} />
          <ellipse cx="0" cy="-4.5" rx="6" ry="2" fill="#d3ac6e" stroke="#5c472e" strokeWidth={0.9} />
          <path d="M-1.3-5.5v-24h2.6v24Z" fill="#c79e61" stroke="#5c472e" strokeWidth={1} />
          <ellipse cx="0" cy="-24" rx="13.2" ry="3.2" fill={lit ? "#ffe7a3" : "#b8ab92"} stroke="#5c472e" strokeWidth={1} />
          <path d="M-7-38h14l6 14q-13 3.2-26 0Z" fill={lit ? "#f6e4b4" : "#d8ccb0"} stroke="#5c472e" strokeWidth={1.2} />
          <path
            d="M-4.2-37.5l-3 13.5m3.5-13.5l-1 13.8m4-13.8l.8 13.8m3.6-13.8l2.8 13.5"
            stroke="#b9a37d"
            strokeWidth={0.75}
            fill="none"
          />
          <ellipse cx="0" cy="-38" rx="7" ry="1.8" fill="#d3ac6e" stroke="#5c472e" strokeWidth={0.95} />
          <circle cx="0" cy="-40.5" r="1.5" fill="#c79e61" stroke="#5c472e" strokeWidth={0.85} />
          <path d="M6-23v6.5" stroke="#6f5637" strokeWidth={0.85} />
          <circle cx="6" cy="-16" r="1.2" fill="#d3ac6e" stroke="#5c472e" strokeWidth={0.75} />
        </g>
      );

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
  }
}

export function NookThumbSvg({ kind, className }: { kind: NookItemKind; className?: string }) {
  const spec = NookCatalog[kind];
  const spriteSpec = NOOK_ITEM_SPRITES[kind];
  const activeSpriteUrl = spec.spriteUrl ?? spriteSpec?.spriteUrl;
  const spriteBox = spec.spriteBox ?? spriteSpec?.spriteBox;
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = `thumb-${kind}-${uid}`;
  const pad = 6;
  const viewBox =
    activeSpriteUrl && spriteBox
      ? `${spriteBox.x - pad} ${spriteBox.y - pad} ${spriteBox.width + pad * 2} ${spriteBox.height + pad * 2}`
      : spec.layer === "ceiling"
        ? kind === "ceiling_garland"
          ? "-70 -4 140 60"
          : "-40 -4 80 94"
        : spec.layer === "rug"
          ? "-68 -42 136 84"
          : kind === "cat_tower"
            ? "-50 -110 100 116"
            : kind === "bookcase"
              ? "-52 -114 104 120"
              : kind === "win_arch"
                ? "-50 -92 100 102"
                : kind === "desk_oak"
                  ? "-74 -72 140 86"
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
      <NookSvgDefs prefix={prefix} />
      <NookItemGraphic kind={kind} prefix={prefix} isDark={false} lit />
    </svg>
  );
}
