"use client";

import type React from "react";
import { useEffect, useRef, useState } from "react";

import {
  DEFAULT_NOTE_TEXT,
  NookCatalog,
  type NookItemKind,
  type NookPlacedItem,
  type NookRoomState,
  type PlacementCandidate3D,
  type StudyCamera3D,
  validatePlacement3D,
} from "@/lib/nook-catalog";

export function newRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`;
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function newPlacedId(kind: NookItemKind): string {
  return `n_${kind}_${Date.now().toString(36).slice(-5)}_${Math.random().toString(36).slice(2, 5)}`;
}

type DragSession = {
  mode: "move" | "tray";
  id: string;
  kind: NookItemKind;
  snapshot?: NookPlacedItem;
  lastCandidate: PlacementCandidate3D | null;
  lastSnapKey: string | null;
  snapSeq: number;
};

export type DragUiState = {
  draggingId: string;
  draggingKind: NookItemKind;
  surfaceParentId: string | null;
  preview: PlacementCandidate3D | null;
  ghost: { kind: NookItemKind; x: number; y: number } | null;
  edgePanDir: -1 | 0 | 1;
  snapKey: string | null;
  snapSeq: number;
};

function getCandidateSnapKey(cand: PlacementCandidate3D | null): string | null {
  if (!cand) return null;
  if (cand.layer === "surface") {
    return `surface:${cand.parentId}:${cand.slotIdx}:${cand.ok ? 1 : 0}`;
  }
  if (cand.layer === "wall") {
    return `wall:${cand.wallSide}:${cand.col}:${cand.wallY}:${cand.ok ? 1 : 0}`;
  }
  return `${cand.layer}:${cand.gx}:${cand.gy}:${cand.ok ? 1 : 0}`;
}

type UseNookDragOptions = {
  arranging: boolean;
  ownedItems: readonly NookItemKind[];
  roomStateRef: React.MutableRefObject<NookRoomState>;
  stageRef: React.RefObject<HTMLDivElement | null>;
  camera3DRef: React.RefObject<StudyCamera3D>;
  setRoomState: React.Dispatch<React.SetStateAction<NookRoomState>>;
  commitRoomState: (nextState: NookRoomState, persist?: boolean) => void;
  onSelectPlacedItem: (item: NookPlacedItem) => void;
  onToggleLampLit: (id: string) => void;
  onTapBowl?: () => void;
  onEdgeYaw?: (deltaDeg: number) => void;
  onCeilingDragChange?: (active: boolean) => void;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
};

export function useNookDrag({
  arranging,
  ownedItems,
  roomStateRef,
  stageRef,
  camera3DRef,
  setRoomState,
  commitRoomState,
  onSelectPlacedItem,
  onToggleLampLit,
  onTapBowl,
  onEdgeYaw,
  onCeilingDragChange,
  showToast,
}: UseNookDragOptions) {
  const dragSessionRef = useRef<DragSession | null>(null);
  const lastPointerRef = useRef<{ clientX: number; clientY: number } | null>(null);
  const edgeDirRef = useRef<-1 | 0 | 1>(0);
  const [draggingActive, setDraggingActive] = useState(false);
  const [dragUi, setDragUi] = useState<DragUiState | null>(null);

  function startMoveDrag(e: React.PointerEvent<Element>, item: NookPlacedItem) {
    const spec = NookCatalog[item.kind];
    if (!arranging) {
      e.stopPropagation();
      if (spec.isLamp) {
        onToggleLampLit(item.id);
      } else if (item.kind === "ceramic_bowl" && onTapBowl) {
        onTapBowl();
      } else if (spec.isNote) {
        showToast(`📝 「${item.noteText || DEFAULT_NOTE_TEXT}」`, "ok");
      } else if (item.kind === "vermilion_diary") {
        showToast("📖 今日日记已记录，随时返回「日记」落笔");
      } else {
        showToast(`「${spec.name}」 · 打开「营造」可自由拖拽至地板或三面墙`);
      }
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    onSelectPlacedItem(item);
    lastPointerRef.current = { clientX: e.clientX, clientY: e.clientY };
    edgeDirRef.current = 0;
    dragSessionRef.current = {
      mode: "move",
      id: item.id,
      kind: item.kind,
      snapshot: { ...item },
      lastCandidate: null,
      lastSnapKey: null,
      snapSeq: 0,
    };
    setDragUi({
      draggingId: item.id,
      draggingKind: item.kind,
      surfaceParentId: null,
      preview: null,
      ghost: null,
      edgePanDir: 0,
      snapKey: null,
      snapSeq: 0,
    });
    onCeilingDragChange?.(spec.layer === "ceiling");
    setDraggingActive(true);
  }

  function startTrayDrag(e: React.PointerEvent<HTMLDivElement>, kind: NookItemKind) {
    if (!arranging || !ownedItems.includes(kind)) return;
    if (roomStateRef.current.placed.some((p) => p.kind === kind)) return;
    e.preventDefault();

    lastPointerRef.current = { clientX: e.clientX, clientY: e.clientY };
    edgeDirRef.current = 0;
    dragSessionRef.current = {
      mode: "tray",
      id: newPlacedId(kind),
      kind,
      lastCandidate: null,
      lastSnapKey: null,
      snapSeq: 0,
    };
    setDragUi({
      draggingId: "",
      draggingKind: kind,
      surfaceParentId: null,
      preview: null,
      ghost: { kind, x: e.clientX, y: e.clientY },
      edgePanDir: 0,
      snapKey: null,
      snapSeq: 0,
    });
    onCeilingDragChange?.(NookCatalog[kind].layer === "ceiling");
    setDraggingActive(true);
  }

  useEffect(() => {
    if (!draggingActive) return;

    const evaluateAtClient = (clientX: number, clientY: number) => {
      const ds = dragSessionRef.current;
      const stageEl = stageRef.current;
      if (!ds || !stageEl) return;

      const rect = stageEl.getBoundingClientRect();
      const insideStage =
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom;

      const sx = clientX - rect.left;
      const sy = clientY - rect.top;

      // Compute left/right 14% edge auto-pan direction
      const edgeBand = Math.max(46, Math.min(120, rect.width * 0.14));
      let nextEdgeDir: -1 | 0 | 1 = 0;
      if (insideStage) {
        if (sx < edgeBand) nextEdgeDir = -1;
        else if (sx > rect.width - edgeBand) nextEdgeDir = 1;
      }
      const edgeChanged = nextEdgeDir !== edgeDirRef.current;
      edgeDirRef.current = nextEdgeDir;

      if (!insideStage) {
        const hadSnap = ds.lastSnapKey !== null;
        ds.lastCandidate = null;
        ds.lastSnapKey = null;
        if (hadSnap || edgeChanged || ds.mode === "tray") {
          setDragUi({
            draggingId: ds.id,
            draggingKind: ds.kind,
            surfaceParentId: null,
            preview: null,
            ghost: ds.mode === "tray" ? { kind: ds.kind, x: clientX, y: clientY } : null,
            edgePanDir: 0,
            snapKey: null,
            snapSeq: ds.snapSeq,
          });
        }
        return;
      }

      const ignoreId = ds.mode === "move" ? ds.id : null;
      const cand = validatePlacement3D(
        roomStateRef.current.placed,
        ds.kind,
        sx,
        sy,
        camera3DRef.current,
        ignoreId,
      );
      ds.lastCandidate = cand;

      const nextSnapKey = getCandidateSnapKey(cand);
      const snapChanged = nextSnapKey !== ds.lastSnapKey;
      if (snapChanged) {
        ds.lastSnapKey = nextSnapKey;
        ds.snapSeq += 1;
      }

      if (ds.mode === "move" && cand.ok && snapChanged) {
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
              wallSide: cand.wallSide,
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

      if (snapChanged || edgeChanged || ds.mode === "tray") {
        setDragUi({
          draggingId: ds.id,
          draggingKind: ds.kind,
          surfaceParentId: cand.ok && cand.layer === "surface" ? cand.parentId : null,
          preview: cand,
          ghost: ds.mode === "tray" ? { kind: ds.kind, x: clientX, y: clientY } : null,
          edgePanDir: nextEdgeDir,
          snapKey: nextSnapKey,
          snapSeq: ds.snapSeq,
        });
      }
    };

    const onMove = (ev: PointerEvent) => {
      lastPointerRef.current = { clientX: ev.clientX, clientY: ev.clientY };
      evaluateAtClient(ev.clientX, ev.clientY);
    };

    // Continuous rAF edge auto-pan loop so dragging near screen edge smoothly turns to Left/Right wall
    let rafId = 0;
    let lastTs = performance.now();
    const edgeLoop = (nowTs: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      const dir = edgeDirRef.current;
      if (dir !== 0 && onEdgeYaw && lastPointerRef.current) {
        const isMobileWidth = (stageRef.current?.clientWidth ?? 960) < 760;
        onEdgeYaw(dir * dt * (isMobileWidth ? 46 : 26));
        evaluateAtClient(lastPointerRef.current.clientX, lastPointerRef.current.clientY);
      }
      rafId = window.requestAnimationFrame(edgeLoop);
    };
    rafId = window.requestAnimationFrame(edgeLoop);

    const onUp = (ev: PointerEvent) => {
      const ds = dragSessionRef.current;
      dragSessionRef.current = null;
      lastPointerRef.current = null;
      edgeDirRef.current = 0;
      onCeilingDragChange?.(false);
      setDragUi(null);
      setDraggingActive(false);
      if (!ds) return;

      if (ev.type === "pointercancel") {
        if (ds.mode === "move" && ds.snapshot) {
          const restored: NookRoomState = {
            ...roomStateRef.current,
            placed: roomStateRef.current.placed.map((p) => (p.id === ds.id ? ds.snapshot! : p)),
          };
          commitRoomState(restored, false);
        }
        return;
      }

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
          wallSide: cand.layer === "wall" ? cand.wallSide : undefined,
          col: cand.layer === "wall" ? cand.col : undefined,
          wallY: cand.layer === "wall" ? cand.wallY : undefined,
          gx:
            cand.layer === "floor" || cand.layer === "rug" || cand.layer === "ceiling"
              ? cand.gx
              : undefined,
          gy:
            cand.layer === "floor" || cand.layer === "rug" || cand.layer === "ceiling"
              ? cand.gy
              : undefined,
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
        onSelectPlacedItem(newItem);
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
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [
    camera3DRef,
    commitRoomState,
    draggingActive,
    onCeilingDragChange,
    onEdgeYaw,
    onSelectPlacedItem,
    roomStateRef,
    setRoomState,
    showToast,
    stageRef,
  ]);

  return { dragUi, startMoveDrag, startTrayDrag };
}
