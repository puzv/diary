"use client";

import type React from "react";
import { useMemo } from "react";

import { GachaCardMiniThumb } from "@/components/companion/gacha-card-art";
import { NookBoosterPackSvg } from "@/components/companion/nook-cat-art";
import { SlidingTabs } from "@/components/moments/sliding-tabs";
import {
  CAFE_COMBO_RECIPES,
  CAFE_EQUIP_META,
  CAFE_SIGNATURE_RECIPES,
  CAT_CARD_POOL,
  CAT_STYLE_META,
  type CafeEquipId,
  type CafeState,
  type CompanionLetter,
  FLOORINGS,
  type FlooringId,
  MAX_STUDY_CATS,
  type NookInventory,
  type NookItemKind,
  type NookPlacedItem,
  type NookRoomState,
  type OwnedCompanionCat,
  STAMP_PACK_COST,
  WALLPAPERS,
  type WallpaperId,
  canPromoteCat,
  getCatCraftDisplayLabel,
  getCatTemplate,
  getCatTierMeta,
  getUnlockedCafeRecipes,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import { NookTrayDrawer } from "./nook-tray-drawer";

export type WorkbenchTab = "packs" | "decor" | "notes";
export type HachimiScene = "study" | "cafe";

type NookWorkbenchProps = {
  scene: HachimiScene;
  activeTab: WorkbenchTab;
  onTabChange: (tab: WorkbenchTab) => void;
  today: string;
  stamps: number;
  fish: number;
  unopenedPacks: number;
  cats: readonly OwnedCompanionCat[];
  studyCatIds: readonly string[];
  cafeState: CafeState;
  letters: readonly CompanionLetter[];
  pullingPack: boolean;
  dispatchingCatId: string | null;
  upgradingEquipId: CafeEquipId | null;
  arranging: boolean;
  saveStatus: "idle" | "saving" | "saved" | "error";
  inventory: NookInventory;
  roomState: NookRoomState;
  buyingKey: string | null;
  onPullPack: (payMode: "pack" | "stamps") => void;
  onInspectCat: (cat: OwnedCompanionCat, openPromote?: boolean) => void;
  onDispatchCat: (catId: string, target: "study" | "cafe_auto" | "rest") => void;
  onUpgradeCafeEquip: (equipId: CafeEquipId) => void;
  onOpenLetter: (letterId: string) => void;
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
  scene,
  activeTab,
  onTabChange,
  today,
  stamps,
  fish,
  unopenedPacks,
  cats,
  studyCatIds,
  cafeState,
  letters,
  pullingPack,
  dispatchingCatId,
  upgradingEquipId,
  arranging,
  saveStatus,
  inventory,
  roomState,
  buyingKey,
  onPullPack,
  onInspectCat,
  onDispatchCat,
  onUpgradeCafeEquip,
  onOpenLetter,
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
  const studySet = useMemo(() => new Set(studyCatIds), [studyCatIds]);
  const barSet = useMemo(
    () => new Set(cafeState.barSlots.filter((id): id is string => Boolean(id))),
    [cafeState.barSlots],
  );

  const unlockedCafeRecipes = useMemo(
    () => getUnlockedCafeRecipes(cafeState.barSlots, cats),
    [cafeState.barSlots, cats],
  );
  const unlockedRecipeIds = useMemo(
    () => new Set(unlockedCafeRecipes.map((r) => r.id)),
    [unlockedCafeRecipes],
  );

  // Show owned cats' signature recipes + the 5 named dual-cat combo recipes (or starter preview if 0 cats)
  const displayCafeRecipes = useMemo(() => {
    const ownedSigRecipes =
      cats.length > 0
        ? cats
            .map((c) => CAFE_SIGNATURE_RECIPES.find((r) => r.reqTemplates[0] === c.templateCode))
            .filter((r): r is (typeof CAFE_SIGNATURE_RECIPES)[number] => Boolean(r))
        : CAFE_SIGNATURE_RECIPES.slice(0, 4);
    const activeCombos = unlockedCafeRecipes.filter((r) => r.combo);
    const comboList = [
      ...activeCombos,
      ...CAFE_COMBO_RECIPES.filter((c) => !activeCombos.some((a) => a.id === c.id)),
    ].slice(0, 4);
    return [...ownedSigRecipes, ...comboList];
  }, [cats, unlockedCafeRecipes]);

  const unreadLettersCount = useMemo(
    () => letters.filter((l) => l.unread || (!l.giftClaimed && l.giftFish > 0)).length,
    [letters],
  );

  const studyCatNames = useMemo(
    () =>
      studyCatIds
        .map((id) => cats.find((c) => c.id === id)?.name)
        .filter((n): n is string => Boolean(n)),
    [cats, studyCatIds],
  );
  const barCatNames = useMemo(
    () =>
      cafeState.barSlots
        .map((id) => (id ? cats.find((c) => c.id === id)?.name : undefined))
        .filter((n): n is string => Boolean(n)),
    [cafeState.barSlots, cats],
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
        dependency={`${activeTab}:${scene}`}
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
          {scene === "cafe" ? "🍵 特调与吧台" : "🛋️ 家具与小铺"}
        </button>
        <button
          type="button"
          className={styles.wbTab}
          data-active={activeTab === "notes" ? "true" : "false"}
          onClick={() => onTabChange("notes")}
        >
          📮 手记与来信
          {unreadLettersCount > 0 ? (
            <span className={styles.unreadBadge}>{unreadLettersCount}</span>
          ) : null}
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

          {/* Collectible Cat Binder + Stage 3 Dispatch & N -> UR Promotion */}
          <div className={styles.sectionHeader}>
            <span className={styles.sectionTitle}>猫咪图鉴 · N→UR 晋升</span>
            <span className={styles.sectionMeta}>
              书房 {studyCatIds.length}/{MAX_STUDY_CATS} · 吧台 {barSet.size}/2
            </span>
          </div>

          <div className={styles.binderGrid}>
            {CAT_CARD_POOL.map((tpl) => {
              const owned = ownedByTemplate.get(tpl.templateCode);
              const styleMeta = CAT_STYLE_META[tpl.artStyle];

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

              const inStudy = studySet.has(owned.id);
              const inCafe = barSet.has(owned.id);
              const loc = inStudy ? "study" : inCafe ? "cafe" : "rest";
              const tier = getCatTierMeta(owned);
              const ready = canPromoteCat(owned, fish);
              const bondPct = Math.min(100, Math.round((owned.affection / Math.max(1, tier.nextBond)) * 100));
              const isBusy = dispatchingCatId === owned.id;
              const craftDisplay = getCatCraftDisplayLabel(owned.rarity, owned.craft, owned.hasWaxSeal);

              return (
                <div
                  key={tpl.templateCode}
                  className={`${styles.binderCard} ${inStudy ? styles.binderCardActive : ""} ${
                    inCafe ? styles.binderCardCafe : ""
                  } ${ready ? styles.binderCardReady : ""}`}
                >
                  <div className={styles.binderCardTop}>
                    <span className={styles.rarityPill} data-rarity={owned.rarity}>
                      {craftDisplay}
                    </span>
                    <span className={styles.locChip} data-loc={loc}>
                      {inStudy ? "🏡 书房" : inCafe ? "☕ 吧台" : "🛋️ 休息"}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`${styles.binderThumb} ${owned.rarity === "UR" ? styles.binderThumbUr : ""}`}
                    onClick={() => onInspectCat(owned, false)}
                    aria-label={`查看 ${owned.name} 的伴读猫卡`}
                  >
                    <GachaCardMiniThumb template={tpl} craftOverride={owned.craft} />
                  </button>
                  <div className={styles.binderNameRow}>
                    <span className={styles.binderName}>
                      {owned.name}
                      {owned.hasWaxSeal ? " 🐾" : ""}
                    </span>
                    {owned.copies > 1 ? (
                      <span className={styles.copiesBadge}>★×{owned.copies}</span>
                    ) : null}
                  </div>
                  <div className={styles.binderBondWrap}>
                    <div className={styles.binderBondMeta}>
                      <span>
                        {ready ? "✨ 可晋升！" : owned.hasWaxSeal ? "🐾 传世满阶" : "💛 好感"}
                      </span>
                      <span>
                        {Math.min(tier.nextBond, owned.affection)}/{tier.nextBond}
                      </span>
                    </div>
                    <div className={styles.binderBondTrack} aria-hidden="true">
                      <div className={styles.binderBondFill} style={{ width: `${bondPct}%` }} />
                    </div>
                  </div>
                  <div className={styles.binderActions}>
                    <button
                      type="button"
                      className={`${styles.binderTileBtn} ${ready ? styles.binderTileBtnPromoReady : ""}`}
                      onClick={() => onInspectCat(owned, true)}
                    >
                      {ready ? "✨晋升" : "晋升"}
                    </button>
                    <button
                      type="button"
                      className={`${styles.binderTileBtn} ${inStudy ? styles.binderTileBtnActive : ""}`}
                      disabled={isBusy}
                      onClick={() => onDispatchCat(owned.id, inStudy ? "rest" : "study")}
                    >
                      {inStudy ? "✓书房" : "去书房"}
                    </button>
                    <button
                      type="button"
                      className={`${styles.binderTileBtn} ${inCafe ? styles.binderTileBtnCafeActive : ""}`}
                      disabled={isBusy}
                      onClick={() => onDispatchCat(owned.id, inCafe ? "rest" : "cafe_auto")}
                    >
                      {inCafe ? "✓吧台" : "上吧台"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : activeTab === "decor" ? (
        scene === "cafe" ? (
          <div className={styles.wbBody}>
            <div className={styles.sectionHeader}>
              <span className={styles.sectionTitle}>🍵 当前吧台特调 & 搭档联名</span>
              <span className={styles.sectionMeta}>当前供应 {unlockedCafeRecipes.length} 款</span>
            </div>

            <div className={styles.cafeRecipeGrid}>
              {displayCafeRecipes.map((rec) => {
                const isActive = unlockedRecipeIds.has(rec.id);
                const reqNames = rec.universalDual
                  ? "任意双猫搭档"
                  : rec.reqTemplates
                      .map((code) => {
                        const owned = ownedByTemplate.get(code);
                        return owned ? owned.name : getCatTemplate(code).defaultName;
                      })
                      .join(" + ");
                return (
                  <div
                    key={rec.id}
                    className={styles.cafeRecipeCard}
                    data-combo={rec.combo ? "true" : "false"}
                    data-active={isActive ? "true" : "false"}
                  >
                    <div className={styles.cafeRecipeTop}>
                      <span className={styles.cafeRecipeName}>
                        {rec.icon} {rec.name}
                      </span>
                      <span className={styles.cafeRecipeStatus} data-active={isActive ? "true" : "false"}>
                        {isActive ? "供应中" : "需上吧台"}
                      </span>
                    </div>
                    <div className={styles.cafeRecipeSub}>
                      <span>
                        {rec.combo ? "★ " : ""}
                        {reqNames}
                      </span>
                      <span>{rec.tags.join("·")}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={styles.sectionHeader} style={{ marginTop: 4 }}>
              <span className={styles.sectionTitle}>✨ 吧台器物升级（提升小鱼干收益）</span>
            </div>

            <div className={styles.cafeEquipList}>
              {CAFE_EQUIP_META.map((eq) => {
                const lv = cafeState.equipLevels[eq.id];
                const cost = lv === 1 ? eq.costs[1] : lv === 2 ? eq.costs[2] : 0;
                const busy = upgradingEquipId === eq.id;
                return (
                  <div key={eq.id} className={styles.cafeEquipRow}>
                    <div className={styles.cafeEquipInfo}>
                      <div className={styles.cafeEquipTitle}>
                        <span>{eq.name}</span>
                        <span className={styles.cafeLvPill}>{eq.levelNames[lv - 1]}</span>
                      </div>
                      <div className={styles.cafeEquipDesc}>{eq.desc}</div>
                    </div>
                    <button
                      type="button"
                      className={styles.cafeUpgradeBtn}
                      disabled={lv >= 3 || fish < cost || busy || upgradingEquipId !== null}
                      onClick={() => onUpgradeCafeEquip(eq.id)}
                    >
                      {lv >= 3 ? "✓ 满级" : busy ? "升级中…" : `升级 -${cost}🐟`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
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
        )
      ) : (
        <div className={styles.wbBody}>
          {/* Top: Paw-Print Typo Postcard Inbox */}
          <div className={styles.sectionHeader}>
            <span className={styles.sectionTitle}>📮 猫爪错别字来信匣</span>
            <span className={styles.sectionMeta}>初遇 · 重逢 · 装裱火漆信</span>
          </div>

          {letters.length === 0 ? (
            <article className={`${styles.noteCard} ${styles.noteCardMuted}`}>
              <div className={styles.noteCardTitle}>信箱暂时空空的</div>
              <p className={styles.noteCardDesc}>
                拆开猫包结缘第一只伴读小猫后，它会按着小爪印给你寄来第一封问候明信片，随信还附赠小鱼干哦。
              </p>
            </article>
          ) : (
            <div className={styles.letterList}>
              {letters.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className={styles.letterItem}
                  data-unread={l.unread ? "true" : "false"}
                  onClick={() => onOpenLetter(l.id)}
                >
                  <div className={styles.letterTop}>
                    <span className={styles.letterTitleText}>
                      {l.unread ? "🔴 " : ""}
                      {l.title}
                    </span>
                    <span className={styles.letterTag}>{l.tag}</span>
                  </div>
                  <div className={styles.letterPreview}>{l.body.replace(/\n+/g, " ")}</div>
                  <div className={styles.letterMeta}>
                    <span>🐾 {l.fromCatName}</span>
                    <span>
                      {l.giftClaimed || l.giftFish <= 0 ? "已收赠礼" : `🎁 附赠 +${l.giftFish} 🐟`}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Bottom: Preserved Daily Supply & Study/Cafe Notes */}
          <div className={styles.notesList}>
            <article className={styles.noteCard}>
              <div className={styles.noteCardTitle}>今日伴读补给 · {today}</div>
              <p className={styles.noteCardDesc}>
                每天打开日记或来书房坐坐，自动攒下 <strong>+1 🐾 印章</strong>、<strong>+10 🐟 小鱼干</strong>
                与书房在岗小猫 <strong>+8 💛 好感</strong>；每日首次发布日记再送书房小猫 <strong>+15 💛</strong>。
              </p>
              <div className={styles.noteMetricRow}>
                <span>印章：{stamps} 🐾</span>
                <span>小鱼干：{fish} 🐟</span>
                <span>卡包：{unopenedPacks} 🎁</span>
                <span>图鉴：{cats.length} / {CAT_CARD_POOL.length}</span>
              </div>
            </article>

            <article className={styles.noteCard}>
              <div className={styles.noteCardTitle}>当前书房与街角猫咖</div>
              <p className={styles.noteCardDesc}>
                墙纸「{wallName}」 · 地板「{floorName}」 · 屋内已摆 <strong>{roomState.placed.length}</strong> 件家具。
                书房伴读：{studyCatNames.length > 0 ? studyCatNames.join(" · ") : "暂空"}；
                猫咖吧台：{barCatNames.length > 0 ? barCatNames.join(" · ") : "暂空"}（猫咖只赚小鱼干，好感专注书房陪伴）。
              </p>
            </article>
          </div>
        </div>
      )}
    </section>
  );
}
