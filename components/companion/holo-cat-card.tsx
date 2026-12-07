"use client";

import React, { useEffect, useRef, useState } from "react";

import { createSpring, isMotionEnabled, type SpringController } from "@/components/moments/spring";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_PROMOTION_TIERS,
  CAT_STYLE_META,
  type CatCraft,
  type OwnedCompanionCat,
  canPromoteCat,
  canRenameCat,
  getCatCraftDisplayLabel,
  getCatTemplate,
  getCatTierIndex,
  getCatTierMeta,
  getNextPromotionSpec,
} from "@/lib/nook-catalog";
import { GachaCardArtPlanes } from "./gacha-card-art";
import {
  playCardFlipChime,
  readGachaMuted,
  unlockGachaAudio,
  writeGachaMuted,
} from "./gacha-sound";
import styles from "./gacha-stage.module.css";
import { PackTearCanvas } from "./pack-tear-canvas";

const FRONT_CRAFT_HINTS: Record<CatCraft, string> = {
  linen: "日常伴读款 · 素笺原纸（拖动卡面可轻转视角）",
  paper: "稀有伴读款 · 棉纸压纹（拖动卡面可细看纸肌）",
  silver: "珍藏伴读款 · 星芒烫银（倾斜卡面可映出冰晶银光）",
  holo: "传世伴读款 · 全息镭射（倾斜卡面可折射七彩霓光）",
  gold: "典藏伴读款 · 浮雕鎏金（倾斜卡面可流转碎金星芒）",
};

export type PromoCeremonyKind = "none" | "tier-up" | "wax-seal";

const CEREMONY_GOLD_FLECKS = [
  { dx: -78, dy: -66, scale: 1.1, delay: 40, rot: -28 },
  { dx: -44, dy: -94, scale: 0.85, delay: 90, rot: 18 },
  { dx: 12, dy: -102, scale: 1.15, delay: 20, rot: -12 },
  { dx: 64, dy: -78, scale: 0.9, delay: 75, rot: 36 },
  { dx: 92, dy: -28, scale: 1.05, delay: 55, rot: -42 },
  { dx: 84, dy: 34, scale: 0.85, delay: 110, rot: 22 },
  { dx: 48, dy: 76, scale: 1.0, delay: 30, rot: -18 },
  { dx: -16, dy: 88, scale: 0.9, delay: 85, rot: 30 },
  { dx: -68, dy: 64, scale: 1.1, delay: 50, rot: -34 },
  { dx: -94, dy: 14, scale: 0.8, delay: 120, rot: 16 },
  { dx: -52, dy: -26, scale: 0.75, delay: 65, rot: 45 },
  { dx: 44, dy: -24, scale: 0.85, delay: 95, rot: -26 },
] as const;

export type HoloCatCardViewProps = {
  cat: OwnedCompanionCat;
  cardFace?: "back" | "front";
  flipFlash?: boolean;
  flippingPromo?: boolean;
  promoCeremony?: PromoCeremonyKind;
  size?: "default" | "book";
  animateRise?: boolean;
  onFlipToFront?: () => void;
};

export function HoloCatCardView({
  cat,
  cardFace = "front",
  flipFlash = false,
  flippingPromo = false,
  promoCeremony = "none",
  size = "default",
  animateRise = true,
  onFlipToFront,
}: HoloCatCardViewProps) {
  const template = getCatTemplate(cat.templateCode);
  const styleMeta = CAT_STYLE_META[cat.artStyle] ?? CAT_STYLE_META.journal;
  const craftLabel = getCatCraftDisplayLabel(cat.rarity, cat.craft, cat.hasWaxSeal);
  const cardWrapRef = useRef<HTMLDivElement | null>(null);
  const springRef = useRef<SpringController | null>(null);
  const rafRef = useRef(0);
  const pendingPointerRef = useRef<{ x: number; y: number } | null>(null);

  function paintTiltVars(nx: number, ny: number, active: number) {
    const wrap = cardWrapRef.current;
    if (!wrap) return;
    const px = nx * 0.5 + 0.5;
    const py = ny * 0.5 + 0.5;
    wrap.style.setProperty("--rx", `${(-ny * 13).toFixed(2)}deg`);
    wrap.style.setProperty("--ry", `${(nx * 15).toFixed(2)}deg`);
    wrap.style.setProperty("--nx", nx.toFixed(3));
    wrap.style.setProperty("--ny", ny.toFixed(3));
    wrap.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
    wrap.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
    wrap.style.setProperty("--bx", `${(10 + px * 80).toFixed(1)}%`);
    wrap.style.setProperty("--by", `${(10 + py * 80).toFixed(1)}%`);
    wrap.style.setProperty("--active", active.toFixed(2));
  }

  useEffect(() => {
    const spring = createSpring([0, 0, 0.38], ([nx, ny, active]) => {
      paintTiltVars(nx, ny, active);
    });
    springRef.current = spring;
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      spring.stop();
    };
  }, []);

  function queueCardTilt(clientX: number, clientY: number) {
    if (!isMotionEnabled()) return;
    pendingPointerRef.current = { x: clientX, y: clientY };
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const wrap = cardWrapRef.current;
      const pt = pendingPointerRef.current;
      if (!wrap || !pt) return;
      const rect = wrap.getBoundingClientRect();
      const px = Math.max(0, Math.min(1, (pt.x - rect.left) / Math.max(1, rect.width)));
      const py = Math.max(0, Math.min(1, (pt.y - rect.top) / Math.max(1, rect.height)));
      const nx = (px - 0.5) * 2;
      const ny = (py - 0.5) * 2;
      springRef.current?.set([nx, ny, 1]);
    });
  }

  function resetCardTilt() {
    pendingPointerRef.current = null;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    springRef.current?.to([0, 0, 0.38]);
  }

  const dustCount = promoCeremony === "wax-seal" ? 12 : promoCeremony === "tier-up" ? 8 : 0;

  return (
    <div
      ref={cardWrapRef}
      className={`${styles.cardStageWrap} ${size === "book" ? styles.cardStageBook : ""} ${
        animateRise ? styles.riseIn : ""
      }`}
      data-ceremony={promoCeremony !== "none" ? promoCeremony : undefined}
      onPointerMove={(e) => {
        if (e.pointerType === "touch") return;
        queueCardTilt(e.clientX, e.clientY);
      }}
      onPointerLeave={resetCardTilt}
      onPointerCancel={resetCardTilt}
      onClick={() => {
        if (cardFace === "back" && onFlipToFront) onFlipToFront();
      }}
    >
      <div className={styles.cardPaperShadow} aria-hidden="true" />
      <div className={styles.cardEdgeAura} data-craft={cat.craft} />
      <div className={styles.cardTiltRig}>
        <div className={styles.cardFlipper} data-face={cardFace}>
          <div className={styles.cardThickness} />

          {/* Card Back (Suspense / Promotion Flip Face) */}
          <div className={`${styles.cardFace} ${styles.cardFaceBack}`}>
            <div className={styles.backFiligree} />
            <div className={styles.backCrest}>
              <svg viewBox="-40 -68 80 72" width="76" height="68" aria-hidden="true">
                <g
                  stroke="#fde047"
                  strokeWidth={1.6}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  fill="none"
                >
                  <path
                    d="M-14-22c-4 12 0 22 5 23h18c5-1 8-11 4-23Z"
                    fill="rgba(217,119,6,0.22)"
                  />
                  <ellipse cx="0" cy="-34" rx="16" ry="13" fill="rgba(28,22,18,0.8)" />
                  <path
                    d="M-13-42l-4-12 10 5Z M13-42l4-12-10 5Z"
                    fill="rgba(234,179,8,0.38)"
                  />
                  <circle cx="-5.5" cy="-35" r="2" fill="#fef08a" stroke="none" />
                  <circle cx="5.5" cy="-35" r="2" fill="#fef08a" stroke="none" />
                  <path d="M-1.5-31l1.5 1.4 1.5-1.4" />
                </g>
              </svg>
            </div>
            <div className={styles.backTitle}>今日哈基米</div>
            <div className={styles.backTapCue}>
              {flippingPromo ? "匠人装裱升阶中…" : "轻点翻开猫卡"}
            </div>
          </div>

          {/* Unified Stage 2 Card Front */}
          <div
            className={`${styles.cardFace} ${styles.cardFaceFront} ${styles.holoCard}`}
            data-craft={cat.craft}
          >
            <div className={styles.cardMask}>
              <div className={styles.artWindow}>
                <GachaCardArtPlanes
                  template={template}
                  craftOverride={cat.craft}
                  planeBgClass={`${styles.parallaxPlane} ${styles.planeBg}`}
                  planeMidClass={`${styles.parallaxPlane} ${styles.planeMid}`}
                  planeEtchClass={`${styles.parallaxPlane} ${styles.planeEtch}`}
                  planeFgClass={`${styles.parallaxPlane} ${styles.planeFg}`}
                  filigreeClass={styles.cornerFiligree}
                />
              </div>
              <div className={styles.cardPlaque}>
                <div className={styles.plaqueTop}>
                  <span className={styles.plaqueName}>{cat.name}</span>
                  <div className={styles.plaqueBadges}>
                    <span className={styles.rarityPill} data-rarity={cat.rarity}>
                      {craftLabel}
                    </span>
                    <span className={styles.styleChip}>{styleMeta.label}</span>
                  </div>
                </div>
                <div className={styles.plaqueTraits}>
                  <span>性格：{cat.natureLabel}</span>
                  <span>偏爱：{cat.favoriteFood}</span>
                  <span>节气：{cat.solarTerm}</span>
                </div>
                <div className={styles.plaqueQuote}>{template.quote}</div>
              </div>
            </div>
            {cat.hasWaxSeal ? (
              <div
                className={styles.urWaxSeal}
                data-impact={promoCeremony === "wax-seal" ? "true" : undefined}
                aria-label="传世知己火漆章"
              >
                <span>知己</span>
                <span>火漆</span>
              </div>
            ) : null}
            <div className={styles.shaderFoil} />
            <div className={styles.shaderGlitterA} />
            <div className={styles.shaderGlitterB} />
            <div className={styles.shaderGlare} />
            <div
              className={`${styles.flipFlashBeam} ${flipFlash ? styles.flipFlashFire : ""}`}
            />
          </div>
        </div>
      </div>
      {dustCount > 0 ? (
        <div
          className={styles.promoDustLayer}
          data-ceremony={promoCeremony}
          aria-hidden="true"
        >
          {CEREMONY_GOLD_FLECKS.slice(0, dustCount).map((f, idx) => (
            <span
              key={idx}
              className={styles.promoDustFleck}
              style={
                {
                  "--dx": `${f.dx}px`,
                  "--dy": `${f.dy}px`,
                  "--dscale": f.scale,
                  "--ddelay": `${f.delay}ms`,
                  "--drot": `${f.rot}deg`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export type GachaRevealModalProps = {
  mode: "tear" | "inspect";
  cat: OwnedCompanionCat;
  isDuplicate: boolean;
  fishBonus: number;
  isEquipped: boolean;
  canPullAnother: boolean;
  nextPullLabel: string;
  pullBusy?: boolean;
  equipBusy?: boolean;
  /** Stage 3 unified inspect + on-demand promotion & rename props */
  initialPromoteOpen?: boolean;
  fish?: number;
  catLocation?: "study" | "cafe" | "rest";
  promoteBusy?: boolean;
  renameBusy?: boolean;
  onPromote?: (catId: string) => Promise<OwnedCompanionCat | null>;
  onRename?: (catId: string, nextName: string) => Promise<boolean>;
  onDispatchCafe?: (catId: string) => void;
  onDispatchLocation?: (catId: string, target: "study" | "cafe_auto" | "rest") => void;
  onClose: () => void;
  onCollectAndClose: () => void;
  onEquip: (catId: string) => void;
  onPullAnother: () => void;
};

export function GachaRevealModal({
  mode,
  cat,
  isDuplicate,
  fishBonus,
  isEquipped,
  canPullAnother,
  nextPullLabel,
  pullBusy = false,
  equipBusy = false,
  initialPromoteOpen = true,
  fish = 0,
  catLocation,
  promoteBusy = false,
  renameBusy = false,
  onPromote,
  onRename,
  onDispatchCafe,
  onDispatchLocation,
  onClose,
  onCollectAndClose,
  onEquip,
  onPullAnother,
}: GachaRevealModalProps) {
  const styleMeta = CAT_STYLE_META[cat.artStyle] ?? CAT_STYLE_META.journal;
  const tierIdx = getCatTierIndex(cat.rarity, cat.hasWaxSeal);
  const tierMeta = getCatTierMeta(cat);
  const nextPromo = getNextPromotionSpec(cat);
  const readyToPromote = canPromoteCat(cat, fish);
  const renameUnlocked = canRenameCat(cat);
  const craftLabel = getCatCraftDisplayLabel(cat.rarity, cat.craft, cat.hasWaxSeal);

  const [muted, setMuted] = useState<boolean>(() => readGachaMuted());
  const [phase, setPhase] = useState<"tear" | "card">(mode === "tear" ? "tear" : "card");
  const [detaching, setDetaching] = useState(false);
  const [cardFace, setCardFace] = useState<"back" | "front">(mode === "tear" ? "back" : "front");
  const [flipFlash, setFlipFlash] = useState(false);
  const [promoCeremony, setPromoCeremony] = useState<PromoCeremonyKind>("none");
  const [promoteOpen, setPromoteOpen] = useState(mode === "inspect" && initialPromoteOpen);
  const [flippingPromo, setFlippingPromo] = useState(false);
  const [renameDraft, setRenameDraft] = useState<string | null>(null);
  const effectiveRenameDraft = renameDraft ?? cat.name;
  const flashTimerRef = useRef<number | null>(null);
  const ceremonyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (ceremonyTimerRef.current) window.clearTimeout(ceremonyTimerRef.current);
    };
  }, [onClose]);

  function toggleMuted() {
    setMuted((prev) => {
      const next = !prev;
      writeGachaMuted(next);
      return next;
    });
  }

  function handleFlipToFront() {
    if (cardFace === "front" || flippingPromo) return;
    unlockGachaAudio(muted);
    setCardFace("front");
    setFlipFlash(true);
    playCardFlipChime(cat.craft, muted);
  }

  async function handleRunPromotion() {
    if (!onPromote || !readyToPromote || promoteBusy || flippingPromo) return;
    unlockGachaAudio(muted);
    const prevWaxSeal = cat.hasWaxSeal;
    setFlippingPromo(true);
    setFlipFlash(false);
    setPromoCeremony("none");
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    if (ceremonyTimerRef.current) window.clearTimeout(ceremonyTimerRef.current);
    setCardFace("back");

    const minDelay = new Promise<void>((resolve) => {
      window.setTimeout(resolve, isMotionEnabled() ? 340 : 0);
    });
    const [updated] = await Promise.all([onPromote(cat.id), minDelay]);

    setCardFace("front");
    if (updated) {
      playCardFlipChime(updated.craft, muted);
      if (isMotionEnabled()) {
        setFlipFlash(true);
        const ceremony: PromoCeremonyKind =
          !prevWaxSeal && updated.hasWaxSeal ? "wax-seal" : "tier-up";
        setPromoCeremony(ceremony);
        flashTimerRef.current = window.setTimeout(() => setFlipFlash(false), 880);
        ceremonyTimerRef.current = window.setTimeout(() => setPromoCeremony("none"), 960);
      }
    }
    setFlippingPromo(false);
  }

  async function handleSaveRename(e: React.FormEvent) {
    e.preventDefault();
    if (!onRename || !renameUnlocked || renameBusy) return;
    const trimmed = effectiveRenameDraft.trim();
    if (!trimmed || trimmed === cat.name) return;
    const ok = await onRename(cat.id, trimmed);
    if (ok) {
      setRenameDraft(null);
    }
  }

  const hintText =
    phase === "tear"
      ? detaching
        ? "封口已拆开，小猫正在探头…"
        : "沿顶部虚线向右划开猫包 · 拖动袋身可翻转查看"
      : flippingPromo
        ? "匠人装裱升阶中，即将揭晓全新卡面 ✨"
        : cardFace === "back"
          ? "轻点猫卡翻面，看看今天结缘了哪只小猫 ✨"
          : cat.hasWaxSeal
            ? "传世满阶 · 24K 鎏金浮雕与朱砂金边知己火漆章"
            : FRONT_CRAFT_HINTS[cat.craft] ?? FRONT_CRAFT_HINTS.paper;

  const bondPct = Math.min(100, Math.round((cat.affection / Math.max(1, tierMeta.nextBond)) * 100));
  const bondReady = nextPromo ? cat.affection >= nextPromo.current.nextBond : false;
  const resolvedLocation: "study" | "cafe" | "rest" =
    catLocation ?? (isEquipped ? "study" : "rest");
  const inStudy = resolvedLocation === "study";
  const inCafe = resolvedLocation === "cafe";
  const inRest = resolvedLocation === "rest";
  const binderCopy = HACHIMI_STUDY_UI_COPY.workbench.binder;

  function handleSelectResidence(target: "study" | "cafe_auto" | "rest") {
    if (equipBusy) return;
    if (onDispatchLocation) {
      onDispatchLocation(cat.id, target);
      return;
    }
    if (target === "study") {
      onEquip(cat.id);
    } else if (target === "cafe_auto" && onDispatchCafe) {
      onDispatchCafe(cat.id);
    }
  }

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label="伴读猫包与猫卡展示"
      onClick={(e) => {
        if (e.target === e.currentTarget && phase === "card") onClose();
      }}
    >
      <div className={styles.topBar}>
        <div className={styles.topBarGroup}>
          <button type="button" className={styles.overlayChip} onClick={toggleMuted}>
            {muted ? "🔇 已静音" : "🔊 音效开"}
          </button>
          {mode === "inspect" && onPromote ? (
            <button
              type="button"
              className={styles.overlayChip}
              onClick={() => setPromoteOpen((prev) => !prev)}
            >
              {promoteOpen ? "🃏 纯粹赏卡" : "📖 展开养成档案"}
            </button>
          ) : null}
        </div>
        <button type="button" className={styles.overlayChip} onClick={onClose}>
          ✕ 返回
        </button>
      </div>

      <div className={styles.gachaHint}>{hintText}</div>

      {phase === "tear" ? (
        <PackTearCanvas
          craft={cat.craft}
          muted={muted}
          onDetachStart={() => setDetaching(true)}
          onTearComplete={() => {
            setPhase("card");
            setCardFace("back");
          }}
        />
      ) : (
        <div className={styles.cardRevealStage}>
          {cardFace === "front" && isDuplicate ? (
            <div className={`${styles.dupBanner} ${flipFlash ? styles.revealActionsDelay : ""}`}>
              重复结缘！已自动转化为 +{fishBonus || 25} 🐟 小鱼干与 +15 💛 好感（★×{cat.copies}）
            </div>
          ) : null}

          <div className={styles.inspectLayout}>
            <HoloCatCardView
              cat={cat}
              cardFace={cardFace}
              flipFlash={flipFlash}
              flippingPromo={flippingPromo}
              promoCeremony={promoCeremony}
              onFlipToFront={handleFlipToFront}
            />

            {/* Unified Companion Dossier Panel (Direct 2-Column in Inspect Mode) */}
            {mode === "inspect" && promoteOpen && onPromote ? (
              <aside className={styles.promoDrawer} aria-label="伴读档案、驻留调度与卡阶装裱">
                <div className={styles.promoHead}>
                  <div className={styles.promoHeadTitle}>
                    <strong className={styles.promoTitle}>{cat.name} · 伴读档案</strong>
                    <span className={styles.promoSubMeta}>
                      {styleMeta.glyph} {styleMeta.label} · {craftLabel}
                    </span>
                  </div>
                  <span className={styles.rarityPill} data-rarity={cat.rarity}>
                    吧台小费 {tierMeta.tipMult.toFixed(2).replace(/\.00$/, ".0")}×
                  </span>
                </div>

                {/* 3-Way Live Residence Switch (Study / Cafe / Rest) */}
                <div className={styles.residenceSection}>
                  <div className={styles.residenceHeader}>
                    <span className={styles.residenceLabel}>当前驻留安排</span>
                    <span className={styles.residenceHint}>
                      {equipBusy ? "调度中…" : inStudy ? "书房陪伴攒好感" : inCafe ? "猫咖当班攒鱼干" : "休息中 · 不占空位"}
                    </span>
                  </div>
                  <div className={styles.residenceSeg} role="group" aria-label="小猫驻留切换">
                    <button
                      type="button"
                      className={styles.residenceOpt}
                      data-active={inStudy ? "true" : "false"}
                      data-loc="study"
                      disabled={equipBusy || inStudy}
                      onClick={() => handleSelectResidence("study")}
                    >
                      {binderCopy.locStudy}
                    </button>
                    <button
                      type="button"
                      className={styles.residenceOpt}
                      data-active={inCafe ? "true" : "false"}
                      data-loc="cafe"
                      disabled={equipBusy || inCafe}
                      onClick={() => handleSelectResidence("cafe_auto")}
                    >
                      {binderCopy.locCafe}
                    </button>
                    <button
                      type="button"
                      className={styles.residenceOpt}
                      data-active={inRest ? "true" : "false"}
                      data-loc="rest"
                      disabled={equipBusy || inRest}
                      onClick={() => handleSelectResidence("rest")}
                    >
                      {binderCopy.locRest}
                    </button>
                  </div>
                </div>

                <div className={styles.ladderStrip}>
                  {CAT_PROMOTION_TIERS.map((node) => (
                    <span
                      key={node.idx}
                      className={styles.ladderNode}
                      data-done={tierIdx > node.idx ? "true" : "false"}
                      data-cur={tierIdx === node.idx ? "true" : "false"}
                    >
                      {node.shortLabel}
                    </span>
                  ))}
                </div>

                <div className={styles.bondProgress}>
                  <div className={styles.bondProgressMeta}>
                    <span>{nextPromo ? "当前阶好感度" : "传世满阶羁绊"}</span>
                    <span>
                      {Math.min(tierMeta.nextBond, cat.affection)} / {tierMeta.nextBond} 💛
                    </span>
                  </div>
                  <div className={styles.bondTrack}>
                    <div className={styles.bondFill} style={{ width: `${bondPct}%` }} />
                  </div>
                  <div className={styles.bondHint}>
                    好感来源：每日陪伴 +8 · 每日写日记 +15 · 书房喂鱼饼 +15~18（每日限 3 次 / 隔 4h）
                  </div>
                </div>

                <div className={styles.promoActionBox}>
                  {nextPromo ? (
                    <>
                      <div className={styles.promoNextTitle}>
                        下一阶：{nextPromo.current.label} → {nextPromo.next.label}
                      </div>
                      <div className={styles.promoNextDesc}>
                        {nextPromo.current.nextDesc}（猫咖小费升至 {nextPromo.next.tipMult}×）
                      </div>
                      <button
                        type="button"
                        className={styles.promoCta}
                        disabled={!readyToPromote || promoteBusy || flippingPromo}
                        onClick={() => {
                          void handleRunPromotion();
                        }}
                      >
                        {promoteBusy || flippingPromo
                          ? "匠人装裱中…"
                          : !bondReady
                            ? `还差 ${nextPromo.current.nextBond - cat.affection} 💛 好感解锁装裱`
                            : fish < nextPromo.current.nextFish
                              ? `小鱼干不足（当前 ${fish} / 需 ${nextPromo.current.nextFish} 🐟）`
                              : `✨ 举行匠人装裱晋升 (-${nextPromo.current.nextFish} 🐟)`}
                      </button>
                    </>
                  ) : (
                    <>
                      <div className={styles.promoNextTitle}>
                        🐾 已加冕传世知己（UR + 立体火漆章）
                      </div>
                      <div className={styles.promoNextDesc}>
                        这只小猫已随你的陪伴完成全阶蜕变，永久佩戴朱砂金边知己火漆章与最高 2.2× 吧台小费倍率。
                      </div>
                      <button type="button" className={styles.promoCta} disabled>
                        ✓ 已臻传世满阶
                      </button>
                    </>
                  )}
                </div>

                {onRename ? (
                  <form className={styles.renameBox} onSubmit={(e) => void handleSaveRename(e)}>
                    <span className={styles.renameLabel}>
                      {renameUnlocked
                        ? "✏️ 专属昵称改名（1–10 字）"
                        : "🔒 晋升至 R · 压纹后解锁专属昵称改名"}
                    </span>
                    <div className={styles.renameRow}>
                      <input
                        type="text"
                        className={styles.renameInput}
                        maxLength={10}
                        disabled={!renameUnlocked || renameBusy}
                        value={effectiveRenameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        aria-label="小猫专属昵称"
                      />
                      <button
                        type="submit"
                        className={styles.renameBtn}
                        disabled={
                          !renameUnlocked ||
                          renameBusy ||
                          !effectiveRenameDraft.trim() ||
                          effectiveRenameDraft.trim() === cat.name
                        }
                      >
                        {renameBusy ? "保存中" : "改名"}
                      </button>
                    </div>
                  </form>
                ) : null}
              </aside>
            ) : null}
          </div>

          {cardFace === "front" ? (
            <div className={`${styles.revealActions} ${flipFlash ? styles.revealActionsDelay : ""}`}>
              {mode === "tear" ? (
                <>
                  <button
                    type="button"
                    className={styles.revealPrimary}
                    onClick={onCollectAndClose}
                  >
                    {inStudy ? "📥 收下猫猫 · 返回书房" : "📥 收纳进猫册"}
                  </button>
                  {!inStudy ? (
                    <button
                      type="button"
                      className={styles.revealSecondary}
                      disabled={equipBusy}
                      onClick={() => onEquip(cat.id)}
                    >
                      {equipBusy ? "切换中…" : "🏡 换它进书房"}
                    </button>
                  ) : null}
                  {canPullAnother ? (
                    <button
                      type="button"
                      className={styles.revealSecondary}
                      disabled={pullBusy}
                      onClick={onPullAnother}
                    >
                      {pullBusy ? "准备猫包…" : nextPullLabel}
                    </button>
                  ) : null}
                </>
              ) : (
                <>
                  {!promoteOpen && onPromote ? (
                    <button
                      type="button"
                      className={
                        readyToPromote ? styles.revealPromoteReady : styles.revealSecondary
                      }
                      onClick={() => setPromoteOpen(true)}
                    >
                      {readyToPromote ? "✨ 可装裱晋升 · 展开档案" : "📖 展开调度与装裱档案"}
                    </button>
                  ) : null}
                  <button type="button" className={styles.revealPrimary} onClick={onClose}>
                    ✓ 收起猫卡
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
