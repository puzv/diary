"use client";

import { useState } from "react";

import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  DEFAULT_NOTE_TEXT,
  MAX_NOTE_LENGTH,
  NookCatalog,
  type NookPlacedItem,
  type NookWallSide,
  normalizeWallSide,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import { NookIcon, PullCordSwitch, cleanCopy } from "./nook-moments";

function getWallSideLabel(side: NookWallSide): string {
  if (side === "left") return "左墙";
  if (side === "right") return "右墙";
  return "正墙";
}

function WallNoteForm({
  itemId,
  initialText,
  onSave,
}: {
  itemId: string;
  initialText: string;
  onSave: (id: string, draftText: string) => void;
}) {
  const [noteDraft, setNoteDraft] = useState(initialText);

  return (
    <form
      className={styles.noteForm}
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = noteDraft.trim().slice(0, MAX_NOTE_LENGTH) || DEFAULT_NOTE_TEXT;
        setNoteDraft(trimmed);
        onSave(itemId, trimmed);
      }}
    >
      <input
        type="text"
        className={styles.noteInput}
        maxLength={MAX_NOTE_LENGTH}
        value={noteDraft}
        onChange={(e) => setNoteDraft(e.target.value)}
        placeholder={HACHIMI_STUDY_UI_COPY.stage.wallNotePlaceholder}
        aria-label={HACHIMI_STUDY_UI_COPY.stage.wallNoteAriaLabel}
      />
      <button type="submit" className={styles.inspActionBtn}>
        <span>{HACHIMI_STUDY_UI_COPY.stage.wallNoteSaveBtn}</span>
      </button>
    </form>
  );
}

export function NookStageColophon({
  arranging,
  selectedItem,
  saveStatus,
  catStatusText,
  hasOwnedCats,
  unopenedPacks,
  onToggleLampLit,
  onFlipItem,
  onStashItem,
  onClearSelection,
  onSaveWallNote,
  onQuickOpenPack,
}: {
  arranging: boolean;
  selectedItem: NookPlacedItem | null;
  saveStatus: "idle" | "saving" | "saved" | "error";
  catStatusText: string;
  hasOwnedCats: boolean;
  unopenedPacks: number;
  onToggleLampLit: (id: string) => void;
  onFlipItem: (id: string) => void;
  onStashItem: (id: string) => void;
  onClearSelection: () => void;
  onSaveWallNote: (id: string, text: string) => void;
  onQuickOpenPack: () => void;
}) {
  const stageCopy = HACHIMI_STUDY_UI_COPY.stage;
  const isInspectingItem = Boolean(arranging && selectedItem);

  return (
    <figcaption
      className={styles.museumColophon}
      data-inspecting={isInspectingItem ? "true" : "false"}
    >
      {isInspectingItem && selectedItem ? (
        <div className={styles.inlineInspector}>
          <div className={styles.inspectorTop}>
            <div className={styles.inspectorTitle}>
              <span className={styles.inspectorDot} />
              <span className={styles.inspectorItemName}>
                {NookCatalog[selectedItem.kind].name}
              </span>
              <span className={styles.inspectorMeta}>
                {selectedItem.layer === "ceiling"
                  ? stageCopy.inspectorLayers.ceiling
                  : selectedItem.layer === "wall"
                    ? getWallSideLabel(normalizeWallSide(selectedItem.wallSide))
                    : selectedItem.layer === "rug"
                      ? stageCopy.inspectorLayers.rug
                      : selectedItem.layer === "surface"
                        ? stageCopy.inspectorLayers.surface
                        : stageCopy.inspectorLayers.floor}
              </span>
            </div>

            <div className={styles.inspectorActions}>
              {NookCatalog[selectedItem.kind].isLamp ? (
                <PullCordSwitch
                  lit={selectedItem.lit !== false}
                  onLabel={stageCopy.lampTurnOn}
                  offLabel={stageCopy.lampTurnOff}
                  onToggle={() => onToggleLampLit(selectedItem.id)}
                />
              ) : null}
              <button
                type="button"
                className={styles.inspActionBtn}
                onClick={() => onFlipItem(selectedItem.id)}
              >
                <NookIcon name="flip" size={13} />
                <span>{cleanCopy(stageCopy.flipBtn)}</span>
              </button>
              <button
                type="button"
                className={`${styles.inspActionBtn} ${styles.inspActionDanger}`}
                onClick={() => onStashItem(selectedItem.id)}
              >
                <NookIcon name="stash" size={13} />
                <span>{cleanCopy(stageCopy.stashBtn)}</span>
              </button>
              <button
                type="button"
                className={styles.inspCloseBtn}
                aria-label="取消选中家具"
                onClick={onClearSelection}
              >
                <NookIcon name="close" size={12} />
              </button>
            </div>
          </div>

          {NookCatalog[selectedItem.kind].isNote ? (
            <WallNoteForm
              key={`${selectedItem.id}:${selectedItem.noteText ?? ""}`}
              itemId={selectedItem.id}
              initialText={selectedItem.noteText || DEFAULT_NOTE_TEXT}
              onSave={onSaveWallNote}
            />
          ) : null}
        </div>
      ) : (
        <>
          <div className={styles.colophonLeft}>
            <span
              className={styles.breathOrb}
              data-arranging={arranging ? "true" : "false"}
              aria-hidden="true"
            >
              <span className={styles.breathRingOuter} />
              <span className={styles.breathRingInner} />
              <span className={styles.breathCore} />
            </span>
            <span className={styles.colophonText}>
              {arranging
                ? saveStatus === "saving"
                  ? stageCopy.savingHint
                  : stageCopy.arrangingHint
                : catStatusText}
            </span>
          </div>

          <div className={styles.colophonRight}>
            {!hasOwnedCats && unopenedPacks > 0 && !arranging ? (
              <button
                type="button"
                className={styles.colophonActionLink}
                onClick={onQuickOpenPack}
              >
                <span>拆开首包结缘</span>
                <NookIcon name="chevronRight" size={13} />
              </button>
            ) : (
              <span className={styles.colophonQuietNote}>
                {arranging ? "拖入三面墙或地板自动吸附" : "拖动环视三面墙 · 轻触地板唤小猫"}
              </span>
            )}
          </div>
        </>
      )}
    </figcaption>
  );
}
