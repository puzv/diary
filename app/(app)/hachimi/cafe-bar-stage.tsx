"use client";

import React, { useMemo, useState } from "react";

import { NookCatGraphic } from "@/components/companion/nook-cat-art";
import {
  CAFE_DAILY_ORDER_LIMIT,
  CAFE_REGULARS,
  type CafeState,
  MAX_STUDY_CATS,
  type OwnedCompanionCat,
  computeCafeTipJar,
  getCatTemplate,
  getCatTierMeta,
  getSignatureRecipeForTemplate,
  getUnlockedCafeRecipes,
} from "@/lib/nook-catalog";
import cafeStyles from "./cafe-bar.module.css";
import styles from "./hachimi.module.css";

type CafeBarStageProps = {
  cats: readonly OwnedCompanionCat[];
  studyCatCount: number;
  cafeState: CafeState;
  nowMs: number;
  isDark: boolean;
  busy: boolean;
  toast: { msg: string; tone: "neutral" | "ok" | "error" } | null;
  onSwitchScene: (scene: "study" | "cafe") => void;
  onAssignBarSlot: (slotIdx: 0 | 1, catId: string | null) => void;
  onServeRecipe: (recipeId: string) => void;
  onAdvanceRegular: () => void;
  onClaimTipJar: () => void;
};

export function CafeBarStage({
  cats,
  studyCatCount,
  cafeState,
  nowMs,
  isDark,
  busy,
  toast,
  onSwitchScene,
  onAssignBarSlot,
  onServeRecipe,
  onAdvanceRegular,
  onClaimTipJar,
}: CafeBarStageProps) {
  const [pickerSlot, setPickerSlot] = useState<0 | 1 | null>(null);

  const catsById = useMemo(() => new Map(cats.map((c) => [c.id, c])), [cats]);
  const jar = useMemo(() => computeCafeTipJar(cafeState, cats, nowMs), [cafeState, cats, nowMs]);
  const unlockedRecipes = useMemo(
    () => getUnlockedCafeRecipes(cafeState.barSlots, cats),
    [cafeState.barSlots, cats],
  );

  const regular = CAFE_REGULARS[cafeState.customerIdx % CAFE_REGULARS.length];
  const dailyDone = cafeState.orderCount >= CAFE_DAILY_ORDER_LIMIT;
  const eLv = cafeState.equipLevels.espresso;
  const dLv = cafeState.equipLevels.dome;
  const vLv = cafeState.equipLevels.vinyl;

  const slotCoords: ReadonlyArray<{ idx: 0 | 1; x: number; y: number; dir: 1 | -1 }> = [
    { idx: 0, x: 162, y: 248, dir: 1 },
    { idx: 1, x: 298, y: 248, dir: -1 },
  ];

  return (
    <section className={styles.stageCol} aria-label="街角猫咖第一人称吧台区">
      <figure className={styles.paperPlate}>
        <div className={cafeStyles.cafeStage}>
          {/* Top Stage Controls: Scene Switcher + Counter Bell */}
          <div className={styles.stageCorners}>
            <div className={styles.sceneSwitch} role="tablist" aria-label="书房与街角猫咖切换">
              <button
                type="button"
                className={styles.sceneOpt}
                data-active="false"
                onClick={() => onSwitchScene("study")}
              >
                <span>
                  🏡 <span className={cafeStyles.hideSm}>伴读</span>书房 ({studyCatCount}/{MAX_STUDY_CATS})
                </span>
              </button>
              <button type="button" className={styles.sceneOpt} data-active="true">
                <span>
                  ☕ <span className={cafeStyles.hideSm}>街角</span>猫咖
                </span>
                <span className={styles.jarDot}>
                  {jar.totalFish > 0 ? `+${jar.totalFish}🐟` : "营业中"}
                </span>
              </button>
            </div>

            <button
              type="button"
              className={cafeStyles.bellBtn}
              disabled={busy || dailyDone}
              onClick={onAdvanceRegular}
              title={dailyDone ? "今日 3 位熟客已招待完" : "摇铃迎下一位街角熟客"}
            >
              🛎️ 迎<span className={cafeStyles.hideSm}>下一位</span>熟客 ({cafeState.orderCount}/
              {CAFE_DAILY_ORDER_LIMIT})
            </button>
          </div>

          {/* First-Person Close-Up Barista Counter SVG */}
          <svg
            className={cafeStyles.cafeSvg}
            viewBox="0 0 560 390"
            preserveAspectRatio="xMidYMid slice"
            role="img"
            aria-label="第一人称街角猫咖吧台近景"
          >
            <defs>
              <linearGradient id="cb-wall-day" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f2e7d3" />
                <stop offset="100%" stopColor="#e3d3b8" />
              </linearGradient>
              <linearGradient id="cb-wall-night" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2a221d" />
                <stop offset="100%" stopColor="#1c1613" />
              </linearGradient>
              <linearGradient id="cb-sky-day" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#cbe4e0" />
                <stop offset="65%" stopColor="#f7ebd2" />
                <stop offset="100%" stopColor="#eedbb8" />
              </linearGradient>
              <linearGradient id="cb-sky-night" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#111a2e" />
                <stop offset="60%" stopColor="#1d2842" />
                <stop offset="100%" stopColor="#2f2934" />
              </linearGradient>
              <linearGradient id="cb-wood-top" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#a87648" />
                <stop offset="100%" stopColor="#875a33" />
              </linearGradient>
              <linearGradient id="cb-wood-front" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#5e3d24" />
                <stop offset="100%" stopColor="#3f2817" />
              </linearGradient>
              <radialGradient id="cb-lamp-halo" cx="50%" cy="30%" r="60%">
                <stop offset="0%" stopColor="#ffe28a" stopOpacity="0.58" />
                <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Interior Wall & Timber Beam */}
            <rect
              x="0"
              y="0"
              width="560"
              height="252"
              fill={isDark ? "url(#cb-wall-night)" : "url(#cb-wall-day)"}
            />
            <rect x="0" y="0" width="560" height="16" fill="#5c3f28" />
            <line x1="0" y1="16" x2="560" y2="16" stroke="#3c2818" strokeWidth="2" />

            {/* Panoramic Street-Corner Cafe Window */}
            <g stroke="#46392e" strokeWidth="1.4" strokeLinejoin="round">
              <rect
                x="22"
                y="28"
                width="322"
                height="178"
                rx="10"
                fill={isDark ? "url(#cb-sky-night)" : "url(#cb-sky-day)"}
              />
              <path
                d="M24 176 V126 l32-18 32 18 v50 M120 176 V118 h48 v58 M224 176 V132 l26-14 26 14 v44"
                fill={isDark ? "#23293a" : "#d9c6a8"}
                stroke="none"
                opacity="0.82"
              />
              <g className={cafeStyles.animFoliage}>
                <circle cx="88" cy="148" r="28" fill={isDark ? "#466353" : "#88a885"} stroke="none" opacity="0.86" />
                <circle cx="118" cy="158" r="22" fill={isDark ? "#4f6f5c" : "#99b694"} stroke="none" opacity="0.86" />
                <circle cx="294" cy="142" r="30" fill={isDark ? "#436051" : "#83a481"} stroke="none" opacity="0.85" />
              </g>

              {isDark ? (
                <g stroke="none">
                  <circle cx="196" cy="116" r="24" fill="url(#cb-lamp-halo)" />
                  <circle cx="196" cy="114" r="5" fill="#fef08a" />
                  <rect x="194" y="119" width="4" height="62" fill="#2d3242" />
                  <rect x="44" y="140" width="10" height="14" rx="1.5" fill="#fde68a" opacity="0.8" />
                  <rect x="136" y="132" width="12" height="14" rx="1.5" fill="#fde68a" opacity="0.72" />
                  <rect x="242" y="146" width="10" height="12" rx="1.5" fill="#fed7aa" opacity="0.75" />
                  <g stroke="#bfdbfe" strokeWidth="1.2" opacity="0.48" className={cafeStyles.animRain}>
                    <line x1="60" y1="64" x2="54" y2="82" />
                    <line x1="120" y1="74" x2="114" y2="92" />
                    <line x1="210" y1="60" x2="204" y2="78" />
                    <line x1="286" y1="72" x2="280" y2="90" />
                    <line x1="168" y1="112" x2="162" y2="130" />
                    <line x1="316" y1="108" x2="310" y2="126" />
                  </g>
                </g>
              ) : null}

              <path
                d="M22 28 h322 v22 q-16 9-32 0 q-16 9-32 0 q-16 9-32 0 q-16 9-32 0 q-16 9-32 0 q-16 9-32 0 q-16 9-32 0 q-16 9-32 0 q-16 9-32 0 q-17 9-34 0 Z"
                fill="#c85742"
              />
              <path
                d="M54 28 h32 v22 q-16 8-32 0 Z M118 28 h32 v22 q-16 8-32 0 Z M182 28 h32 v22 q-16 8-32 0 Z M246 28 h32 v22 q-16 8-32 0 Z M310 28 h34 v22 q-17 8-34 0 Z"
                fill="#fbf4e2"
                stroke="none"
              />
              <rect x="22" y="28" width="322" height="178" rx="10" fill="none" stroke="#684a31" strokeWidth="5" />
              <line x1="130" y1="50" x2="130" y2="206" stroke="#684a31" strokeWidth="3" />
              <line x1="238" y1="50" x2="238" y2="206" stroke="#684a31" strokeWidth="3" />
              <rect x="16" y="202" width="334" height="9" rx="3" fill="#c7a57b" />
            </g>

            {/* Back-Bar Oak Shelves */}
            <g stroke="#46392e" strokeWidth="1.3" strokeLinejoin="round">
              <rect x="364" y="96" width="176" height="9" rx="3" fill="#9c6e44" />
              <rect x="364" y="168" width="176" height="9" rx="3" fill="#9c6e44" />
              <rect x="374" y="64" width="22" height="32" rx="5" fill="#f5efe1" />
              <rect x="376" y="76" width="18" height="18" rx="2" fill="#6b4423" stroke="none" />
              <rect x="377" y="59" width="16" height="6" rx="2" fill="#b48150" />
              <rect x="404" y="70" width="20" height="26" rx="5" fill="#f5efe1" />
              <rect x="406" y="80" width="16" height="14" rx="2" fill="#8b5a2b" stroke="none" />
              <rect x="406" y="65" width="16" height="5" rx="2" fill="#b48150" />
              <rect x="374" y="146" width="16" height="22" rx="3" fill="#fffaf0" />
              <rect x="396" y="148" width="16" height="20" rx="3" fill="#d9e7df" />
              <rect x="422" y="114" width="108" height="48" rx="6" fill="#292e2b" stroke="#c7a57b" strokeWidth="2" />
              <text x="476" y="133" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fef08a" stroke="none">
                今日猫咖特调
              </text>
              <text x="476" y="149" textAnchor="middle" fontSize="8" fill="#e2e8f0" stroke="none">
                暖手冲 · 鱼饼泡芙
              </text>
            </g>

            {/* Upgradeable Vinyl Phonograph / Neon Sign */}
            <g stroke="#46392e" strokeWidth="1.3" strokeLinejoin="round">
              {vLv === 1 ? (
                <g transform="translate(476 96)">
                  <path d="M-12 0 a12 10 0 0 1 24 0 Z" fill="#d9a441" />
                  <rect x="-14" y="0" width="28" height="3" rx="1" fill="#5c3f28" />
                  <circle cx="0" cy="-11" r="2.2" fill="#fef08a" />
                </g>
              ) : (
                <g transform="translate(474 96)">
                  <rect x="-24" y="-14" width="48" height="14" rx="3" fill="#6b4423" />
                  <ellipse cx="-6" cy="-15" rx="14" ry="3.5" fill="#1c1917" />
                  <path d="M10 -14 q8-22 20-26 q6 10 -4 20 q-8 4-16 6 Z" fill="#eab308" />
                  <text x="16" y="-44" fontSize="13" fill="#fef08a" stroke="none" className={cafeStyles.animNote}>
                    ♪
                  </text>
                  {vLv >= 3 ? (
                    <>
                      <rect x="-34" y="-56" width="68" height="18" rx="9" fill="#231b15" stroke="#facc15" strokeWidth="1.8" />
                      <text x="0" y="-44" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#fef08a" stroke="none">
                        ★ CAFE ★
                      </text>
                    </>
                  ) : null}
                </g>
              )}
            </g>

            {/* Brass Pendant Lamps */}
            <g stroke="#46392e" strokeWidth="1.3">
              <line x1="158" y1="16" x2="158" y2="56" stroke="#4f3825" strokeWidth="2" />
              <path d="M138 68 q20-18 40 0 Z" fill="#d9a441" />
              <ellipse cx="158" cy="69" rx="8" ry="3.5" fill="#fff7d6" stroke="none" />
              <line x1="444" y1="16" x2="444" y2="48" stroke="#4f3825" strokeWidth="2" />
              <path d="M424 60 q20-18 40 0 Z" fill="#d9a441" />
              <ellipse cx="444" cy="61" rx="8" ry="3.5" fill="#fff7d6" stroke="none" />
            </g>

            {/* Midground: 2 Large Barista Cats Behind Counter */}
            <g stroke="#46392e" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round">
              {slotCoords.map((slot) => {
                const catId = cafeState.barSlots[slot.idx];
                const cat = catId ? catsById.get(catId) ?? null : null;
                if (!cat) {
                  return (
                    <g
                      key={slot.idx}
                      transform={`translate(${slot.x} ${slot.y - 38})`}
                      style={{ cursor: "pointer" }}
                      onClick={() => setPickerSlot(slot.idx)}
                    >
                      <rect
                        x="-46"
                        y="-18"
                        width="92"
                        height="30"
                        rx="15"
                        fill="rgba(255,250,240,0.88)"
                        stroke="#c78b36"
                        strokeWidth="1.6"
                        strokeDasharray="4 3"
                      />
                      <text x="0" y="1" textAnchor="middle" fontSize="11" fontWeight="700" fill="#8b5a2b" stroke="none">
                        + 选猫上吧台
                      </text>
                    </g>
                  );
                }

                const tpl = getCatTemplate(cat.templateCode);
                return (
                  <g
                    key={slot.idx}
                    transform={`translate(${slot.x} ${slot.y}) scale(1.62)`}
                    style={{ cursor: "pointer" }}
                    onClick={() => setPickerSlot(slot.idx)}
                  >
                    <NookCatGraphic
                      pose="sit"
                      eyeState={cafeState.customerServed ? "happy" : "open"}
                      dir={slot.dir}
                      artStyle={cat.artStyle}
                      coat={tpl.coat}
                      craft={cat.craft}
                    />
                    {slot.idx === 0 ? (
                      <g transform="translate(0 -15)">
                        <path d="M-10 0 h20 l-2 13 h-16 Z" fill="#6b472b" stroke="#3b2616" strokeWidth="1.1" />
                        <path d="M-6 4 h12" stroke="#f5e6cc" strokeWidth="1.3" />
                      </g>
                    ) : (
                      <g transform="translate(0 -47)">
                        <path d="M-9 0 q-3-10 5-10 q4-6 8 0 q8 0 5 10 Z" fill="#ffffff" stroke="#8a7a68" strokeWidth="1.2" />
                        <rect x="-8" y="-1" width="16" height="3" rx="1" fill="#f3ead8" stroke="#8a7a68" strokeWidth="0.9" />
                      </g>
                    )}
                  </g>
                );
              })}
            </g>

            {/* Foreground Walnut Counter */}
            <g stroke="#3c2616" strokeWidth="1.5" strokeLinejoin="round">
              <rect x="0" y="242" width="560" height="44" fill="url(#cb-wood-top)" />
              <line x1="0" y1="242" x2="560" y2="242" stroke="#d8ae7e" strokeWidth="2.5" />
              <rect x="0" y="286" width="560" height="104" fill="url(#cb-wood-front)" />
              <line x1="0" y1="294" x2="560" y2="294" stroke="#855a36" strokeWidth="1.5" />
            </g>

            {/* Counter Props: Left Tip Jar + Right Espresso Machine & Pastry Dome */}
            <g stroke="#46392e" strokeWidth="1.3" strokeLinejoin="round">
              <g
                transform="translate(56 266)"
                style={{ cursor: jar.totalFish > 0 ? "pointer" : "default" }}
                onClick={() => {
                  if (jar.totalFish > 0 && !busy) onClaimTipJar();
                }}
              >
                <ellipse cx="0" cy="4" rx="22" ry="6" fill="#2c1b0e" opacity=".32" stroke="none" />
                <rect x="-18" y="-36" width="36" height="38" rx="9" fill="rgba(255,252,242,0.58)" stroke="#e5d5b7" strokeWidth="1.8" />
                {jar.totalFish > 0 ? (
                  <rect
                    x="-14"
                    y={Math.max(-30, -8 - Math.min(22, jar.totalFish / 6))}
                    width="28"
                    height={Math.min(28, 6 + jar.totalFish / 6)}
                    rx="4"
                    fill="#f59e0b"
                    opacity="0.82"
                    stroke="none"
                  />
                ) : null}
                <rect x="-14" y="-42" width="28" height="7" rx="3" fill="#b48150" />
                <text x="0" y="-12" textAnchor="middle" fontSize="11" fontWeight="800" fill="#451a03" stroke="none">
                  {jar.totalFish > 0 ? `+${jar.totalFish}` : "🐟"}
                </text>
              </g>

              <g transform="translate(382 248)">
                {eLv === 1 ? (
                  <>
                    <path d="M-12 0 h22 l-3 -22 h-16 Z" fill="#b97848" />
                    <path d="M10 -16 q10-2 10 6" fill="none" stroke="#855532" strokeWidth="2" />
                  </>
                ) : (
                  <>
                    <rect x="-26" y="-42" width="52" height="42" rx="6" fill={eLv >= 3 ? "#d9981e" : "#c69254"} />
                    <rect x="-20" y="-35" width="40" height="14" rx="3" fill="#2c241d" />
                    <circle cx="-8" cy="-28" r="3.5" fill="#fef08a" stroke="none" />
                    <circle cx="8" cy="-28" r="3.5" fill="#e2e8f0" stroke="none" />
                    <rect x="-12" y="-12" width="14" height="10" rx="2" fill="#fffaf0" />
                    <path d="M-8 -44 q-4-8 3-14" fill="none" stroke="#ffffff" strokeWidth="2" className={cafeStyles.animSteam} />
                    <path d="M8 -44 q4-8 -3-14" fill="none" stroke="#ffffff" strokeWidth="2" className={cafeStyles.animSteamDelay} />
                  </>
                )}
              </g>

              <g transform="translate(496 248)">
                <ellipse cx="0" cy="2" rx="32" ry="7.5" fill="#dfc198" />
                <ellipse cx="-9" cy="-3" rx="8.5" ry="4" fill="#d99444" />
                <ellipse cx="9" cy="-3" rx="8.5" ry="4" fill="#fff5e4" />
                {dLv >= 2 ? (
                  <>
                    <path
                      d="M-28 0 a28 26 0 0 1 56 0 Z"
                      fill="rgba(255,252,235,0.42)"
                      stroke={dLv >= 3 ? "#fde047" : "#f5efe1"}
                      strokeWidth="1.8"
                    />
                    <circle cx="0" cy="-28" r="3.2" fill="#fde047" />
                  </>
                ) : null}
                {dLv >= 3 ? (
                  <>
                    <ellipse cx="0" cy="-13" rx="13" ry="3.8" fill="#f9a8d4" stroke="none" />
                    <circle cx="0" cy="-18" r="2.8" fill="#c84b38" stroke="none" />
                  </>
                ) : null}
              </g>
            </g>

            {/* Seated Street-Corner Regular Customer Bust (Generous 38px gap below dome) */}
            <g transform="translate(436 346)" stroke="#2c2119" strokeWidth="1.6" strokeLinejoin="round">
              <path d="M-46 56 c2-34 18-48 46-48 s44 14 46 48 Z" fill={regular.coatColor} />
              <path d="M-12 10 l12 16 12-16" fill="none" stroke="#f5efe1" strokeWidth="2.2" />
              <circle cx="0" cy="-18" r="24" fill="#fbe7d2" />
              <path
                d="M-25 -20 c0-22 14-30 25-30 s25 8 25 30 c-6-10-16-14-25-14 s-19 4-25 14 Z"
                fill={regular.hairColor}
              />
              {cafeState.customerServed ? (
                <path d="M-11 -18 q4-4 8 0 M3 -18 q4-4 8 0" fill="none" stroke="#2c2119" strokeWidth="2" />
              ) : (
                <>
                  <circle cx="-8" cy="-18" r="2.2" fill="#2c2119" stroke="none" />
                  <circle cx="8" cy="-18" r="2.2" fill="#2c2119" stroke="none" />
                </>
              )}
              {regular.glasses ? (
                <>
                  <circle cx="-8" cy="-18" r="6" fill="none" stroke="#46392e" strokeWidth="1.3" />
                  <circle cx="8" cy="-18" r="6" fill="none" stroke="#46392e" strokeWidth="1.3" />
                  <line x1="-2" y1="-18" x2="2" y2="-18" stroke="#46392e" strokeWidth="1.3" />
                </>
              ) : null}
              <path d="M-4 -8 q4 4 8 0" fill="none" stroke="#8a5a44" strokeWidth="1.6" />
            </g>

            {/* Night Warm Lamp Halos */}
            {isDark ? (
              <g pointerEvents="none">
                <circle cx="158" cy="118" r="112" fill="url(#cb-lamp-halo)" className={cafeStyles.animLamp} />
                <circle cx="444" cy="108" r="118" fill="url(#cb-lamp-halo)" className={cafeStyles.animLamp} />
              </g>
            ) : null}
          </svg>

          {/* Visual Barista Quick-Picker Popover (Zero <select>!) */}
          {pickerSlot !== null ? (
            <div className={cafeStyles.baristaPicker} role="dialog" aria-label="选择上吧台主理猫">
              <div className={cafeStyles.pickerHead}>
                <span>☕ 选择「{pickerSlot === 0 ? "主理猫位 1" : "搭档猫位 2"}」</span>
                <button
                  type="button"
                  className={cafeStyles.pickerCloseBtn}
                  onClick={() => setPickerSlot(null)}
                >
                  ✕
                </button>
              </div>
              <div className={cafeStyles.pickerGrid}>
                {cats.map((cat) => {
                  const tier = getCatTierMeta(cat);
                  const sig = getSignatureRecipeForTemplate(cat.templateCode);
                  const tpl = getCatTemplate(cat.templateCode);
                  const inThis = cafeState.barSlots[pickerSlot] === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      className={cafeStyles.pickerCatBtn}
                      disabled={busy}
                      onClick={() => {
                        onAssignBarSlot(pickerSlot, cat.id);
                        setPickerSlot(null);
                      }}
                    >
                      <svg width="32" height="32" viewBox="-26 -54 52 58" aria-hidden="true">
                        <NookCatGraphic
                          pose="sit"
                          eyeState="open"
                          dir={1}
                          artStyle={cat.artStyle}
                          coat={tpl.coat}
                          craft={cat.craft}
                        />
                      </svg>
                      <div className={cafeStyles.pickerCatMeta}>
                        <div className={cafeStyles.pickerCatNameRow}>
                          <span>
                            {cat.name}
                            {inThis ? " ✓" : ""}
                          </span>
                          <span className={cafeStyles.pickerTierTag}>{tier.shortLabel}</span>
                        </div>
                        <div className={cafeStyles.pickerSig}>
                          {sig.icon} {sig.name}
                        </div>
                      </div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  className={cafeStyles.pickerCatBtn}
                  disabled={busy}
                  onClick={() => {
                    onAssignBarSlot(pickerSlot, null);
                    setPickerSlot(null);
                  }}
                >
                  <span style={{ fontSize: 18 }}>🛋️</span>
                  <span style={{ fontSize: 11.5, fontWeight: 600 }}>先让此位休息</span>
                </button>
              </div>
            </div>
          ) : null}

          {toast ? (
            <div className={styles.stageToast} data-tone={toast.tone}>
              {toast.msg}
            </div>
          ) : null}
        </div>

        {/* Customer Wish Bubble (Floating over sky on Desktop; clean strip below bar on < 520px mobile) */}
        <div className={cafeStyles.customerBubble}>
          <div className={cafeStyles.custHead}>
            <span className={cafeStyles.custName}>{regular.name}</span>
            <span className={cafeStyles.custTags}>
              {dailyDone ? (
                <span className={cafeStyles.flavorTag}>✓ 今日熟客已满 ({CAFE_DAILY_ORDER_LIMIT}/{CAFE_DAILY_ORDER_LIMIT})</span>
              ) : cafeState.customerServed ? (
                <span className={cafeStyles.flavorTag}>★ 已招待</span>
              ) : (
                <span className={cafeStyles.flavorTag}>想喝：{regular.wantTag}</span>
              )}
            </span>
          </div>
          <div className={cafeStyles.custLine}>
            {cafeState.customerServed && cafeState.customerReply
              ? cafeState.customerReply
              : dailyDone
                ? "“今天 3 位街角熟客都喝得很满足，明天再来光顾小猫们的吧台哦~（小费罐仍在持续攒鱼干）”"
                : regular.wish}
          </div>
        </div>

        {/* Seamless Foreground Walnut Bar Coaster Rail */}
        <div className={cafeStyles.counterTray} aria-label="点击特调递给熟客">
          {unlockedRecipes.length === 0 ? (
            <div className={cafeStyles.emptyTrayNote}>
              {cats.length === 0
                ? "先在右侧「🃏 猫包与猫册」拆开免费猫包结缘小猫，再请它上吧台营业 ☕"
                : "点上方吧台空位请一只小猫上岗，即可端出招牌特调赚取小鱼干 ☕"}
            </div>
          ) : (
            unlockedRecipes.map((rec) => {
              const isMatch = !dailyDone && !cafeState.customerServed && rec.tags.includes(regular.wantTag);
              return (
                <button
                  key={rec.id}
                  type="button"
                  className={cafeStyles.drinkCoaster}
                  data-combo={rec.combo ? "true" : "false"}
                  data-match={isMatch ? "true" : "false"}
                  disabled={busy || dailyDone || cafeState.customerServed}
                  onClick={() => onServeRecipe(rec.id)}
                >
                  <span className={cafeStyles.drinkIcon}>{rec.icon}</span>
                  <span className={cafeStyles.drinkName}>{rec.name}</span>
                  <span className={cafeStyles.drinkFlavor}>
                    {rec.combo ? "★联名·" : ""}
                    {rec.tags.join("·")}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Bottom Tip Jar Dock */}
        <figcaption className={styles.playDock}>
          <div className={cafeStyles.jarBar}>
            <div className={cafeStyles.jarMeta}>
              <span>☕ 小费 +{jar.hourlyRate} 🐟/h（只产鱼干）</span>
              <span>
                🍯 {jar.totalFish}/{jar.maxJarFish} 🐟 ({jar.capHours}h)
              </span>
            </div>
            <div className={cafeStyles.jarTrack}>
              <div className={cafeStyles.jarFill} style={{ width: `${jar.fillPct}%` }} />
            </div>
          </div>
          <div className={styles.dockBtns}>
            <button
              type="button"
              className={cafeStyles.claimJarBtn}
              disabled={busy || jar.totalFish <= 0}
              onClick={onClaimTipJar}
            >
              {jar.totalFish > 0 ? `🍯 收小费罐 (+${jar.totalFish})` : "🍯 正在攒小费…"}
            </button>
          </div>
        </figcaption>
      </figure>
    </section>
  );
}
