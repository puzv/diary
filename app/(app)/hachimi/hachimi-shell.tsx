"use client";

import Link from "next/link";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CHECKIN_CLAIMED_EVENT } from "@/components/companion/daily-supply-beacon";
import {
  NookGridGuidesGraphic,
  NookItemGraphic,
  NookLightingGraphic,
  NookRoomShellGraphic,
  NookSvgDefs,
  NookThumbSvg,
} from "@/components/companion/nook-decor-art";
import { useThemeMode } from "@/components/edition/edition";
import {
  buyNookShopEntryAction,
  convertStampToFishAction,
  saveNookRoomStateAction,
} from "@/lib/actions/companion";
import { clearClientPrefetchCache, useIntentPrefetch } from "@/lib/client-prefetch";
import type { CompanionSummary } from "@/lib/companion-data";
import {
  DEFAULT_NOTE_TEXT,
  FLOORINGS,
  type FlooringId,
  MAX_NOTE_LENGTH,
  NOOK_CATEGORIES,
  NookCatalog,
  type NookCategory,
  type NookInventory,
  type NookItemKind,
  type NookPlacedItem,
  type NookRoomState,
  OBLIQUE_GRID,
  type PlacementCandidate,
  WALLPAPERS,
  type WallpaperId,
  buildReadCornerPreset,
  buildStudyCornerPreset,
  findAutoSpot,
  floorToSvg,
  getItemRenderTransform,
  validatePlacementCandidate,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";

function newRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`;
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function newPlacedId(kind: NookItemKind): string {
  return `n_${kind}_${Date.now().toString(36).slice(-5)}_${Math.random().toString(36).slice(2, 5)}`;
}

function toSvgPoint(svgEl: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } {
  const pt = svgEl.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svgEl.getScreenCTM();
  if (!ctm) return { x: 400, y: 260 };
  const res = pt.matrixTransform(ctm.inverse());
  return { x: res.x, y: res.y };
}

type DragSession = {
  mode: "move" | "tray";
  id: string;
  kind: NookItemKind;
  snapshot?: NookPlacedItem;
  lastCandidate: PlacementCandidate | null;
};

type DragUiState = {
  draggingId: string;
  surfaceParentId: string | null;
  preview: PlacementCandidate | null;
  ghost: { kind: NookItemKind; x: number; y: number } | null;
};

export function HachimiShell({
  userId,
  initial,
}: {
  userId: string;
  initial: CompanionSummary;
}) {
  const { linkPrefetchProps } = useIntentPrefetch();
  const { theme } = useThemeMode();
  const isDark = theme === "dark";

  // Currency & daily check-in state (Step 1 HUD)
  const [stamps, setStamps] = useState(initial.stamps);
  const [fish, setFish] = useState(initial.fish);
  const [unopenedPacks, setUnopenedPacks] = useState(initial.unopenedPacks);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [bumpKey, setBumpKey] = useState(0);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [exchanging, setExchanging] = useState(false);
  const [exchangeError, setExchangeError] = useState("");
  const pendingReqIdRef = useRef<string | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  // Room & Inventory state (Step 2)
  const [inventory, setInventory] = useState<NookInventory>(initial.inventory);
  const [roomState, setRoomState] = useState<NookRoomState>(initial.roomState);
  const roomStateRef = useRef<NookRoomState>(initial.roomState);
  const saveSeqRef = useRef(0);

  const [arranging, setArranging] = useState(false);
  const [category, setCategory] = useState<NookCategory>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState(DEFAULT_NOTE_TEXT);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [buyingKey, setBuyingKey] = useState<string | null>(null);
  const buyReqMapRef = useRef<Record<string, string>>({});

  // Stage toast & active drag state
  const [toast, setToast] = useState<{ msg: string; tone: "neutral" | "ok" | "error" } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);
  const [draggingActive, setDraggingActive] = useState(false);
  const [dragUi, setDragUi] = useState<DragUiState | null>(null);

  const showToast = useCallback((msg: string, tone: "neutral" | "ok" | "error" = "neutral") => {
    setToast({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  useEffect(() => {
    roomStateRef.current = roomState;
  }, [roomState]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Ephemeral check-in toast listener
  useEffect(() => {
    const seenKey = `hachimi:checkin:${userId}`;
    const unseenKey = `hachimi:checkin-unseen:${userId}`;
    let shouldReveal = initial.newlyCheckedIn;

    try {
      localStorage.setItem(seenKey, initial.today);
      if (localStorage.getItem(unseenKey) === initial.today) {
        shouldReveal = true;
      }
      localStorage.removeItem(unseenKey);
    } catch {
      // Ignore storage access errors.
    }

    const reveal = () => {
      setNoticeOpen(true);
      setBumpKey((k) => k + 1);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => {
        setNoticeOpen(false);
      }, 2400);
    };

    if (shouldReveal) reveal();

    const onClaimed = () => {
      try {
        localStorage.removeItem(unseenKey);
      } catch {
        // Ignore storage errors.
      }
      reveal();
    };

    window.addEventListener(CHECKIN_CLAIMED_EVENT, onClaimed);
    return () => {
      window.removeEventListener(CHECKIN_CLAIMED_EVENT, onClaimed);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [initial.newlyCheckedIn, initial.today, userId]);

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

  async function handleConvert() {
    if (exchanging || stamps < 1) return;
    setExchanging(true);
    setExchangeError("");
    const requestId = pendingReqIdRef.current ?? newRequestId();
    pendingReqIdRef.current = requestId;

    try {
      const result = await convertStampToFishAction(requestId);
      if (!result.ok) {
        setExchangeError(result.message);
        return;
      }
      pendingReqIdRef.current = null;
      clearClientPrefetchCache();
      setStamps(result.stamps);
      setFish(result.fish);
      setUnopenedPacks(result.unopenedPacks);
      setBumpKey((k) => k + 1);
      setExchangeOpen(false);
      showToast("已用 1 🐾 兑换 +10 🐟 小鱼干", "ok");
    } catch {
      setExchangeError("网络异常，请重试兑换。");
    } finally {
      setExchanging(false);
    }
  }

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
      setBumpKey((k) => k + 1);

      if (targetType === "wall") {
        const next: NookRoomState = {
          ...roomState,
          activePreset: "custom",
          wallpaperId: targetId as WallpaperId,
        };
        commitRoomState(next);
        showToast(`已买下并换上「${displayName}」`, "ok");
      } else if (targetType === "floor") {
        const next: NookRoomState = {
          ...roomState,
          activePreset: "custom",
          flooringId: targetId as FlooringId,
        };
        commitRoomState(next);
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
    const next: NookRoomState = {
      ...roomState,
      activePreset: "custom",
      placed: [],
    };
    commitRoomState(next);
    showToast("房间已清空，可以从下方挑选家具自由摆放");
  }

  function applyWallpaper(wallpaperId: WallpaperId, displayName: string) {
    if (roomState.wallpaperId === wallpaperId) return;
    commitRoomState({
      ...roomState,
      activePreset: "custom",
      wallpaperId,
    });
    showToast(`已换上「${displayName}」`, "ok");
  }

  function applyFlooring(flooringId: FlooringId, displayName: string) {
    if (roomState.flooringId === flooringId) return;
    commitRoomState({
      ...roomState,
      activePreset: "custom",
      flooringId,
    });
    showToast(`已换上「${displayName}」`, "ok");
  }

  function selectPlacedItem(item: NookPlacedItem) {
    setSelectedId(item.id);
    if (NookCatalog[item.kind].isNote) {
      setNoteDraft(item.noteText || DEFAULT_NOTE_TEXT);
    }
  }

  function flipSelectedItem(id: string) {
    const nextPlaced = roomStateRef.current.placed.map((item) =>
      item.id === id ? { ...item, flipX: !item.flipX } : item,
    );
    commitRoomState({ ...roomStateRef.current, activePreset: "custom", placed: nextPlaced });
  }

  function toggleLampLit(id: string) {
    let nextLit = true;
    const nextPlaced = roomStateRef.current.placed.map((item) => {
      if (item.id !== id) return item;
      nextLit = item.lit === false;
      return { ...item, lit: nextLit };
    });
    commitRoomState({ ...roomStateRef.current, placed: nextPlaced });
    showToast(nextLit ? "💡 已点亮暖灯（切换黑夜查看暖光）" : "已关灯");
  }

  function saveWallNoteText(id: string) {
    const trimmed = noteDraft.trim().slice(0, MAX_NOTE_LENGTH) || DEFAULT_NOTE_TEXT;
    const nextPlaced = roomStateRef.current.placed.map((item) =>
      item.id === id ? { ...item, noteText: trimmed } : item,
    );
    setNoteDraft(trimmed);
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

  function startMoveDrag(e: React.PointerEvent<SVGGElement>, item: NookPlacedItem) {
    const spec = NookCatalog[item.kind];
    if (!arranging) {
      if (spec.isLamp) {
        toggleLampLit(item.id);
      } else if (spec.isNote) {
        showToast(`📝 「${item.noteText || DEFAULT_NOTE_TEXT}」`, "ok");
      } else if (item.kind === "vermilion_diary") {
        showToast("📖 「今日日记可从左上角切回书写 · 点布置房间可挪位置」");
      } else {
        showToast(`「${spec.name}」 · 点「布置房间」可拖拽调整与叠放`);
      }
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    selectPlacedItem(item);
    dragSessionRef.current = {
      mode: "move",
      id: item.id,
      kind: item.kind,
      snapshot: { ...item },
      lastCandidate: null,
    };
    setDragUi({
      draggingId: item.id,
      surfaceParentId: null,
      preview: null,
      ghost: null,
    });
    setDraggingActive(true);
  }

  function startTrayDrag(e: React.PointerEvent<HTMLDivElement>, kind: NookItemKind) {
    if (!arranging || !inventory.ownedItems.includes(kind)) return;
    if (roomStateRef.current.placed.some((p) => p.kind === kind)) return;
    e.preventDefault();

    dragSessionRef.current = {
      mode: "tray",
      id: newPlacedId(kind),
      kind,
      lastCandidate: null,
    };
    setDragUi({
      draggingId: "",
      surfaceParentId: null,
      preview: null,
      ghost: { kind, x: e.clientX, y: e.clientY },
    });
    setDraggingActive(true);
  }

  useEffect(() => {
    if (!draggingActive) return;

    const onMove = (ev: PointerEvent) => {
      const ds = dragSessionRef.current;
      const svgEl = svgRef.current;
      if (!ds || !svgEl) return;

      const rect = svgEl.getBoundingClientRect();
      const insideSvg =
        ev.clientX >= rect.left &&
        ev.clientX <= rect.right &&
        ev.clientY >= rect.top &&
        ev.clientY <= rect.bottom;

      if (!insideSvg) {
        ds.lastCandidate = null;
        setDragUi({
          draggingId: ds.id,
          surfaceParentId: null,
          preview: null,
          ghost: ds.mode === "tray" ? { kind: ds.kind, x: ev.clientX, y: ev.clientY } : null,
        });
        return;
      }

      const svgPt = toSvgPoint(svgEl, ev.clientX, ev.clientY);
      const ignoreId = ds.mode === "move" ? ds.id : null;
      const cand = validatePlacementCandidate(roomStateRef.current.placed, ds.kind, svgPt.x, svgPt.y, ignoreId);
      ds.lastCandidate = cand;

      if (ds.mode === "move" && cand.ok) {
        const prevPlaced = roomStateRef.current.placed;
        const nextPlaced = prevPlaced.map((item) => {
          if (item.id !== ds.id) return item;
          if (cand.layer === "surface") {
            return {
              id: item.id,
              kind: item.kind,
              layer: "surface" as const,
              flipX: item.flipX,
              parentId: cand.parentId,
              slotIdx: cand.slotIdx,
              lit: item.lit,
              noteText: item.noteText,
            };
          }
          if (cand.layer === "wall") {
            return {
              id: item.id,
              kind: item.kind,
              layer: "wall" as const,
              flipX: item.flipX,
              col: cand.col,
              wallY: cand.wallY,
              lit: item.lit,
              noteText: item.noteText,
            };
          }
          return {
            id: item.id,
            kind: item.kind,
            layer: cand.layer,
            flipX: item.flipX,
            gx: cand.gx,
            gy: cand.gy,
            lit: item.lit,
            noteText: item.noteText,
          };
        });

        const nextState: NookRoomState = {
          ...roomStateRef.current,
          activePreset: "custom",
          placed: nextPlaced,
        };
        roomStateRef.current = nextState;
        setRoomState(nextState);
      }

      setDragUi({
        draggingId: ds.id,
        surfaceParentId: cand.ok && cand.layer === "surface" ? cand.parentId : null,
        preview: cand,
        ghost: ds.mode === "tray" ? { kind: ds.kind, x: ev.clientX, y: ev.clientY } : null,
      });
    };

    const onUp = () => {
      const ds = dragSessionRef.current;
      dragSessionRef.current = null;
      setDragUi(null);
      setDraggingActive(false);
      if (!ds) return;

      const cand = ds.lastCandidate;
      if (ds.mode === "move") {
        if (cand && !cand.ok && ds.snapshot) {
          const restored: NookRoomState = {
            ...roomStateRef.current,
            placed: roomStateRef.current.placed.map((p) => (p.id === ds.id ? ds.snapshot! : p)),
          };
          commitRoomState(restored, false);
          showToast(`未能放下：${cand.reason}，已恢复原位`, "error");
        } else if (cand && cand.ok) {
          commitRoomState(roomStateRef.current, true);
          if (cand.layer === "surface") showToast(cand.reason, "ok");
        }
      } else if (ds.mode === "tray") {
        if (!cand || !cand.ok) {
          if (cand) showToast(cand.reason, "error");
          return;
        }
        const newItem: NookPlacedItem = {
          id: ds.id,
          kind: ds.kind,
          layer: cand.layer,
          flipX: false,
          col: cand.layer === "wall" ? cand.col : undefined,
          wallY: cand.layer === "wall" ? cand.wallY : undefined,
          gx: cand.layer === "floor" || cand.layer === "rug" ? cand.gx : undefined,
          gy: cand.layer === "floor" || cand.layer === "rug" ? cand.gy : undefined,
          parentId: cand.layer === "surface" ? cand.parentId : undefined,
          slotIdx: cand.layer === "surface" ? cand.slotIdx : undefined,
          lit: NookCatalog[ds.kind].isLamp ? true : undefined,
          noteText: NookCatalog[ds.kind].isNote ? DEFAULT_NOTE_TEXT : undefined,
        };
        const nextState: NookRoomState = {
          ...roomStateRef.current,
          activePreset: "custom",
          placed: [...roomStateRef.current.placed, newItem],
        };
        selectPlacedItem(newItem);
        commitRoomState(nextState, true);
        showToast(
          cand.layer === "surface"
            ? cand.reason
            : `已将「${NookCatalog[ds.kind].name}」拖入房间`,
          "ok",
        );
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [draggingActive, commitRoomState, showToast]);

  const sortedItems = useMemo(() => {
    const list: Array<{ item: NookPlacedItem; x: number; y: number; z: number }> = [];
    for (const item of roomState.placed) {
      const pos = getItemRenderTransform(item, roomState.placed);
      if (pos) list.push({ item, ...pos });
    }
    list.sort((a, b) => a.z - b.z);
    return list;
  }, [roomState.placed]);

  const selectedItem = useMemo(
    () => (selectedId ? roomState.placed.find((p) => p.id === selectedId) ?? null : null),
    [roomState.placed, selectedId],
  );

  // Compute dashed selection polygon/rect when selected idle (no bottom circle!)
  const idleSelectionFootprint = useMemo(() => {
    if (!arranging || !selectedItem || dragUi?.preview) return null;
    const spec = NookCatalog[selectedItem.kind];
    if (selectedItem.layer === "wall" && typeof selectedItem.col === "number" && typeof selectedItem.wallY === "number") {
      return {
        type: "rect" as const,
        x: OBLIQUE_GRID.x0 + selectedItem.col * OBLIQUE_GRID.colW,
        y: selectedItem.wallY - 64,
        w: (spec.wCols ?? 1) * OBLIQUE_GRID.colW,
        h: 66,
      };
    }
    if (
      (selectedItem.layer === "floor" || selectedItem.layer === "rug") &&
      typeof selectedItem.gx === "number" &&
      typeof selectedItem.gy === "number"
    ) {
      const gw = spec.gw ?? 1;
      const gh = spec.gh ?? 1;
      const p0 = floorToSvg(selectedItem.gx, selectedItem.gy);
      const p1 = floorToSvg(selectedItem.gx + gw, selectedItem.gy);
      const p2 = floorToSvg(selectedItem.gx + gw, selectedItem.gy + gh);
      const p3 = floorToSvg(selectedItem.gx, selectedItem.gy + gh);
      return {
        type: "poly" as const,
        points: `${p0.x},${p0.y} ${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}`,
      };
    }
    if (selectedItem.layer === "surface") {
      const pos = getItemRenderTransform(selectedItem, roomState.placed);
      if (pos) return { type: "surface" as const, cx: pos.x, cy: pos.y };
    }
    return null;
  }, [arranging, selectedItem, dragUi?.preview, roomState.placed]);

  const captionInfo = useMemo(() => {
    if (roomState.activePreset === "read_corner") {
      return {
        title: "窗边阅读角",
        desc: "拱窗下铺着暖编织毯与扶手椅，边桌上摊开今日日记，前方留出一整片阳光空地。",
      };
    }
    if (roomState.activePreset === "study_corner") {
      return {
        title: "书桌写作角",
        desc: "原木写作桌与墙挂隔板收在光线充沛的一角，猫软垫与小食碗就在手边。",
      };
    }
    return {
      title: "我的手账书房小窝",
      desc: arranging
        ? "拖入下方家具到地板格子或后墙，也可直接将小物叠放到书桌、边桌与墙面隔板上。"
        : "点「布置房间」可自由拖拽、切换墙纸地板或从鱼干铺解锁新家具；夜晚点击灯具可开关暖光。",
    };
  }, [arranging, roomState.activePreset]);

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

  return (
    <main className={styles.shell} data-arranging={arranging ? "true" : "false"} data-lit-scope="">
      {/* Ephemeral Check-in Notification */}
      <div
        className={styles.checkinWrap}
        data-state={noticeOpen ? "visible" : "hidden"}
        role="status"
        aria-live="polite"
      >
        <div className={styles.checkinBanner}>
          <span>✓ 今日（{initial.today}）伴读补给到账：+1 🐾 印章 · +10 🐟 小鱼干</span>
          <span>即将自动收起</span>
        </div>
      </div>

      {/* Top Currency HUD Bar */}
      <div className={styles.hudBar}>
        <Link href="/timeline" {...linkPrefetchProps("/timeline")} className={styles.backChip}>
          ← 切回「今日」写日记
        </Link>

        <div className={styles.currencyGroup}>
          <div className={styles.currencyPill} title="猫猫印章">
            <span>🐾</span>
            <span key={`stamps-${bumpKey}`} className={`${styles.stampsVal} ${bumpKey > 0 ? styles.bump : ""}`}>
              {stamps}
            </span>
          </div>

          <div className={styles.currencyPill} title="小鱼干">
            <span>🐟</span>
            <span key={`fish-${bumpKey}`} className={`${styles.fishVal} ${bumpKey > 0 ? styles.bump : ""}`}>
              {fish}
            </span>
            <button
              type="button"
              className={styles.exchangeToggle}
              aria-expanded={exchangeOpen}
              aria-label="兑换小鱼干（1 枚猫猫印章换 10 条小鱼干）"
              onClick={() => {
                setExchangeError("");
                setExchangeOpen((prev) => !prev);
              }}
            >
              +
            </button>
          </div>

          <div className={styles.currencyPill} title="初遇猫包（第3步小猫入驻开启）">
            <span>🎁</span>
            <span className={styles.packsVal}>{unopenedPacks}</span>
          </div>

          {exchangeOpen ? (
            <div className={styles.exchangePopover} role="dialog" aria-label="印章兑换小鱼干">
              <div className={styles.exchangeTitle}>1 🐾 印章 → 10 🐟 小鱼干</div>
              <div className={styles.exchangeDesc}>单向兑换，小鱼干可用于在家具铺解锁新墙纸、地板与猫窝家具。</div>
              {exchangeError ? <p className={styles.exchangeError}>{exchangeError}</p> : null}
              <div className={styles.exchangeActions}>
                <button type="button" className={styles.cancelBtn} onClick={() => setExchangeOpen(false)}>
                  取消
                </button>
                <button
                  type="button"
                  className={styles.confirmBtn}
                  disabled={exchanging || stamps < 1}
                  onClick={handleConvert}
                >
                  {exchanging ? "兑换中..." : stamps < 1 ? "印章不足" : "确认兑换"}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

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
        <section className={styles.stageCol} aria-label="手账风书房小窝画布区">
          <figure className={styles.paperPlate} data-arranging={arranging ? "true" : "false"}>
            <svg
              ref={svgRef}
              className={styles.sceneSvg}
              viewBox="73 41 657 404"
              role="img"
              aria-label="可布置手绘斜角剖面小屋"
              onClick={() => {
                if (arranging) setSelectedId(null);
              }}
            >
              <NookSvgDefs prefix="nook-room" />

              <NookRoomShellGraphic
                prefix="nook-room"
                wallpaperId={roomState.wallpaperId}
                flooringId={roomState.flooringId}
                isDark={isDark}
              />

              <NookGridGuidesGraphic visible={arranging} />

              <NookLightingGraphic
                prefix="nook-room"
                placed={roomState.placed}
                isDark={isDark}
                mode="floor"
              />

              {/* Dashed Selection / Drag Snap Footprint Layer (Renders flat UNDER furniture) */}
              <g pointerEvents="none">
                {dragUi?.preview ? (
                  dragUi.preview.previewType === "poly" ? (
                    <polygon
                      points={dragUi.preview.points}
                      fill={dragUi.preview.ok ? "#38594e" : "#c84b38"}
                      fillOpacity={0.14}
                      stroke={dragUi.preview.ok ? "#38594e" : "#c84b38"}
                      strokeWidth={2}
                      strokeDasharray="5.5 3.8"
                    />
                  ) : dragUi.preview.previewType === "rect" ? (
                    <rect
                      x={dragUi.preview.x}
                      y={dragUi.preview.y}
                      width={dragUi.preview.w}
                      height={dragUi.preview.h}
                      rx={6}
                      fill={dragUi.preview.ok ? "#38594e" : "#c84b38"}
                      fillOpacity={0.14}
                      stroke={dragUi.preview.ok ? "#38594e" : "#c84b38"}
                      strokeWidth={1.9}
                      strokeDasharray="5.5 3.8"
                    />
                  ) : (
                    <circle
                      cx={dragUi.preview.cx}
                      cy={dragUi.preview.cy - 6}
                      r={18}
                      fill="#38594e"
                      fillOpacity={0.16}
                      stroke="#38594e"
                      strokeWidth={1.8}
                      strokeDasharray="4 3"
                    />
                  )
                ) : idleSelectionFootprint ? (
                  idleSelectionFootprint.type === "poly" ? (
                    <polygon
                      points={idleSelectionFootprint.points}
                      fill="#b87d32"
                      fillOpacity={0.07}
                      stroke="#b87d32"
                      strokeWidth={1.8}
                      strokeDasharray="5.5 3.8"
                    />
                  ) : idleSelectionFootprint.type === "rect" ? (
                    <rect
                      x={idleSelectionFootprint.x}
                      y={idleSelectionFootprint.y}
                      width={idleSelectionFootprint.w}
                      height={idleSelectionFootprint.h}
                      rx={6}
                      fill="#b87d32"
                      fillOpacity={0.07}
                      stroke="#b87d32"
                      strokeWidth={1.7}
                      strokeDasharray="5.5 3.8"
                    />
                  ) : (
                    <circle
                      cx={idleSelectionFootprint.cx}
                      cy={idleSelectionFootprint.cy - 6}
                      r={18}
                      fill="none"
                      stroke="#b87d32"
                      strokeWidth={1.6}
                      strokeDasharray="4.5 3"
                    />
                  )
                ) : null}
              </g>

              {/* Placed Furniture & Stacked Props */}
              <g stroke="#46392e" strokeWidth={1.32} strokeLinejoin="round" strokeLinecap="round">
                {sortedItems.map(({ item, x, y }) => {
                  const spec = NookCatalog[item.kind];
                  const isDragging = dragUi?.draggingId === item.id;
                  const isSurfaceTarget = dragUi?.surfaceParentId === item.id;
                  return (
                    <g
                      key={item.id}
                      className={styles.svgItem}
                      data-arranging={arranging ? "true" : "false"}
                      data-dragging={isDragging ? "true" : "false"}
                      transform={`translate(${x} ${y}) scale(${item.flipX ? -1 : 1} 1)`}
                      onPointerDown={(e) => startMoveDrag(e, item)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <NookItemGraphic
                        kind={item.kind}
                        prefix="nook-room"
                        isDark={isDark}
                        lit={item.lit !== false}
                      />
                      {isSurfaceTarget ? (
                        <ellipse
                          cx={0}
                          cy={spec.surfaceOffsetY || -24}
                          rx={34}
                          ry={11}
                          fill="#38594e"
                          fillOpacity={0.18}
                          stroke="#38594e"
                          strokeWidth={1.6}
                          strokeDasharray="4 3"
                        />
                      ) : null}
                    </g>
                  );
                })}
              </g>

              <NookLightingGraphic
                prefix="nook-room"
                placed={roomState.placed}
                isDark={isDark}
                mode="halos"
              />
            </svg>

            {toast ? (
              <div className={styles.stageToast} data-tone={toast.tone}>
                {toast.msg}
              </div>
            ) : null}

            <figcaption className={styles.plateCaption}>
              <div className={styles.captionMeta}>
                <div className={styles.captionRow}>
                  <h2 className={styles.sceneTitle}>{captionInfo.title}</h2>
                  <p className={styles.sceneDesc}>{captionInfo.desc}</p>
                </div>
              </div>
              <span className={styles.countBadge}>已摆 {roomState.placed.length} 件</span>
            </figcaption>
          </figure>

          {/* Selected Item Inspector Bar */}
          {arranging && selectedItem ? (
            <div className={styles.inspectorBar}>
              <div className={styles.inspectorTop}>
                <div className={styles.inspectorTitle}>
                  <span className={styles.inspectorDot} />
                  <span>{NookCatalog[selectedItem.kind].name}</span>
                  <span className={styles.inspectorMeta}>
                    {selectedItem.layer === "wall"
                      ? "墙面装饰"
                      : selectedItem.layer === "rug"
                        ? "编织地毯"
                        : selectedItem.layer === "surface"
                          ? "桌面叠放"
                          : "地面家具"}
                  </span>
                </div>
                <div className={styles.inspectorActions}>
                  {NookCatalog[selectedItem.kind].isLamp ? (
                    <button
                      type="button"
                      className={styles.inspBtn}
                      onClick={() => toggleLampLit(selectedItem.id)}
                    >
                      💡 {selectedItem.lit === false ? "开灯" : "关灯"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={styles.inspBtn}
                    onClick={() => flipSelectedItem(selectedItem.id)}
                  >
                    ↔ 左右朝向
                  </button>
                  <button
                    type="button"
                    className={styles.inspStashBtn}
                    onClick={() => stashItemById(selectedItem.id)}
                  >
                    📥 收回
                  </button>
                </div>
              </div>

              {NookCatalog[selectedItem.kind].isNote ? (
                <form
                  className={styles.noteForm}
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveWallNoteText(selectedItem.id);
                  }}
                >
                  <input
                    type="text"
                    className={styles.noteInput}
                    maxLength={MAX_NOTE_LENGTH}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="记一句想挂在墙上的话…"
                    aria-label="墙面日记便签内容"
                  />
                  <button type="submit" className={styles.inspBtn}>
                    更新便签
                  </button>
                </form>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* Catalog & Fish Shop Drawer */}
        {arranging ? (
          <aside className={styles.trayPanel} aria-label="家具与装修收纳盒">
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
                          onClick={() => applyWallpaper(wp.id, wp.name)}
                        >
                          {active ? "当前墙纸" : "应用墙纸"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={styles.trayPrimaryBtn}
                          disabled={Boolean(buyingKey) || fish < wp.price}
                          onClick={() => handleBuyEntry("wall", wp.id, wp.name, wp.price)}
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
                          onClick={() => applyFlooring(fl.id, fl.name)}
                        >
                          {active ? "当前地板" : "应用地板"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={styles.trayPrimaryBtn}
                          disabled={Boolean(buyingKey) || fish < fl.price}
                          onClick={() => handleBuyEntry("floor", fl.id, fl.name, fl.price)}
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
                      onPointerDown={(e) => startTrayDrag(e, kind)}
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
                          onClick={() => handleBuyEntry("item", kind, spec.name, spec.price)}
                        >
                          {isBuying ? "购买中..." : `🐟 ${spec.price} 购买`}
                        </button>
                      ) : placedItem ? (
                        <>
                          <button
                            type="button"
                            className={styles.trayPlacedBtn}
                            onClick={() => selectPlacedItem(placedItem)}
                          >
                            已摆 · 选中
                          </button>
                          <button
                            type="button"
                            className={styles.trayStashMiniBtn}
                            onClick={() => stashItemById(placedItem.id)}
                          >
                            收回
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className={styles.trayPrimaryBtn}
                          onClick={() => quickPlaceFromTray(kind)}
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
        ) : null}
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
