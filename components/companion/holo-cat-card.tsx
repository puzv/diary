"use client";

import React, { useEffect, useRef, useState } from "react";

import { createSpring, isMotionEnabled, type SpringController } from "@/components/moments/spring";
import {
  CAT_STYLE_META,
  type CatCraft,
  type OwnedCompanionCat,
  getCatCraftDisplayLabel,
  getCatTemplate,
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
  paper: "稀有伴读款 · 凸版压纹古铜（倾斜卡面可细看棉纸凹框与铜线折光）",
  silver: "珍藏伴读款 · 星芒烫银（倾斜卡面可映出冰晶银光）",
  holo: "传世伴读款 · 黑曜螺钿全息（倾斜卡面可流转贝母偏光虹彩）",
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
  cat: OwnedCompanionCat;
  isDuplicate: boolean;
  fishBonus: number;
  isEquipped: boolean;
  canPullAnother: boolean;
  nextPullLabel: string;
  pullBusy?: boolean;
  equipBusy?: boolean;
  onClose: () => void;
  onCollectAndClose: () => void;
  onEquip: (catId: string) => void;
  onPullAnother: () => void;
};

export function GachaRevealModal({
  cat,
  isDuplicate,
  fishBonus,
  isEquipped,
  canPullAnother,
  nextPullLabel,
  pullBusy = false,
  equipBusy = false,
  onClose,
  onCollectAndClose,
  onEquip,
  onPullAnother,
}: GachaRevealModalProps) {
  const [muted, setMuted] = useState<boolean>(() => readGachaMuted());
  const [phase, setPhase] = useState<"tear" | "card">("tear");
  const [detaching, setDetaching] = useState(false);
  const [cardFace, setCardFace] = useState<"back" | "front">("back");
  const [flipFlash, setFlipFlash] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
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
    if (cardFace === "front") return;
    unlockGachaAudio(muted);
    setCardFace("front");
    setFlipFlash(true);
    playCardFlipChime(cat.craft, muted);
  }

  const hintText =
    phase === "tear"
      ? detaching
        ? "封口已拆开，小猫正在探头…"
        : "沿顶部虚线向右划开猫包 · 拖动袋身可翻转查看"
      : cardFace === "back"
        ? "轻点猫卡翻面，看看今天结缘了哪只小猫 ✨"
        : cat.hasWaxSeal
          ? "传世满阶 · 24K 鎏金浮雕与朱砂金边知己火漆章"
          : FRONT_CRAFT_HINTS[cat.craft] ?? FRONT_CRAFT_HINTS.paper;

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

          <HoloCatCardView
            cat={cat}
            cardFace={cardFace}
            flipFlash={flipFlash}
            onFlipToFront={handleFlipToFront}
          />

          {cardFace === "front" ? (
            <div className={`${styles.revealActions} ${flipFlash ? styles.revealActionsDelay : ""}`}>
              <button
                type="button"
                className={styles.revealPrimary}
                onClick={onCollectAndClose}
              >
                {!isDuplicate
                  ? "📥 收纳进活页猫册"
                  : isEquipped
                    ? "📥 收下猫猫 · 返回书房"
                    : "📥 收纳进猫册"}
              </button>
              {!isEquipped ? (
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
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
