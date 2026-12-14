import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { draftHref, timelineHref } from "../app/(app)/timeline/notebook-links.ts";
import { buildMatrices, buildSubdividedSheet } from "../components/companion/pack-tear-webgl.ts";
import {
  REQUEST_ID_RE,
  UUID_RE,
  isPgUniqueViolation,
} from "../lib/actions/companion/idempotency-guard.ts";
import { entryTitle, formatDiaryDate, formatUpdatedAt } from "../lib/entries.ts";
import { formatCooldownShort } from "../lib/nook/clean-copy.ts";
import {
  MAX_STUDY_CATS,
  normalizeStudyCatIds,
  rollCatCardTemplate,
  sanitizeCatNickname,
} from "../lib/nook/cat-pool.ts";
import {
  STUDY_3D,
  computeStudyCamera3D,
  getParentTopWorld3D,
  getWallMaxCols,
  project3D,
  wallToLocalPx,
  wallYToWorldY,
  worldYToWallY,
} from "../lib/nook/perspective-engine.ts";
import {
  normalizeInventory,
  normalizeRoomState,
  validateRoomStateStructure,
} from "../lib/nook/state-validation.ts";

describe("companion idempotency guards & PG unique violation detection", () => {
  it("recognizes Prisma P2002, raw-query P2010(23505), and native PG 23505 while rejecting other errors", () => {
    assert.equal(isPgUniqueViolation({ code: "P2002" }), true);
    assert.equal(isPgUniqueViolation({ code: "P2010", meta: { code: "23505", message: "dup" } }), true);
    assert.equal(isPgUniqueViolation({ code: "23505" }), true);

    assert.equal(isPgUniqueViolation({ code: "P2010", meta: { code: "22P02" } }), false);
    assert.equal(isPgUniqueViolation({ code: "P2025" }), false);
    assert.equal(isPgUniqueViolation(new Error("connection timeout")), false);
    assert.equal(isPgUniqueViolation(null), false);
    assert.equal(isPgUniqueViolation("23505"), false);
  });

  it("enforces strict REQUEST_ID_RE and UUID_RE boundaries", () => {
    assert.equal(REQUEST_ID_RE.test("abcd1234"), true);
    assert.equal(REQUEST_ID_RE.test("a".repeat(64)), true);
    assert.equal(REQUEST_ID_RE.test("req_2026-12-15_AB"), true);

    assert.equal(REQUEST_ID_RE.test("short77"), false);
    assert.equal(REQUEST_ID_RE.test("a".repeat(65)), false);
    assert.equal(REQUEST_ID_RE.test("bad id!@#"), false);

    assert.equal(UUID_RE.test("550e8400-e29b-41d4-a716-446655440000"), true);
    assert.equal(UUID_RE.test("550E8400-E29B-41D4-A716-446655440000"), true);
    assert.equal(UUID_RE.test("not-a-uuid"), false);
  });
});

describe("room state validation adversarial & legacy migration edge cases", () => {
  const fullInv = normalizeInventory({
    ownedWalls: ["wall_plaster", "wall_sage"],
    ownedFloors: ["floor_oak", "floor_walnut"],
    ownedItems: [
      "win_arch",
      "shelf_wall",
      "lamp_sconce",
      "wall_note",
      "rug_kilim",
      "desk_oak",
      "side_table",
      "vermilion_diary",
      "lamp_desk",
      "ceramic_bowl",
      "ceiling_pendant",
      "ceiling_ivy",
    ],
  });

  it("rejects oversized placed arrays, duplicate IDs/kinds, invalid IDs, NaN coords, and bad wallSide", () => {
    const tooMany = Array.from({ length: 33 }, (_, i) => ({
      id: `item_${i}`,
      kind: "ceramic_bowl",
      layer: "floor",
      flipX: false,
      gx: 0,
      gy: 0,
    }));
    assert.equal(validateRoomStateStructure({ wallpaperId: "wall_plaster", flooringId: "floor_oak", placed: tooMany }, fullInv).ok, false);

    // Invalid ITEM_ID_RE
    assert.equal(
      validateRoomStateStructure({
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [{ id: "bad id!", kind: "ceramic_bowl", layer: "floor", flipX: false, gx: 1, gy: 1 }],
      }, fullInv).ok,
      false,
    );

    // Duplicate ID
    assert.equal(
      validateRoomStateStructure({
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [
          { id: "dup_1", kind: "ceramic_bowl", layer: "floor", flipX: false, gx: 1, gy: 1 },
          { id: "dup_1", kind: "desk_oak", layer: "floor", flipX: false, gx: 3, gy: 1 },
        ],
      }, fullInv).ok,
      false,
    );

    // Duplicate kind
    assert.equal(
      validateRoomStateStructure({
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [
          { id: "bowl_a", kind: "ceramic_bowl", layer: "floor", flipX: false, gx: 1, gy: 1 },
          { id: "bowl_b", kind: "ceramic_bowl", layer: "floor", flipX: false, gx: 3, gy: 1 },
        ],
      }, fullInv).ok,
      false,
    );

    // NaN / Infinity coordinates
    assert.equal(
      validateRoomStateStructure({
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [{ id: "bowl_nan", kind: "ceramic_bowl", layer: "floor", flipX: false, gx: Number.NaN, gy: 1 }],
      }, fullInv).ok,
      false,
    );
    assert.equal(
      validateRoomStateStructure({
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [{ id: "bowl_inf", kind: "ceramic_bowl", layer: "floor", flipX: false, gx: Number.POSITIVE_INFINITY, gy: 1 }],
      }, fullInv).ok,
      false,
    );

    // Invalid wallSide
    assert.equal(
      validateRoomStateStructure({
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [{ id: "win_bad", kind: "win_arch", layer: "wall", wallSide: "front", flipX: false, col: 1, wallY: 160 }],
      }, fullInv).ok,
      false,
    );
  });

  it("rejects invalid surface parent, out-of-bounds/colliding surface slots, and ceiling overlaps", () => {
    // Missing parent
    assert.equal(
      validateRoomStateStructure({
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [{ id: "diary_orphan", kind: "vermilion_diary", layer: "surface", flipX: false, parentId: "desk_missing", slotIdx: 0 }],
      }, fullInv).ok,
      false,
    );

    // Out-of-bounds slotIdx & duplicate slotIdx on valid desk_oak
    assert.equal(
      validateRoomStateStructure({
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [
          { id: "desk_1", kind: "desk_oak", layer: "floor", flipX: false, gx: 1, gy: 1 },
          { id: "diary_oob", kind: "vermilion_diary", layer: "surface", flipX: false, parentId: "desk_1", slotIdx: 99 },
        ],
      }, fullInv).ok,
      false,
    );
    assert.equal(
      validateRoomStateStructure({
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [
          { id: "desk_1", kind: "desk_oak", layer: "floor", flipX: false, gx: 1, gy: 1 },
          { id: "diary_1", kind: "vermilion_diary", layer: "surface", flipX: false, parentId: "desk_1", slotIdx: 0 },
          { id: "lamp_1", kind: "lamp_desk", layer: "surface", flipX: false, parentId: "desk_1", slotIdx: 0 },
        ],
      }, fullInv).ok,
      false,
    );

    // Overlapping ceiling items
    assert.equal(
      validateRoomStateStructure({
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [
          { id: "ceil_1", kind: "ceiling_pendant", layer: "ceiling", flipX: false, gx: 2, gy: 2 },
          { id: "ceil_2", kind: "ceiling_ivy", layer: "ceiling", flipX: false, gx: 2, gy: 2 },
        ],
      }, fullInv).ok,
      false,
    );
  });

  it("migrates legacy custom layouts with out-of-bounds wall coords and orphaned surface items safely", () => {
    const migrated = normalizeRoomState(
      {
        version: 1,
        activePreset: "custom",
        wallpaperId: "wall_sage",
        flooringId: "floor_walnut",
        placed: [
          { id: "win_old", kind: "win_arch", layer: "wall", flipX: false, col: 99, wallY: 999 },
          { id: "diary_old", kind: "vermilion_diary", layer: "surface", flipX: false, parentId: "gone_desk", slotIdx: 0 },
        ],
      },
      fullInv,
    );
    assert.equal(migrated.version, 2);
    assert.equal(migrated.wallpaperId, "wall_sage");
    assert.equal(migrated.flooringId, "floor_walnut");
    assert.equal(validateRoomStateStructure(migrated, fullInv).ok, true);
  });
});

describe("2.5D perspective camera, projection singularity guard & wall coordinate helpers", () => {
  it("clamps camera parameters cleanly across tiny mobile, ultrawide desktop, closeup, and ceiling pitch", () => {
    const tinyMobile = computeStudyCamera3D({
      stageW: 200,
      stageH: 250,
      arranging: true,
      desktopCuriosOpen: true,
      isMobile: true,
      yawDeg: 46,
      pitchOffsetDeg: -22,
    });
    assert.equal(tinyMobile.stageW, 320);
    assert.equal(tinyMobile.stageH, 320);
    assert.ok(tinyMobile.fov >= 500 && tinyMobile.fov <= 640);
    assert.equal(tinyMobile.offX, -165);
    assert.equal(tinyMobile.pitchDeg, -11);

    const desktopOverview = computeStudyCamera3D({
      stageW: 1600,
      stageH: 960,
      arranging: false,
      desktopCuriosOpen: true,
      isMobile: false,
      yawDeg: 0,
      zoomMode: "overview",
    });
    const desktopCloseup = computeStudyCamera3D({
      stageW: 1600,
      stageH: 960,
      arranging: false,
      desktopCuriosOpen: true,
      isMobile: false,
      yawDeg: 0,
      zoomMode: "closeup",
    });
    assert.ok(desktopOverview.offX < 0, "open right curios shifts camera left on desktop");
    assert.ok(desktopCloseup.fov > desktopOverview.fov, "closeup increases fov zoom");
  });

  it("guards project3D against behind-camera singularities and round-trips wallY/worldY", () => {
    const cam = computeStudyCamera3D({
      stageW: 900,
      stageH: 600,
      arranging: false,
      desktopCuriosOpen: false,
      isMobile: false,
      yawDeg: 0,
    });
    const behind = project3D(0, 0, 10_000, cam);
    assert.ok(Number.isFinite(behind.sx) && Number.isFinite(behind.sy));
    assert.equal(behind.depth, 24);

    assert.equal(getWallMaxCols("back"), STUDY_3D.cols);
    assert.equal(getWallMaxCols("left"), STUDY_3D.sideWallCols);
    assert.equal(getWallMaxCols("right"), STUDY_3D.sideWallCols);

    for (const wy of [90, 145, 200]) {
      assert.equal(worldYToWallY(wallYToWorldY(wy)), wy);
    }

    const px = wallToLocalPx("back", 2, 160);
    assert.equal(px.lx, 2 * STUDY_3D.tileW);
    assert.equal(px.ly, wallYToWorldY(160) - STUDY_3D.ceilY);

    const deskTop = getParentTopWorld3D({ id: "desk_1", kind: "desk_oak", layer: "floor", flipX: false, gx: 2, gy: 1 });
    assert.ok(deskTop && deskTop.world.y < STUDY_3D.floorY && deskTop.maxSlots >= 1);
    const shelfTop = getParentTopWorld3D({ id: "shelf_1", kind: "shelf_wall", layer: "wall", wallSide: "left", flipX: false, col: 1, wallY: 140 });
    assert.ok(shelfTop && shelfTop.world.x < 0 && shelfTop.slotAxis.z === -1);
  });
});

describe("cat pool boundaries, timeline links, entry formatting & WebGL sheet math", () => {
  it("handles rollCatCardTemplate bounds, normalizeStudyCatIds caps/exclusivity, and sanitizeCatNickname", () => {
    assert.ok(rollCatCardTemplate("pack", 0).templateCode);
    assert.ok(rollCatCardTemplate("pack", 99).templateCode);
    assert.ok(rollCatCardTemplate("stamps", -10).templateCode);
    assert.ok(rollCatCardTemplate("stamps", 999).templateCode);

    const owned = [
      { id: "c1", templateCode: "journal_nuomi", name: "糯米", artStyle: "journal", rarity: "N", craft: "linen", hasWaxSeal: false, natureLabel: "", favoriteFood: "", solarTerm: "", copies: 1, affection: 0, createdAt: "" },
      { id: "c2", templateCode: "journal_mianmian", name: "绵绵", artStyle: "journal", rarity: "R", craft: "paper", hasWaxSeal: false, natureLabel: "", favoriteFood: "", solarTerm: "", copies: 1, affection: 0, createdAt: "" },
      { id: "c3", templateCode: "pixel_mantou", name: "馒头", artStyle: "pixel", rarity: "SR", craft: "silver", hasWaxSeal: false, natureLabel: "", favoriteFood: "", solarTerm: "", copies: 1, affection: 0, createdAt: "" },
      { id: "c4", templateCode: "collage_zhituan", name: "纸团", artStyle: "collage", rarity: "SSR", craft: "holo", hasWaxSeal: false, natureLabel: "", favoriteFood: "", solarTerm: "", copies: 1, affection: 0, createdAt: "" },
    ] as const;

    const studyIds = normalizeStudyCatIds(["c1", "c2", "c2", "c3", "c4"], null, owned, new Set(["c2"]));
    assert.deepEqual(studyIds, ["c1", "c3", "c4"]);
    assert.equal(studyIds.length, MAX_STUDY_CATS);

    assert.equal(sanitizeCatNickname("  \u0000小橘猫\n\t  "), "小橘猫");
    assert.equal(sanitizeCatNickname("   \u0000  "), null);
    assert.equal(sanitizeCatNickname("一二三四五六七八九十多余字")?.length, 10);
  });

  it("builds timeline/draft hrefs, cooldown badges, and Asia/Shanghai date labels accurately", () => {
    assert.equal(timelineHref("all"), "/timeline");
    assert.equal(timelineHref("all", "abc", "2026-12-15"), "/timeline?entry=abc&day=2026-12-15");
    assert.equal(timelineHref("favorites", "abc", "2026-12-15"), "/timeline?tab=favorites&entry=abc");
    assert.equal(draftHref({ id: "d1", entryId: null }), "/entries/new?draft=d1");
    assert.equal(draftHref({ id: "d1", entryId: "e1" }), "/entries/e1/edit");

    assert.equal(formatCooldownShort(0), "1m");
    assert.equal(formatCooldownShort(59_000), "1m");
    assert.equal(formatCooldownShort(60 * 60_000), "1h");
    assert.equal(formatCooldownShort(95 * 60_000), "1h35m");

    assert.equal(formatDiaryDate("2026-12-15"), "2026 年 12 月 15 日 · 周二");
    assert.equal(formatDiaryDate("bad"), "bad");
    assert.match(formatUpdatedAt("2026-12-14T16:30:00.000Z"), /2026.*12.*15.*00:30/);
    assert.equal(entryTitle({ title: "  ", body: "\r\n  第一行内容 \r\n第二行" }), "第一行内容");
  });

  it("produces finite WebGL matrices and subdivided pack meshes with valid triangle indices", () => {
    const { mvp, normMat } = buildMatrices(390 / 455, 0.08, -0.22, -0.1, 1.02);
    assert.equal(mvp.length, 16);
    assert.equal(normMat.length, 9);
    for (const v of mvp) assert.ok(Number.isFinite(v));
    for (const v of normMat) assert.ok(Number.isFinite(v));

    const mesh = buildSubdividedSheet(4, 3, (u, v) => [u - 0.5, 0.5 - v, 0, u, v], false);
    assert.equal(mesh.pos.length, 5 * 4 * 3);
    assert.equal(mesh.norm.length, 5 * 4 * 3);
    assert.equal(mesh.uv.length, 5 * 4 * 2);
    assert.equal(mesh.idx.length, 4 * 3 * 6);
    for (const v of mesh.pos) assert.ok(Number.isFinite(v));
    for (const n of mesh.norm) assert.ok(Number.isFinite(n));
    for (const idx of mesh.idx) assert.ok(idx < 20);
  });
});
