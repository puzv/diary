"use client";

import type React from "react";
import { useMemo } from "react";

import { GachaCardMiniThumb } from "@/components/companion/gacha-card-art";
import { NookBoosterPackSvg } from "@/components/companion/nook-cat-art";
import { SlidingTabs } from "@/components/moments/sliding-tabs";
import {
  CAT_CARD_POOL,
  CAT_STYLE_META,
  FLOORINGS,
  type FlooringId,
  type NookInventory,
  type NookItemKind,
  type NookPlacedItem,
  type NookRoomState,
  type OwnedCompanionCat,
  type RoamingCatSpec,
  STAMP_PACK_COST,
  WALLPAPERS,
  type WallpaperId,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import { NookTrayDrawer } from "./nook-tray-drawer";

export type WorkbenchTab = "packs" | "decor" | "notes";

type NookWorkbenchProps = {
  activeTab: WorkbenchTab;
  onTabChange: (tab: WorkbenchTab) => void;
  today: string;
  stamps: number;
  fish: number;
  unopenedPacks: number;
  cats: readonly OwnedCompanionCat[];
  roamingCatId: string | null;
  residentCat: RoamingCatSpec;
  pullingPack: boolean;
  equippingCatId: string | null;
  arranging: boolean;
  saveStatus: "idle" | "saving" | "saved" | "error";
  inventory: NookInventory;
  roomState: NookRoomState;
  buyingKey: string | null;
  onPullPack: (payMode: "pack" | "stamps") => void;
  onInspectCat: (cat: OwnedCompanionCat) => void;
  onEquipCat: (catId: string) => void;
  onToggleArrange: () => void;
  onApplyPreset: (preset: "read_corner" | "study_corner") => void;
  onClearRoom: () => void;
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

export function NookWorkbench({
  activeTab,
  onTabChange,
  today,
  stamps,
  fish,
  unopenedPacks,
  cats,
  roamingCatId,
  residentCat,
  pullingPack,
  equippingCatId,
  arranging,
  saveStatus,
  inventory,
  roomState,
  buyingKey,
  onPullPack,
  onInspectCat,
  onEquipCat,
  onToggleArrange,
  onApplyPreset,
  onClearRoom,
  onBuyEntry,
  onApplyWallpaper,
  onApplyFlooring,
  onSelectPlacedItem,
  onStashItem,
  onQuickPlace,
  onStartTrayDrag,
}: NookWorkbenchProps) {
  const stampProgress = Math.min(STAMP_PACK_COST, stamps);
  const stampPct = Math.round((stampProgress / STAMP_PACK_COST) * 100);
  const wallName = WALLPAPERS[roomState.wallpaperId]?.name ?? "暖米灰泥素墙";
  const floorName = FLOORINGS[roomState.flooringId]?.name ?? "浅橡木斜拼地板";

  const ownedByTemplate = useMemo(
    () => new Map(cats.map((cat) => [cat.templateCode, cat])),
    [cats],
  );

  const canPullFree = unopenedPacks > 0 && !pullingPack;
  const canPullStamps = stamps >= STAMP_PACK_COST && !pullingPack;

  function handlePackArtworkClick() {
    if (canPullFree) {
      onPullPack("pack");
    } else if (canPullStamps) {
      onPullPack("stamps");
    }
  }

  return (
    <section className={styles.workbench} aria-label="哈基米伴读工作台">
      <SlidingTabs
        as="nav"
        className={styles.wbTabs}
        activeSelector='[data-active="true"]'
        dependency={activeTab}
        aria-label="伴读工作台切换"
      >
        <button
          type="button"
          className={styles.wbTab}
          data-active={activeTab === "packs" ? "true" : "false"}
          onClick={() => onTabChange("packs")}
        >
          🃏 猫包与猫册
        </button>
        <button
          type="button"
          className={styles.wbTab}
          data-active={activeTab === "decor" ? "true" : "false"}
          onClick={() => onTabChange("decor")}
        >
          🛋️ 家具与小铺
        </button>
        <button
          type="button"
          className={styles.wbTab}
          data-active={activeTab === "notes" ? "true" : "false"}
          onClick={() => onTabChange("notes")}
        >
          📖 伴读手记
        </button>
      </SlidingTabs>

      {activeTab === "packs" ? (
        <div className={styles.wbBody}>
          {/* 3D Foil Booster Pack Pedestal */}
          <div className={styles.packHero}>
            <button
              type="button"
              className={styles.packVisualBtn}
              disabled={!canPullFree && !canPullStamps}
              onClick={handlePackArtworkClick}
              title={canPullFree || canPullStamps ? "拆开哈基米伴读猫包" : "印章攒满 7 枚即可兑一包"}
              aria-label="点击猫包拆开伴读猫包"
            >
              <NookBoosterPackSvg className={styles.packSvg} />
            </button>
            <div className={styles.packInfo}>
              <div className={styles.packHeaderRow}>
                <span className={styles.packTitle}>哈基米伴读猫包</span>
                <span className={styles.packCountBadge}>🎁 待拆 × {unopenedPacks}</span>
              </div>
              <p className={styles.packDesc}>
                封存着一只书房伴读小猫的收藏猫卡。写日记或每日来坐坐攒满 {STAMP_PACK_COST} 枚印章，就能再拆一包。
              </p>
              <div className={styles.stampProgressWrap}>
                <div className={styles.stampProgressMeta}>
                  <span>{STAMP_PACK_COST} 🐾 印章兑 1 包</span>
                  <span>
                    {stampProgress} / {STAMP_PACK_COST} 🐾
                  </span>
                </div>
                <div className={styles.stampTrack} aria-hidden="true">
                  <div className={styles.stampFill} style={{ width: `${stampPct}%` }} />
                </div>
              </div>
              <div className={styles.packActions}>
                <button
                  type="button"
                  className={styles.packPrimaryBtn}
                  disabled={!canPullFree}
                  onClick={() => onPullPack("pack")}
                >
                  {pullingPack
                    ? "准备猫包…"
                    : unopenedPacks > 0
                      ? `🎁 拆开猫包 (×${unopenedPacks})`
                      : "🎁 暂无待拆猫包"}
                </button>
                <button
                  type="button"
                  className={styles.packSecondaryBtn}
                  disabled={!canPullStamps}
                  onClick={() => onPullPack("stamps")}
                >
                  {STAMP_PACK_COST} 🐾 兑一包
                </button>
              </div>
            </div>
          </div>

          {/* Collectible Cat Binder */}
          <div className={styles.sectionHeader}>
            <span className={styles.sectionTitle}>猫咪图鉴卡册</span>
            <span className={styles.sectionMeta}>
              已收录 {cats.length} / {CAT_CARD_POOL.length}
            </span>
          </div>

          <div className={styles.binderGrid}>
            {CAT_CARD_POOL.map((tpl) => {
              const owned = ownedByTemplate.get(tpl.templateCode);
              const styleMeta = CAT_STYLE_META[tpl.artStyle];
              const isEquipped = Boolean(owned && roamingCatId === owned.id);
              const isEquipping = Boolean(owned && equippingCatId === owned.id);

              if (!owned) {
                return (
                  <div key={tpl.templateCode} className={styles.binderSlot}>
                    <div className={styles.binderCardTop}>
                      <span className={styles.rarityPill} data-rarity={tpl.rarity}>
                        {tpl.craftLabel}
                      </span>
                      <span className={styles.styleTag}>
                        {styleMeta.glyph} {styleMeta.label}
                      </span>
                    </div>
                    <div className={styles.binderThumbLocked} aria-hidden="true">
                      ❓
                    </div>
                    <div className={styles.binderName}>待结缘猫卡</div>
                    <div className={styles.binderSub}>拆开盲袋解锁 · {tpl.natureLabel}</div>
                  </div>
                );
              }

              return (
                <div
                  key={tpl.templateCode}
                  className={`${styles.binderCard} ${isEquipped ? styles.binderCardActive : ""}`}
                >
                  <div className={styles.binderCardTop}>
                    <span className={styles.rarityPill} data-rarity={owned.rarity}>
                      {tpl.craftLabel}
                    </span>
                    <span className={styles.styleTag}>
                      {styleMeta.glyph} {styleMeta.label}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={styles.binderThumb}
                    onClick={() => onInspectCat(owned)}
                    aria-label={`查看 ${owned.name} 的伴读猫卡`}
                  >
                    <GachaCardMiniThumb template={tpl} />
                  </button>
                  <div className={styles.binderNameRow}>
                    <span className={styles.binderName}>{owned.name}</span>
                    {owned.copies > 1 ? (
                      <span className={styles.copiesBadge}>★×{owned.copies}</span>
                    ) : null}
                  </div>
                  <div className={styles.binderSub}>
                    {owned.natureLabel} · {owned.solarTerm}
                  </div>
                  <div className={styles.binderActions}>
                    <button
                      type="button"
                      className={styles.binderTileBtn}
                      onClick={() => onInspectCat(owned)}
                    >
                      {owned.rarity === "N" || owned.rarity === "R" ? "🃏 猫卡" : "✨ 闪卡"}
                    </button>
                    <button
                      type="button"
                      className={`${styles.binderTileBtn} ${isEquipped ? styles.binderTileBtnActive : ""}`}
                      disabled={isEquipping}
                      onClick={() => onEquipCat(owned.id)}
                    >
                      {isEquipped ? "✓ 伴读中" : isEquipping ? "切换中…" : "🏡 进书房"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : activeTab === "decor" ? (
        <div className={styles.wbBody}>
          <div className={styles.decorBar}>
            <div className={styles.controlsGroup}>
              <button
                type="button"
                className={styles.presetBtn}
                data-active={arranging ? "true" : "false"}
                onClick={onToggleArrange}
              >
                {arranging ? "✓ 完成微调" : "✨ 开启网格拖拽"}
              </button>
              <button
                type="button"
                className={styles.presetBtn}
                data-active={roomState.activePreset === "read_corner" ? "true" : "false"}
                onClick={() => onApplyPreset("read_corner")}
              >
                阅读角
              </button>
              <button
                type="button"
                className={styles.presetBtn}
                data-active={roomState.activePreset === "study_corner" ? "true" : "false"}
                onClick={() => onApplyPreset("study_corner")}
              >
                写作角
              </button>
              <button type="button" className={styles.clearBtn} onClick={onClearRoom}>
                清空
              </button>
            </div>
            <span className={styles.saveStatus} data-state={saveStatus}>
              {saveStatus === "saving"
                ? "同步中…"
                : saveStatus === "saved"
                  ? "已保存"
                  : saveStatus === "error"
                    ? "同步异常"
                    : `已摆 ${roomState.placed.length} 件`}
            </span>
          </div>

          <NookTrayDrawer
            visible={true}
            embedded={true}
            inventory={inventory}
            roomState={roomState}
            fish={fish}
            buyingKey={buyingKey}
            onBuyEntry={onBuyEntry}
            onApplyWallpaper={onApplyWallpaper}
            onApplyFlooring={onApplyFlooring}
            onSelectPlacedItem={onSelectPlacedItem}
            onStashItem={onStashItem}
            onQuickPlace={onQuickPlace}
            onStartTrayDrag={onStartTrayDrag}
          />
        </div>
      ) : (
        <div className={styles.wbBody}>
          <div className={styles.notesList}>
            <article className={styles.noteCard}>
              <div className={styles.noteCardTitle}>今日伴读补给 · {today}</div>
              <p className={styles.noteCardDesc}>
                每天打开日记或来书房坐坐，自动攒下 <strong>+1 🐾 印章</strong> 与 <strong>+10 🐟 小鱼干</strong>。
                断更零惩罚，隔多久回来小猫都还在阳光里等你。
              </p>
              <div className={styles.noteMetricRow}>
                <span>印章：{stamps} 🐾</span>
                <span>小鱼干：{fish} 🐟</span>
                <span>卡包：{unopenedPacks} 🎁</span>
                <span>图鉴：{cats.length} / {CAT_CARD_POOL.length}</span>
              </div>
            </article>

            <article className={styles.noteCard}>
              <div className={styles.noteCardTitle}>当前书房与伴读小猫</div>
              <p className={styles.noteCardDesc}>
                墙纸「{wallName}」 · 地板「{floorName}」 · 屋内已摆 <strong>{roomState.placed.length}</strong> 件家具。
                当前伴读小猫 <strong>{residentCat.name}</strong>（{CAT_STYLE_META[residentCat.artStyle].label}）会自动绕开桌椅书柜，自己找云朵软垫打盹。
              </p>
            </article>

            <article className={`${styles.noteCard} ${styles.noteCardMuted}`}>
              <div className={styles.noteCardTitle}>第 3 阶段预告 · 街角猫咖与来信匣</div>
              <p className={styles.noteCardDesc}>
                后续将开放最多 3 只猫同窝串门、陪伴养成的「岁月鎏金 UR」卡框、街角猫咖寄养偶遇，以及久别重逢的猫爪错别字来信。
              </p>
            </article>
          </div>
        </div>
      )}
    </section>
  );
}
