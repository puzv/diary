"use client";

import type React from "react";
import { useMemo, useState } from "react";

import { NookThumbSvg } from "@/components/companion/nook-decor-art";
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

type NookTrayDrawerProps = {
  visible: boolean;
  embedded?: boolean;
  inventory: NookInventory;
  roomState: NookRoomState;
  fish: number;
  buyingKey: string | null;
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

export function NookTrayDrawer({
  visible,
  embedded = false,
  inventory,
  roomState,
  fish,
  buyingKey,
  onBuyEntry,
  onApplyWallpaper,
  onApplyFlooring,
  onSelectPlacedItem,
  onStashItem,
  onQuickPlace,
  onStartTrayDrag,
}: NookTrayDrawerProps) {
  const [category, setCategory] = useState<NookCategory>("all");

  const filteredCatalogKeys = useMemo(() => {
    return (Object.keys(NookCatalog) as NookItemKind[]).filter((kind) => {
      const spec = NookCatalog[kind];
      const owned = inventory.ownedItems.includes(kind);
      if (category === "surfaces") return false;
      if (category === "shop") return !owned;
      if (category !== "all" && spec.cat !== category) return false;
      return true;
    });
  }, [category, inventory.ownedItems]);

  const showSurfaces = category === "all" || category === "surfaces" || category === "shop";

  const visibleWalls = useMemo(() => {
    if (!showSurfaces) return [];
    return Object.values(WALLPAPERS).filter(
      (wp) => category !== "shop" || !inventory.ownedWalls.includes(wp.id),
    );
  }, [category, inventory.ownedWalls, showSurfaces]);

  const visibleFloors = useMemo(() => {
    if (!showSurfaces) return [];
    return Object.values(FLOORINGS).filter(
      (fl) => category !== "shop" || !inventory.ownedFloors.includes(fl.id),
    );
  }, [category, inventory.ownedFloors, showSurfaces]);

  if (!visible) return null;

  const trayCopy = HACHIMI_STUDY_UI_COPY.tray;

  return (
    <aside
      className={embedded ? styles.trayEmbedded : styles.trayPanel}
      aria-label={trayCopy.asideAriaLabel}
    >
      <div className={styles.catBar}>
        {NOOK_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={styles.catBtn}
            data-active={category === cat.id ? "true" : "false"}
            onClick={() => setCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className={styles.trayGrid}>
        {visibleWalls.map((wp) => {
          const owned = inventory.ownedWalls.includes(wp.id);
          const active = roomState.wallpaperId === wp.id;
          const isBuying = buyingKey === `wall:${wp.id}`;
          return (
            <div key={wp.id} className={styles.trayCard}>
              <div className={styles.trayThumb}>
                <div className={styles.surfaceSwatch} style={{ background: wp.swatchColor }} />
                <span className={styles.layerBadge}>{trayCopy.wallBadge}</span>
              </div>
              <div className={styles.trayName}>{wp.name}</div>
              <div className={styles.trayTag}>{wp.desc}</div>
              <div className={styles.trayActions}>
                {owned ? (
                  <button
                    type="button"
                    className={active ? styles.trayPlacedBtn : styles.trayPrimaryBtn}
                    onClick={() => onApplyWallpaper(wp.id, wp.name)}
                  >
                    {active ? trayCopy.activeWallBtn : trayCopy.applyWallBtn}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.trayPrimaryBtn}
                    disabled={Boolean(buyingKey) || fish < wp.price}
                    onClick={() => onBuyEntry("wall", wp.id, wp.name, wp.price)}
                  >
                    {isBuying ? trayCopy.buyingBtn : trayCopy.formatBuyBtn(wp.price)}
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {visibleFloors.map((fl) => {
          const owned = inventory.ownedFloors.includes(fl.id);
          const active = roomState.flooringId === fl.id;
          const isBuying = buyingKey === `floor:${fl.id}`;
          return (
            <div key={fl.id} className={styles.trayCard}>
              <div className={styles.trayThumb}>
                <div className={styles.surfaceSwatch} style={{ background: fl.swatchColor }} />
                <span className={styles.layerBadge}>{trayCopy.floorBadge}</span>
              </div>
              <div className={styles.trayName}>{fl.name}</div>
              <div className={styles.trayTag}>{fl.desc}</div>
              <div className={styles.trayActions}>
                {owned ? (
                  <button
                    type="button"
                    className={active ? styles.trayPlacedBtn : styles.trayPrimaryBtn}
                    onClick={() => onApplyFlooring(fl.id, fl.name)}
                  >
                    {active ? trayCopy.activeFloorBtn : trayCopy.applyFloorBtn}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.trayPrimaryBtn}
                    disabled={Boolean(buyingKey) || fish < fl.price}
                    onClick={() => onBuyEntry("floor", fl.id, fl.name, fl.price)}
                  >
                    {isBuying ? trayCopy.buyingBtn : trayCopy.formatBuyBtn(fl.price)}
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {filteredCatalogKeys.map((kind) => {
          const spec = NookCatalog[kind];
          const owned = inventory.ownedItems.includes(kind);
          const placedItem = roomState.placed.find((p) => p.kind === kind) ?? null;
          const isBuying = buyingKey === `item:${kind}`;
          const badgeText = spec.stackable
            ? trayCopy.itemBadges.stackable
            : spec.layer === "wall"
              ? trayCopy.itemBadges.wall
              : spec.layer === "rug"
                ? trayCopy.itemBadges.rug
                : trayCopy.itemBadges.floor;

          return (
            <div key={kind} className={styles.trayCard}>
              <div
                className={styles.trayThumb}
                data-draggable={owned && !placedItem ? "true" : "false"}
                onPointerDown={(e) => onStartTrayDrag(e, kind)}
              >
                <NookThumbSvg kind={kind} className={styles.trayThumbSvg} />
                <span className={styles.layerBadge}>{badgeText}</span>
              </div>
              <div className={styles.trayName}>{spec.name}</div>
              <div className={styles.trayTag}>{spec.tag}</div>
              <div className={styles.trayActions}>
                {!owned ? (
                  <button
                    type="button"
                    className={styles.trayPrimaryBtn}
                    disabled={Boolean(buyingKey) || fish < spec.price}
                    onClick={() => onBuyEntry("item", kind, spec.name, spec.price)}
                  >
                    {isBuying ? trayCopy.buyingBtn : trayCopy.formatBuyBtn(spec.price)}
                  </button>
                ) : placedItem ? (
                  <>
                    <button
                      type="button"
                      className={styles.trayPlacedBtn}
                      onClick={() => onSelectPlacedItem(placedItem)}
                    >
                      {trayCopy.placedSelectBtn}
                    </button>
                    <button
                      type="button"
                      className={styles.trayStashMiniBtn}
                      onClick={() => onStashItem(placedItem.id)}
                    >
                      {trayCopy.stashBtn}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className={styles.trayPrimaryBtn}
                    onClick={() => onQuickPlace(kind)}
                  >
                    {trayCopy.quickPlaceBtn}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
