"use client";

import React, { useEffect, useRef, useState } from "react";

import {
  CAT_STYLE_META,
  type CatCraft,
  type OwnedCompanionCat,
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
  paper: "稀有伴读款 · 棉纸压纹（拖动卡面可细看纸肌）",
  silver: "珍藏伴读款 · 星芒烫银（倾斜卡面可映出冰晶银光）",
  holo: "传世伴读款 · 全息镭射（倾斜卡面可折射七彩霓光）",
  gold: "典藏伴读款 · 浮雕鎏金（倾斜卡面可流转碎金星芒）",
};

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
  onClose,
  onCollectAndClose,
  onEquip,
  onPullAnother,
}: GachaRevealModalProps) {
  const template = getCatTemplate(cat.templateCode);
  const styleMeta = CAT_STYLE_META[cat.artStyle] ?? CAT_STYLE_META.journal;

  const [muted, setMuted] = useState<boolean>(() => readGachaMuted());
  const [phase, setPhase] = useState<"tear" | "card">(mode === "tear" ? "tear" : "card");
  const [detaching, setDetaching] = useState(false);
  const [cardFace, setCardFace] = useState<"back" | "front">(mode === "tear" ? "back" : "front");
  const [flipFlash, setFlipFlash] = useState(false);

  const cardWrapRef = useRef<HTMLDivElement | null>(null);
  const tiltRigRef = useRef<HTMLDivElement | null>(null);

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

  function updateCardTilt(clientX: number, clientY: number) {
    const wrap = cardWrapRef.current;
    const rig = tiltRigRef.current;
    if (!wrap || !rig) return;
    const rect = wrap.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const py = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    const nx = (px - 0.5) * 2;
    const ny = (py - 0.5) * 2;

    rig.style.setProperty("--rx", `${(-ny * 14).toFixed(2)}deg`);
    rig.style.setProperty("--ry", `${(nx * 16).toFixed(2)}deg`);
    rig.style.setProperty("--nx", nx.toFixed(3));
    rig.style.setProperty("--ny", ny.toFixed(3));
    rig.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
    rig.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
    rig.style.setProperty("--bx", `${(10 + px * 80).toFixed(1)}%`);
    rig.style.setProperty("--by", `${(10 + py * 80).toFixed(1)}%`);
    rig.style.setProperty("--active", "1");
  }

  function resetCardTilt() {
    const rig = tiltRigRef.current;
    if (!rig) return;
    rig.style.setProperty("--rx", "0deg");
    rig.style.setProperty("--ry", "0deg");
    rig.style.setProperty("--nx", "0");
    rig.style.setProperty("--ny", "0");
    rig.style.setProperty("--gx", "50%");
    rig.style.setProperty("--gy", "50%");
    rig.style.setProperty("--bx", "50%");
    rig.style.setProperty("--by", "50%");
    rig.style.setProperty("--active", "0.38");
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
        : FRONT_CRAFT_HINTS[cat.craft] ?? FRONT_CRAFT_HINTS.paper;

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label="伴读猫包与猫卡展示"
    >
      <div className={styles.topBar}>
        <button type="button" className={styles.overlayChip} onClick={toggleMuted}>
          {muted ? "🔇 已静音" : "🔊 音效开"}
        </button>
        <button type="button" className={styles.overlayChip} onClick={onClose}>
          ✕ 返回书房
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
              重复结缘！已自动转化为 +{fishBonus || 25} 🐟 小鱼干与 +1 羁绊星（★×{cat.copies}）
            </div>
          ) : null}

          <div
            ref={cardWrapRef}
            className={`${styles.cardStageWrap} ${styles.riseIn}`}
            onPointerMove={(e) => updateCardTilt(e.clientX, e.clientY)}
            onPointerLeave={resetCardTilt}
            onClick={() => {
              if (cardFace === "back") handleFlipToFront();
            }}
          >
            <div className={styles.cardEdgeAura} data-craft={cat.craft} />
            <div ref={tiltRigRef} className={styles.cardTiltRig}>
              <div className={styles.cardFlipper} data-face={cardFace}>
                <div className={styles.cardThickness} />

                {/* Card Back (Suspense Face) */}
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
                  <div className={styles.backTapCue}>轻点翻开猫卡 ✨</div>
                </div>

                {/* Card Front */}
                <div
                  className={`${styles.cardFace} ${styles.cardFaceFront} ${styles.holoCard}`}
                  data-craft={cat.craft}
                >
                  <div className={styles.cardMask}>
                    <div className={styles.artWindow}>
                      <GachaCardArtPlanes
                        template={template}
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
                            {template.craftLabel}
                          </span>
                          <span className={styles.styleChip}>
                            {styleMeta.glyph} {styleMeta.label}
                          </span>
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
                    {isEquipped ? "📥 收下猫猫 · 返回书房" : "📥 收纳进猫册"}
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
                </>
              ) : (
                <>
                  {!isEquipped ? (
                    <button
                      type="button"
                      className={styles.revealPrimary}
                      disabled={equipBusy}
                      onClick={() => onEquip(cat.id)}
                    >
                      {equipBusy ? "切换中…" : "🏡 派去书房伴读"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={isEquipped ? styles.revealPrimary : styles.revealSecondary}
                    onClick={onClose}
                  >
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
