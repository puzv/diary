"use client";

import type React from "react";

import { GachaRevealModal } from "@/components/companion/holo-cat-card";
import { NookThumbSvg } from "@/components/companion/nook-decor-art";
import {
  type CafeState,
  type CompanionLetter,
  type NookRoomState,
  type OwnedCompanionCat,
  STAMP_PACK_COST,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import {
  type ArchiveInsertPayload,
  type CompendiumTab,
  NookCompendiumBook,
} from "./nook-compendium-book";
import { NookLettersDesk } from "./nook-letters-desk";
import type { TearModalState } from "./use-hachimi-companion";
import type { ActiveHachimiModule } from "./use-hachimi-room";
import type { DragUiState } from "./use-nook-drag";

export function HachimiOverlayLayer({
  today,
  activeModule,
  bookInitialTab,
  archiveInsert,
  stamps,
  fish,
  unopenedPacks,
  cats,
  studyCatIds,
  cafeState,
  roomState,
  letters,
  pullingPack,
  dispatchingCatId,
  promoteBusy,
  renameBusy,
  claimingLetterGift,
  tearModal,
  liveTearCat,
  dragUi,
  onPullPack,
  onDispatchCat,
  onPromoteCat,
  onRenameCat,
  onMarkLetterRead,
  onClaimLetterGift,
  onClearArchiveInsert,
  onCloseModule,
  onCloseTearModal,
  onCollectNewCat,
  showToast,
}: {
  today: string;
  activeModule: ActiveHachimiModule;
  bookInitialTab: CompendiumTab;
  archiveInsert: ArchiveInsertPayload | null;
  stamps: number;
  fish: number;
  unopenedPacks: number;
  cats: OwnedCompanionCat[];
  studyCatIds: string[];
  cafeState: CafeState;
  roomState: NookRoomState;
  letters: CompanionLetter[];
  pullingPack: boolean;
  dispatchingCatId: string | null;
  promoteBusy: boolean;
  renameBusy: boolean;
  claimingLetterGift: boolean;
  tearModal: TearModalState | null;
  liveTearCat: OwnedCompanionCat | null;
  dragUi: DragUiState | null;
  onPullPack: (payMode: "pack" | "stamps") => void;
  onDispatchCat: (
    catId: string | null,
    target: "study" | "cafe_0" | "cafe_1" | "cafe_auto" | "rest",
    options?: { keepScene?: boolean },
  ) => void;
  onPromoteCat: (catId: string) => Promise<OwnedCompanionCat | null>;
  onRenameCat: (catId: string, nextName: string) => Promise<boolean>;
  onMarkLetterRead: (letterId: string) => void;
  onClaimLetterGift: (letterId: string) => void;
  onClearArchiveInsert: () => void;
  onCloseModule: () => void;
  onCloseTearModal: () => void;
  onCollectNewCat: (cat: OwnedCompanionCat) => void;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
}) {
  const canPullAnother = unopenedPacks > 0 || stamps >= STAMP_PACK_COST;
  const nextPullLabel =
    unopenedPacks > 0 ? "再拆一包" : `${STAMP_PACK_COST} 印章兑一包`;

  return (
    <>
      {activeModule === "book" ? (
        <NookCompendiumBook
          initialTab={bookInitialTab}
          archiveInsert={archiveInsert}
          stamps={stamps}
          fish={fish}
          unopenedPacks={unopenedPacks}
          cats={cats}
          studyCatIds={studyCatIds}
          barSlots={cafeState.barSlots}
          pullingPack={pullingPack}
          dispatchingCatId={dispatchingCatId}
          promoteBusy={promoteBusy}
          renameBusy={renameBusy}
          onPullPack={onPullPack}
          onDispatchCat={(catId, target) => onDispatchCat(catId, target, { keepScene: true })}
          onPromoteCat={onPromoteCat}
          onRenameCat={onRenameCat}
          onArchiveInsertComplete={onClearArchiveInsert}
          onClose={onCloseModule}
        />
      ) : null}

      {activeModule === "letters" ? (
        <NookLettersDesk
          today={today}
          stamps={stamps}
          fish={fish}
          unopenedPacks={unopenedPacks}
          cats={cats}
          studyCatIds={studyCatIds}
          cafeState={cafeState}
          roomState={roomState}
          letters={letters}
          claimingGift={claimingLetterGift}
          onMarkRead={onMarkLetterRead}
          onClaimGift={onClaimLetterGift}
          onClose={onCloseModule}
        />
      ) : null}

      {tearModal && liveTearCat ? (
        <GachaRevealModal
          key={tearModal.key}
          cat={liveTearCat}
          isDuplicate={tearModal.isDuplicate}
          fishBonus={tearModal.fishBonus}
          isEquipped={studyCatIds.includes(liveTearCat.id)}
          canPullAnother={canPullAnother}
          nextPullLabel={nextPullLabel}
          pullBusy={pullingPack}
          equipBusy={dispatchingCatId === liveTearCat.id}
          onClose={onCloseTearModal}
          onCollectAndClose={() => {
            const isNewCat = !tearModal.isDuplicate;
            const collectedCat = liveTearCat;
            onCloseTearModal();
            if (isNewCat) {
              onCollectNewCat(collectedCat);
              return;
            }
            const inStudy = studyCatIds.includes(collectedCat.id);
            showToast(
              inStudy
                ? `已收下「${collectedCat.name}」，正在书房陪你`
                : `已将「${collectedCat.name}」收录进活页猫册`,
              "ok",
            );
          }}
          onEquip={(catId) => {
            onDispatchCat(catId, "study", { keepScene: true });
            onCloseTearModal();
          }}
          onPullAnother={() => {
            if (unopenedPacks > 0) {
              onPullPack("pack");
            } else if (stamps >= STAMP_PACK_COST) {
              onPullPack("stamps");
            }
          }}
        />
      ) : null}

      {dragUi?.ghost ? (
        <div
          className={styles.dragGhost}
          style={{ left: `${dragUi.ghost.x}px`, top: `${dragUi.ghost.y}px` }}
          aria-hidden="true"
        >
          <NookThumbSvg kind={dragUi.ghost.kind} className={styles.trayThumbSvg} />
        </div>
      ) : null}
    </>
  );
}
