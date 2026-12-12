"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { GachaRevealModal } from "@/components/companion/holo-cat-card";
import { NookThumbSvg } from "@/components/companion/nook-decor-art";
import { useThemeMode } from "@/components/edition/edition";
import type { CompanionSummary } from "@/lib/companion-data";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import { type NookItemKind, STAMP_PACK_COST, raycastStudyFloor } from "@/lib/nook-catalog";
import { CafeBarStage } from "./cafe-bar-stage";
import { HachimiMobileDock } from "./hachimi-mobile-dock";
import styles from "./hachimi.module.css";
import {
  type ArchiveInsertPayload,
  type CompendiumTab,
  NookCompendiumBook,
} from "./nook-compendium-book";
import { NookDeskCurios } from "./nook-desk-curios";
import { NookHudBar } from "./nook-hud-bar";
import { NookLettersDesk } from "./nook-letters-desk";
import { NookStage } from "./nook-stage";
import { NookTrayDrawer } from "./nook-tray-drawer";
import { type HachimiScene, NookCafeBackbarRail } from "./nook-workbench";
import { useStudyCats } from "./use-companion-cat";
import { useHachimiCompanion } from "./use-hachimi-companion";
import { type ActiveHachimiModule, useHachimiRoom } from "./use-hachimi-room";
import { useNookCamera } from "./use-nook-camera";
import { useNookDrag } from "./use-nook-drag";

export function HachimiShell({
  userId,
  initial,
}: {
  userId: string;
  initial: CompanionSummary;
}) {
  const { theme } = useThemeMode();
  const isDark = theme === "dark";

  const [fish, setFish] = useState(initial.fish);
  const [sandboxMode, setSandboxMode] = useState(false);
  const [scene, setScene] = useState<HachimiScene>("study");
  const [activeModule, setActiveModule] = useState<ActiveHachimiModule>("none");
  const [desktopCuriosOpen, setDesktopCuriosOpen] = useState(true);
  const [bookInitialTab, setBookInitialTab] = useState<CompendiumTab>("binder");
  const [archiveInsert, setArchiveInsert] = useState<ArchiveInsertPayload | null>(null);
  const [, setFocusCatCode] = useState<string | undefined>(undefined);

  const handleCloseModule = useCallback(() => {
    setActiveModule("none");
    setArchiveInsert(null);
  }, []);

  const handleOpenBook = useCallback((tab: CompendiumTab = "binder") => {
    setBookInitialTab(tab);
    setArchiveInsert(null);
    setActiveModule("book");
  }, []);

  const handleClearArchiveInsert = useCallback(() => {
    setArchiveInsert(null);
  }, []);

  const [toast, setToast] = useState<{ msg: string; tone: "neutral" | "ok" | "error" } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string, tone: "neutral" | "ok" | "error" = "neutral") => {
    setToast({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const {
    inventory,
    setInventory,
    roomState,
    setRoomState,
    roomStateRef,
    setSelectedId,
    selectedItem,
    saveStatus,
    buyingKey,
    commitRoomState,
    selectPlacedItem,
    clearSelection,
    toggleLampLit,
    handleBuyEntry,
    applyPreset,
    clearRoom,
    applyWallpaper,
    applyFlooring,
    flipSelectedItem,
    saveWallNoteText,
    stashItemById,
    quickPlaceFromTray,
  } = useHachimiRoom({
    initialInventory: initial.inventory,
    initialRoomState: initial.roomState,
    sandboxMode,
    fish,
    setFish,
    setScene,
    setActiveModule,
    showToast,
  });

  const {
    stamps,
    setStamps,
    unopenedPacks,
    setUnopenedPacks,
    cats,
    studyCatIds,
    cafeState,
    letters,
    nowMs,
    pullingPack,
    dispatchingCatId,
    promoteBusy,
    renameBusy,
    cafeBusy,
    upgradingEquipId,
    claimingLetterGift,
    tearModal,
    setTearModal,
    liveTearCat,
    studyOwnedCats,
    displayStudyCats,
    cafeJar,
    unreadLettersCount,
    promotableCount,
    feedMetaBadge,
    feedDisabled,
    runFeedStudy,
    handlePullPack,
    handleDispatchCat,
    handlePromoteCat,
    handleRenameCat,
    handleServeCafeRecipe,
    handleAdvanceCafeRegular,
    handleClaimCafeJar,
    handleUpgradeCafeEquip,
    handleMarkLetterRead,
    handleClaimLetterGift,
    handleEnterSandbox,
    handleExitSandbox,
    handleBoostSandbox,
    handleResetSandboxCooldowns,
  } = useHachimiCompanion({
    initial,
    sandboxMode,
    setSandboxMode,
    fish,
    setFish,
    inventory,
    setInventory,
    roomStateRef,
    setRoomState,
    setScene,
    setFocusCatCode,
    showToast,
  });

  const arranging = scene === "study" && activeModule === "atelier";
  const stageTapHandlerRef = useRef<(clientX: number, clientY: number) => void>(() => {});

  const {
    stageRef,
    isMobileImmersive,
    zoomMode,
    selectZoomMode,
    camera3D,
    camera3DRef,
    subscribeCamera,
    syncCameraNow,
    activePreset: activeCameraPreset,
    selectCameraPreset,
    setAutoLookCeiling,
    nudgeYaw,
    canPan,
    panThumbRatio,
    onStagePointerDown,
    onStagePointerMove,
    onStagePointerLeave,
  } = useNookCamera({
    disabled:
      Boolean(tearModal) ||
      activeModule === "book" ||
      activeModule === "letters" ||
      scene !== "study",
    immersiveStudy: scene === "study",
    arranging,
    desktopCuriosOpen,
    onBackgroundTap: clearSelection,
    onStageTap: useCallback((clientX: number, clientY: number) => {
      stageTapHandlerRef.current(clientX, clientY);
    }, []),
  });

  const {
    registerCatGroupRef,
    registerCatRigHandle,
    visual: catsVisual,
    fxItems,
    dustPuffs,
    tapRipples,
    petCat,
    summonCatToFloor,
    triggerTeaser,
    animateFeedStudy,
  } = useStudyCats({
    cats: displayStudyCats,
    placed: roomState.placed,
    camera3DRef,
    showToast,
  });

  const handleFeedStudy = useCallback(() => {
    void runFeedStudy(animateFeedStudy);
  }, [animateFeedStudy, runFeedStudy]);

  useEffect(() => {
    stageTapHandlerRef.current = (clientX: number, clientY: number) => {
      if (arranging || scene !== "study") return;
      const stageEl = stageRef.current;
      if (!stageEl) return;
      const rect = stageEl.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const hit = raycastStudyFloor(sx, sy, camera3DRef.current, false);
      if (!hit) return;
      summonCatToFloor(hit.gx, hit.gy);
    };
  }, [arranging, camera3DRef, scene, stageRef, summonCatToFloor]);

  const { dragUi, startMoveDrag, startTrayDrag } = useNookDrag({
    arranging,
    ownedItems: inventory.ownedItems,
    roomStateRef,
    stageRef,
    camera3DRef,
    setRoomState,
    commitRoomState,
    onSelectPlacedItem: selectPlacedItem,
    onToggleLampLit: toggleLampLit,
    onTapBowl: handleFeedStudy,
    onEdgeYaw: nudgeYaw,
    onCeilingDragChange: setAutoLookCeiling,
    showToast,
  });

  const mobileCatStatusText = useMemo(() => {
    const stageCopy = HACHIMI_STUDY_UI_COPY.stage;
    if (arranging) {
      return saveStatus === "saving" ? stageCopy.savingHint : stageCopy.arrangingHint;
    }
    if (cats.length === 0) {
      return `${displayStudyCats[0]?.name ?? "糯米"} · ${stageCopy.catStatusPreviewSuffix}`;
    }
    if (displayStudyCats.length === 0) {
      return stageCopy.catStatusEmptyStudy;
    }
    if (displayStudyCats.length > 1) {
      return `${displayStudyCats.map((c) => c.name).join(" · ")}（${displayStudyCats.length} 只）`;
    }
    const lead = displayStudyCats[0];
    const vis = catsVisual.byId[lead.id];
    if (vis?.eyeState === "happy" && vis.pose !== "play") {
      return `${lead.name} · ${stageCopy.catStatusPurring}`;
    }
    const poseLabel =
      vis?.pose === "sleep"
        ? stageCopy.catPoses.sleep
        : vis?.pose === "eat"
          ? stageCopy.catPoses.eat
          : vis?.pose === "play"
            ? stageCopy.catPoses.play
            : vis?.pose === "groom"
              ? stageCopy.catPoses.groom
              : vis?.pose === "stretch"
                ? stageCopy.catPoses.stretch
                : vis?.pose === "walk"
                  ? stageCopy.catPoses.walk
                  : stageCopy.catPoses.sit;
    return `${lead.name} · ${poseLabel}`;
  }, [arranging, cats.length, catsVisual.byId, displayStudyCats, saveStatus]);

  const handleSwitchScene = useCallback(
    (nextScene: HachimiScene) => {
      setScene(nextScene);
      setSelectedId(null);
      setActiveModule((prev) => (prev === "atelier" ? "none" : prev));
    },
    [setSelectedId],
  );

  const handleToggleModule = useCallback(
    (mod: Exclude<ActiveHachimiModule, "none">) => {
      setActiveModule((prev) => {
        const next = prev === mod ? "none" : mod;
        if (next !== "atelier") {
          setSelectedId(null);
        }
        return next;
      });
    },
    [setSelectedId],
  );

  const handleStartTrayDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, kind: NookItemKind) => {
      if (!arranging) {
        setScene("study");
        setActiveModule("atelier");
      }
      startTrayDrag(e, kind);
    },
    [arranging, startTrayDrag],
  );

  const canPullAnother = unopenedPacks > 0 || stamps >= STAMP_PACK_COST;
  const nextPullLabel =
    unopenedPacks > 0 ? "再拆一包" : `${STAMP_PACK_COST} 印章兑一包`;

  return (
    <main
      className={styles.shell}
      data-arranging={arranging ? "true" : "false"}
      data-hachimi-immersive={scene === "study" ? "true" : "false"}
      data-curios-open={desktopCuriosOpen ? "true" : "false"}
      data-lit-scope=""
    >
      <div className={styles.atelierDeskWrap}>
        <NookHudBar
          userId={userId}
          today={initial.today}
          newlyCheckedIn={initial.newlyCheckedIn}
          scene={scene}
          studyCatCount={studyOwnedCats.length}
          cafeJarFish={cafeJar.totalFish}
          stamps={stamps}
          fish={fish}
          unopenedPacks={unopenedPacks}
          sandboxMode={sandboxMode}
          mobileImmersive={scene === "study"}
          desktopCuriosOpen={desktopCuriosOpen}
          onToggleDesktopCurios={() => setDesktopCuriosOpen((prev) => !prev)}
          onSwitchScene={handleSwitchScene}
          onOpenCompendium={() => handleOpenBook(unopenedPacks > 0 ? "altar" : "binder")}
          onEnterSandbox={handleEnterSandbox}
          onExitSandbox={handleExitSandbox}
          onBoostSandbox={handleBoostSandbox}
          onResetSandboxCooldowns={handleResetSandboxCooldowns}
          onConverted={(res) => {
            setStamps(res.stamps);
            setFish(res.fish);
            setUnopenedPacks(res.unopenedPacks);
          }}
          showToast={showToast}
        />

        <div className={styles.atelierDeskGrid}>
          <div className={styles.primaryStageCol}>
            {scene === "study" ? (
              <NookStage
                stageRef={stageRef}
                registerCatGroupRef={registerCatGroupRef}
                registerCatRigHandle={registerCatRigHandle}
                roomState={roomState}
                displayCats={displayStudyCats}
                hasOwnedCats={cats.length > 0}
                studyCatCount={studyOwnedCats.length}
                unopenedPacks={unopenedPacks}
                catsVisual={catsVisual}
                fxItems={fxItems}
                dustPuffs={dustPuffs}
                tapRipples={tapRipples}
                isDark={isDark}
                arranging={arranging}
                saveStatus={saveStatus}
                camera3D={camera3D}
                subscribeCamera={subscribeCamera}
                syncCameraNow={syncCameraNow}
                activeCameraPreset={activeCameraPreset}
                onSelectCameraPreset={selectCameraPreset}
                canPan={canPan}
                panThumbRatio={panThumbRatio}
                selectedItem={selectedItem}
                dragUi={dragUi}
                toast={toast}
                onSwitchScene={handleSwitchScene}
                onStagePointerDown={onStagePointerDown}
                onStagePointerMove={onStagePointerMove}
                onStagePointerLeave={onStagePointerLeave}
                onClearSelection={clearSelection}
                onStartMoveDrag={startMoveDrag}
                onToggleLampLit={toggleLampLit}
                onFlipItem={flipSelectedItem}
                onStashItem={stashItemById}
                onSaveWallNote={saveWallNoteText}
                onPetCat={petCat}
                onQuickOpenPack={() => {
                  void handlePullPack("pack");
                }}
              />
            ) : (
              <CafeBarStage
                cats={cats}
                studyCatCount={studyOwnedCats.length}
                cafeState={cafeState}
                nowMs={nowMs}
                isDark={isDark}
                busy={cafeBusy}
                toast={toast}
                onSwitchScene={handleSwitchScene}
                onAssignBarSlot={(slotIdx, catId) => {
                  void handleDispatchCat(catId, slotIdx === 0 ? "cafe_0" : "cafe_1");
                }}
                onServeRecipe={(recipeId) => {
                  void handleServeCafeRecipe(recipeId);
                }}
                onAdvanceRegular={() => {
                  void handleAdvanceCafeRegular();
                }}
                onClaimTipJar={() => {
                  void handleClaimCafeJar();
                }}
              />
            )}

            {scene === "study" ? (
              <NookTrayDrawer
                visible={activeModule === "atelier"}
                inventory={inventory}
                roomState={roomState}
                fish={fish}
                buyingKey={buyingKey}
                saveStatus={saveStatus}
                zoomMode={zoomMode}
                hideZoomControls={isMobileImmersive}
                onSelectZoomMode={selectZoomMode}
                onApplyPreset={applyPreset}
                onClearRoom={clearRoom}
                onClose={() => {
                  setActiveModule("none");
                  setSelectedId(null);
                }}
                onBuyEntry={handleBuyEntry}
                onApplyWallpaper={applyWallpaper}
                onApplyFlooring={applyFlooring}
                onSelectPlacedItem={selectPlacedItem}
                onStashItem={stashItemById}
                onQuickPlace={quickPlaceFromTray}
                onStartTrayDrag={handleStartTrayDrag}
              />
            ) : (
              <NookCafeBackbarRail
                visible={activeModule === "atelier"}
                cats={cats}
                cafeState={cafeState}
                fish={fish}
                upgradingEquipId={upgradingEquipId}
                onUpgradeCafeEquip={(equipId) => {
                  void handleUpgradeCafeEquip(equipId);
                }}
                onClose={() => setActiveModule("none")}
              />
            )}

            <HachimiMobileDock
              scene={scene}
              activeModule={activeModule}
              mobileImmersive={scene === "study"}
              arranging={arranging}
              catStatusText={mobileCatStatusText}
              canPan={canPan}
              panThumbRatio={panThumbRatio}
              hasOwnedCats={cats.length > 0}
              feedDisabled={feedDisabled}
              feedMetaBadge={feedMetaBadge}
              unopenedPacks={unopenedPacks}
              promotableCount={promotableCount}
              catsCount={cats.length}
              placedCount={roomState.placed.length}
              unreadLettersCount={unreadLettersCount}
              lettersCount={letters.length}
              onFeedStudy={handleFeedStudy}
              onTriggerTeaser={triggerTeaser}
              onQuickOpenPack={() => {
                void handlePullPack("pack");
              }}
              onToggleModule={handleToggleModule}
            />
          </div>

          <NookDeskCurios
            scene={scene}
            atelierOpen={activeModule === "atelier"}
            immersiveDesktop={scene === "study"}
            collapsed={!desktopCuriosOpen}
            cats={cats}
            studyOwnedCats={studyOwnedCats}
            unopenedPacks={unopenedPacks}
            promotableCount={promotableCount}
            letters={letters}
            unreadLettersCount={unreadLettersCount}
            roomState={roomState}
            feedDisabled={feedDisabled}
            feedMetaBadge={feedMetaBadge}
            onOpenBook={() => handleOpenBook("binder")}
            onToggleAtelier={() => handleToggleModule("atelier")}
            onOpenLetters={() => setActiveModule("letters")}
            onFeedStudy={handleFeedStudy}
            onTriggerTeaser={triggerTeaser}
          />
        </div>
      </div>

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
          onPullPack={(payMode) => {
            void handlePullPack(payMode);
          }}
          onDispatchCat={(catId, target) => {
            void handleDispatchCat(catId, target, { keepScene: true });
          }}
          onPromoteCat={handlePromoteCat}
          onRenameCat={handleRenameCat}
          onArchiveInsertComplete={handleClearArchiveInsert}
          onClose={handleCloseModule}
        />
      ) : null}

      {activeModule === "letters" ? (
        <NookLettersDesk
          today={initial.today}
          stamps={stamps}
          fish={fish}
          unopenedPacks={unopenedPacks}
          cats={cats}
          studyCatIds={studyCatIds}
          cafeState={cafeState}
          roomState={roomState}
          letters={letters}
          claimingGift={claimingLetterGift}
          onMarkRead={handleMarkLetterRead}
          onClaimGift={(letterId) => {
            void handleClaimLetterGift(letterId);
          }}
          onClose={handleCloseModule}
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
          onClose={() => setTearModal(null)}
          onCollectAndClose={() => {
            const isNewCat = !tearModal.isDuplicate;
            const collectedCat = liveTearCat;
            setTearModal(null);
            if (isNewCat) {
              setBookInitialTab("binder");
              setArchiveInsert({ key: Date.now(), cat: collectedCat });
              setActiveModule("book");
              showToast(`新伙伴「${collectedCat.name}」已滑入活页猫册`, "ok");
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
            void handleDispatchCat(catId, "study", { keepScene: true });
            setTearModal(null);
          }}
          onPullAnother={() => {
            if (unopenedPacks > 0) {
              void handlePullPack("pack");
            } else if (stamps >= STAMP_PACK_COST) {
              void handlePullPack("stamps");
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
    </main>
  );
}
