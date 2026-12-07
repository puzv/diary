"use client";

import React from "react";

import { GachaCardMiniThumb } from "@/components/companion/gacha-card-art";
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

function handleCurioTiltMove(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType === "touch") return;
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
  const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
  el.style.setProperty("--curio-rx", `${(-ny * 5.5).toFixed(2)}deg`);
  el.style.setProperty("--curio-ry", `${(nx * 6.5).toFixed(2)}deg`);
}

function handleCurioTiltLeave(e: React.PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  el.style.setProperty("--curio-rx", "0deg");
  el.style.setProperty("--curio-ry", "0deg");
}

export type NookDeskCuriosProps = {
  scene: HachimiScene;
  atelierOpen: boolean;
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

  return (
    <aside className={styles.deskCuriosCol} aria-label="书案器物席">
      {/* ==================== OBJECT 1: 3D HARDCOVER COMPENDIUM BOOK ==================== */}
      <button
        type="button"
        className={`${styles.curioSurface} ${styles.curioBookBtn}`}
        data-lit-card=""
        onPointerMove={handleCurioTiltMove}
        onPointerLeave={handleCurioTiltLeave}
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
        type="button"
        className={`${styles.curioSurface} ${styles.curioLettersBtn}`}
        data-lit-card=""
        onPointerMove={handleCurioTiltMove}
        onPointerLeave={handleCurioTiltLeave}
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
        className={`${styles.curioSurface} ${styles.curioTeaAtelier}`}
        data-lit-card=""
        onPointerMove={handleCurioTiltMove}
        onPointerLeave={handleCurioTiltLeave}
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
