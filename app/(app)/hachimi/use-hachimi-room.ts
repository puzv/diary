"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { buyNookShopEntryAction, saveNookRoomStateAction } from "@/lib/actions/companion";
import { clearClientPrefetchCache } from "@/lib/client-prefetch";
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
import { simulateSandboxBuyEntry } from "./dev-sandbox";
import type { HachimiScene } from "./nook-workbench";
import { newPlacedId, newRequestId } from "./use-nook-drag";

export type ActiveHachimiModule = "none" | "book" | "atelier" | "letters";

export function useHachimiRoom({
  initialInventory,
  initialRoomState,
  sandboxMode,
  fish,
  setFish,
  setScene,
  setActiveModule,
  showToast,
}: {
  initialInventory: NookInventory;
  initialRoomState: NookRoomState;
  sandboxMode: boolean;
  fish: number;
  setFish: React.Dispatch<React.SetStateAction<number>>;
  setScene: React.Dispatch<React.SetStateAction<HachimiScene>>;
  setActiveModule: React.Dispatch<React.SetStateAction<ActiveHachimiModule>>;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
}) {
  const [inventory, setInventory] = useState<NookInventory>(initialInventory);
  const [roomState, setRoomState] = useState<NookRoomState>(initialRoomState);
  const roomStateRef = useRef<NookRoomState>(initialRoomState);
  const saveSeqRef = useRef(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [buyingKey, setBuyingKey] = useState<string | null>(null);
  const buyReqMapRef = useRef<Record<string, string>>({});

  useEffect(() => {
    roomStateRef.current = roomState;
  }, [roomState]);

  const persistRoomState = useCallback(
    async (nextState: NookRoomState) => {
      if (sandboxMode) {
        setSaveStatus("saved");
        return;
      }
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
    [sandboxMode, showToast],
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

  const selectPlacedItem = useCallback(
    (item: NookPlacedItem) => {
      setScene("study");
      setActiveModule("atelier");
      setSelectedId(item.id);
    },
    [setActiveModule, setScene],
  );

  const clearSelection = useCallback(() => {
    setSelectedId(null);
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
      showToast(nextLit ? "已点亮暖灯（黑夜模式下投射光晕）" : "已关灯");
    },
    [commitRoomState, showToast],
  );

  const handleBuyEntry = useCallback(
    async (
      targetType: "wall" | "floor" | "item",
      targetId: string,
      displayName: string,
      price: number,
    ) => {
      const mapKey = `${targetType}:${targetId}`;
      if (buyingKey) return;
      if (fish < price) {
        showToast(`小鱼干不足，还差 ${price - fish}`, "error");
        return;
      }

      if (sandboxMode) {
        const sim = simulateSandboxBuyEntry({
          targetType,
          targetId,
          displayName,
          price,
          fish,
          inventory,
        });
        setFish(sim.fish);
        setInventory(sim.inventory);
        if (targetType === "wall") {
          commitRoomState({
            ...roomStateRef.current,
            activePreset: "custom",
            wallpaperId: targetId as WallpaperId,
          });
        } else if (targetType === "floor") {
          commitRoomState({
            ...roomStateRef.current,
            activePreset: "custom",
            flooringId: targetId as FlooringId,
          });
        }
        showToast(sim.toast.msg, sim.toast.tone);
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

        if (targetType === "wall") {
          commitRoomState({
            ...roomStateRef.current,
            activePreset: "custom",
            wallpaperId: targetId as WallpaperId,
          });
          showToast(`已添置并换上「${displayName}」`, "ok");
        } else if (targetType === "floor") {
          commitRoomState({
            ...roomStateRef.current,
            activePreset: "custom",
            flooringId: targetId as FlooringId,
          });
          showToast(`已添置并换上「${displayName}」`, "ok");
        } else {
          showToast(`已添置「${displayName}」，切回馆藏图样即可摆入房间`, "ok");
        }
      } catch {
        showToast("购买失败，请重试", "error");
      } finally {
        setBuyingKey(null);
      }
    },
    [buyingKey, commitRoomState, fish, inventory, sandboxMode, setFish, showToast],
  );

  const applyPreset = useCallback(
    (preset: "read_corner" | "study_corner") => {
      const next =
        preset === "read_corner"
          ? buildReadCornerPreset(inventory)
          : buildStudyCornerPreset(inventory);
      setSelectedId(null);
      commitRoomState(next);
      showToast(preset === "read_corner" ? "已切换为「窗边阅读角」" : "已切换为「书桌写作角」", "ok");
    },
    [commitRoomState, inventory, showToast],
  );

  const clearRoom = useCallback(() => {
    setSelectedId(null);
    commitRoomState({
      ...roomStateRef.current,
      activePreset: "custom",
      placed: [],
    });
    showToast("房间已清空，可从下方图样画架自由拖入");
  }, [commitRoomState, showToast]);

  const applyWallpaper = useCallback(
    (wallpaperId: WallpaperId, displayName: string) => {
      if (roomStateRef.current.wallpaperId === wallpaperId) return;
      commitRoomState({
        ...roomStateRef.current,
        activePreset: "custom",
        wallpaperId,
      });
      showToast(`已换上「${displayName}」`, "ok");
    },
    [commitRoomState, showToast],
  );

  const applyFlooring = useCallback(
    (flooringId: FlooringId, displayName: string) => {
      if (roomStateRef.current.flooringId === flooringId) return;
      commitRoomState({
        ...roomStateRef.current,
        activePreset: "custom",
        flooringId,
      });
      showToast(`已换上「${displayName}」`, "ok");
    },
    [commitRoomState, showToast],
  );

  const flipSelectedItem = useCallback(
    (id: string) => {
      const nextPlaced = roomStateRef.current.placed.map((item) =>
        item.id === id ? { ...item, flipX: !item.flipX } : item,
      );
      commitRoomState({ ...roomStateRef.current, activePreset: "custom", placed: nextPlaced });
    },
    [commitRoomState],
  );

  const saveWallNoteText = useCallback(
    (id: string, rawText: string) => {
      const trimmed = rawText.trim().slice(0, MAX_NOTE_LENGTH) || DEFAULT_NOTE_TEXT;
      const nextPlaced = roomStateRef.current.placed.map((item) =>
        item.id === id ? { ...item, noteText: trimmed } : item,
      );
      commitRoomState({ ...roomStateRef.current, placed: nextPlaced });
      showToast(`已更新墙面便签「${trimmed}」`, "ok");
    },
    [commitRoomState, showToast],
  );

  const stashItemById = useCallback(
    (id: string) => {
      const target = roomStateRef.current.placed.find((p) => p.id === id);
      if (!target) return;
      const nextPlaced = roomStateRef.current.placed.filter((p) => p.id !== id && p.parentId !== id);
      setSelectedId((prev) => (prev === id ? null : prev));
      commitRoomState({ ...roomStateRef.current, activePreset: "custom", placed: nextPlaced });
      showToast(`已收回「${NookCatalog[target.kind].name}」`);
    },
    [commitRoomState, showToast],
  );

  const quickPlaceFromTray = useCallback(
    (kind: NookItemKind) => {
      if (!inventory.ownedItems.includes(kind)) return;
      setScene("study");
      setActiveModule("atelier");

      if (roomStateRef.current.placed.some((p) => p.kind === kind)) {
        const existing = roomStateRef.current.placed.find((p) => p.kind === kind);
        if (existing) selectPlacedItem(existing);
        return;
      }

      const spot = findAutoSpot(roomStateRef.current.placed, kind);
      if (!spot || !spot.layer) {
        showToast("当前桌面或地面空位不足，可先挪开其他器物", "error");
        return;
      }

      const newItem: NookPlacedItem = {
        id: newPlacedId(kind),
        kind,
        layer: spot.layer,
        flipX: false,
        wallSide: spot.wallSide,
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
    },
    [commitRoomState, inventory.ownedItems, selectPlacedItem, setActiveModule, setScene, showToast],
  );

  const selectedItem = useMemo(
    () => (selectedId ? roomState.placed.find((p) => p.id === selectedId) ?? null : null),
    [roomState.placed, selectedId],
  );

  return {
    inventory,
    setInventory,
    roomState,
    setRoomState,
    roomStateRef,
    selectedId,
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
  };
}
