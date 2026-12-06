"use client";

import type React from "react";
import { useEffect, useRef, useState } from "react";

import {
  DEFAULT_NOTE_TEXT,
  NookCatalog,
  type NookItemKind,
  type NookPlacedItem,
  type NookRoomState,
  type PlacementCandidate,
  validatePlacementCandidate,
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

export type DragUiState = {
  draggingId: string;
  surfaceParentId: string | null;
  preview: PlacementCandidate | null;
  ghost: { kind: NookItemKind; x: number; y: number } | null;
};

type UseNookDragOptions = {
  arranging: boolean;
  ownedItems: readonly NookItemKind[];
  roomStateRef: React.MutableRefObject<NookRoomState>;
  stageRef?: React.RefObject<HTMLDivElement | null>;
  setRoomState: React.Dispatch<React.SetStateAction<NookRoomState>>;
  commitRoomState: (nextState: NookRoomState, persist?: boolean) => void;
  onSelectPlacedItem: (item: NookPlacedItem) => void;
  onToggleLampLit: (id: string) => void;
  onTapBowl?: () => void;
  onEdgePan?: (dx: number) => void;
  showToast: (msg: string, tone?: "neutral" | "ok" | "error") => void;
};

export function useNookDrag({
  arranging,
  ownedItems,
  roomStateRef,
  stageRef,
  setRoomState,
  commitRoomState,
  onSelectPlacedItem,
  onToggleLampLit,
  onTapBowl,
  onEdgePan,
  showToast,
}: UseNookDragOptions) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);
  const [draggingActive, setDraggingActive] = useState(false);
  const [dragUi, setDragUi] = useState<DragUiState | null>(null);

  function startMoveDrag(e: React.PointerEvent<SVGGElement>, item: NookPlacedItem) {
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
        showToast("📖 今日日记已记录，点左上角「← 写日记」随时落笔");
      } else {
        showToast(`「${spec.name}」 · 点右上角「布置」可拖拽调整与叠放`);
      }
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    onSelectPlacedItem(item);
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
    if (!arranging || !ownedItems.includes(kind)) return;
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

      if (onEdgePan && stageRef?.current) {
        const sRect = stageRef.current.getBoundingClientRect();
        if (ev.clientX < sRect.left + 40) onEdgePan(6);
        else if (ev.clientX > sRect.right - 40) onEdgePan(-6);
      }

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
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [draggingActive, commitRoomState, onEdgePan, onSelectPlacedItem, roomStateRef, setRoomState, showToast, stageRef]);

  return { svgRef, dragUi, startMoveDrag, startTrayDrag };
}
