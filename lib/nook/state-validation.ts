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
  type NookWallSide,
  OBLIQUE_GRID,
  STARTER_OWNED_FLOORS,
  STARTER_OWNED_ITEMS,
  STARTER_OWNED_WALLS,
  WALLPAPERS,
  type WallpaperId,
  buildReadCornerPreset,
  buildStudyCornerPreset,
} from "./catalog-data.ts";
import { boxesOverlap, findAutoSpot, snapHalf } from "./grid-geometry.ts";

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
      const rawSide = item.wallSide;
      if (rawSide !== undefined && rawSide !== "back" && rawSide !== "left" && rawSide !== "right") {
        return { ok: false, error: "墙面方位无效" };
      }
      const wallSide: NookWallSide = rawSide === "left" || rawSide === "right" ? rawSide : "back";
      const maxCols = wallSide === "back" ? OBLIQUE_GRID.cols : OBLIQUE_GRID.sideWallCols;
      const col = typeof item.col === "number" ? snapHalf(item.col) : NaN;
      const wallY = typeof item.wallY === "number" ? Math.round(item.wallY) : NaN;
      const wCols = spec.wCols ?? 1;
      if (
        !Number.isFinite(col) ||
        col < 0 ||
        col > maxCols - wCols ||
        !Number.isFinite(wallY) ||
        wallY < OBLIQUE_GRID.minWallY ||
        wallY > OBLIQUE_GRID.maxWallY
      ) {
        return { ok: false, error: "墙面坐标越界" };
      }
      normalized.push({
        id: item.id,
        kind,
        layer: "wall",
        flipX,
        wallSide: wallSide === "back" && rawSide === undefined ? undefined : wallSide,
        col,
        wallY,
        lit,
        noteText,
      });
    } else if (layer === "rug" || layer === "floor" || layer === "ceiling") {
      if (spec.layer !== layer) return { ok: false, error: "图层类型不匹配" };
      const gx = typeof item.gx === "number" ? snapHalf(item.gx) : NaN;
      const gy = typeof item.gy === "number" ? snapHalf(item.gy) : NaN;
      const gw = spec.gw ?? 1;
      const gh = spec.gh ?? 1;
      if (!Number.isFinite(gx) || gx < 0 || gx > OBLIQUE_GRID.cols - gw || !Number.isFinite(gy) || gy < 0 || gy > OBLIQUE_GRID.rows - gh) {
        return { ok: false, error: layer === "ceiling" ? "天花板坐标越界" : "地面坐标越界" };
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
        const sideA: NookWallSide = a.wallSide === "left" || a.wallSide === "right" ? a.wallSide : "back";
        const sideB: NookWallSide = b.wallSide === "left" || b.wallSide === "right" ? b.wallSide : "back";
        if (
          sideA === sideB &&
          boxesOverlap(a.col!, a.wallY! - 55, specA.wCols ?? 1, 65, b.col!, b.wallY! - 55, specB.wCols ?? 1, 65)
        ) {
          return { ok: false, error: "墙面物品存在重叠" };
        }
      } else {
        if (boxesOverlap(a.gx!, a.gy!, specA.gw ?? 1, specA.gh ?? 1, b.gx!, b.gy!, specB.gw ?? 1, specB.gh ?? 1)) {
          return { ok: false, error: a.layer === "ceiling" ? "天花板挂饰存在重叠" : "地面或地毯物品存在重叠" };
        }
      }
    }
  }

  return {
    ok: true,
    state: {
      version: 2,
      activePreset,
      wallpaperId: wallpaperId as WallpaperId,
      flooringId: flooringId as FlooringId,
      placed: normalized,
    },
  };
}

function migrateLegacyRoomState(raw: Record<string, unknown>, inventory: NookInventory): NookRoomState | null {
  if (raw.activePreset === "read_corner") return buildReadCornerPreset(inventory);
  if (raw.activePreset === "study_corner") return buildStudyCornerPreset(inventory);
  if (!Array.isArray(raw.placed)) return null;

  const wallpaperId: WallpaperId =
    typeof raw.wallpaperId === "string" &&
    raw.wallpaperId in WALLPAPERS &&
    inventory.ownedWalls.includes(raw.wallpaperId as WallpaperId)
      ? (raw.wallpaperId as WallpaperId)
      : "wall_plaster";
  const flooringId: FlooringId =
    typeof raw.flooringId === "string" &&
    raw.flooringId in FLOORINGS &&
    inventory.ownedFloors.includes(raw.flooringId as FlooringId)
      ? (raw.flooringId as FlooringId)
      : "floor_oak";

  const placed: NookPlacedItem[] = [];
  const seenKinds = new Set<NookItemKind>();
  const rawItems = raw.placed.filter((e): e is Record<string, unknown> => Boolean(e && typeof e === "object"));
  // Place non-surface items first, then stackable surface items
  const ordered = [
    ...rawItems.filter((i) => i.layer !== "surface"),
    ...rawItems.filter((i) => i.layer === "surface"),
  ];

  for (const item of ordered) {
    if (typeof item.id !== "string" || !ITEM_ID_RE.test(item.id)) continue;
    if (typeof item.kind !== "string" || !(item.kind in NookCatalog)) continue;
    const kind = item.kind as NookItemKind;
    if (!inventory.ownedItems.includes(kind) || seenKinds.has(kind)) continue;
    const spec = NookCatalog[kind];
    const flipX = Boolean(item.flipX);
    const lit = typeof item.lit === "boolean" ? item.lit : undefined;
    const noteText =
      spec.isNote && typeof item.noteText === "string"
        ? item.noteText.trim().slice(0, MAX_NOTE_LENGTH) || DEFAULT_NOTE_TEXT
        : undefined;

    if (item.layer === "surface" && spec.stackable && typeof item.parentId === "string" && typeof item.slotIdx === "number") {
      const parent = placed.find((p) => p.id === item.parentId);
      const pSpec = parent ? NookCatalog[parent.kind] : null;
      if (parent && pSpec?.maxSlots && item.slotIdx >= 0 && item.slotIdx < pSpec.maxSlots) {
        placed.push({ id: item.id, kind, layer: "surface", flipX, parentId: parent.id, slotIdx: item.slotIdx, lit });
        seenKinds.add(kind);
        continue;
      }
    }

    if (item.layer === "wall" && spec.layer === "wall" && typeof item.col === "number" && typeof item.wallY === "number") {
      const wCols = spec.wCols ?? 1;
      const wallSide: NookWallSide =
        item.wallSide === "left" || item.wallSide === "right" ? item.wallSide : "back";
      const maxCols = wallSide === "back" ? OBLIQUE_GRID.cols : OBLIQUE_GRID.sideWallCols;
      const clampedCol = Math.max(0, Math.min(maxCols - wCols, snapHalf(item.col)));
      const clampedY = Math.max(OBLIQUE_GRID.minWallY, Math.min(196, Math.round(item.wallY)));
      const candidate: NookPlacedItem = {
        id: item.id,
        kind,
        layer: "wall",
        flipX,
        wallSide: item.wallSide === undefined ? undefined : wallSide,
        col: clampedCol,
        wallY: clampedY,
        lit,
        noteText,
      };
      const test = validateRoomStateStructure({ wallpaperId, flooringId, placed: [...placed, candidate] }, inventory);
      if (test.ok) {
        placed.push(candidate);
        seenKinds.add(kind);
        continue;
      }
    } else if (
      (item.layer === "floor" || item.layer === "rug" || item.layer === "ceiling") &&
      spec.layer === item.layer &&
      typeof item.gx === "number" &&
      typeof item.gy === "number"
    ) {
      const gw = spec.gw ?? 1;
      const gh = spec.gh ?? 1;
      const clampedGx = Math.max(0, Math.min(OBLIQUE_GRID.cols - gw, snapHalf(item.gx)));
      const clampedGy = Math.max(0, Math.min(OBLIQUE_GRID.rows - gh, snapHalf(item.gy)));
      const candidate: NookPlacedItem = { id: item.id, kind, layer: item.layer, flipX, gx: clampedGx, gy: clampedGy, lit };
      const test = validateRoomStateStructure({ wallpaperId, flooringId, placed: [...placed, candidate] }, inventory);
      if (test.ok) {
        placed.push(candidate);
        seenKinds.add(kind);
        continue;
      }
    }

    const spot = findAutoSpot(placed, kind);
    if (spot && spot.layer) {
      placed.push({
        id: item.id,
        kind,
        layer: spot.layer,
        flipX,
        wallSide: spot.wallSide,
        col: spot.col,
        wallY: spot.wallY,
        gx: spot.gx,
        gy: spot.gy,
        parentId: spot.parentId,
        slotIdx: spot.slotIdx,
        lit,
        noteText,
      });
      seenKinds.add(kind);
    }
  }

  return { version: 2, activePreset: "custom", wallpaperId, flooringId, placed };
}

export function normalizeRoomState(raw: unknown, inventory: NookInventory): NookRoomState {
  if (raw && typeof raw === "object" && Object.keys(raw as Record<string, unknown>).length > 0) {
    const validated = validateRoomStateStructure(raw, inventory);
    if (validated.ok) return validated.state;
    const migrated = migrateLegacyRoomState(raw as Record<string, unknown>, inventory);
    if (migrated) return migrated;
  }
  return buildReadCornerPreset(inventory);
}
