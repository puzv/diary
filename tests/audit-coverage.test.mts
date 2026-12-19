import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createCatSim,
  formatStudyCatStatusText,
  getCushionSleepCenter,
  isPointOnFlatMat,
  pickCushionApproachEdge,
  startCatHopOffCushion,
  stepSingleCatSim,
  type SingleCatVisual,
} from "../app/(app)/hachimi/study-cat-sim.ts";
import { draftHref, timelineHref } from "../app/(app)/timeline/notebook-links.ts";
import { createInitialPackSim } from "../components/companion/pack-tear-scene.ts";
import { buildMatrices, buildSubdividedSheet } from "../components/companion/pack-tear-webgl.ts";
import { createSpring } from "../components/moments/spring.ts";
import {
  REQUEST_ID_RE,
  UUID_RE,
  isPgUniqueViolation,
  runWithIdempotentOpRecovery,
} from "../lib/actions/companion/idempotency-guard.ts";
import {
  PREFETCH_DEDUPE_TTL_MS,
  PrefetchDedupeCache,
  normalizeLocalPrefetchHref,
} from "../lib/client-prefetch-cache.ts";
import { HACHIMI_STUDY_UI_COPY } from "../lib/copy/hachimi.ts";
import { entryTitle, formatDiaryDate, formatUpdatedAt } from "../lib/entries.ts";
import { parseEntryForm, parsePhotosJson } from "../lib/entry-form-validation.ts";
import { formatCooldownShort } from "../lib/nook/clean-copy.ts";
import {
  MAX_STUDY_CATS,
  normalizeStudyCatIds,
  rollCatCardTemplate,
  sanitizeCatNickname,
} from "../lib/nook/cat-pool.ts";
import { findAutoSpot, getSlotX } from "../lib/nook/grid-geometry.ts";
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
import {
  CAFE_SIGNATURE_RECIPES,
  CAT_CARD_POOL,
  MAX_COMPANION_LETTERS,
  computeCafeTipJar,
  getActiveTierOdds,
  getSignatureRecipeForTemplate,
  normalizeCafeState,
  normalizeCompanionLetters,
  normalizeOwnedCat,
} from "../lib/nook-catalog.ts";
import { solarTermOn, solarTermsOfMonth, currentSolarTerm } from "../lib/solar-terms.ts";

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
      { id: "c4", templateCode: "pixel_meiqiu", name: "煤球", artStyle: "pixel", rarity: "SSR", craft: "holo", hasWaxSeal: false, natureLabel: "", favoriteFood: "", solarTerm: "", copies: 1, affection: 0, createdAt: "" },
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

describe("runWithIdempotentOpRecovery concurrent race & READ COMMITTED recovery", () => {
  type Row = { payload: { ok: true; value: number } | null; diag?: string; maybe_raced?: boolean };

  it("returns in 1 RTT without invoking recovery when primary yields a payload", async () => {
    let recoverCalls = 0;
    const result = await runWithIdempotentOpRecovery<Row, { ok: true; value: number }>(
      async () => ({ payload: { ok: true, value: 42 } }),
      async () => {
        recoverCalls += 1;
        return { payload: { ok: true, value: 999 } };
      },
    );
    assert.deepEqual(result, { payload: { ok: true, value: 42 } });
    assert.equal(recoverCalls, 0);
  });

  it("recovers committed payload on 23505 / P2002 / P2010(23505) collisions and rethrows other errors", async () => {
    for (const err of [
      { code: "23505" },
      { code: "P2002" },
      { code: "P2010", meta: { code: "23505" } },
    ]) {
      let recoverCalls = 0;
      const result = await runWithIdempotentOpRecovery<Row, { ok: true; value: number }>(
        async () => {
          throw err;
        },
        async () => {
          recoverCalls += 1;
          return { payload: { ok: true, value: 7 } };
        },
      );
      assert.equal(recoverCalls, 1);
      assert.deepEqual(result, { payload: { ok: true, value: 7 } });
    }

    let recoverCalledOnOther = false;
    await assert.rejects(
      runWithIdempotentOpRecovery<Row, { ok: true; value: number }>(
        async () => {
          throw new Error("connection reset");
        },
        async () => {
          recoverCalledOnOther = true;
          return { payload: null };
        },
      ),
      /connection reset/,
    );
    assert.equal(recoverCalledOnOther, false);
  });

  it("recovers committed payload on READ COMMITTED EvalPlanQual null-payload race", async () => {
    let recoverCalls = 0;
    const result = await runWithIdempotentOpRecovery<Row, { ok: true; value: number }>(
      async () => ({ payload: null, diag: "depleted_after_lock" }),
      async () => {
        recoverCalls += 1;
        return { payload: { ok: true, value: 100 } };
      },
    );
    assert.equal(recoverCalls, 1);
    assert.deepEqual(result, { payload: { ok: true, value: 100 } });
  });

  it("preserves primary diagnostic row on genuine business rejection when recovery also finds no committed op", async () => {
    const primary: Row = { payload: null, diag: "cooldown_active" };
    const result = await runWithIdempotentOpRecovery<Row, { ok: true; value: number }>(
      async () => primary,
      async () => ({ payload: null }),
    );
    assert.equal(result, primary);
  });

  it("skips recovery read in 1 RTT when maybe_raced is false and recovers when maybe_raced is true", async () => {
    let recoverCalls = 0;
    const rejection: Row = { payload: null, diag: "insufficient_fish", maybe_raced: false };
    const fastRes = await runWithIdempotentOpRecovery<Row, { ok: true; value: number }>(
      async () => rejection,
      async () => {
        recoverCalls += 1;
        return { payload: { ok: true, value: 99 } };
      },
    );
    assert.equal(fastRes, rejection);
    assert.equal(recoverCalls, 0);

    const racedRes = await runWithIdempotentOpRecovery<Row, { ok: true; value: number }>(
      async () => ({ payload: null, diag: "insufficient_fish", maybe_raced: true }),
      async () => {
        recoverCalls += 1;
        return { payload: { ok: true, value: 88 } };
      },
    );
    assert.equal(recoverCalls, 1);
    assert.deepEqual(racedRes, { payload: { ok: true, value: 88 } });
  });
});

describe("solar terms lookup, leap-day handling, rollover & fail-closed validation", () => {
  it("resolves 2024–2026 reference solar terms and monthly pairs accurately", () => {
    const feb2024 = solarTermsOfMonth(2024, 2);
    assert.equal(feb2024.length, 2);
    assert.equal(feb2024[0].name, "立春");
    assert.equal(feb2024[0].date, "2024-02-04");
    assert.equal(feb2024[1].name, "雨水");
    assert.equal(feb2024[1].date, "2024-02-19");

    assert.equal(solarTermOn("2025-03-20")?.name, "春分");
    assert.equal(solarTermOn("2025-03-21"), null);
    assert.equal(solarTermOn("2026-12-22")?.name, "冬至");
  });

  it("handles leap days, Jan-1 prior-year 冬至 rollover, 1901 boundary, and invalid dates fail-closed", () => {
    assert.equal(currentSolarTerm("2024-02-29")?.name, "雨水");
    assert.equal(currentSolarTerm("2025-02-29"), null);

    const jan1_2025 = currentSolarTerm("2025-01-01");
    assert.equal(jan1_2025?.name, "冬至");
    assert.equal(jan1_2025?.date, "2024-12-21");

    const jan1_1901 = currentSolarTerm("1901-01-01");
    assert.equal(jan1_1901?.name, "冬至");
    assert.equal(jan1_1901?.date, "1900-12-22");

    assert.deepEqual(solarTermsOfMonth(1900, 1), []);
    assert.deepEqual(solarTermsOfMonth(2101, 1), []);
    assert.deepEqual(solarTermsOfMonth(2026, 0), []);
    assert.deepEqual(solarTermsOfMonth(2026, 13), []);
    assert.deepEqual(solarTermsOfMonth(2026, 1.5), []);
    assert.equal(solarTermOn("2026-13-01"), null);
    assert.equal(currentSolarTerm("not-a-date"), null);
  });
});

describe("entry form validation & photo attachment JSON sanitization", () => {
  const U1 = "550e8400-e29b-41d4-a716-446655440001";
  const U2 = "550e8400-e29b-41d4-a716-446655440002";
  const U3 = "550e8400-e29b-41d4-a716-446655440003";
  const U4 = "550e8400-e29b-41d4-a716-446655440004";

  it("dedupes UUIDs, caps at 3 photos, strips NUL bytes, truncates captions, and ignores bad payloads", () => {
    assert.equal(parsePhotosJson(null), null);
    assert.equal(parsePhotosJson("   "), null);
    assert.equal(parsePhotosJson("{not-json"), null);
    assert.equal(parsePhotosJson('{"id":"not-array"}'), null);

    const longCap = `  \u0000${"a".repeat(250)}  `;
    const raw = JSON.stringify([
      null,
      "bad",
      { id: "not-a-uuid", caption: "skip" },
      { id: U1, caption: longCap },
      { id: U1, caption: "duplicate" },
      { id: U2, caption: "  猫猫\u0000合照  " },
      { id: U3, caption: "" },
      { id: U4, caption: "fourth-exceeds-cap" },
    ]);
    const parsed = parsePhotosJson(raw);
    assert.ok(parsed);
    assert.equal(parsed.length, 3);
    assert.equal(parsed[0].id, U1);
    assert.equal(parsed[0].caption.length, 200);
    assert.ok(!parsed[0].caption.includes("\u0000"));
    assert.deepEqual(parsed[1], { id: U2, caption: "猫猫合照" });
    assert.deepEqual(parsed[2], { id: U3, caption: "" });
  });

  it("normalizes CRLF to LF for the 50,000-char body cap and reports field errors accurately", () => {
    // 25,000 lines of "a\r\n" -> raw length 75,000, normalized LF length 50,000 (passes!)
    const exact50kCrlf = "a\r\n".repeat(25_000);
    const fdOk = new FormData();
    fdOk.set("date", "2026-12-15");
    fdOk.set("title", "  冬日小记  ");
    fdOk.set("body", exact50kCrlf);
    fdOk.set("mood", "4");
    fdOk.set("tags", "#日常, 书房，#日常");
    fdOk.set("photos_json", JSON.stringify([{ id: U1, caption: "窗光" }]));

    const okRes = parseEntryForm(fdOk);
    assert.equal(okRes.ok, true);
    if (okRes.ok) {
      assert.equal(okRes.date, "2026-12-15");
      assert.equal(okRes.title, "冬日小记");
      assert.equal(okRes.body.length, 50_000);
      assert.ok(!okRes.body.includes("\r"));
      assert.equal(okRes.mood, 4);
      assert.deepEqual(okRes.tags, ["日常", "书房"]);
      assert.deepEqual(okRes.photos, [{ id: U1, caption: "窗光" }]);
    }

    const fdErr = new FormData();
    fdErr.set("date", "2026-02-30");
    fdErr.set("title", "字".repeat(201));
    fdErr.set("body", "   \r\n  ");
    fdErr.set("mood", "9");
    const errRes = parseEntryForm(fdErr);
    assert.equal(errRes.ok, false);
    if (!errRes.ok) {
      assert.equal(errRes.state.status, "error");
      assert.ok(errRes.state.fieldErrors?.date);
      assert.ok(errRes.state.fieldErrors?.title);
      assert.ok(errRes.state.fieldErrors?.body);
      assert.ok(errRes.state.fieldErrors?.mood);
    }

    const fdTooLong = new FormData();
    fdTooLong.set("date", "2026-12-15");
    fdTooLong.set("body", "x".repeat(50_001));
    const tooLongRes = parseEntryForm(fdTooLong);
    assert.equal(tooLongRes.ok, false);
    if (!tooLongRes.ok) {
      assert.ok(tooLongRes.state.fieldErrors?.body);
    }
  });
});

describe("study cat simulation helpers, status text & grid auto-spot placement", () => {
  const catSpec = (id: string, name: string) => ({
    id,
    templateCode: "journal_nuomi",
    name,
    artStyle: "journal" as const,
    coatId: "journal_nuomi",
    rarity: "N" as const,
    craft: "linen" as const,
    hasWaxSeal: false,
    natureLabel: "温软粘人",
  });

  it("formats status copy for preview, empty study, all 7 single-cat poses, happy override, and multi-cat", () => {
    const c1 = catSpec("c1", "糯米");
    const c2 = catSpec("c2", "绵绵");
    const stageCopy = HACHIMI_STUDY_UI_COPY.stage;

    assert.equal(
      formatStudyCatStatusText({ displayCats: [c1], catsVisualById: {}, hasOwnedCats: false }),
      `糯米 · ${stageCopy.catStatusPreviewSuffix}`,
    );
    assert.equal(
      formatStudyCatStatusText({ displayCats: [], catsVisualById: {}, hasOwnedCats: true }),
      stageCopy.catStatusEmptyStudy,
    );
    assert.equal(
      formatStudyCatStatusText({ displayCats: [c1, c2], catsVisualById: {}, hasOwnedCats: true }),
      "糯米 · 绵绵（2 只伴读中）",
    );
    assert.equal(
      formatStudyCatStatusText({ displayCats: [c1, c2], catsVisualById: {}, hasOwnedCats: true, compact: true }),
      "糯米 · 绵绵（2 只）",
    );

    const poses: Array<{ pose: SingleCatVisual["pose"]; label: string }> = [
      { pose: "sit", label: stageCopy.catPoses.sit },
      { pose: "walk", label: stageCopy.catPoses.walk },
      { pose: "sleep", label: stageCopy.catPoses.sleep },
      { pose: "eat", label: stageCopy.catPoses.eat },
      { pose: "play", label: stageCopy.catPoses.play },
      { pose: "groom", label: stageCopy.catPoses.groom },
      { pose: "stretch", label: stageCopy.catPoses.stretch },
    ];
    for (const { pose, label } of poses) {
      assert.equal(
        formatStudyCatStatusText({
          displayCats: [c1],
          catsVisualById: { c1: { id: "c1", pose, eyeState: "open", dir: 1, teaserActive: false } },
          hasOwnedCats: true,
        }),
        `糯米 · ${label}`,
      );
    }

    // Happy eye state overrides non-play poses with purring suffix, but play keeps play label
    assert.equal(
      formatStudyCatStatusText({
        displayCats: [c1],
        catsVisualById: { c1: { id: "c1", pose: "sit", eyeState: "happy", dir: 1, teaserActive: false } },
        hasOwnedCats: true,
      }),
      `糯米 · ${stageCopy.catStatusPurring}`,
    );
    assert.equal(
      formatStudyCatStatusText({
        displayCats: [c1],
        catsVisualById: { c1: { id: "c1", pose: "play", eyeState: "happy", dir: 1, teaserActive: true } },
        hasOwnedCats: true,
      }),
      `糯米 · ${stageCopy.catPoses.play}`,
    );
  });

  it("handles cushion mat detection, hop-off, bowl eating fx, and finite stepSingleCatSim frames", () => {
    const cushion = {
      id: "cushion_1",
      kind: "cat_cushion" as const,
      layer: "floor" as const,
      flipX: false,
      gx: 1.5,
      gy: 2.5,
    };
    const items = [cushion];
    const center = getCushionSleepCenter(cushion);
    assert.equal(isPointOnFlatMat(items, center.gx, center.gy), true);
    assert.equal(isPointOnFlatMat(items, 5.5, 4.0), false);

    const edge = pickCushionApproachEdge(items, cushion, 4.0, 3.0);
    assert.equal(isPointOnFlatMat(items, edge.gx, edge.gy), false);

    const sim = createCatSim({ id: "c1", name: "糯米" }, 0, items, [], 1000);
    sim.onCushion = true;
    sim.gx = center.gx;
    sim.gy = center.gy;
    sim.yOffset = -11;
    startCatHopOffCushion(sim, items, [{ gx: 4.5, gy: 3.0 }], "idle");
    assert.equal(sim.onCushion, false);
    assert.ok(sim.cushionHop !== null);

    let fxCount = 0;
    const frame1 = stepSingleCatSim(sim, {
      dt: 0.4,
      now: 1400,
      nowTs: 1400,
      motionOn: true,
      items,
      cushion,
      allSims: [sim],
      spawnDust: () => {},
      spawnFx: () => {
        fxCount += 1;
      },
    });
    assert.equal(sim.cushionHop, null);
    assert.ok(Number.isFinite(frame1.walkBlend) && Number.isFinite(frame1.hopZ) && Number.isFinite(frame1.squash));

    // Arrival at bowl triggers eat pose + spawnFx
    sim.waypoints = [];
    sim.goalKind = "bowl";
    sim.eatUntil = 5000;
    sim.pose = "walk";
    sim.bowlTargetGx = sim.gx + 1;
    const frame2 = stepSingleCatSim(sim, {
      dt: 0.016,
      now: 1500,
      nowTs: 1500,
      motionOn: true,
      items,
      cushion,
      allSims: [sim],
      spawnDust: () => {},
      spawnFx: () => {
        fxCount += 1;
      },
    });
    assert.equal(frame2.pose, "eat");
    assert.equal(fxCount, 1);
  });

  it("computes surface slot X offsets and falls back across back/left/right walls or returns null when full", () => {
    assert.equal(getSlotX(0, 1, 100), 0);
    assert.equal(getSlotX(0, 2, 100), -34);
    assert.equal(getSlotX(1, 2, 100), 34);
    assert.equal(getSlotX(0, 3, 100), -35);
    assert.equal(getSlotX(1, 3, 100), 0);
    assert.equal(getSlotX(2, 3, 100), 35);

    // Fill back wall so findAutoSpot falls back to left wall, then right wall, then null
    const wallItems: Array<{
      id: string;
      kind: "win_arch";
      layer: "wall";
      wallSide: "back" | "left" | "right";
      flipX: boolean;
      col: number;
      wallY: number;
    }> = [];
    for (let col = 0; col <= 7; col += 1) {
      wallItems.push({ id: `bw_${col}`, kind: "win_arch", layer: "wall", wallSide: "back", flipX: false, col, wallY: 162 });
    }
    const leftSpot = findAutoSpot(wallItems, "win_arch");
    assert.equal(leftSpot?.layer, "wall");
    assert.equal(leftSpot?.wallSide, "left");

    for (let col = 0; col <= 5; col += 1) {
      wallItems.push({ id: `lw_${col}`, kind: "win_arch", layer: "wall", wallSide: "left", flipX: false, col, wallY: 162 });
    }
    const rightSpot = findAutoSpot(wallItems, "win_arch");
    assert.equal(rightSpot?.layer, "wall");
    assert.equal(rightSpot?.wallSide, "right");

    for (let col = 0; col <= 5; col += 1) {
      wallItems.push({ id: `rw_${col}`, kind: "win_arch", layer: "wall", wallSide: "right", flipX: false, col, wallY: 162 });
    }
    assert.equal(findAutoSpot(wallItems, "win_arch"), null);

    // Fill floor so large desk_oak returns null
    const fullFloor = [];
    let idx = 0;
    for (let gy = 0; gy <= 5; gy += 1) {
      for (let gx = 0; gx <= 7; gx += 1) {
        fullFloor.push({ id: `f_${idx++}`, kind: "ceramic_bowl" as const, layer: "floor" as const, flipX: false, gx, gy });
      }
    }
    assert.equal(findAutoSpot(fullFloor, "desk_oak"), null);
  });
});

describe("client prefetch href normalization & bounded LRU dedupe cache", () => {
  it("filters empty, hash-only, cross-origin, malformed, and same-page links while preserving search params", () => {
    const origin = "https://diary-puzv.vercel.app";
    const cur = "/timeline?tab=all";

    assert.equal(normalizeLocalPrefetchHref("", origin, cur), null);
    assert.equal(normalizeLocalPrefetchHref("#section", origin, cur), null);
    assert.equal(normalizeLocalPrefetchHref("https://example.com/timeline", origin, cur), null);
    assert.equal(normalizeLocalPrefetchHref("/timeline?tab=all", origin, cur), null);
    assert.equal(normalizeLocalPrefetchHref("/timeline?tab=all#top", origin, cur), null);

    assert.equal(normalizeLocalPrefetchHref("/timeline?entry=123", origin, cur), "/timeline?entry=123");
    assert.equal(
      normalizeLocalPrefetchHref("https://diary-puzv.vercel.app/hachimi?tab=gacha#cards", origin, cur),
      "/hachimi?tab=gacha",
    );
  });

  it("enforces 25s TTL dedupe, LRU refresh on expiration, max-keys eviction, and clear()", () => {
    const cache = new PrefetchDedupeCache(PREFETCH_DEDUPE_TTL_MS, 2);

    assert.equal(cache.shouldPrefetchAndRecord("/a", 1_000), true);
    assert.equal(cache.shouldPrefetchAndRecord("/a", 1_000 + PREFETCH_DEDUPE_TTL_MS - 1), false);
    assert.equal(cache.shouldPrefetchAndRecord("/b", 2_000), true);
    assert.equal(cache.size, 2);

    // Refreshing expired "/a" promotes it to MRU so "/b" becomes oldest and gets evicted next
    assert.equal(cache.shouldPrefetchAndRecord("/a", 1_000 + PREFETCH_DEDUPE_TTL_MS), true);
    assert.equal(cache.shouldPrefetchAndRecord("/c", 1_000 + PREFETCH_DEDUPE_TTL_MS + 1), true);
    assert.equal(cache.size, 2);
    assert.equal(cache.has("/a"), true);
    assert.equal(cache.has("/c"), true);
    assert.equal(cache.has("/b"), false);

    cache.clear();
    assert.equal(cache.size, 0);
    assert.equal(cache.shouldPrefetchAndRecord("/a", 1_000 + PREFETCH_DEDUPE_TTL_MS + 2), true);
  });
});

function withStubbedRandom<T>(values: number[], fn: () => T): T {
  const prev = Math.random;
  let idx = 0;
  Math.random = () => {
    const v = values[idx % values.length] ?? 0;
    idx += 1;
    return v;
  };
  try {
    return fn();
  } finally {
    Math.random = prev;
  }
}

describe("40-cat signature recipes, autonomous cat sim & domain edge cases", () => {
  it("keeps CAFE_SIGNATURE_RECIPES unique, positive-tipped, tagged, and exact-mapped for all 40 cats", () => {
    const validTags = new Set(["热饮", "点心", "清茶", "治愈", "香甜", "暖胃"]);
    assert.equal(CAT_CARD_POOL.length, 40);
    assert.equal(CAFE_SIGNATURE_RECIPES.length, 40);

    const ids = new Set<string>();
    for (const rec of CAFE_SIGNATURE_RECIPES) {
      assert.equal(ids.has(rec.id), false, `duplicate signature recipe id: ${rec.id}`);
      ids.add(rec.id);
      assert.ok(rec.baseTip > 0, `expected positive baseTip for ${rec.id}`);
      assert.equal(rec.tags.length, 2);
      for (const tag of rec.tags) {
        assert.equal(validTags.has(tag), true, `invalid flavor tag ${tag} on ${rec.id}`);
      }
    }

    for (const cat of CAT_CARD_POOL) {
      const matched = getSignatureRecipeForTemplate(cat.templateCode);
      assert.equal(matched.reqTemplates[0], cat.templateCode, `fallback hit for ${cat.templateCode}`);
    }
  });

  it("drives study-cat-sim autonomous decisions, cushion landing/wake, contention, expiry & reduced motion", () => {
    const cushion = {
      id: "c_pad",
      kind: "cat_cushion" as const,
      layer: "floor" as const,
      flipX: false,
      gx: 2.0,
      gy: 2.0,
    };
    const items = [cushion];
    const baseCtx = {
      dt: 0.016,
      now: 10_000,
      nowTs: 10_000,
      motionOn: true,
      items,
      cushion,
      spawnDust: () => {},
      spawnFx: () => {},
    };

    // Autonomous roll -> groom (0.1), stretch (0.3), cushion approach (0.5)
    const sim = createCatSim({ id: "c1", name: "糯米" }, 0, items, [], 0);
    sim.pose = "sit";
    sim.nextDecisionAt = 1000;
    withStubbedRandom([0.1], () => {
      stepSingleCatSim(sim, { ...baseCtx, allSims: [sim] });
    });
    assert.equal(sim.pose, "groom");

    sim.pose = "sit";
    sim.poseUntil = 0;
    sim.nextDecisionAt = 1000;
    withStubbedRandom([0.3], () => {
      stepSingleCatSim(sim, { ...baseCtx, allSims: [sim] });
    });
    assert.equal(sim.pose, "stretch");

    sim.pose = "sit";
    sim.poseUntil = 0;
    sim.nextDecisionAt = 1000;
    withStubbedRandom([0.5], () => {
      stepSingleCatSim(sim, { ...baseCtx, allSims: [sim] });
    });
    assert.equal(sim.goalKind, "cushion");

    // Reaching cushion waypoint starts cushionHop -> completes into sleep on cushion -> wakes by hopping off
    const center = getCushionSleepCenter(cushion);
    sim.gx = center.gx;
    sim.gy = center.gy;
    sim.waypoints = [{ gx: center.gx, gy: center.gy }];
    stepSingleCatSim(sim, { ...baseCtx, allSims: [sim] });
    assert.ok(sim.cushionHop !== null && sim.cushionHop.landingPose === "sleep");

    stepSingleCatSim(sim, { ...baseCtx, dt: 0.5, now: 10_500, allSims: [sim] });
    assert.equal(sim.onCushion, true);
    assert.equal(sim.pose, "sleep");

    // Second cat sees cushionOccupied and roams instead of claiming the cushion
    const sim2 = createCatSim({ id: "c2", name: "绵绵" }, 1, items, [sim], 0);
    sim2.pose = "sit";
    sim2.nextDecisionAt = 1000;
    withStubbedRandom([0.5], () => {
      stepSingleCatSim(sim2, { ...baseCtx, allSims: [sim, sim2] });
    });
    assert.equal(sim2.goalKind, "idle");

    // Sleeping cat wakes after nextDecisionAt and hops off cushion
    sim.nextDecisionAt = 1000;
    withStubbedRandom([0.4, 0.5], () => {
      stepSingleCatSim(sim, { ...baseCtx, now: 12_000, allSims: [sim, sim2] });
    });
    assert.equal(sim.onCushion, false);
    assert.ok(sim.cushionHop !== null);

    // Teaser play active then expiry back to sit, eat expiry back to sit, reducedMotion fast walkBlend decay
    const sim3 = createCatSim({ id: "c3", name: "馒头" }, 2, items, [], 0);
    sim3.cushionHop = null;
    sim3.teaserUntil = 15_000;
    sim3.poseStartedAt = 10_000;
    stepSingleCatSim(sim3, { ...baseCtx, now: 11_000, allSims: [sim3] });
    assert.equal(sim3.pose, "play");

    sim3.nextDecisionAt = 99_999;
    stepSingleCatSim(sim3, { ...baseCtx, now: 16_000, allSims: [sim3] });
    assert.equal(sim3.pose, "sit");

    sim3.pose = "eat";
    sim3.eatUntil = 15_000;
    stepSingleCatSim(sim3, { ...baseCtx, now: 16_000, allSims: [sim3] });
    assert.equal(sim3.pose, "sit");

    sim3.walkBlend = 1;
    sim3.speedNorm = 0;
    const reducedFrame = stepSingleCatSim(sim3, { ...baseCtx, dt: 0.05, now: 17_000, motionOn: false, allSims: [sim3] });
    assert.equal(reducedFrame.reducedMotion, true);
    assert.equal(reducedFrame.walkBlend, 0);
  });

  it("covers cat-pool, cafe-catalog, and letters normalization boundaries", () => {
    // getActiveTierOdds partial pool & empty pool
    const partialPool = CAT_CARD_POOL.filter((c) => c.rarity === "N" || c.rarity === "UR");
    const partialOdds = getActiveTierOdds("pack", partialPool);
    assert.equal(partialOdds.length, 2);
    assert.equal(partialOdds.reduce((sum, entry) => sum + entry.bps, 0), 10_000);
    assert.deepEqual(getActiveTierOdds("pack", []), []);

    // rollCatCardTemplate omitted intraRoll, non-finite fail-closed (N), and finite upper clamp (UR)
    assert.ok(rollCatCardTemplate("pack", 5000).templateCode);
    assert.equal(rollCatCardTemplate("pack", Number.NaN, Number.NaN).rarity, "N");
    assert.equal(rollCatCardTemplate("pack", Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY).rarity, "N");
    assert.equal(rollCatCardTemplate("pack", 999_999, 999_999).rarity, "UR");

    // normalizeOwnedCat strips hasWaxSeal on non-UR, clamps negatives, accepts snake_case
    const normalizedNonUr = normalizeOwnedCat({
      id: "cat-1",
      template_code: "journal_nuomi",
      rarity: "SR",
      has_wax_seal: true,
      copies: -3,
      affection: -10,
    });
    assert.ok(normalizedNonUr);
    assert.equal(normalizedNonUr.hasWaxSeal, false);
    assert.equal(normalizedNonUr.copies, 1);
    assert.equal(normalizedNonUr.affection, 0);

    const normalizedUr = normalizeOwnedCat({
      id: "cat-2",
      template_code: "journal_naitanglong",
      rarity: "UR",
      has_wax_seal: true,
    });
    assert.equal(normalizedUr?.hasWaxSeal, true);

    // computeCafeTipJar: clock skew, capHours saturation, empty barSlots
    const baseMs = 1_765_500_000_000;
    const owned = [normalizedUr!];
    const cafeEmpty = normalizeCafeState(
      { barSlots: [null, null], jarUpdatedAtMs: baseMs, bankedFish: 5 },
      owned,
      "2026-12-19",
      baseMs,
    );
    const emptyJar = computeCafeTipJar(cafeEmpty, owned, baseMs + 10 * 3_600_000);
    assert.equal(emptyJar.hourlyRate, 0);
    assert.equal(emptyJar.accruedFish, 0);
    assert.equal(emptyJar.totalFish, 5);

    const cafeActive = normalizeCafeState(
      {
        barSlots: [owned[0].id, owned[0].id],
        equipLevels: { espresso: 1, dome: 1, vinyl: 1 },
        jarUpdatedAtMs: baseMs,
        bankedFish: 0,
        orderDate: "2026-12-18",
        orderCount: 3,
        customerServed: true,
        customerReply: "昨日反馈",
      },
      owned,
      "2026-12-19",
      baseMs,
    );
    // Duplicate bar slot deduped + cross-day reset
    assert.deepEqual(cafeActive.barSlots, [owned[0].id, null]);
    assert.equal(cafeActive.orderCount, 0);
    assert.equal(cafeActive.customerServed, false);
    assert.equal(cafeActive.customerReply, "");

    const skewJar = computeCafeTipJar(cafeActive, owned, baseMs - 3_600_000);
    assert.equal(skewJar.accruedFish, 0);
    const cappedJar = computeCafeTipJar(cafeActive, owned, baseMs + 100 * 3_600_000);
    assert.equal(cappedJar.totalFish, cappedJar.maxJarFish);
    assert.equal(cappedJar.fillPct, 100);

    // normalizeCompanionLetters: truncation to 30, giftFish clamped to 100, zero gift -> giftClaimed true
    const rawLetters = Array.from({ length: MAX_COMPANION_LETTERS + 5 }, (_, i) => ({
      id: `letter_${i}`,
      kind: "welcome",
      title: `信 ${i}`,
      giftFish: i === 0 ? 999 : i === 1 ? 0 : 10,
      giftClaimed: false,
    }));
    const letters = normalizeCompanionLetters(rawLetters);
    assert.equal(letters.length, MAX_COMPANION_LETTERS);
    assert.equal(letters[0]?.giftFish, 100);
    assert.equal(letters[0]?.giftClaimed, false);
    assert.equal(letters[1]?.giftFish, 0);
    assert.equal(letters[1]?.giftClaimed, true);
  });

  it("tests createSpring settling, interpolation, cancellation & pack-tear initial sim state", () => {
    // Without window (Node SSR), spring settles immediately
    let painted: number[] = [];
    const ssrSpring = createSpring([0], (vals) => {
      painted = vals;
    });
    ssrSpring.to([10]);
    assert.deepEqual(painted, [10]);
    assert.deepEqual(ssrSpring.value, [10]);

    // With mocked browser rAF + motion enabled
    const g = globalThis as unknown as Record<string, unknown>;
    const prevWindow = g.window;
    const prevRaf = g.requestAnimationFrame;
    const prevCaf = g.cancelAnimationFrame;
    const prevPerf = g.performance;

    let nowMs = 0;
    let nextId = 1;
    const queue = new Map<number, (ts: number) => void>();
    const cancelled: number[] = [];

    g.window = {
      matchMedia: () => ({ matches: false }),
    };
    g.performance = { now: () => nowMs };
    g.requestAnimationFrame = (cb: (ts: number) => void) => {
      const id = nextId++;
      queue.set(id, cb);
      return id;
    };
    g.cancelAnimationFrame = (id: number) => {
      cancelled.push(id);
      queue.delete(id);
    };

    try {
      const samples: number[] = [];
      const spring = createSpring([0], (vals) => samples.push(vals[0] ?? 0));
      spring.to([100]);
      assert.equal(queue.size, 1);

      // Step mid-animation (100ms) -> intermediate value painted
      nowMs = 100;
      const [id1, cb1] = Array.from(queue.entries())[0]!;
      queue.delete(id1);
      cb1(nowMs);
      assert.ok(samples.length === 1 && samples[0]! > 0 && samples[0]! !== 100);

      // Step past settle threshold (500ms) -> snaps cleanly to target
      nowMs = 500;
      const [id2, cb2] = Array.from(queue.entries())[0]!;
      queue.delete(id2);
      cb2(nowMs);
      assert.equal(samples[samples.length - 1], 100);
      assert.deepEqual(spring.value, [100]);

      // Cancellation prevents pending frame from firing
      spring.to([0]);
      assert.equal(queue.size, 1);
      spring.stop();
      assert.equal(queue.size, 0);
      assert.ok(cancelled.length >= 1);
    } finally {
      if (prevWindow === undefined) delete g.window;
      else g.window = prevWindow;
      if (prevRaf === undefined) delete g.requestAnimationFrame;
      else g.requestAnimationFrame = prevRaf;
      if (prevCaf === undefined) delete g.cancelAnimationFrame;
      else g.cancelAnimationFrame = prevCaf;
      if (prevPerf === undefined) delete g.performance;
      else g.performance = prevPerf;
    }

    const packSim = createInitialPackSim();
    assert.equal(packSim.tearP, 0);
    assert.equal(packSim.detached, false);
    assert.equal(packSim.dragMode, null);
    assert.ok(Number.isFinite(packSim.rotX) && Number.isFinite(packSim.rotY));
  });
});
