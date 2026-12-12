"use client";

import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";

import { NookThumbSvg } from "@/components/companion/nook-decor-art";
import { HoldConfirmButton } from "@/components/moments/hold-confirm-button";
import { isMotionEnabled } from "@/components/moments/spring";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  FLOORINGS,
  type FlooringId,
  NOOK_CATEGORIES,
  NookCatalog,
  type NookCategory,
  type NookInventory,
  type NookItemKind,
  type NookPlacedItem,
  type NookRoomState,
  WALLPAPERS,
  type WallpaperId,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import { LeafTabsBar, NookIcon, NotchZoomSlider, cleanCopy } from "./nook-moments";
import type { NookZoomMode } from "./use-nook-camera";

export type NookTrayDrawerProps = {
  visible: boolean;
  inventory: NookInventory;
  roomState: NookRoomState;
  fish: number;
  buyingKey: string | null;
  saveStatus: "idle" | "saving" | "saved" | "error";
  zoomMode: NookZoomMode;
  hideZoomControls?: boolean;
  onSelectZoomMode: (mode: NookZoomMode) => void;
  onApplyPreset: (preset: "read_corner" | "study_corner") => void;
  onClearRoom: () => void;
  onClose: () => void;
  onBuyEntry: (
    targetType: "wall" | "floor" | "item",
    targetId: string,
    displayName: string,
    price: number,
  ) => void;
  onApplyWallpaper: (wallpaperId: WallpaperId, displayName: string) => void;
  onApplyFlooring: (flooringId: FlooringId, displayName: string) => void;
  onSelectPlacedItem: (item: NookPlacedItem) => void;
  onStashItem: (id: string) => void;
  onQuickPlace: (kind: NookItemKind) => void;
  onStartTrayDrag: (e: React.PointerEvent<HTMLDivElement>, kind: NookItemKind) => void;
};

type AtelierMode = "owned" | "shop";

export function NookTrayDrawer({
  visible,
  inventory,
  roomState,
  fish,
  buyingKey,
  saveStatus,
  zoomMode,
  hideZoomControls = false,
  onSelectZoomMode,
  onApplyPreset,
  onClearRoom,
  onClose,
  onBuyEntry,
  onApplyWallpaper,
  onApplyFlooring,
  onSelectPlacedItem,
  onStashItem,
  onQuickPlace,
  onStartTrayDrag,
}: NookTrayDrawerProps) {
  const [mode, setMode] = useState<AtelierMode>("owned");
  const [category, setCategory] = useState<Exclude<NookCategory, "shop">>("all");
  const [justActedKey, setJustActedKey] = useState<string | null>(null);
  const actedTimerRef = useRef<number | null>(null);
  const lastPointerTypeRef = useRef<string>("mouse");

  useEffect(() => {
    return () => {
      if (actedTimerRef.current) window.clearTimeout(actedTimerRef.current);
    };
  }, []);

  function markActed(key: string) {
    if (!isMotionEnabled()) return;
    setJustActedKey(key);
    if (actedTimerRef.current) window.clearTimeout(actedTimerRef.current);
    actedTimerRef.current = window.setTimeout(() => {
      setJustActedKey((cur) => (cur === key ? null : cur));
    }, 360);
  }

  const allItemKinds = useMemo(() => Object.keys(NookCatalog) as NookItemKind[], []);

  const counts = useMemo(() => {
    const ownedCount =
      inventory.ownedWalls.length +
      inventory.ownedFloors.length +
      inventory.ownedItems.length;
    const totalCount =
      Object.keys(WALLPAPERS).length +
      Object.keys(FLOORINGS).length +
      allItemKinds.length;
    return {
      owned: ownedCount,
      shop: Math.max(0, totalCount - ownedCount),
    };
  }, [allItemKinds.length, inventory.ownedFloors.length, inventory.ownedItems.length, inventory.ownedWalls.length]);

  const modeTabs = useMemo(
    () =>
      [
        { id: "owned" as const, label: "馆藏图样", count: counts.owned },
        {
          id: "shop" as const,
          label: cleanCopy(HACHIMI_STUDY_UI_COPY.workbench.tabDecorStudy),
          count: counts.shop,
        },
      ] as const,
    [counts.owned, counts.shop],
  );

  const filterCategories = useMemo(
    () => NOOK_CATEGORIES.filter((c): c is { id: Exclude<NookCategory, "shop">; label: string } => c.id !== "shop"),
    [],
  );

  const showSurfaces = category === "all" || category === "surfaces";

  const visibleWalls = useMemo(() => {
    if (!showSurfaces) return [];
    return Object.values(WALLPAPERS).filter((wp) => {
      const owned = inventory.ownedWalls.includes(wp.id);
      return mode === "owned" ? owned : !owned;
    });
  }, [inventory.ownedWalls, mode, showSurfaces]);

  const visibleFloors = useMemo(() => {
    if (!showSurfaces) return [];
    return Object.values(FLOORINGS).filter((fl) => {
      const owned = inventory.ownedFloors.includes(fl.id);
      return mode === "owned" ? owned : !owned;
    });
  }, [inventory.ownedFloors, mode, showSurfaces]);

  const filteredCatalogKeys = useMemo(() => {
    if (category === "surfaces") return [];
    return allItemKinds.filter((kind) => {
      const spec = NookCatalog[kind];
      const owned = inventory.ownedItems.includes(kind);
      if (mode === "owned" ? !owned : owned) return false;
      if (category !== "all" && spec.cat !== category) return false;
      return true;
    });
  }, [allItemKinds, category, inventory.ownedItems, mode]);

  if (!visible) return null;

  const trayCopy = HACHIMI_STUDY_UI_COPY.tray;
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;
  const stageCopy = HACHIMI_STUDY_UI_COPY.stage;
  const totalVisible = visibleWalls.length + visibleFloors.length + filteredCatalogKeys.length;

  const wallOffset = 0;
  const floorOffset = visibleWalls.length;
  const itemOffset = visibleWalls.length + visibleFloors.length;

  return (
    <aside className={styles.atelierSheet} data-lit-card="" aria-label={trayCopy.asideAriaLabel}>
      {/* Top Architectural Atelier Header (Mobile-Compact 2-Row / Desktop Inline) */}
      <div className={styles.atelierHeaderStack}>
        <div className={styles.atelierPrimaryRow}>
          <LeafTabsBar
            items={modeTabs}
            value={mode}
            onChange={setMode}
            ariaLabel="馆藏图样与鱼干买手铺切换"
          />

          <div className={styles.atelierPrimaryActions}>
            <span className={styles.atelierSaveStatus} data-state={saveStatus}>
              {saveStatus === "saving"
                ? wbCopy.decorBar.statusSaving
                : saveStatus === "saved"
                  ? wbCopy.decorBar.statusSaved
                  : saveStatus === "error"
                    ? wbCopy.decorBar.statusError
                    : wbCopy.decorBar.formatPlacedCount(roomState.placed.length)}
            </span>

            <button
              type="button"
              className={styles.atelierCloseBtn}
              onClick={onClose}
              aria-label={cleanCopy(wbCopy.decorBar.finishArrange)}
              title={cleanCopy(wbCopy.decorBar.finishArrange)}
            >
              <NookIcon name="check" size={14} />
              <span>{cleanCopy(stageCopy.arrangeDone)}</span>
            </button>
          </div>
        </div>

        <div className={styles.atelierFilterRow}>
          <div className={styles.atelierCatStrip} role="tablist" aria-label="器物分类筛选">
            {filterCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={category === cat.id}
                className={styles.atelierCatChip}
                data-active={category === cat.id ? "true" : "false"}
                onClick={() => setCategory(cat.id)}
              >
                {cleanCopy(cat.label)}
              </button>
            ))}
          </div>

          <div className={styles.atelierSubTools}>
            {!hideZoomControls ? (
              <NotchZoomSlider
                value={zoomMode}
                overviewLabel={stageCopy.zoomOverview}
                closeupLabel={stageCopy.zoomCloseup}
                ariaLabel={stageCopy.zoomAriaLabel}
                onChange={onSelectZoomMode}
              />
            ) : null}

            <div className={styles.atelierPresetGroup}>
              <button
                type="button"
                className={styles.atelierPresetBtn}
                data-active={roomState.activePreset === "read_corner" ? "true" : "false"}
                onClick={() => onApplyPreset("read_corner")}
              >
                {wbCopy.decorBar.presetRead}
              </button>
              <button
                type="button"
                className={styles.atelierPresetBtn}
                data-active={roomState.activePreset === "study_corner" ? "true" : "false"}
                onClick={() => onApplyPreset("study_corner")}
              >
                {wbCopy.decorBar.presetStudy}
              </button>
            </div>

            <HoldConfirmButton
              onConfirm={onClearRoom}
              holdMs={880}
              holdingLabel="按住清空…"
              disabled={roomState.placed.length === 0}
              className={styles.atelierHoldClearBtn}
            >
              <span>长按{wbCopy.decorBar.clearRoom}</span>
            </HoldConfirmButton>
          </div>
        </div>
      </div>

      {/* Horizontal Specimen Filmstrip (Desktop Drag-Up / Touch Smooth Scroll + Tap-to-Place) */}
      {totalVisible === 0 ? (
        <div className={styles.atelierEmptyState}>
          <span>
            {mode === "shop"
              ? "当前分类下的器物已悉数收入馆藏，切回「馆藏图样」即可拖入房间布置。"
              : "该分类下暂无馆藏图样，可切至买手铺用小鱼干添置。"}
          </span>
        </div>
      ) : (
        <div key={`${mode}:${category}`} className={styles.atelierRail}>
          {visibleWalls.map((wp, idx) => {
            const owned = inventory.ownedWalls.includes(wp.id);
            const active = roomState.wallpaperId === wp.id;
            const isBuying = buyingKey === `wall:${wp.id}`;
            const staggerIdx = Math.min(wallOffset + idx, 10);
            return (
              <article
                key={wp.id}
                className={styles.atelierSpecimen}
                style={{ "--item-i": staggerIdx } as React.CSSProperties}
                data-placed={active ? "true" : "false"}
                data-owned={owned ? "true" : "false"}
                data-acted={justActedKey === `wall:${wp.id}` ? "true" : undefined}
                data-lit-card=""
              >
                <div
                  className={styles.atelierThumb}
                  data-tappable={owned && !active ? "true" : "false"}
                  onClick={() => {
                    if (owned && !active) {
                      markActed(`wall:${wp.id}`);
                      onApplyWallpaper(wp.id, wp.name);
                    }
                  }}
                >
                  <div className={styles.surfaceSwatch} style={{ background: wp.swatchColor }} />
                  <span className={styles.atelierLayerTag}>{trayCopy.wallBadge}</span>
                </div>
                <div className={styles.atelierName}>{wp.name}</div>
                <div className={styles.atelierDesc}>{wp.desc}</div>
                <div className={styles.atelierActions}>
                  {owned ? (
                    <button
                      type="button"
                      className={active ? styles.atelierBtnPlaced : styles.atelierBtnPrimary}
                      onClick={() => {
                        markActed(`wall:${wp.id}`);
                        onApplyWallpaper(wp.id, wp.name);
                      }}
                    >
                      {active ? trayCopy.activeWallBtn : trayCopy.applyWallBtn}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.atelierBtnBuy}
                      disabled={Boolean(buyingKey) || fish < wp.price}
                      onClick={() => onBuyEntry("wall", wp.id, wp.name, wp.price)}
                    >
                      <NookIcon name="fish" size={12} />
                      <span>
                        {isBuying ? trayCopy.buyingBtn : cleanCopy(trayCopy.formatBuyBtn(wp.price))}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}

          {visibleFloors.map((fl, idx) => {
            const owned = inventory.ownedFloors.includes(fl.id);
            const active = roomState.flooringId === fl.id;
            const isBuying = buyingKey === `floor:${fl.id}`;
            const staggerIdx = Math.min(floorOffset + idx, 10);
            return (
              <article
                key={fl.id}
                className={styles.atelierSpecimen}
                style={{ "--item-i": staggerIdx } as React.CSSProperties}
                data-placed={active ? "true" : "false"}
                data-owned={owned ? "true" : "false"}
                data-acted={justActedKey === `floor:${fl.id}` ? "true" : undefined}
                data-lit-card=""
              >
                <div
                  className={styles.atelierThumb}
                  data-tappable={owned && !active ? "true" : "false"}
                  onClick={() => {
                    if (owned && !active) {
                      markActed(`floor:${fl.id}`);
                      onApplyFlooring(fl.id, fl.name);
                    }
                  }}
                >
                  <div className={styles.surfaceSwatch} style={{ background: fl.swatchColor }} />
                  <span className={styles.atelierLayerTag}>{trayCopy.floorBadge}</span>
                </div>
                <div className={styles.atelierName}>{fl.name}</div>
                <div className={styles.atelierDesc}>{fl.desc}</div>
                <div className={styles.atelierActions}>
                  {owned ? (
                    <button
                      type="button"
                      className={active ? styles.atelierBtnPlaced : styles.atelierBtnPrimary}
                      onClick={() => {
                        markActed(`floor:${fl.id}`);
                        onApplyFlooring(fl.id, fl.name);
                      }}
                    >
                      {active ? trayCopy.activeFloorBtn : trayCopy.applyFloorBtn}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.atelierBtnBuy}
                      disabled={Boolean(buyingKey) || fish < fl.price}
                      onClick={() => onBuyEntry("floor", fl.id, fl.name, fl.price)}
                    >
                      <NookIcon name="fish" size={12} />
                      <span>
                        {isBuying ? trayCopy.buyingBtn : cleanCopy(trayCopy.formatBuyBtn(fl.price))}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}

          {filteredCatalogKeys.map((kind, idx) => {
            const spec = NookCatalog[kind];
            const owned = inventory.ownedItems.includes(kind);
            const placedItem = roomState.placed.find((p) => p.kind === kind) ?? null;
            const isBuying = buyingKey === `item:${kind}`;
            const staggerIdx = Math.min(itemOffset + idx, 10);
            const badgeText = spec.stackable
              ? trayCopy.itemBadges.stackable
              : spec.layer === "ceiling"
                ? trayCopy.itemBadges.ceiling
                : spec.layer === "wall"
                  ? trayCopy.itemBadges.wall
                  : spec.layer === "rug"
                    ? trayCopy.itemBadges.rug
                    : trayCopy.itemBadges.floor;

            return (
              <article
                key={kind}
                className={styles.atelierSpecimen}
                style={{ "--item-i": staggerIdx } as React.CSSProperties}
                data-placed={placedItem ? "true" : "false"}
                data-owned={owned ? "true" : "false"}
                data-acted={justActedKey === `item:${kind}` ? "true" : undefined}
                data-lit-card=""
              >
                <div
                  className={styles.atelierThumb}
                  data-draggable={owned && !placedItem ? "true" : "false"}
                  onPointerDown={(e) => {
                    lastPointerTypeRef.current = e.pointerType;
                    if (e.pointerType === "mouse") {
                      onStartTrayDrag(e, kind);
                    }
                  }}
                  onClick={() => {
                    if (lastPointerTypeRef.current === "mouse" || !owned) return;
                    markActed(`item:${kind}`);
                    if (placedItem) onSelectPlacedItem(placedItem);
                    else onQuickPlace(kind);
                  }}
                  title={owned && !placedItem ? "电脑端向上拖入房间 · 触屏点按自动摆放" : spec.tag}
                >
                  <NookThumbSvg kind={kind} className={styles.trayThumbSvg} />
                  <span className={styles.atelierLayerTag}>{badgeText}</span>
                </div>
                <div className={styles.atelierName}>{spec.name}</div>
                <div className={styles.atelierDesc}>{spec.tag}</div>
                <div className={styles.atelierActions}>
                  {!owned ? (
                    <button
                      type="button"
                      className={styles.atelierBtnBuy}
                      disabled={Boolean(buyingKey) || fish < spec.price}
                      onClick={() => onBuyEntry("item", kind, spec.name, spec.price)}
                    >
                      <NookIcon name="fish" size={12} />
                      <span>
                        {isBuying ? trayCopy.buyingBtn : cleanCopy(trayCopy.formatBuyBtn(spec.price))}
                      </span>
                    </button>
                  ) : placedItem ? (
                    <>
                      <button
                        type="button"
                        className={styles.atelierBtnPlaced}
                        onClick={() => {
                          markActed(`item:${kind}`);
                          onSelectPlacedItem(placedItem);
                        }}
                      >
                        {trayCopy.placedSelectBtn}
                      </button>
                      <button
                        type="button"
                        className={styles.atelierBtnStash}
                        onClick={() => {
                          markActed(`item:${kind}`);
                          onStashItem(placedItem.id);
                        }}
                      >
                        {trayCopy.stashBtn}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className={styles.atelierBtnPrimary}
                      onClick={() => {
                        markActed(`item:${kind}`);
                        onQuickPlace(kind);
                      }}
                    >
                      {trayCopy.quickPlaceBtn}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </aside>
  );
}
