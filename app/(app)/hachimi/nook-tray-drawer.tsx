"use client";

import type React from "react";
import { useMemo, useState } from "react";

import { NookThumbSvg } from "@/components/companion/nook-decor-art";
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

  return (
    <aside
      className={embedded ? styles.trayEmbedded : styles.trayPanel}
      aria-label="家具与装修收纳盒"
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
                <span className={styles.layerBadge}>墙纸</span>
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
                    {active ? "当前墙纸" : "应用墙纸"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.trayPrimaryBtn}
                    disabled={Boolean(buyingKey) || fish < wp.price}
                    onClick={() => onBuyEntry("wall", wp.id, wp.name, wp.price)}
                  >
                    {isBuying ? "购买中..." : `🐟 ${wp.price} 购买`}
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
                <span className={styles.layerBadge}>地板</span>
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
                    {active ? "当前地板" : "应用地板"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.trayPrimaryBtn}
                    disabled={Boolean(buyingKey) || fish < fl.price}
                    onClick={() => onBuyEntry("floor", fl.id, fl.name, fl.price)}
                  >
                    {isBuying ? "购买中..." : `🐟 ${fl.price} 购买`}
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
            ? "可上桌"
            : spec.layer === "wall"
              ? "墙面"
              : spec.layer === "rug"
                ? "地毯"
                : "地面";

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
                    {isBuying ? "购买中..." : `🐟 ${spec.price} 购买`}
                  </button>
                ) : placedItem ? (
                  <>
                    <button
                      type="button"
                      className={styles.trayPlacedBtn}
                      onClick={() => onSelectPlacedItem(placedItem)}
                    >
                      已摆 · 选中
                    </button>
                    <button
                      type="button"
                      className={styles.trayStashMiniBtn}
                      onClick={() => onStashItem(placedItem.id)}
                    >
                      收回
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className={styles.trayPrimaryBtn}
                    onClick={() => onQuickPlace(kind)}
                  >
                    拖放 · 点击摆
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
