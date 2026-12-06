"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { NookThumbSvg } from "@/components/companion/nook-decor-art";
import { useThemeMode } from "@/components/edition/edition";
import { buyNookShopEntryAction, saveNookRoomStateAction } from "@/lib/actions/companion";
import { clearClientPrefetchCache } from "@/lib/client-prefetch";
import type { CompanionSummary } from "@/lib/companion-data";
import {
  DEFAULT_NOTE_TEXT,
  type FlooringId,
  MAX_NOTE_LENGTH,
  NookCatalog,
  type NookInventory,
  type NookItemKind,
  type NookPlacedItem,
  type NookRoomState,
  type WallpaperId,
  buildReadCornerPreset,
  buildStudyCornerPreset,
  findAutoSpot,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import { NookHudBar } from "./nook-hud-bar";
import { NookStage } from "./nook-stage";
import { NookTrayDrawer } from "./nook-tray-drawer";
import { newPlacedId, newRequestId, useNookDrag } from "./use-nook-drag";

export function HachimiShell({
  userId,
  initial,
}: {
  userId: string;
  initial: CompanionSummary;
}) {
  const { theme } = useThemeMode();
  const isDark = theme === "dark";

  // Currency & shared ledger state
  const [stamps, setStamps] = useState(initial.stamps);
  const [fish, setFish] = useState(initial.fish);
  const [unopenedPacks, setUnopenedPacks] = useState(initial.unopenedPacks);
  const [bumpKey, setBumpKey] = useState(0);

  // Room & Inventory state
  const [inventory, setInventory] = useState<NookInventory>(initial.inventory);
  const [roomState, setRoomState] = useState<NookRoomState>(initial.roomState);
  const roomStateRef = useRef<NookRoomState>(initial.roomState);
  const saveSeqRef = useRef(0);

  const [arranging, setArranging] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [buyingKey, setBuyingKey] = useState<string | null>(null);
  const buyReqMapRef = useRef<Record<string, string>>({});

  // Stage toast state
  const [toast, setToast] = useState<{ msg: string; tone: "neutral" | "ok" | "error" } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string, tone: "neutral" | "ok" | "error" = "neutral") => {
    setToast({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const triggerBump = useCallback(() => {
    setBumpKey((k) => k + 1);
  }, []);

  useEffect(() => {
    roomStateRef.current = roomState;
  }, [roomState]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const persistRoomState = useCallback(
    async (nextState: NookRoomState) => {
      const seq = ++saveSeqRef.current;
      setSaveStatus("saving");
      try {
        const res = await saveNookRoomStateAction(nextState);
        if (seq !== saveSeqRef.current) return;
        if (!res.ok) {
          setSaveStatus("error");
          showToast(res.message, "error");
          return;
        }
        clearClientPrefetchCache();
        setSaveStatus("saved");
      } catch {
        if (seq === saveSeqRef.current) {
          setSaveStatus("error");
          showToast("保存失败，请检查网络后重试", "error");
        }
      }
    },
    [showToast],
  );

  const commitRoomState = useCallback(
    (nextState: NookRoomState, persist = true) => {
      roomStateRef.current = nextState;
      setRoomState(nextState);
      if (persist) {
        void persistRoomState(nextState);
      }
    },
    [persistRoomState],
  );

  const selectPlacedItem = useCallback((item: NookPlacedItem) => {
    setSelectedId(item.id);
  }, []);

  const toggleLampLit = useCallback(
    (id: string) => {
      let nextLit = true;
      const nextPlaced = roomStateRef.current.placed.map((item) => {
        if (item.id !== id) return item;
        nextLit = item.lit === false;
        return { ...item, lit: nextLit };
      });
      commitRoomState({ ...roomStateRef.current, placed: nextPlaced });
      showToast(nextLit ? "💡 已点亮暖灯（切换黑夜查看暖光）" : "已关灯");
    },
    [commitRoomState, showToast],
  );

  const { svgRef, dragUi, startMoveDrag, startTrayDrag } = useNookDrag({
    arranging,
    ownedItems: inventory.ownedItems,
    roomStateRef,
    setRoomState,
    commitRoomState,
    onSelectPlacedItem: selectPlacedItem,
    onToggleLampLit: toggleLampLit,
    showToast,
  });

  async function handleBuyEntry(
    targetType: "wall" | "floor" | "item",
    targetId: string,
    displayName: string,
    price: number,
  ) {
    const mapKey = `${targetType}:${targetId}`;
    if (buyingKey) return;
    if (fish < price) {
      showToast(`小鱼干不足，还差 ${price - fish} 🐟`, "error");
      return;
    }

    const requestId = buyReqMapRef.current[mapKey] ?? newRequestId();
    buyReqMapRef.current[mapKey] = requestId;
    setBuyingKey(mapKey);

    try {
      const res = await buyNookShopEntryAction(requestId, targetType, targetId);
      if (!res.ok) {
        delete buyReqMapRef.current[mapKey];
        showToast(res.message, "error");
        return;
      }
      delete buyReqMapRef.current[mapKey];
      clearClientPrefetchCache();
      setFish(res.fish);
      setInventory(res.inventory);
      triggerBump();

      if (targetType === "wall") {
        commitRoomState({
          ...roomStateRef.current,
          activePreset: "custom",
          wallpaperId: targetId as WallpaperId,
        });
        showToast(`已买下并换上「${displayName}」`, "ok");
      } else if (targetType === "floor") {
        commitRoomState({
          ...roomStateRef.current,
          activePreset: "custom",
          flooringId: targetId as FlooringId,
        });
        showToast(`已买下并换上「${displayName}」`, "ok");
      } else {
        showToast(`已买下「${displayName}」，拖进房间或点击即可摆放`, "ok");
      }
    } catch {
      showToast("购买失败，请重试", "error");
    } finally {
      setBuyingKey(null);
    }
  }

  function applyPreset(preset: "read_corner" | "study_corner") {
    const next = preset === "read_corner" ? buildReadCornerPreset(inventory) : buildStudyCornerPreset(inventory);
    setSelectedId(null);
    commitRoomState(next);
    showToast(preset === "read_corner" ? "已切换为「窗边阅读角」" : "已切换为「书桌写作角」", "ok");
  }

  function clearRoom() {
    setSelectedId(null);
    commitRoomState({
      ...roomStateRef.current,
      activePreset: "custom",
      placed: [],
    });
    showToast("房间已清空，可以从下方挑选家具自由摆放");
  }

  function applyWallpaper(wallpaperId: WallpaperId, displayName: string) {
    if (roomStateRef.current.wallpaperId === wallpaperId) return;
    commitRoomState({
      ...roomStateRef.current,
      activePreset: "custom",
      wallpaperId,
    });
    showToast(`已换上「${displayName}」`, "ok");
  }

  function applyFlooring(flooringId: FlooringId, displayName: string) {
    if (roomStateRef.current.flooringId === flooringId) return;
    commitRoomState({
      ...roomStateRef.current,
      activePreset: "custom",
      flooringId,
    });
    showToast(`已换上「${displayName}」`, "ok");
  }

  function flipSelectedItem(id: string) {
    const nextPlaced = roomStateRef.current.placed.map((item) =>
      item.id === id ? { ...item, flipX: !item.flipX } : item,
    );
    commitRoomState({ ...roomStateRef.current, activePreset: "custom", placed: nextPlaced });
  }

  function saveWallNoteText(id: string, rawText: string) {
    const trimmed = rawText.trim().slice(0, MAX_NOTE_LENGTH) || DEFAULT_NOTE_TEXT;
    const nextPlaced = roomStateRef.current.placed.map((item) =>
      item.id === id ? { ...item, noteText: trimmed } : item,
    );
    commitRoomState({ ...roomStateRef.current, placed: nextPlaced });
    showToast(`📝 已更新便签「${trimmed}」`, "ok");
  }

  function stashItemById(id: string) {
    const target = roomStateRef.current.placed.find((p) => p.id === id);
    if (!target) return;
    const nextPlaced = roomStateRef.current.placed.filter((p) => p.id !== id && p.parentId !== id);
    if (selectedId === id) setSelectedId(null);
    commitRoomState({ ...roomStateRef.current, activePreset: "custom", placed: nextPlaced });
    showToast(`已收回「${NookCatalog[target.kind].name}」`);
  }

  function quickPlaceFromTray(kind: NookItemKind) {
    if (!inventory.ownedItems.includes(kind)) return;
    if (roomStateRef.current.placed.some((p) => p.kind === kind)) {
      const existing = roomStateRef.current.placed.find((p) => p.kind === kind);
      if (existing) selectPlacedItem(existing);
      return;
    }

    const spot = findAutoSpot(roomStateRef.current.placed, kind);
    if (!spot || !spot.layer) {
      showToast("当前桌面或地面空位不足，可先挪开其他物品", "error");
      return;
    }

    const newItem: NookPlacedItem = {
      id: newPlacedId(kind),
      kind,
      layer: spot.layer,
      flipX: false,
      col: spot.col,
      wallY: spot.wallY,
      gx: spot.gx,
      gy: spot.gy,
      parentId: spot.parentId,
      slotIdx: spot.slotIdx,
      lit: NookCatalog[kind].isLamp ? true : undefined,
      noteText: NookCatalog[kind].isNote ? DEFAULT_NOTE_TEXT : undefined,
    };
    const nextPlaced = [...roomStateRef.current.placed, newItem];
    selectPlacedItem(newItem);
    commitRoomState({ ...roomStateRef.current, activePreset: "custom", placed: nextPlaced });
    showToast(
      spot.layer === "surface"
        ? `已将「${NookCatalog[kind].name}」叠放到桌面/隔板`
        : `已摆好「${NookCatalog[kind].name}」`,
      "ok",
    );
  }

  const selectedItem = useMemo(
    () => (selectedId ? roomState.placed.find((p) => p.id === selectedId) ?? null : null),
    [roomState.placed, selectedId],
  );

  return (
    <main className={styles.shell} data-arranging={arranging ? "true" : "false"} data-lit-scope="">
      <NookHudBar
        userId={userId}
        today={initial.today}
        newlyCheckedIn={initial.newlyCheckedIn}
        stamps={stamps}
        fish={fish}
        unopenedPacks={unopenedPacks}
        bumpKey={bumpKey}
        onBump={triggerBump}
        onConverted={(res) => {
          setStamps(res.stamps);
          setFish(res.fish);
          setUnopenedPacks(res.unopenedPacks);
          triggerBump();
        }}
        showToast={showToast}
      />

      {/* Room Action Bar */}
      <div className={styles.controlsBar}>
        <div className={styles.controlsGroup}>
          <button
            type="button"
            className={styles.arrangeBtn}
            data-active={arranging ? "true" : "false"}
            onClick={() => {
              setArranging((prev) => !prev);
              if (arranging) setSelectedId(null);
            }}
          >
            {arranging ? "✓ 完成布置" : "✨ 布置房间"}
          </button>

          <button
            type="button"
            className={styles.presetBtn}
            data-active={roomState.activePreset === "read_corner" ? "true" : "false"}
            onClick={() => applyPreset("read_corner")}
          >
            窗边阅读角
          </button>

          <button
            type="button"
            className={styles.presetBtn}
            data-active={roomState.activePreset === "study_corner" ? "true" : "false"}
            onClick={() => applyPreset("study_corner")}
          >
            书桌写作角
          </button>

          {arranging ? (
            <button type="button" className={styles.clearBtn} onClick={clearRoom}>
              清空
            </button>
          ) : null}
        </div>

        <div className={styles.saveStatus} data-state={saveStatus}>
          {saveStatus === "saving"
            ? "云端同步中…"
            : saveStatus === "saved"
              ? "已保存布置"
              : saveStatus === "error"
                ? "同步异常"
                : arranging
                  ? "拖拽调整 · 桌面可叠放"
                  : isDark
                    ? "静夜 · 点击灯具开关暖光"
                    : "晨光 · 切换顶部日夜看灯光"}
        </div>
      </div>

      {/* Main Nook Workspace */}
      <div className={styles.workspace} data-arranging={arranging ? "true" : "false"}>
        <NookStage
          svgRef={svgRef}
          roomState={roomState}
          isDark={isDark}
          arranging={arranging}
          selectedItem={selectedItem}
          dragUi={dragUi}
          toast={toast}
          onClearSelection={() => setSelectedId(null)}
          onStartMoveDrag={startMoveDrag}
          onToggleLampLit={toggleLampLit}
          onFlipItem={flipSelectedItem}
          onStashItem={stashItemById}
          onSaveWallNote={saveWallNoteText}
        />

        <NookTrayDrawer
          visible={arranging}
          inventory={inventory}
          roomState={roomState}
          fish={fish}
          buyingKey={buyingKey}
          onBuyEntry={handleBuyEntry}
          onApplyWallpaper={applyWallpaper}
          onApplyFlooring={applyFlooring}
          onSelectPlacedItem={selectPlacedItem}
          onStashItem={stashItemById}
          onQuickPlace={quickPlaceFromTray}
          onStartTrayDrag={startTrayDrag}
        />
      </div>

      {/* Floating Tray Drag Ghost */}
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
