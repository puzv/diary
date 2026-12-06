"use client";

import type React from "react";

import { NookBoosterPackSvg, NookCatPortraitSvg } from "@/components/companion/nook-cat-art";
import { SlidingTabs } from "@/components/moments/sliding-tabs";
import {
  FLOORINGS,
  type FlooringId,
  type NookInventory,
  type NookItemKind,
  type NookPlacedItem,
  type NookRoomState,
  type RoamingCatSpec,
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
  residentCat: RoamingCatSpec;
  arranging: boolean;
  saveStatus: "idle" | "saving" | "saved" | "error";
  inventory: NookInventory;
  roomState: NookRoomState;
  buyingKey: string | null;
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
  onPetResidentCat: () => void;
};

const UPCOMING_BINDER_SLOTS = [
  {
    id: "slot-journal",
    styleName: "手账淡彩",
    foilTag: "纸纹 / 烫银闪",
    desc: "钢笔淡彩花色猫卡，细腻水彩肌理",
    glyph: "✒️",
  },
  {
    id: "slot-pixel",
    styleName: "复古像素",
    foilTag: "全息镭射闪",
    desc: "抽到即以像素小猫形态漫步手绘书房",
    glyph: "👾",
  },
  {
    id: "slot-collage",
    styleName: "手作剪纸",
    foilTag: "鎏金浮雕 UR",
    desc: "撕纸拼贴白边质感，打破次元壁陪伴",
    glyph: "✂️",
  },
] as const;

export function NookWorkbench({
  activeTab,
  onTabChange,
  today,
  stamps,
  fish,
  unopenedPacks,
  residentCat,
  arranging,
  saveStatus,
  inventory,
  roomState,
  buyingKey,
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
  onPetResidentCat,
}: NookWorkbenchProps) {
  const stampProgress = Math.min(7, stamps);
  const stampPct = Math.round((stampProgress / 7) * 100);
  const wallName = WALLPAPERS[roomState.wallpaperId]?.name ?? "暖米灰泥素墙";
  const floorName = FLOORINGS[roomState.flooringId]?.name ?? "浅橡木斜拼地板";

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
          {/* Booster Pack Pedestal */}
          <div className={styles.packHero}>
            <div className={styles.packVisual}>
              <NookBoosterPackSvg className={styles.packSvg} />
            </div>
            <div className={styles.packInfo}>
              <div className={styles.packHeaderRow}>
                <span className={styles.packTitle}>猫咪盲袋卡包台</span>
                <span className={styles.packCountBadge}>🎁 待拆 × {unopenedPacks}</span>
              </div>
              <p className={styles.packDesc}>
                第 2 阶段开启撕包抽卡演出；你的初遇猫包已完整保留，后续每攒满 7 枚 🐾 印章可再抽 1 包。
              </p>
              <div className={styles.stampProgressWrap}>
                <div className={styles.stampProgressMeta}>
                  <span>下包印章进度</span>
                  <span>{stampProgress} / 7 🐾</span>
                </div>
                <div className={styles.stampTrack} aria-hidden="true">
                  <div className={styles.stampFill} style={{ width: `${stampPct}%` }} />
                </div>
              </div>
              <div className={styles.packStageHint}>
                ✨ 即将上线：物理撕封铝塑包 · 3D 视差镭射闪卡
              </div>
            </div>
          </div>

          {/* Cat Collection Binder Preview */}
          <div className={styles.sectionHeader}>
            <span className={styles.sectionTitle}>猫咪图鉴卡册</span>
            <span className={styles.sectionMeta}>支持多画风进屋漫游</span>
          </div>

          <div className={styles.binderGrid}>
            <div className={`${styles.binderCard} ${styles.binderCardActive}`}>
              <div className={styles.binderCardTop}>
                <span className={styles.rarityTag}>试住</span>
                <span className={styles.styleTag}>手账淡彩</span>
              </div>
              <div className={styles.binderPortrait}>
                <NookCatPortraitSvg size={50} />
              </div>
              <div className={styles.binderName}>{residentCat.name}</div>
              <div className={styles.binderSub}>{residentCat.natureLabel}</div>
              <button type="button" className={styles.binderActionBtn} onClick={onPetResidentCat}>
                💛 摸摸头
              </button>
            </div>

            {UPCOMING_BINDER_SLOTS.map((slot) => (
              <div key={slot.id} className={styles.binderSlot}>
                <div className={styles.binderCardTop}>
                  <span className={styles.slotBadge}>{slot.foilTag}</span>
                </div>
                <div className={styles.slotGlyph} aria-hidden="true">
                  {slot.glyph}
                </div>
                <div className={styles.binderName}>{slot.styleName}</div>
                <div className={styles.binderSub}>{slot.desc}</div>
              </div>
            ))}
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
              </div>
            </article>

            <article className={styles.noteCard}>
              <div className={styles.noteCardTitle}>当前书房装扮</div>
              <p className={styles.noteCardDesc}>
                墙纸「{wallName}」 · 地板「{floorName}」 · 屋内已摆 <strong>{roomState.placed.length}</strong> 件家具。
                试住小猫 <strong>{residentCat.name}</strong> 会自动绕开桌椅书柜，自己找云朵软垫打盹。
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
