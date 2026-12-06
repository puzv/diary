import {
  DEFAULT_NOTE_TEXT,
  FLOORINGS,
  type FlooringId,
  MAX_NOTE_LENGTH,
  NookCatalog,
  type NookInventory,
  type NookItemKind,
  type NookPlacedItem,
  type NookPresetId,
  type NookRoomState,
  OBLIQUE_GRID,
  STARTER_OWNED_FLOORS,
  STARTER_OWNED_ITEMS,
  STARTER_OWNED_WALLS,
  WALLPAPERS,
  type WallpaperId,
  buildReadCornerPreset,
} from "./catalog-data.ts";
import { boxesOverlap, snapHalf } from "./grid-geometry.ts";

export function normalizeInventory(raw: unknown): NookInventory {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const wallSet = new Set<WallpaperId>(STARTER_OWNED_WALLS);
  const floorSet = new Set<FlooringId>(STARTER_OWNED_FLOORS);
  const itemSet = new Set<NookItemKind>(STARTER_OWNED_ITEMS);

  if (Array.isArray(obj.ownedWalls)) {
    for (const id of obj.ownedWalls) {
      if (typeof id === "string" && id in WALLPAPERS) wallSet.add(id as WallpaperId);
    }
  }
  if (Array.isArray(obj.ownedFloors)) {
    for (const id of obj.ownedFloors) {
      if (typeof id === "string" && id in FLOORINGS) floorSet.add(id as FlooringId);
    }
  }
  if (Array.isArray(obj.ownedItems)) {
    for (const id of obj.ownedItems) {
      if (typeof id === "string" && id in NookCatalog) itemSet.add(id as NookItemKind);
    }
  }

  return {
    ownedWalls: Array.from(wallSet),
    ownedFloors: Array.from(floorSet),
    ownedItems: Array.from(itemSet),
  };
}

const ITEM_ID_RE = /^[a-zA-Z0-9_-]{2,48}$/;

export function validateRoomStateStructure(
  raw: unknown,
  inventory: NookInventory,
): { ok: true; state: NookRoomState } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "无效的房间数据结构" };
  }
  const obj = raw as Record<string, unknown>;
  const wallpaperId = typeof obj.wallpaperId === "string" ? obj.wallpaperId : "wall_plaster";
  const flooringId = typeof obj.flooringId === "string" ? obj.flooringId : "floor_oak";

  if (!(wallpaperId in WALLPAPERS) || !inventory.ownedWalls.includes(wallpaperId as WallpaperId)) {
    return { ok: false, error: "墙纸未解锁或不存在" };
  }
  if (!(flooringId in FLOORINGS) || !inventory.ownedFloors.includes(flooringId as FlooringId)) {
    return { ok: false, error: "地板未解锁或不存在" };
  }

  const activePreset: NookPresetId =
    obj.activePreset === "read_corner" || obj.activePreset === "study_corner" || obj.activePreset === "custom"
      ? obj.activePreset
      : "custom";

  if (!Array.isArray(obj.placed) || obj.placed.length > 32) {
    return { ok: false, error: "摆放物品数量异常" };
  }

  const normalized: NookPlacedItem[] = [];
  const seenIds = new Set<string>();
  const seenKinds = new Set<NookItemKind>();

  for (const entry of obj.placed) {
    if (!entry || typeof entry !== "object") {
      return { ok: false, error: "家具项格式无效" };
    }
    const item = entry as Record<string, unknown>;
    if (typeof item.id !== "string" || !ITEM_ID_RE.test(item.id) || seenIds.has(item.id)) {
      return { ok: false, error: "家具 ID 无效或重复" };
    }
    if (typeof item.kind !== "string" || !(item.kind in NookCatalog)) {
      return { ok: false, error: "未知家具类型" };
    }
    const kind = item.kind as NookItemKind;
    if (!inventory.ownedItems.includes(kind) || seenKinds.has(kind)) {
      return { ok: false, error: "包含未解锁或重复的家具" };
    }
    const spec = NookCatalog[kind];
    seenIds.add(item.id);
    seenKinds.add(kind);

    const flipX = Boolean(item.flipX);
    const lit = typeof item.lit === "boolean" ? item.lit : undefined;
    const noteText =
      spec.isNote && typeof item.noteText === "string"
        ? item.noteText.trim().slice(0, MAX_NOTE_LENGTH) || DEFAULT_NOTE_TEXT
        : undefined;

    const layer = item.layer;
    if (layer === "wall") {
      if (spec.layer !== "wall") return { ok: false, error: "图层类型不匹配" };
      const col = typeof item.col === "number" ? snapHalf(item.col) : NaN;
      const wallY = typeof item.wallY === "number" ? Math.round(item.wallY) : NaN;
      const wCols = spec.wCols ?? 1;
      if (!Number.isFinite(col) || col < 0 || col > OBLIQUE_GRID.cols - wCols || !Number.isFinite(wallY) || wallY < 145 || wallY > 198) {
        return { ok: false, error: "墙面坐标越界" };
      }
      normalized.push({ id: item.id, kind, layer: "wall", flipX, col, wallY, lit, noteText });
    } else if (layer === "rug" || layer === "floor") {
      if (spec.layer !== layer) return { ok: false, error: "图层类型不匹配" };
      const gx = typeof item.gx === "number" ? snapHalf(item.gx) : NaN;
      const gy = typeof item.gy === "number" ? snapHalf(item.gy) : NaN;
      const gw = spec.gw ?? 1;
      const gh = spec.gh ?? 1;
      if (!Number.isFinite(gx) || gx < 0 || gx > OBLIQUE_GRID.cols - gw || !Number.isFinite(gy) || gy < 0 || gy > OBLIQUE_GRID.rows - gh) {
        return { ok: false, error: "地面坐标越界" };
      }
      normalized.push({ id: item.id, kind, layer, flipX, gx, gy, lit });
    } else if (layer === "surface") {
      if (!spec.stackable || typeof item.parentId !== "string" || !ITEM_ID_RE.test(item.parentId) || typeof item.slotIdx !== "number") {
        return { ok: false, error: "桌面叠放信息无效" };
      }
      normalized.push({
        id: item.id,
        kind,
        layer: "surface",
        flipX,
        parentId: item.parentId,
        slotIdx: Math.trunc(item.slotIdx),
        lit,
      });
    } else {
      return { ok: false, error: "未知家具图层" };
    }
  }

  // Verify non-overlap & valid parent slots
  const usedSlots = new Set<string>();
  for (let i = 0; i < normalized.length; i++) {
    const a = normalized[i];
    const specA = NookCatalog[a.kind];
    if (a.layer === "surface") {
      const parent = normalized.find((p) => p.id === a.parentId);
      const pSpec = parent ? NookCatalog[parent.kind] : null;
      if (!parent || !pSpec?.maxSlots || a.slotIdx === undefined || a.slotIdx < 0 || a.slotIdx >= pSpec.maxSlots) {
        return { ok: false, error: "桌面母体或槽位无效" };
      }
      const slotKey = `${parent.id}:${a.slotIdx}`;
      if (usedSlots.has(slotKey)) return { ok: false, error: "桌面槽位冲突" };
      usedSlots.add(slotKey);
      continue;
    }

    for (let j = i + 1; j < normalized.length; j++) {
      const b = normalized[j];
      if (b.layer !== a.layer) continue;
      const specB = NookCatalog[b.kind];
      if (a.layer === "wall") {
        if (boxesOverlap(a.col!, a.wallY! - 55, specA.wCols ?? 1, 65, b.col!, b.wallY! - 55, specB.wCols ?? 1, 65)) {
          return { ok: false, error: "墙面物品存在重叠" };
        }
      } else {
        if (boxesOverlap(a.gx!, a.gy!, specA.gw ?? 1, specA.gh ?? 1, b.gx!, b.gy!, specB.gw ?? 1, specB.gh ?? 1)) {
          return { ok: false, error: "地面或地毯物品存在重叠" };
        }
      }
    }
  }

  return {
    ok: true,
    state: {
      version: 1,
      activePreset,
      wallpaperId: wallpaperId as WallpaperId,
      flooringId: flooringId as FlooringId,
      placed: normalized,
    },
  };
}

export function normalizeRoomState(raw: unknown, inventory: NookInventory): NookRoomState {
  if (raw && typeof raw === "object" && Object.keys(raw as Record<string, unknown>).length > 0) {
    const validated = validateRoomStateStructure(raw, inventory);
    if (validated.ok) return validated.state;
  }
  return buildReadCornerPreset(inventory);
}
