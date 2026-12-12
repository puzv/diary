"use client";

import React, { useEffect, useRef } from "react";

import { GachaCardMiniThumb } from "@/components/companion/gacha-card-art";
import { createSpring, isMotionEnabled, type SpringController } from "@/components/moments/spring";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_CARD_POOL,
  type CompanionLetter,
  FLOORINGS,
  type NookRoomState,
  type OwnedCompanionCat,
  PREVIEW_RESIDENT_CAT,
  WALLPAPERS,
  getCatTemplate,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import { NookIcon, cleanCopy } from "./nook-moments";
import type { HachimiScene } from "./nook-workbench";

function useCurioSpringEffect(
  elRef: React.RefObject<HTMLElement | null>,
  options?: { pressRecoil?: boolean },
) {
  const pressRecoil = options?.pressRecoil ?? true;

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;

    let raf = 0;
    let pending: { rx: number; ry: number } | null = null;
    let pressed = false;

    const spring: SpringController = createSpring([0, 0, 1], ([rx, ry, scale]) => {
      el.style.setProperty("--curio-rx", `${rx.toFixed(2)}deg`);
      el.style.setProperty("--curio-ry", `${ry.toFixed(2)}deg`);
      el.style.setProperty("--curio-scale", scale.toFixed(4));
    });

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || !isMotionEnabled()) return;
      const rect = el.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      pending = { rx: -ny * 5.2, ry: nx * 6.2 };
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          if (!pending) return;
          spring.set([pending.rx, pending.ry, pressed ? 0.978 : 1]);
        });
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!pressRecoil || e.pointerType === "touch" || !isMotionEnabled()) return;
      pressed = true;
      const [rx = 0, ry = 0] = spring.value;
      spring.to([rx, ry, 0.978]);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pressRecoil || e.pointerType === "touch" || !pressed) return;
      pressed = false;
      const [rx = 0, ry = 0] = spring.value;
      spring.to([rx, ry, 1]);
    };

    const onPointerLeave = () => {
      pressed = false;
      pending = null;
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      spring.to([0, 0, 1]);
    };

    el.addEventListener("pointermove", onPointerMove, { passive: true });
    el.addEventListener("pointerdown", onPointerDown, { passive: true });
    el.addEventListener("pointerup", onPointerUp, { passive: true });
    el.addEventListener("pointerleave", onPointerLeave, { passive: true });
    el.addEventListener("pointercancel", onPointerLeave, { passive: true });

    return () => {
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointerleave", onPointerLeave);
      el.removeEventListener("pointercancel", onPointerLeave);
      if (raf) cancelAnimationFrame(raf);
      spring.stop();
    };
  }, [elRef, pressRecoil]);
}

export type NookDeskCuriosProps = {
  scene: HachimiScene;
  atelierOpen: boolean;
  immersiveDesktop?: boolean;
  collapsed?: boolean;
  cats: readonly OwnedCompanionCat[];
  studyOwnedCats: readonly OwnedCompanionCat[];
  unopenedPacks: number;
  promotableCount: number;
  letters: readonly CompanionLetter[];
  unreadLettersCount: number;
  roomState: NookRoomState;
  feedDisabled: boolean;
  feedMetaBadge: string;
  onOpenBook: () => void;
  onToggleAtelier: () => void;
  onOpenLetters: () => void;
  onFeedStudy: () => void;
  onTriggerTeaser: () => void;
};

export function NookDeskCurios({
  scene,
  atelierOpen,
  immersiveDesktop = false,
  collapsed = false,
  cats,
  studyOwnedCats,
  unopenedPacks,
  promotableCount,
  letters,
  unreadLettersCount,
  roomState,
  feedDisabled,
  feedMetaBadge,
  onOpenBook,
  onToggleAtelier,
  onOpenLetters,
  onFeedStudy,
  onTriggerTeaser,
}: NookDeskCuriosProps) {
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;
  const stageCopy = HACHIMI_STUDY_UI_COPY.stage;

  const leadCat = studyOwnedCats[0] ?? cats[0] ?? null;
  const leadTemplate = leadCat
    ? getCatTemplate(leadCat.templateCode)
    : getCatTemplate(PREVIEW_RESIDENT_CAT.templateCode);

  const latestLetter = letters[0] ?? null;
  const wallSpec = WALLPAPERS[roomState.wallpaperId] ?? WALLPAPERS.wall_plaster;
  const floorSpec = FLOORINGS[roomState.flooringId] ?? FLOORINGS.floor_oak;

  const bookRef = useRef<HTMLButtonElement | null>(null);
  const lettersRef = useRef<HTMLButtonElement | null>(null);
  const teaRef = useRef<HTMLElement | null>(null);

  useCurioSpringEffect(bookRef, { pressRecoil: true });
  useCurioSpringEffect(lettersRef, { pressRecoil: true });
  useCurioSpringEffect(teaRef, { pressRecoil: false });

  return (
    <aside
      className={styles.deskCuriosCol}
      data-immersive={immersiveDesktop ? "true" : "false"}
      data-collapsed={collapsed ? "true" : "false"}
      aria-label="书案器物席"
    >
      {/* ==================== OBJECT 1: 3D HARDCOVER COMPENDIUM BOOK ==================== */}
      <button
        ref={bookRef}
        type="button"
        className={`${styles.curioSurface} ${styles.curioBookBtn}`}
        style={{ "--curio-i": 0 } as React.CSSProperties}
        data-lit-card=""
        onClick={onOpenBook}
      >
        {/* 3D Miniature Hardcover Book that cracks open on hover */}
        <div className={styles.miniBook3d} aria-hidden="true">
          <div className={styles.miniBookBack} />
          <div className={styles.miniBookPages}>
            <div className={styles.miniBookFlyleaf}>
              <GachaCardMiniThumb template={leadTemplate} craftOverride={leadCat?.craft} />
            </div>
          </div>
          <div className={styles.miniBookCover}>
            <span className={styles.miniBookSpine} />
            <span className={styles.miniBookFoilFrame}>
              <span className={styles.miniBookEmblem}>01</span>
            </span>
          </div>
          <span className={styles.miniBookRibbon} />
        </div>

        <div className={styles.curioMeta}>
          <div className={styles.curioKickerRow}>
            <span className={styles.curioKicker}>COMPENDIUM · 藏书</span>
            {unopenedPacks > 0 ? (
              <span className={styles.curioPillSage}>待拆 ×{unopenedPacks}</span>
            ) : promotableCount > 0 ? (
              <span className={styles.curioPillGold}>可升阶 ×{promotableCount}</span>
            ) : (
              <span className={styles.curioFolioCount}>
                {cats.length}/{CAT_CARD_POOL.length}
              </span>
            )}
          </div>
          <div className={styles.curioTitle}>{cleanCopy(wbCopy.tabPacks)}</div>
          <div className={styles.curioDesc}>
            {cats.length === 0
              ? "掀开扉页拆开盲袋，结缘第一只伴读小猫"
              : `已收录 ${cats.length} 只小猫 · 点击翻阅 3D 卡册与六阶装裱`}
          </div>
        </div>
      </button>

      {/* ==================== OBJECT 2: 3D FANNED POSTAL ENVELOPES TRAY ==================== */}
      <button
        ref={lettersRef}
        type="button"
        className={`${styles.curioSurface} ${styles.curioLettersBtn}`}
        style={{ "--curio-i": 1 } as React.CSSProperties}
        data-lit-card=""
        onClick={onOpenLetters}
      >
        <div className={styles.miniEnvelopes3d} aria-hidden="true">
          <div className={styles.miniEnvBack} />
          <div className={styles.miniEnvFront}>
            <span className={styles.miniEnvStripe} />
            <span className={styles.miniEnvLines} />
            <span
              className={styles.miniEnvWaxSeal}
              data-unread={unreadLettersCount > 0 ? "true" : "false"}
            />
          </div>
        </div>

        <div className={styles.curioMeta}>
          <div className={styles.curioKickerRow}>
            <span className={styles.curioKicker}>CORRESPONDENCE · 信匣</span>
            {unreadLettersCount > 0 ? (
              <span className={styles.curioPillMark}>{unreadLettersCount} 封待阅</span>
            ) : (
              <span className={styles.curioFolioCount}>{letters.length} 封</span>
            )}
          </div>
          <div className={styles.curioTitle}>{cleanCopy(wbCopy.tabLetters)}</div>
          <div className={styles.curioDesc}>
            {latestLetter
              ? `${latestLetter.fromCatName}：「${latestLetter.title}」`
              : "结缘与升阶时，小猫会按着爪印寄来手写信与小鱼干"}
          </div>
        </div>
      </button>

      {/* ==================== OBJECT 3: COMPANION TEA TRAY & ATELIER BLUEPRINT ==================== */}
      <section
        ref={teaRef}
        className={`${styles.curioSurface} ${styles.curioTeaAtelier}`}
        style={{ "--curio-i": 2 } as React.CSSProperties}
        data-lit-card=""
        aria-label="伴读茶点与空间营造"
      >
        {scene === "study" ? (
          <div className={styles.teaTrayZone}>
            <div className={styles.teaTrayHead}>
              <div className={styles.teaAvatars}>
                {(studyOwnedCats.length > 0 ? studyOwnedCats : leadCat ? [leadCat] : []).map(
                  (cat) => (
                    <span key={cat.id} className={styles.teaCameo} title={cat.name}>
                      <GachaCardMiniThumb
                        template={getCatTemplate(cat.templateCode)}
                        craftOverride={cat.craft}
                      />
                    </span>
                  ),
                )}
                {cats.length === 0 ? (
                  <span className={styles.teaCameo} title={PREVIEW_RESIDENT_CAT.name}>
                    <GachaCardMiniThumb template={leadTemplate} />
                  </span>
                ) : null}
              </div>
              <div className={styles.teaHeadText}>
                <span className={styles.curioKicker}>COMPANION · 伴读茶席</span>
                <strong className={styles.teaCatNames}>
                  {cats.length === 0
                    ? `${PREVIEW_RESIDENT_CAT.name}（试住中）`
                    : studyOwnedCats.length > 0
                      ? studyOwnedCats.map((c) => c.name).join(" · ")
                      : "小猫正在吧台或歇息"}
                </strong>
              </div>
            </div>

            <div className={styles.teaCoasterRow}>
              <button
                type="button"
                className={styles.teaCoasterBtn}
                disabled={feedDisabled}
                onClick={onFeedStudy}
                title={stageCopy.feedTooltip}
              >
                <NookIcon name="bowl" size={16} />
                <span>{cleanCopy(stageCopy.feedEmptyBtn)}</span>
                {feedMetaBadge ? (
                  <span className={styles.teaCoasterMeta}>{feedMetaBadge}</span>
                ) : null}
              </button>

              <button
                type="button"
                className={styles.teaCoasterBtn}
                onClick={onTriggerTeaser}
              >
                <NookIcon name="feather" size={16} />
                <span>{cleanCopy(stageCopy.teaserBtn)}</span>
              </button>
            </div>
          </div>
        ) : null}

        <button
          type="button"
          className={styles.blueprintRollBtn}
          data-open={atelierOpen ? "true" : "false"}
          onClick={onToggleAtelier}
        >
          <div className={styles.blueprintSwatches} aria-hidden="true">
            <span
              className={styles.blueprintChip}
              style={{ background: wallSpec.swatchColor }}
            />
            <span
              className={styles.blueprintChip}
              style={{ background: floorSpec.swatchColor }}
            />
          </div>
          <div className={styles.blueprintText}>
            <span className={styles.blueprintTitle}>
              {scene === "cafe"
                ? atelierOpen
                  ? "收起吧台器物架"
                  : "特调单与吧台器物升级"
                : atelierOpen
                  ? cleanCopy(wbCopy.decorBar.finishArrange)
                  : cleanCopy(wbCopy.tabDecorStudy)}
            </span>
            <span className={styles.blueprintSub}>
              {scene === "cafe"
                ? "查看搭档联名配方与升级意式机/点心罩"
                : `${wallSpec.name} · 已摆 ${roomState.placed.length} 件`}
            </span>
          </div>
          <span className={styles.blueprintArrow} data-open={atelierOpen ? "true" : "false"}>
            <NookIcon name="atelier" size={15} />
          </span>
        </button>
      </section>
    </aside>
  );
}
