"use client";

import React, { useId } from "react";

import {
  CAT_TEMPLATE_SPRITES,
  type CatCardTemplate,
  type CatCraft,
} from "@/lib/nook-catalog";

function CardSpriteForeground({
  cardUrl,
  pixelated,
  craft,
  artStyle,
  mini = false,
}: {
  cardUrl: string;
  pixelated: boolean;
  craft: CatCraft;
  artStyle: CatCardTemplate["artStyle"];
  mini?: boolean;
}) {
  const shadow =
    craft === "holo"
      ? "drop-shadow(0 8px 14px rgba(4, 12, 24, 0.56)) drop-shadow(0 0 10px rgba(153, 246, 228, 0.2))"
      : craft === "gold"
        ? "drop-shadow(0 8px 14px rgba(32, 16, 4, 0.52)) drop-shadow(0 0 8px rgba(253, 224, 71, 0.2))"
        : craft === "silver"
          ? "drop-shadow(0 8px 12px rgba(15, 23, 42, 0.45))"
          : artStyle === "collage"
            ? "drop-shadow(2px 4px 5px rgba(59, 43, 28, 0.34))"
            : "drop-shadow(0 6px 10px rgba(59, 43, 28, 0.22))";

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        padding: mini ? "4% 4% 0" : "8% 7% 4%",
        boxSizing: "border-box",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={cardUrl}
        alt=""
        aria-hidden="true"
        draggable={false}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          objectPosition: "center bottom",
          imageRendering: pixelated ? "pixelated" : undefined,
          filter: mini ? undefined : shadow,
          userSelect: "none",
        }}
      />
    </div>
  );
}

function PixelLayers({
  template,
  craft,
  includeMid,
  includeFg,
}: {
  template: CatCardTemplate;
  craft: CatCraft;
  includeMid: boolean;
  includeFg: boolean;
}) {
  const isGold = craft === "gold";
  const isHolo = craft === "holo";
  const isSilver = craft === "silver";
  const isLinen = craft === "linen";
  const isPaper = craft === "paper";
  const isNight = (template.templateCode === "pixel_meiqiu" || isHolo) && !isGold && !isPaper && !isLinen;
  const isWarmDay = (template.templateCode === "pixel_youtiao" || isPaper) && !isGold && !isSilver && !isHolo;
  const bgFill = isGold
    ? "#362006"
    : isHolo
      ? "#0d1829"
      : isNight
        ? "#1a1f36"
        : isSilver
          ? "#263244"
          : isLinen
            ? "#ebe3d3"
            : "#f6ecd8";
  const floorFill = isGold
    ? "#59350b"
    : isHolo
      ? "#15273d"
      : isNight
        ? "#2a2736"
        : isSilver
          ? "#3b4a5e"
          : isLinen
            ? "#d6cab4"
            : "#e3caa0";
  const windowFill = isGold
    ? "#78490e"
    : isHolo
      ? "#091322"
      : isSilver
        ? "#334155"
        : isLinen
          ? "#dfd6c4"
          : isWarmDay
            ? "#d4e6db"
            : "#273154";
  const frameFill = isGold
    ? "#fbbf24"
    : isHolo
      ? "#7ce3dc"
      : isSilver
        ? "#cbd5e1"
        : isLinen
          ? "#9c876e"
          : "#b57647";
  const coat = template.coat;

  return {
    bg: (
      <svg viewBox="0 0 120 120" shapeRendering="crispEdges" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="120" height="120" fill={bgFill} />
        <rect x="0" y="76" width="120" height="44" fill={floorFill} />
        <rect
          x="0"
          y="76"
          width="120"
          height="4"
          fill={
            isHolo
              ? "#52b8b5"
              : isSilver
                ? "#94a3b8"
                : isLinen
                  ? "#b4a38a"
                  : isWarmDay
                    ? "#c48a58"
                    : "#3d394d"
          }
        />
        {isLinen ? (
          <>
            <rect x="14" y="20" width="4" height="4" fill="#d8cdb9" />
            <rect x="96" y="26" width="4" height="4" fill="#d8cdb9" />
            <rect x="14" y="88" width="92" height="2" fill="#c7b89f" />
          </>
        ) : isHolo ? (
          <>
            <rect x="14" y="16" width="4" height="4" fill="#99f6e4" />
            <rect x="94" y="22" width="4" height="4" fill="#e9d5ff" />
            <rect x="82" y="12" width="3" height="3" fill="#fbcfe8" />
            <rect x="26" y="34" width="3" height="3" fill="#a5f3fc" />
            <rect x="102" y="48" width="3" height="3" fill="#ccfbf1" />
          </>
        ) : (
          <>
            <rect x="16" y="18" width="4" height="4" fill={isSilver ? "#e2e8f0" : isWarmDay ? "#fff7d6" : "#fef08a"} />
            <rect x="92" y="24" width="4" height="4" fill={isWarmDay ? "#f7d699" : "#bae6fd"} />
            <rect x="78" y="14" width="3" height="3" fill="#ffffff" />
            <rect x="30" y="34" width="3" height="3" fill={isWarmDay ? "#e8c48e" : "#cbd5e1"} />
          </>
        )}
      </svg>
    ),
    mid: includeMid ? (
      <svg viewBox="0 0 120 120" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="28" y="20" width="64" height="44" fill={windowFill} />
        <rect x="26" y="18" width="68" height="4" fill={frameFill} />
        <rect x="26" y="62" width="68" height="4" fill={frameFill} />
        <rect x="26" y="18" width="4" height="48" fill={frameFill} />
        <rect x="90" y="18" width="4" height="48" fill={frameFill} />
        <rect x="58" y="20" width="4" height="44" fill={isSilver ? "#94a3b8" : frameFill} />
        {isLinen ? (
          <>
            <rect x="34" y="34" width="16" height="6" fill="#f7f2e7" />
            <rect x="68" y="42" width="14" height="14" fill="#a2b49a" />
            <rect x="70" y="54" width="10" height="8" fill="#b47b59" />
          </>
        ) : isWarmDay ? (
          <>
            <rect x="34" y="26" width="14" height="14" fill="#fde68a" />
            <rect x="70" y="36" width="16" height="8" fill="#ffffff" />
          </>
        ) : isHolo ? (
          <>
            <rect x="70" y="26" width="12" height="12" fill="#ccfbf1" />
            <rect x="74" y="26" width="8" height="8" fill={windowFill} />
            <rect x="38" y="32" width="4" height="4" fill="#d8b4fe" />
            <rect x="46" y="44" width="3" height="3" fill="#fbcfe8" />
          </>
        ) : (
          <>
            <rect x="70" y="28" width="12" height="12" fill={isSilver ? "#f8fafc" : "#fde047"} />
            <rect x="74" y="28" width="8" height="8" fill={windowFill} />
          </>
        )}
        <rect
          x="22"
          y="88"
          width="76"
          height="16"
          fill={
            isHolo
              ? "#1b3a50"
              : isSilver
                ? "#475569"
                : isLinen
                  ? "#c4b49a"
                  : isWarmDay
                    ? "#b9644f"
                    : "#5c3b5c"
          }
        />
        <rect
          x="26"
          y="92"
          width="68"
          height="8"
          fill={
            isHolo
              ? "#63b7b6"
              : isSilver
                ? "#cbd5e1"
                : isLinen
                  ? "#e4d8c3"
                  : isWarmDay
                    ? "#e6c697"
                    : "#7b4f78"
          }
        />
      </svg>
    ) : null,
    fg: includeFg ? (
      <svg viewBox="0 0 120 120" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="40" y="94" width="40" height="6" fill="rgba(12,16,24,0.34)" />
        <rect x="76" y="66" width="8" height="22" fill={coat.tail} />
        <rect x="80" y="58" width="8" height="10" fill={coat.tail} />
        <rect x="42" y="66" width="36" height="26" fill={coat.body} />
        <rect x="44" y="92" width="10" height="5" fill={coat.body} />
        <rect x="66" y="92" width="10" height="5" fill={coat.body} />
        <rect x="56" y="70" width="14" height="10" fill={coat.patch} />
        <rect x="38" y="40" width="44" height="28" fill={coat.body} />
        <rect x="38" y="30" width="10" height="10" fill={coat.ear} />
        <rect x="72" y="30" width="10" height="10" fill={coat.ear} />
        <rect x="42" y="34" width="4" height="6" fill="#eab5a8" />
        <rect x="74" y="34" width="4" height="6" fill="#eab5a8" />
        {coat.stripes ? (
          <>
            <rect x="52" y="40" width="3" height="6" fill={coat.ear} />
            <rect x="58" y="40" width="4" height="8" fill={coat.ear} />
            <rect x="65" y="40" width="3" height="6" fill={coat.ear} />
          </>
        ) : null}
        <rect x="46" y="50" width="6" height="6" fill={coat.eye} />
        <rect x="68" y="50" width="6" height="6" fill={coat.eye} />
        <rect x="46" y="50" width="2" height="2" fill="#ffffff" />
        <rect x="68" y="50" width="2" height="2" fill="#ffffff" />
        <rect x="58" y="57" width="4" height="3" fill="#c84b38" />
        <rect x="44" y="66" width="32" height="4" fill={isSilver ? "#94a3b8" : "#c84b38"} />
        <rect x="57" y="69" width="6" height="6" fill={isSilver ? "#f8fafc" : "#f59e0b"} />
      </svg>
    ) : null,
  };
}

function CollageLayers({
  template,
  craft,
  uid,
  includeMid,
  includeFg,
}: {
  template: CatCardTemplate;
  craft: CatCraft;
  uid: string;
  includeMid: boolean;
  includeFg: boolean;
}) {
  const isGold = craft === "gold";
  const isHolo = craft === "holo";
  const isSilver = craft === "silver";
  const isLinen = craft === "linen";
  const coat = template.coat;
  const alcoveId = `${uid}-ur-alcove`;
  const holoAlcoveId = `${uid}-ssr-collage-alcove`;
  const silverAlcoveId = `${uid}-sr-collage-alcove`;
  const haloId = `${uid}-ur-halo`;
  const nacreHaloId = `${uid}-ssr-nacre-halo`;
  const rimId = `${uid}-gold-rim`;
  const shadowId = `${uid}-collage-shadow`;

  return {
    bg: isGold ? (
      <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id={alcoveId} cx="50%" cy="46%" r="68%">
            <stop offset="0%" stopColor="#9a6416" />
            <stop offset="48%" stopColor="#583408" />
            <stop offset="100%" stopColor="#221203" />
          </radialGradient>
        </defs>
        <rect width="200" height="200" fill={`url(#${alcoveId})`} />
        <path
          d="M-10 136 L34 128 L76 138 L124 126 L168 136 L215 129 L215 210 L-10 210 Z"
          fill="#6b420b"
          opacity="0.88"
        />
        <path d="M-10 160 L44 152 L98 162 L152 150 L215 158 L215 210 L-10 210 Z" fill="#422505" />
      </svg>
    ) : isHolo ? (
      <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id={holoAlcoveId} cx="50%" cy="42%" r="70%">
            <stop offset="0%" stopColor="#274c63" />
            <stop offset="46%" stopColor="#14263b" />
            <stop offset="100%" stopColor="#08101c" />
          </radialGradient>
        </defs>
        <rect width="200" height="200" fill={`url(#${holoAlcoveId})`} />
        <path
          d="M-10 134 L34 126 L78 136 L124 124 L168 134 L215 127 L215 210 L-10 210 Z"
          fill="#163148"
          opacity="0.92"
        />
        <path d="M-10 158 L44 150 L98 160 L152 148 L215 156 L215 210 L-10 210 Z" fill="#0d1d30" />
      </svg>
    ) : isSilver ? (
      <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id={silverAlcoveId} cx="50%" cy="44%" r="68%">
            <stop offset="0%" stopColor="#5b6d85" />
            <stop offset="52%" stopColor="#2c3a4f" />
            <stop offset="100%" stopColor="#141c29" />
          </radialGradient>
        </defs>
        <rect width="200" height="200" fill={`url(#${silverAlcoveId})`} />
        <path
          d="M-10 136 L34 128 L76 138 L124 126 L168 136 L215 129 L215 210 L-10 210 Z"
          fill="#334155"
          opacity="0.9"
        />
        <path d="M-10 160 L44 152 L98 162 L152 150 L215 158 L215 210 L-10 210 Z" fill="#1e293b" />
      </svg>
    ) : isLinen ? (
      <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="200" height="200" fill="#ebe2d2" />
        <path d="M-10 34 H210 M-10 62 H210 M-10 90 H210 M-10 118 H210" stroke="#d9ccb6" strokeWidth="1" />
        <path
          d="M-10 130 L32 124 L74 132 L120 122 L166 131 L215 125 L215 210 L-10 210 Z"
          fill="#d7c4a8"
        />
        <path d="M-10 158 L46 150 L98 160 L152 149 L215 156 L215 210 L-10 210 Z" fill="#c7b08e" />
      </svg>
    ) : (
      <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="200" height="200" fill="#efe9dc" />
        <path
          d="M-10 128 L25 120 L58 130 L98 118 L142 128 L180 119 L215 126 L215 210 L-10 210 Z"
          fill="#d5decb"
        />
        <path d="M-10 156 L38 148 L88 158 L138 146 L215 154 L215 210 L-10 210 Z" fill="#d9a98b" />
        <circle cx="34" cy="40" r="24" fill="#e3d6c1" opacity="0.7" />
      </svg>
    ),
    mid: !includeMid ? null : isGold ? (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <linearGradient id={haloId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#78350f" />
            <stop offset="35%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#ffffff" />
            <stop offset="80%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#451a03" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="94" r="64" fill="none" stroke={`url(#${haloId})`} strokeWidth="3" opacity="0.86" />
        <circle cx="100" cy="94" r="56" fill="none" stroke="#fde047" strokeWidth="0.9" strokeDasharray="4 4" opacity="0.65" />
        <path d="M34 146 Q18 114 44 94 Q58 118 46 146 Z" fill="#b4781c" stroke="#fef08a" strokeWidth="2" />
        <path d="M166 148 Q182 116 156 96 Q142 120 154 148 Z" fill="#b4781c" stroke="#fef08a" strokeWidth="2" />
      </svg>
    ) : isHolo ? (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <linearGradient id={nacreHaloId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#5eead4" />
            <stop offset="36%" stopColor="#f0fdfa" />
            <stop offset="64%" stopColor="#d8b4fe" />
            <stop offset="100%" stopColor="#fbcfe8" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="94" r="64" fill="none" stroke={`url(#${nacreHaloId})`} strokeWidth="2.6" opacity="0.84" />
        <circle cx="100" cy="94" r="55" fill="none" stroke="#99f6e4" strokeWidth="0.9" strokeDasharray="3 5" opacity="0.58" />
        <path d="M34 146 Q18 114 44 94 Q58 118 46 146 Z" fill="#1b4d5c" stroke="#ccfbf1" strokeWidth="1.8" />
        <path d="M166 148 Q182 116 156 96 Q142 120 154 148 Z" fill="#3a2c5a" stroke="#e9d5ff" strokeWidth="1.8" />
      </svg>
    ) : isLinen ? (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <g transform="translate(38 30) rotate(-14)">
          <rect x="-24" y="-7" width="48" height="14" fill="#b99c74" opacity="0.45" />
        </g>
        <g transform="translate(162 38) rotate(16)">
          <rect x="-24" y="-7" width="48" height="14" fill="#9a8b78" opacity="0.38" />
        </g>
        <rect x="40" y="42" width="120" height="96" rx="4" fill="#f7f2e7" stroke="#c8b79d" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.72" />
      </svg>
    ) : (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <g transform="translate(34 32) rotate(-18)">
          <rect x="-26" y="-8" width="52" height="16" fill="#c84b38" opacity="0.34" />
        </g>
        <g transform="translate(166 44) rotate(20)">
          <rect x="-26" y="-8" width="52" height="16" fill="#6d9085" opacity="0.34" />
        </g>
        <path d="M36 146 Q20 116 44 96 Q58 118 46 146 Z" fill="#6f917a" stroke="#ffffff" strokeWidth="3" />
        <path d="M164 148 Q182 118 156 98 Q144 120 154 148 Z" fill="#b86b52" stroke="#ffffff" strokeWidth="3" />
      </svg>
    ),
    fg: includeFg ? (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <linearGradient id={rimId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#92400e" />
            <stop offset="32%" stopColor="#fef08a" />
            <stop offset="52%" stopColor="#ffffff" />
            <stop offset="76%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#78350f" />
          </linearGradient>
          <filter id={shadowId} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="1.4" dy="2.2" stdDeviation="1.4" floodColor="#3b2f23" floodOpacity="0.34" />
          </filter>
        </defs>
        <g filter={`url(#${shadowId})`}>
          <g
            fill={isGold ? `url(#${rimId})` : "#ffffff"}
            stroke={isGold ? `url(#${rimId})` : "#ffffff"}
            strokeWidth={isGold ? 10 : 9}
            strokeLinejoin="round"
          >
            <path d="M128 134 C156 130 162 102 150 86 C144 80 136 86 140 94 C146 106 140 120 124 124 Z" />
            <path d="M68 112 C62 138 68 158 80 160 H120 C132 158 138 138 132 112 Z" />
            <ellipse cx="100" cy="88" rx="33" ry="27" />
            <path d="M74 72 L66 46 L90 58 Z M126 72 L134 46 L110 58 Z" />
          </g>
          <g stroke={isGold ? "#6b3d0a" : "#46392e"} strokeWidth={1.65} strokeLinejoin="round" strokeLinecap="round">
            <path
              d="M128 134 C156 130 162 102 150 86 C144 80 136 86 140 94 C146 106 140 120 124 124 Z"
              fill={coat.tail}
            />
            <path d="M68 112 C62 138 68 158 80 160 H120 C132 158 138 138 132 112 Z" fill={coat.body} />
            <path d="M84 124 Q102 118 118 136 Q106 150 86 144 Z" fill={coat.patch} stroke="none" opacity="0.88" />
            <ellipse cx="100" cy="88" rx="33" ry="27" fill={coat.body} />
            <path d="M74 72 L66 46 L90 58 Z M126 72 L134 46 L110 58 Z" fill={coat.ear} />
            {coat.crown ? (
              <>
                <path
                  d="M84 60 L80 40 L92 49 L100 35 L108 49 L120 40 L116 60 Z"
                  fill={`url(#${rimId})`}
                  stroke="#78350f"
                  strokeWidth={1.7}
                />
                <circle cx="100" cy="48" r="3" fill="#c84b38" stroke="#fef08a" strokeWidth={0.9} />
              </>
            ) : null}
            <circle cx="88" cy="86" r="4.2" fill={coat.eye} stroke="none" />
            <circle cx="112" cy="86" r="4.2" fill={coat.eye} stroke="none" />
            <circle cx="86.5" cy="84.5" r="1.5" fill="#ffffff" stroke="none" />
            <circle cx="110.5" cy="84.5" r="1.5" fill="#ffffff" stroke="none" />
            <ellipse cx="79" cy="94" rx="5" ry="2.8" fill="#eab5a8" stroke="none" opacity="0.72" />
            <ellipse cx="121" cy="94" rx="5" ry="2.8" fill="#eab5a8" stroke="none" opacity="0.72" />
            <path
              d="M97 93 L100 96 L103 93 M100 96 Q96 100 92 98 M100 96 Q104 100 108 98"
              fill="none"
              strokeWidth={1.5}
            />
            <path
              d="M89 112 L100 117 L89 122 Z M111 112 L100 117 L111 122 Z"
              fill="#c84b38"
              stroke={isGold ? "#fef08a" : "#7d2b1e"}
              strokeWidth={1.25}
            />
            <circle cx="100" cy="117" r="3.2" fill="#e06d5b" stroke={isGold ? "#fef08a" : "#7d2b1e"} strokeWidth={1.1} />
          </g>
        </g>
      </svg>
    ) : null,
  };
}

function JournalLayers({
  template,
  craft,
  uid,
  includeMid,
  includeFg,
}: {
  template: CatCardTemplate;
  craft: CatCraft;
  uid: string;
  includeMid: boolean;
  includeFg: boolean;
}) {
  const isGold = craft === "gold";
  const isHolo = craft === "holo";
  const isSilver = craft === "silver";
  const isLinen = craft === "linen";
  const isMianmian = template.templateCode === "journal_mianmian";
  const coat = template.coat;
  const alcoveId = `${uid}-sr-alcove`;
  const holoAlcoveId = `${uid}-ssr-journal-alcove`;
  const goldAlcoveId = `${uid}-ur-journal-alcove`;

  return {
    bg: isGold ? (
      <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id={goldAlcoveId} cx="50%" cy="44%" r="70%">
            <stop offset="0%" stopColor="#9a6416" />
            <stop offset="50%" stopColor="#583408" />
            <stop offset="100%" stopColor="#221203" />
          </radialGradient>
        </defs>
        <rect width="200" height="200" fill={`url(#${goldAlcoveId})`} />
        <rect x="0" y="138" width="200" height="62" fill="#3b2205" />
        <line x1="0" y1="138" x2="200" y2="138" stroke="#fde047" strokeWidth="1.6" />
      </svg>
    ) : isHolo ? (
      <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id={holoAlcoveId} cx="50%" cy="42%" r="70%">
            <stop offset="0%" stopColor="#264b64" />
            <stop offset="48%" stopColor="#13253a" />
            <stop offset="100%" stopColor="#070f1b" />
          </radialGradient>
        </defs>
        <rect width="200" height="200" fill={`url(#${holoAlcoveId})`} />
        <rect x="0" y="138" width="200" height="62" fill="#0d1b2c" />
        <line x1="0" y1="138" x2="200" y2="138" stroke="#99f6e4" strokeWidth="1.5" opacity="0.82" />
      </svg>
    ) : isSilver ? (
      <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id={alcoveId} cx="50%" cy="44%" r="70%">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="54%" stopColor="#334155" />
            <stop offset="100%" stopColor="#141c29" />
          </radialGradient>
        </defs>
        <rect width="200" height="200" fill={`url(#${alcoveId})`} />
        <rect x="0" y="138" width="200" height="62" fill="#273244" />
        <line x1="0" y1="138" x2="200" y2="138" stroke="#cbd5e1" strokeWidth="1.6" />
      </svg>
    ) : isLinen ? (
      <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="200" height="200" fill="#f3ede0" />
        <path
          d="M0 32 H200 M0 60 H200 M0 88 H200 M0 116 H200 M40 0 V136 M80 0 V136 M120 0 V136 M160 0 V136"
          stroke="#e2d7c2"
          strokeWidth="0.9"
        />
        <rect x="0" y="136" width="200" height="64" fill="#e5d7be" />
        <line x1="0" y1="136" x2="200" y2="136" stroke="#b9a587" strokeWidth="1.3" />
      </svg>
    ) : (
      <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="200" height="200" fill="#f5efe0" />
        <ellipse cx="100" cy="76" rx="92" ry="66" fill="#e5ebd8" opacity="0.68" />
        <rect x="0" y="136" width="200" height="64" fill="#e6cfa5" />
        <line x1="0" y1="136" x2="200" y2="136" stroke="#b69a74" strokeWidth="1.5" />
      </svg>
    ),
    mid: !includeMid ? null : isGold ? (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path d="M44 128 V68 A56 56 0 0 1 156 68 V128 Z" fill="#3a2206" stroke="#fde047" strokeWidth="3.6" />
        <circle cx="100" cy="70" r="24" fill="#fef08a" opacity="0.22" />
        <line x1="100" y1="12" x2="100" y2="128" stroke="#f59e0b" strokeWidth="2.2" />
        <line x1="44" y1="74" x2="156" y2="74" stroke="#f59e0b" strokeWidth="2.2" />
        <polygon points="56,128 144,128 122,188 30,188" fill="#fef08a" opacity="0.2" />
      </svg>
    ) : isHolo ? (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path d="M44 128 V68 A56 56 0 0 1 156 68 V128 Z" fill="#0d1b2c" stroke="#99f6e4" strokeWidth="3.2" />
        <circle cx="122" cy="54" r="14" fill="#ccfbf1" opacity="0.92" />
        <circle cx="127" cy="50" r="11" fill="#0d1b2c" />
        <circle cx="72" cy="46" r="2.2" fill="#e9d5ff" opacity="0.88" />
        <circle cx="82" cy="60" r="1.5" fill="#fbcfe8" opacity="0.84" />
        <line x1="100" y1="12" x2="100" y2="128" stroke="#63b7b6" strokeWidth="2" />
        <line x1="44" y1="74" x2="156" y2="74" stroke="#63b7b6" strokeWidth="2" />
        <polygon points="56,128 144,128 122,188 30,188" fill="#99f6e4" opacity="0.16" />
      </svg>
    ) : isSilver ? (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path d="M44 128 V68 A56 56 0 0 1 156 68 V128 Z" fill="#1e293b" stroke="#cbd5e1" strokeWidth="3.6" />
        <circle cx="122" cy="54" r="14" fill="#f8fafc" opacity="0.92" />
        <circle cx="127" cy="50" r="11" fill="#1e293b" />
        <line x1="100" y1="12" x2="100" y2="128" stroke="#94a3b8" strokeWidth="2.2" />
        <line x1="44" y1="74" x2="156" y2="74" stroke="#94a3b8" strokeWidth="2.2" />
        <polygon points="56,128 144,128 122,188 30,188" fill="#e0f2fe" opacity="0.22" />
      </svg>
    ) : isLinen ? (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path
          d="M48 128 V70 A52 52 0 0 1 152 70 V128 Z"
          fill="#ebe5d6"
          stroke="#9e876c"
          strokeWidth="2.4"
          strokeDasharray="6 3"
        />
        <line x1="100" y1="18" x2="100" y2="128" stroke="#b39e84" strokeWidth="1.4" />
        <line x1="48" y1="76" x2="152" y2="76" stroke="#b39e84" strokeWidth="1.4" />
      </svg>
    ) : (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <path d="M44 128 V68 A56 56 0 0 1 156 68 V128 Z" fill="#dce8de" stroke="#b57647" strokeWidth="3.6" />
        <path
          d="M49 124 V69 A51 51 0 0 1 151 69 V124 Z"
          fill="none"
          stroke="rgba(255, 250, 240, 0.72)"
          strokeWidth="1.2"
        />
        <line x1="100" y1="12" x2="100" y2="128" stroke="#b57647" strokeWidth="2.2" />
        <line x1="44" y1="74" x2="156" y2="74" stroke="#b57647" strokeWidth="2.2" />
        <polygon points="56,128 144,128 122,188 30,188" fill="#fff2c8" opacity="0.46" />
        <path d="M22 158 L48 146 L78 158 L52 170 Z" fill="#faf5e6" stroke="#7d5336" strokeWidth="1.4" />
        <path d="M48 146 L52 170" stroke="#c84b38" strokeWidth="2.2" />
      </svg>
    ),
    fg: includeFg ? (
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <g
          stroke={isSilver ? "#e2e8f0" : "#46392e"}
          strokeWidth={isSilver ? 2.4 : 2}
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <ellipse cx="100" cy="160" rx="44" ry="10" fill="#0f172a" opacity=".24" stroke="none" />
          <path
            d="M126 142 C152 138 162 110 152 92 C148 84 138 88 140 98 C144 110 138 124 122 130 Z"
            fill={coat.tail}
          />
          <path d="M68 112 C60 138 68 160 80 162 H120 C132 160 140 138 132 112 Z" fill={coat.body} />
          <ellipse cx="82" cy="160" rx="8.5" ry="4.8" fill="#ffffff" />
          <ellipse cx="118" cy="160" rx="8.5" ry="4.8" fill="#ffffff" />
          <ellipse cx="100" cy="88" rx="34" ry="27" fill={coat.body} />
          <path d="M74 72 L66 44 L90 58 Z M126 72 L134 44 L110 58 Z" fill={coat.ear} />
          <ellipse cx="100" cy="92" rx="19" ry="13.5" fill={coat.patch} stroke="none" opacity="0.42" />
          {coat.stripes ? (
            <path d="M92 66 v8 M100 64 v10 M108 66 v8" stroke="#b96d32" strokeWidth={2.2} fill="none" />
          ) : null}
          <circle cx="88" cy="86" r="4.2" fill={coat.eye} stroke="none" />
          <circle cx="112" cy="86" r="4.2" fill={coat.eye} stroke="none" />
          <circle cx="86.6" cy="84.5" r="1.4" fill="#ffffff" stroke="none" />
          <circle cx="110.6" cy="84.5" r="1.4" fill="#ffffff" stroke="none" />
          <ellipse cx="78" cy="94" rx="5" ry="2.6" fill="#eab5a8" stroke="none" opacity="0.72" />
          <ellipse cx="122" cy="94" rx="5" ry="2.6" fill="#eab5a8" stroke="none" opacity="0.72" />
          <path
            d="M97 93 L100 96 L103 93 M100 96 Q96 100 92 98 M100 96 Q104 100 108 98"
            fill="none"
            stroke="#46392e"
            strokeWidth={1.6}
          />
          {isMianmian ? (
            <g transform="translate(0 6)">
              <rect x="64" y="120" width="72" height="44" rx="6" fill="#f7eed9" stroke="#5c4738" strokeWidth={2} />
              <line x1="76" y1="120" x2="76" y2="164" stroke="#b99c74" strokeWidth={1.6} />
              <path d="M116 120 v26 l-5-4 -5 4 v-26 Z" fill="#c84b38" stroke="#7d2b1e" strokeWidth={1.2} />
            </g>
          ) : null}
        </g>
      </svg>
    ) : null,
  };
}

function useCardLayers(
  template: CatCardTemplate,
  craftOverride: CatCraft | undefined,
  includeMid: boolean,
  includeFg: boolean,
) {
  const uid = useId().replace(/:/g, "");
  const craft = craftOverride ?? template.craft;
  if (template.artStyle === "pixel") return PixelLayers({ template, craft, includeMid, includeFg });
  if (template.artStyle === "collage") return CollageLayers({ template, craft, uid, includeMid, includeFg });
  return JournalLayers({ template, craft, uid, includeMid, includeFg });
}

export function GachaCardArtPlanes({
  template,
  craftOverride,
  planeBgClass,
  planeMidClass,
  planeEtchClass,
  planeFgClass,
  filigreeClass,
}: {
  template: CatCardTemplate;
  craftOverride?: CatCraft;
  planeBgClass: string;
  planeMidClass: string;
  planeEtchClass: string;
  planeFgClass: string;
  filigreeClass: string;
}) {
  const craft = craftOverride ?? template.craft;
  const spriteSpec = CAT_TEMPLATE_SPRITES[template.templateCode];
  const cardUrl = spriteSpec?.cardUrl;
  const layers = useCardLayers(template, craft, true, !cardUrl);
  const pixelated = Boolean(spriteSpec?.pixelated || template.artStyle === "pixel");
  const filigreeColor =
    craft === "gold"
      ? "#fde047"
      : craft === "holo"
        ? "#b2f5ea"
        : craft === "paper"
          ? "#c48554"
          : "#e2e8f0";

  return (
    <>
      <div className={planeBgClass}>{layers.bg}</div>
      <div className={planeMidClass}>{layers.mid}</div>
      <div className={planeEtchClass} />
      <div className={planeFgClass}>
        {cardUrl ? (
          <CardSpriteForeground
            cardUrl={cardUrl}
            pixelated={pixelated}
            craft={craft}
            artStyle={template.artStyle}
          />
        ) : (
          layers.fg
        )}
      </div>
      <svg
        className={filigreeClass}
        viewBox="0 0 260 260"
        preserveAspectRatio="none"
        style={{ color: filigreeColor }}
        aria-hidden="true"
      >
        <g fill="none" stroke="currentColor" strokeWidth={1.4} opacity={0.76}>
          <path d="M8 26 V8 H26 M12 20 V12 H20" />
          <path d="M252 26 V8 H234 M248 20 V12 H240" />
          <path d="M8 234 V252 H26 M12 240 V248 H20" />
          <path d="M252 234 V252 H234 M248 240 V248 H240" />
        </g>
      </svg>
    </>
  );
}

export function GachaCardMiniThumb({
  template,
  craftOverride,
}: {
  template: CatCardTemplate;
  craftOverride?: CatCraft;
}) {
  const craft = craftOverride ?? template.craft;
  const spriteSpec = CAT_TEMPLATE_SPRITES[template.templateCode];
  const cardUrl = spriteSpec?.cardUrl;
  const layers = useCardLayers(template, craft, false, !cardUrl);
  const pixelated = Boolean(spriteSpec?.pixelated || template.artStyle === "pixel");
  return (
    <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: "-8%", width: "116%", height: "116%" }}>{layers.bg}</div>
      <div style={{ position: "absolute", inset: 0 }}>
        {cardUrl ? (
          <CardSpriteForeground
            cardUrl={cardUrl}
            pixelated={pixelated}
            craft={craft}
            artStyle={template.artStyle}
            mini
          />
        ) : (
          layers.fg
        )}
      </div>
    </div>
  );
}
