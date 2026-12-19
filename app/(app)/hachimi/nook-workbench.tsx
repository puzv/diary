"use client";

import React, { useMemo } from "react";

import {
  CAFE_COMBO_RECIPES,
  CAFE_EQUIP_META,
  CAFE_SIGNATURE_RECIPES,
  type CafeEquipId,
  type CafeState,
  type OwnedCompanionCat,
  getCatTemplate,
  getUnlockedCafeRecipes,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import { NookIcon } from "./nook-moments";

export type HachimiScene = "study" | "cafe";

/**
 * Horizontal Back-Bar Recipe & Equipment Tray for Cafe Mode (`scene === "cafe"`),
 * matching the non-occluding horizontal Atelier Rail spatial pattern.
 */
export function NookCafeBackbarRail({
  visible,
  cats,
  cafeState,
  fish,
  upgradingEquipId,
  onUpgradeCafeEquip,
  onClose,
}: {
  visible: boolean;
  cats: readonly OwnedCompanionCat[];
  cafeState: CafeState;
  fish: number;
  upgradingEquipId: CafeEquipId | null;
  onUpgradeCafeEquip: (equipId: CafeEquipId) => void;
  onClose: () => void;
}) {
  const ownedByTemplate = useMemo(
    () => new Map(cats.map((cat) => [cat.templateCode, cat])),
    [cats],
  );

  const unlockedCafeRecipes = useMemo(
    () => getUnlockedCafeRecipes(cafeState.barSlots, cats),
    [cafeState.barSlots, cats],
  );
  const unlockedRecipeIds = useMemo(
    () => new Set(unlockedCafeRecipes.map((r) => r.id)),
    [unlockedCafeRecipes],
  );

  const displayCafeRecipes = useMemo(() => {
    const activeSigIds = new Set(
      unlockedCafeRecipes.filter((r) => !r.combo).map((r) => r.id),
    );
    const activeSigs = unlockedCafeRecipes.filter((r) => !r.combo);
    const extraOwnedSigs =
      cats.length > 0
        ? cats
            .map((c) => CAFE_SIGNATURE_RECIPES.find((r) => r.reqTemplates[0] === c.templateCode))
            .filter(
              (r): r is (typeof CAFE_SIGNATURE_RECIPES)[number] =>
                r != null && !activeSigIds.has(r.id),
            )
            .slice(0, 6)
        : CAFE_SIGNATURE_RECIPES.slice(0, 4);
    const activeCombos = unlockedCafeRecipes.filter((r) => r.combo);
    const comboList = [
      ...activeCombos,
      ...CAFE_COMBO_RECIPES.filter((c) => !activeCombos.some((a) => a.id === c.id)),
    ].slice(0, 4);
    return [...activeSigs, ...extraOwnedSigs, ...comboList];
  }, [cats, unlockedCafeRecipes]);

  if (!visible) return null;

  return (
    <aside className={styles.atelierSheet} data-lit-card="" aria-label="街角猫咖特调与器物升级">
      <div className={styles.atelierTopBar}>
        <div className={styles.atelierLeftGroup}>
          <span className={styles.cafeRailTitle}>吧台特调单与器物升级</span>
          <span className={styles.cafeRailMeta}>当前供应 {unlockedCafeRecipes.length} 款特调</span>
        </div>
        <button type="button" className={styles.atelierCloseBtn} onClick={onClose}>
          <NookIcon name="close" size={13} />
          <span>收起</span>
        </button>
      </div>

      <div className={styles.cafeRailSplit}>
        <div className={styles.cafeEquipRowGrid}>
          {CAFE_EQUIP_META.map((eq) => {
            const lv = cafeState.equipLevels[eq.id];
            const cost = lv === 1 ? eq.costs[1] : lv === 2 ? eq.costs[2] : 0;
            const busy = upgradingEquipId === eq.id;
            return (
              <div key={eq.id} className={styles.cafeEquipCard} data-lit-card="">
                <div className={styles.cafeEquipTitle}>
                  <span>{eq.name}</span>
                  <span className={styles.cafeLvPill}>{eq.levelNames[lv - 1]}</span>
                </div>
                <div className={styles.cafeEquipDesc}>{eq.desc}</div>
                <button
                  type="button"
                  className={styles.cafeUpgradeBtn}
                  disabled={lv >= 3 || fish < cost || busy || upgradingEquipId !== null}
                  onClick={() => onUpgradeCafeEquip(eq.id)}
                >
                  {lv >= 3 ? "已满级" : busy ? "升级中…" : `升级 (-${cost})`}
                </button>
              </div>
            );
          })}
        </div>

        <div className={styles.atelierRail}>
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
                data-lit-card=""
              >
                <div className={styles.cafeRecipeTop}>
                  <span className={styles.cafeRecipeName}>{rec.name}</span>
                  <span className={styles.cafeRecipeStatus} data-active={isActive ? "true" : "false"}>
                    {isActive ? "供应中" : "需上岗"}
                  </span>
                </div>
                <div className={styles.cafeRecipeSub}>
                  <span>{reqNames}</span>
                  <span>{rec.tags.join("·")}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
