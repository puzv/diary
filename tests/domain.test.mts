import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { EditorDraft } from "../components/editor-draft.ts";
import {
  buildDevSandboxSnapshot,
  simulateSandboxAdvanceCafeRegular,
  simulateSandboxBuyEntry,
  simulateSandboxClaimCafeJar,
  simulateSandboxClaimLetterGift,
  simulateSandboxDispatchCat,
  simulateSandboxFeedStudy,
  simulateSandboxPromoteCat,
  simulateSandboxPullPack,
  simulateSandboxRenameCat,
  simulateSandboxServeCafe,
  simulateSandboxUpgradeCafeEquip,
} from "../app/(app)/hachimi/dev-sandbox.ts";
import {
  clearEditorRecovery,
  pendingNewId,
  readPending,
  sameFields,
  writePending,
} from "../components/editor-recovery.ts";
import { authPageHref, safeAuthNext } from "../lib/auth-next.ts";
import {
  confirmPasswordValidationMessage,
  normalizeUsername,
  passwordValidationMessage,
  usernameValidationMessage,
} from "../lib/auth-rules.ts";
import { composeBodyWithChecklist, splitBodyAndChecklist } from "../lib/checklist-body.ts";
import { CAT_BINDER_COPY, NOOK_ITEM_COPY } from "../lib/copy/hachimi.ts";
import { readEdition, readThemeMode } from "../lib/edition.ts";
import {
  entryTitle,
  formatDiaryDate,
  isMood,
  isValidEntryDate,
  moodLabel,
  todayInDiaryZone,
} from "../lib/entries.ts";
import { beginLoginAttempt, readClientIp } from "../lib/login-rate-limit.ts";
import {
  CAFE_DAILY_ORDER_LIMIT,
  CAFE_REGULARS,
  CAT_CARD_POOL,
  CAT_PROMOTION_TIERS,
  CAT_RARITY_ORDER,
  CAT_TEMPLATE_SPRITES,
  CAT_TIER_ODDS_BPS,
  NOOK_ITEM_SPRITES,
  NookCatalog,
  PREVIEW_RESIDENT_CAT,
  STUDY_DAILY_FEED_LIMIT,
  STUDY_FEED_COOLDOWN_MS,
  bankCafeTipJar,
  boxesOverlap,
  buildCafeMilestoneLetter,
  buildCameraWorldCssTransform,
  buildPromotionLetter,
  buildReadCornerPreset,
  buildReunionLetter,
  buildStandeeWorld3dCardTransform,
  buildStudyCornerPreset,
  buildWelcomeLetter,
  canPromoteCat,
  canRenameCat,
  cleanCopy,
  computeCafeHourlyRate,
  computeCafeTipJar,
  computeRegularOrderReward,
  computeStudyCamera3D,
  findAutoSpot,
  findCatWalkPath,
  getActiveTierOdds,
  getCatCraftDisplayLabel,
  getCatTemplate,
  getCatTierIndex,
  getCatTierMeta,
  getItemWorldPosition3D,
  getNextPromotionSpec,
  getSignatureRecipeForTemplate,
  getStandeeExtrusionSliceOffsets,
  getStandeeExtrusionSpec,
  getStandeeProjectionMode,
  getStandeeWorldYawDeg,
  getStudyFeedAvailability,
  getUnlockedCafeRecipes,
  gridCeilingToWorld,
  gridFloorToWorld,
  isFloorPointBlockedForCat,
  normalizeCafeState,
  normalizeCompanionLetters,
  normalizeInventory,
  normalizeOwnedCat,
  normalizeOwnedCats,
  normalizeRoomState,
  normalizeStudyCatIds,
  normalizeStudyFeedState,
  pickNearestWalkableCatPoint,
  project3D,
  raycastStudyCeiling,
  raycastStudyFloor,
  raycastStudyWalls,
  rollCatCardTemplate,
  sanitizeCatNickname,
  snapHalf,
  toRoamingCatSpec,
  validatePlacement3D,
  validateRoomStateStructure,
  wallToWorld,
} from "../lib/nook-catalog.ts";
import {
  digestSessionToken,
  hashPassword,
  verifyDummyPassword,
  verifyPassword,
} from "../lib/password-crypto.ts";
import { matchesImageMagicBytes } from "../lib/photo-guard.ts";
import { PRIVACY_LOCK_TIMEOUT_MS, parsePrivacyConfig } from "../lib/privacy-lock-config.ts";
import { MAX_TAGS, normalizeTag, parseTagsInput, serializeTags } from "../lib/tags.ts";

describe("photo magic bytes guard", () => {
  it("accepts valid JPEG, PNG, and WebP signatures", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);

    assert.equal(matchesImageMagicBytes(jpeg, "image/jpeg"), true);
    assert.equal(matchesImageMagicBytes(png, "image/png"), true);
    assert.equal(matchesImageMagicBytes(webp, "image/webp"), true);
  });

  it("rejects mismatched MIME types, truncated headers, and plain text", () => {
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const shortWebp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00]);

    assert.equal(matchesImageMagicBytes(html, "image/jpeg"), false);
    assert.equal(matchesImageMagicBytes(png, "image/jpeg"), false);
    assert.equal(matchesImageMagicBytes(shortWebp, "image/webp"), false);
    assert.equal(matchesImageMagicBytes(png, "image/svg+xml"), false);
  });
});

describe("checklist body parser & composer", () => {
  it("round-trips prose and trailing checklist items cleanly", () => {
    const items = [
      { text: "买一束桂花", done: false },
      { text: "整理书桌", done: true },
    ];
    const composed = composeBodyWithChecklist("今天下雨，窗外很安静。", items);
    assert.equal(composed, "今天下雨，窗外很安静。\n\n- [ ] 买一束桂花\n- [x] 整理书桌");

    const parsed = splitBodyAndChecklist(composed);
    assert.equal(parsed.prose, "今天下雨，窗外很安静。");
    assert.deepEqual(parsed.items, items);
  });

  it("normalizes CRLF, uppercase [X], and checklist-only entries", () => {
    const parsed = splitBodyAndChecklist("- [X] 晨跑\r\n- [ ] 喝温水");
    assert.equal(parsed.prose, "");
    assert.deepEqual(parsed.items, [
      { text: "晨跑", done: true },
      { text: "喝温水", done: false },
    ]);

    assert.equal(composeBodyWithChecklist("   ", parsed.items), "- [x] 晨跑\n- [ ] 喝温水");
  });
});

describe("tag normalization & parsing", () => {
  it("deduplicates, strips hashes/nulls, and caps at MAX_TAGS", () => {
    assert.equal(normalizeTag("### 桂花\u0000  茶 "), "桂花 茶");
    assert.equal(normalizeTag("   "), null);

    const many = Array.from({ length: MAX_TAGS + 4 }, (_, i) => `#标签${i + 1}`).join("，");
    const parsed = parseTagsInput(`${many}, 标签1, 标签2`);
    assert.equal(parsed.length, MAX_TAGS);
    assert.equal(parsed[0], "标签1");
    assert.equal(parsed[MAX_TAGS - 1], `标签${MAX_TAGS}`);
  });
});

describe("nook 2.5D geometry, room validation & cat pathfinding", () => {
  it("snaps to 0.5-tile increments and distinguishes touching edges from overlapping boxes", () => {
    assert.equal(snapHalf(2.24), 2);
    assert.equal(snapHalf(2.26), 2.5);
    assert.equal(snapHalf(2.74), 2.5);
    assert.equal(snapHalf(2.76), 3);

    // Adjacent boxes sharing an edge must NOT overlap
    assert.equal(boxesOverlap(0, 0, 2, 2, 2, 0, 2, 2), false);
    assert.equal(boxesOverlap(0, 0, 2, 2, 0, 2, 2, 2), false);
    // Genuine interior overlap must return true
    assert.equal(boxesOverlap(0, 0, 2, 2, 1.5, 1.5, 2, 2), true);
  });

  it("validates default presets and rejects unowned or overlapping furniture", () => {
    const starter = normalizeInventory({});
    const readPreset = buildReadCornerPreset(starter);
    const studyPreset = buildStudyCornerPreset(starter);

    assert.equal(readPreset.version, 2);
    assert.equal(studyPreset.version, 2);
    assert.equal(validateRoomStateStructure(readPreset, starter).ok, true);
    assert.equal(validateRoomStateStructure(studyPreset, starter).ok, true);

    // Unowned wallpaper must fail
    const badWall = validateRoomStateStructure({ ...readPreset, wallpaperId: "wall_sage" }, starter);
    assert.equal(badWall.ok, false);

    // Overlapping floor items must fail
    const overlapping = validateRoomStateStructure(
      {
        version: 2,
        activePreset: "custom",
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [
          { id: "a_chair", kind: "armchair", layer: "floor", flipX: false, gx: 1, gy: 1 },
          { id: "b_table", kind: "side_table", layer: "floor", flipX: false, gx: 1, gy: 1 },
        ],
      },
      starter,
    );
    assert.equal(overlapping.ok, false);
  });

  it("migrates legacy or out-of-bounds room states into valid 8x5.5 (version 2) layouts", () => {
    const starter = normalizeInventory({});
    const legacyV1 = {
      version: 1,
      activePreset: "custom",
      wallpaperId: "wall_plaster",
      flooringId: "floor_oak",
      placed: [
        { id: "w_win", kind: "win_arch", layer: "wall", flipX: false, col: 3.2, wallY: 168 },
        { id: "w_note", kind: "wall_note", layer: "wall", flipX: false, col: 9.4, wallY: 158, text: "慢慢写" },
        { id: "r_rug", kind: "rug_kilim", layer: "rug", flipX: false, gx: 2.0, gy: 1.5 },
        { id: "r_chair", kind: "armchair", layer: "floor", flipX: false, gx: 2.0, gy: 1.0 },
        { id: "r_bowl", kind: "ceramic_bowl", layer: "floor", flipX: false, gx: 9.5, gy: 7.0 },
      ],
    };

    const migrated = normalizeRoomState(legacyV1, starter);
    assert.equal(migrated.version, 2);
    assert.equal(validateRoomStateStructure(migrated, starter).ok, true);
    const bowl = migrated.placed.find((item) => item.id === "r_bowl");
    assert.ok(bowl && (bowl.gx ?? 0) <= 7.0 && (bowl.gy ?? 0) <= 4.5);
  });

  it("sorts cat_cushion with positive depthBias behind a standing/sleeping cat while still in front of background furniture", () => {
    const cam = computeStudyCamera3D({
      stageW: 1440,
      stageH: 840,
      arranging: false,
      desktopCuriosOpen: true,
      isMobile: false,
      yawDeg: 0,
    });
    const placed = [
      { id: "r_chair", kind: "armchair" as const, layer: "floor" as const, flipX: false, gx: 1.5, gy: 1.0 },
      { id: "r_cushion", kind: "cat_cushion" as const, layer: "floor" as const, flipX: false, gx: 1.5, gy: 2.5 },
    ];
    const chairPos = getItemWorldPosition3D(placed[0], placed);
    const cushionPos = getItemWorldPosition3D(placed[1], placed);
    assert.ok(chairPos && cushionPos);
    const chairZ = Math.round(3000 - project3D(chairPos.world.x, chairPos.world.y, chairPos.world.z, cam).depth - chairPos.depthBias);
    const cushionZ = Math.round(3000 - project3D(cushionPos.world.x, cushionPos.world.y, cushionPos.world.z, cam).depth - cushionPos.depthBias);
    assert.ok(cushionZ > chairZ, "cat_cushion must draw in front of armchair behind it");

    const catWorld = gridFloorToWorld(1.5 + 0.75, 2.5 + 0.72, 11);
    const catZ = Math.round(3000 - project3D(catWorld.x, catWorld.y, catWorld.z, cam).depth + 24);
    assert.ok(catZ > cushionZ, "cat sleeping on cat_cushion must draw above the cushion");
  });

  it("blocks solid furniture for cat pathfinding, picks nearest walkable fallback, and handles enclosed rooms safely", () => {
    const placed = [
      { id: "r_rug", kind: "rug_kilim" as const, layer: "rug" as const, flipX: false, gx: 1.0, gy: 1.0 },
      { id: "r_chair", kind: "armchair" as const, layer: "floor" as const, flipX: false, gx: 2.0, gy: 1.5 },
      { id: "r_cushion", kind: "cat_cushion" as const, layer: "floor" as const, flipX: false, gx: 4.0, gy: 2.5 },
    ];

    assert.equal(isFloorPointBlockedForCat(placed, 2.5, 2.0), true);
    assert.equal(isFloorPointBlockedForCat(placed, 1.0, 2.0), false);
    assert.equal(isFloorPointBlockedForCat(placed, 4.75, 3.22), false);

    // Asking for a point inside armchair must snap out to the closest unblocked walkable grid point
    const escaped = pickNearestWalkableCatPoint(placed, 2.5, 2.0);
    assert.equal(isFloorPointBlockedForCat(placed, escaped.gx, escaped.gy), false);

    const path = findCatWalkPath(placed, 1.0, 2.0, 4.75, 3.22);
    assert.ok(path.length > 0);
    for (const wp of path) {
      assert.equal(isFloorPointBlockedForCat(placed, wp.gx, wp.gy), false);
    }
    const last = path[path.length - 1];
    assert.ok(Math.abs(last.gx - 4.75) < 1e-6 && Math.abs(last.gy - 3.22) < 1e-6);

    // Completely walling off the right half with solid floor items must gracefully fall back without crashing
    const barrier = [
      { id: "b1", kind: "bookcase" as const, layer: "floor" as const, flipX: false, gx: 3.5, gy: 0.0 },
      { id: "b2", kind: "armchair" as const, layer: "floor" as const, flipX: false, gx: 3.5, gy: 1.0 },
      { id: "b3", kind: "desk_oak" as const, layer: "floor" as const, flipX: false, gx: 3.5, gy: 2.5 },
      { id: "b4", kind: "cat_tower" as const, layer: "floor" as const, flipX: false, gx: 3.5, gy: 4.0 },
    ];
    const unreachablePath = findCatWalkPath(barrier, 1.0, 2.0, 6.5, 2.0);
    assert.equal(unreachablePath.length, 1);
    assert.equal(unreachablePath[0]?.gx, 6.5);
    assert.equal(unreachablePath[0]?.gy, 2.0);
  });

  it("validates 2.5D drag placement across floor, rug, 3 walls, ceiling, surface slots, and self-drag ignoreId", () => {
    const cam = computeStudyCamera3D({
      stageW: 1440,
      stageH: 840,
      arranging: true,
      desktopCuriosOpen: true,
      isMobile: false,
      yawDeg: 0,
    });
    const placed = [
      { id: "t1", kind: "side_table" as const, layer: "floor" as const, flipX: false, gx: 3.0, gy: 2.0 },
      { id: "rug1", kind: "rug_kilim" as const, layer: "rug" as const, flipX: false, gx: 2.0, gy: 2.0 },
      { id: "w_back", kind: "win_arch" as const, layer: "wall" as const, wallSide: "back" as const, flipX: false, col: 3.0, wallY: 148 },
      { id: "c_pend", kind: "ceiling_pendant" as const, layer: "ceiling" as const, flipX: false, gx: 3.0, gy: 2.0 },
    ];

    // 1. Floor collision against side_table rejects another floor item, but ignoreId allows moving self
    const tableFloorPt = project3D(...Object.values(gridFloorToWorld(3.5, 2.5)) as [number, number, number], cam);
    const floorHit = validatePlacement3D(placed, "armchair", tableFloorPt.sx, tableFloorPt.sy, cam, null);
    assert.equal(floorHit.layer, "floor");
    assert.equal(floorHit.ok, false);

    const selfFloorHit = validatePlacement3D(placed, "side_table", tableFloorPt.sx, tableFloorPt.sy, cam, "t1");
    assert.equal(selfFloorHit.layer, "floor");
    assert.equal(selfFloorHit.ok, true);

    // 2. Rug collision against existing rug_kilim rejects overlap
    const rugPt = project3D(...Object.values(gridFloorToWorld(3.5, 3.0)) as [number, number, number], cam);
    const rugHit = validatePlacement3D(placed, "rug_sage", rugPt.sx, rugPt.sy, cam, null);
    assert.equal(rugHit.layer, "rug");
    assert.equal(rugHit.ok, false);

    // 3. Stackable item snaps onto side_table's elevated surface slot, and falls back to floor when slot is full
    const tableWorld = getItemWorldPosition3D(placed[0], placed)!;
    const tableSurfaceY = tableWorld.world.y + (NookCatalog.side_table.surfaceOffsetY ?? -28);
    const slotPt = project3D(tableWorld.world.x, tableSurfaceY, tableWorld.world.z, cam);
    const stackedHit = validatePlacement3D(placed, "vermilion_diary", slotPt.sx, slotPt.sy, cam, null);
    assert.equal(stackedHit.layer, "surface");
    assert.equal(stackedHit.ok, true);
    if (stackedHit.layer === "surface") {
      assert.equal(stackedHit.parentId, "t1");
      assert.equal(stackedHit.slotIdx, 0);
    }

    const fullTable = [
      ...placed,
      { id: "d_taken", kind: "vermilion_diary" as const, layer: "surface" as const, flipX: false, parentId: "t1", slotIdx: 0 },
    ];
    const fullHit = validatePlacement3D(fullTable, "yarn_ball", slotPt.sx, slotPt.sy, cam, null);
    assert.notEqual(fullHit.layer, "surface");

    // 4. Wall collision on back wall rejects overlap, while left wall at same col succeeds
    const backWallW = wallToWorld("back", 3.5, 148);
    const backWallPt = project3D(backWallW.x, backWallW.y, backWallW.z, cam);
    const wallCollision = validatePlacement3D(placed, "wall_note", backWallPt.sx, backWallPt.sy, cam, null);
    assert.equal(wallCollision.layer, "wall");
    assert.equal(wallCollision.ok, false);

    const leftCam = computeStudyCamera3D({
      stageW: 1440,
      stageH: 840,
      arranging: true,
      desktopCuriosOpen: false,
      isMobile: false,
      yawDeg: -22,
    });
    const leftWallW = wallToWorld("left", 3.0, 148);
    const leftWallPt = project3D(leftWallW.x, leftWallW.y, leftWallW.z, leftCam);
    const leftWallOk = validatePlacement3D(placed, "wall_note", leftWallPt.sx, leftWallPt.sy, leftCam, null);
    assert.equal(leftWallOk.layer, "wall");
    assert.equal(leftWallOk.ok, true);
    if (leftWallOk.layer === "wall") {
      assert.equal(leftWallOk.wallSide, "left");
    }

    // 5. Ceiling collision when pitching camera upward
    const ceilCam = computeStudyCamera3D({
      stageW: 1440,
      stageH: 840,
      arranging: true,
      desktopCuriosOpen: false,
      isMobile: false,
      yawDeg: 0,
      pitchOffsetDeg: -21,
    });
    const ceilOverlapW = gridCeilingToWorld(3.5, 2.5);
    const ceilOverlapPt = project3D(ceilOverlapW.x, ceilOverlapW.y, ceilOverlapW.z, ceilCam);
    const ceilCollision = validatePlacement3D(placed, "ceiling_ivy", ceilOverlapPt.sx, ceilOverlapPt.sy, ceilCam, null);
    assert.equal(ceilCollision.layer, "ceiling");
    assert.equal(ceilCollision.ok, false);

    const ceilFreeW = gridCeilingToWorld(1.5, 1.5);
    const ceilFreePt = project3D(ceilFreeW.x, ceilFreeW.y, ceilFreeW.z, ceilCam);
    const ceilFree = validatePlacement3D(placed, "ceiling_ivy", ceilFreePt.sx, ceilFreePt.sy, ceilCam, null);
    assert.equal(ceilFree.layer, "ceiling");
    assert.equal(ceilFree.ok, true);
  });
});

describe("cat gacha pool and collection helpers", () => {
  it("maps two-stage basis-point pack and stamp rolls cleanly across all 40 Series 01 templates and scales to 200+ cats", () => {
    assert.equal(CAT_CARD_POOL.length, 40);
    const wcCount = CAT_CARD_POOL.filter((t) => t.artStyle === "journal").length;
    const pxCount = CAT_CARD_POOL.filter((t) => t.artStyle === "pixel").length;
    assert.equal(wcCount, 20);
    assert.equal(pxCount, 20);

    // Verify exact Series 01 tier quotas (12 N, 8 R, 8 SR, 6 SSR, 6 UR)
    const countsByTier = Object.fromEntries(
      CAT_RARITY_ORDER.map((r) => [r, CAT_CARD_POOL.filter((t) => t.rarity === r).length]),
    );
    assert.deepEqual(countsByTier, { N: 12, R: 8, SR: 8, SSR: 6, UR: 6 });

    // Verify re-tiered existing 7 cats + flagship UR roster presence
    assert.equal(getCatTemplate("journal_mianmian").rarity, "SSR");
    assert.equal(getCatTemplate("journal_nuomi").rarity, "N");
    assert.equal(getCatTemplate("journal_guihua").rarity, "SR");
    assert.equal(getCatTemplate("pixel_mantou").rarity, "N");
    assert.equal(getCatTemplate("pixel_youtiao").rarity, "N");
    assert.equal(getCatTemplate("pixel_zhishi").rarity, "R");
    assert.equal(getCatTemplate("pixel_meiqiu").rarity, "SR");
    for (const urCode of [
      "journal_naitanglong",
      "journal_jingxun",
      "journal_tunju",
      "pixel_zhihuan",
      "pixel_taomang",
      "pixel_mibo",
    ]) {
      assert.equal(getCatTemplate(urCode).rarity, "UR", `Expected ${urCode} to be UR`);
      assert.equal(getCatTemplate(urCode).craft, "gold");
    }

    // Dynamic odds disclosure sums to exactly 100% for both modes
    for (const mode of ["pack", "stamps"] as const) {
      const odds = getActiveTierOdds(mode);
      const totalBps = odds.reduce((sum, entry) => sum + entry.bps, 0);
      assert.equal(totalBps, 10_000, `Expected ${mode} active odds to sum to 10,000 bps`);
      assert.equal(odds.length, 5);
    }

    // Two-stage basis-point tier boundaries for pack (4500/2800/1600/800/300)
    assert.equal(CAT_TIER_ODDS_BPS.pack.N, 4500);
    assert.equal(rollCatCardTemplate("pack", 0, 0).templateCode, "journal_nuomi");
    assert.equal(rollCatCardTemplate("pack", 0, 0).rarity, "N");
    assert.equal(rollCatCardTemplate("pack", 4499, 0).rarity, "N");
    assert.equal(rollCatCardTemplate("pack", 4500, 0).rarity, "R");
    assert.equal(rollCatCardTemplate("pack", 7299, 0).rarity, "R");
    assert.equal(rollCatCardTemplate("pack", 7300, 0).rarity, "SR");
    assert.equal(rollCatCardTemplate("pack", 8899, 0).rarity, "SR");
    assert.equal(rollCatCardTemplate("pack", 8900, 0).rarity, "SSR");
    assert.equal(rollCatCardTemplate("pack", 9699, 0).rarity, "SSR");
    assert.equal(rollCatCardTemplate("pack", 9700, 0).rarity, "UR");
    assert.equal(rollCatCardTemplate("pack", 9999, 5).rarity, "UR");

    // Two-stage basis-point tier boundaries for stamps (2800/3000/2400/1300/500)
    assert.equal(rollCatCardTemplate("stamps", 0, 0).rarity, "N");
    assert.equal(rollCatCardTemplate("stamps", 2799, 0).rarity, "N");
    assert.equal(rollCatCardTemplate("stamps", 2800, 0).rarity, "R");
    assert.equal(rollCatCardTemplate("stamps", 5800, 0).rarity, "SR");
    assert.equal(rollCatCardTemplate("stamps", 8200, 0).rarity, "SSR");
    assert.equal(rollCatCardTemplate("stamps", 9500, 0).rarity, "UR");
    assert.equal(rollCatCardTemplate("stamps", 9999, 5).rarity, "UR");

    // Every single cat inside UR tier is reachable via uniform intraRoll in [0, 999_999]
    const urSeen = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const intra = Math.floor(((i + 0.5) * 1_000_000) / 6);
      urSeen.add(rollCatCardTemplate("pack", 9800, intra).templateCode);
    }
    assert.equal(urSeen.size, 6);

    // Out-of-bounds rolls clamp safely
    assert.equal(rollCatCardTemplate("pack", -10, -5).rarity, "N");
    assert.equal(rollCatCardTemplate("stamps", 999_999, 999_999).rarity, "UR");

    // 200-cat scalability test: ZERO 0%-probability deadlock buckets!
    const synthetic200 = Array.from({ length: 200 }, (_, i) => ({
      ...CAT_CARD_POOL[i % CAT_CARD_POOL.length],
      templateCode: `synth_${i}`,
      rarity: (i < 70 ? "N" : i < 120 ? "R" : i < 160 ? "SR" : i < 186 ? "SSR" : "UR") as
        | "N"
        | "R"
        | "SR"
        | "SSR"
        | "UR",
    }));
    const synthUrSeen = new Set<string>();
    for (let i = 0; i < 14; i++) {
      const intra = Math.floor(((i + 0.5) * 1_000_000) / 14);
      synthUrSeen.add(rollCatCardTemplate("pack", 9900, intra, synthetic200).templateCode);
    }
    assert.equal(synthUrSeen.size, 14, "All 14 UR cats in a 200-cat pool must be equally reachable");
  });

  it("normalizes owned cats including N linen cards, deduplicates templates, and maps to roaming specs", () => {
    const cats = normalizeOwnedCats([
      {
        id: "00000000-0000-4000-8000-000000000001",
        templateCode: "pixel_mantou",
        name: "馒头",
        artStyle: "pixel",
        rarity: "N",
        craft: "linen",
        natureLabel: "暖桌小面团",
        favoriteFood: "热腾腾奶黄包",
        solarTerm: "大雪",
        copies: 1,
        affection: 0,
        createdAt: "2026-12-07T00:00:00Z",
      },
      {
        id: "11111111-1111-4111-8111-111111111111",
        templateCode: "pixel_meiqiu",
        name: "金瞳煤球",
        artStyle: "pixel",
        rarity: "UR",
        craft: "gold",
        natureLabel: "沉静守夜",
        favoriteFood: "木鱼花罐头",
        solarTerm: "立冬",
        copies: 2,
        affection: 15,
        createdAt: "2026-12-07T00:00:00Z",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        templateCode: "pixel_meiqiu",
        name: "重复模板应忽略",
      },
      { id: "bad", templateCode: "unknown_cat" },
      { id: "removed", templateCode: "collage_hupo" },
      null,
    ]);

    assert.equal(cats.length, 2);
    assert.equal(cats[0].templateCode, "pixel_mantou");
    assert.equal(cats[0].rarity, "N");
    assert.equal(cats[0].craft, "linen");
    assert.equal(cats[1].templateCode, "pixel_meiqiu");
    assert.equal(cats[1].copies, 2);
    assert.equal(cats[1].craft, "gold");

    const roaming = toRoamingCatSpec(cats[1]);
    assert.equal(roaming.id, "11111111-1111-4111-8111-111111111111");
    assert.equal(roaming.artStyle, "pixel");
    assert.equal(roaming.craft, "gold");
    assert.equal(roaming.templateCode, "pixel_meiqiu");
    assert.equal(roaming.hasWaxSeal, false);
  });
});

describe("Stage 3 promotion ladder, study feeding caps, isolated cafe & letters", () => {
  const sampleCats = normalizeOwnedCats([
    {
      id: "00000000-0000-4000-8000-000000000001",
      templateCode: "journal_mianmian",
      name: "棉棉",
      artStyle: "journal",
      rarity: "N",
      craft: "linen",
      hasWaxSeal: false,
      affection: 40,
      copies: 1,
    },
    {
      id: "00000000-0000-4000-8000-000000000002",
      templateCode: "journal_nuomi",
      name: "糯米",
      artStyle: "journal",
      rarity: "R",
      craft: "paper",
      hasWaxSeal: false,
      affection: 85,
      copies: 1,
    },
    {
      id: "00000000-0000-4000-8000-000000000003",
      templateCode: "pixel_mantou",
      name: "馒头",
      artStyle: "pixel",
      rarity: "UR",
      craft: "gold",
      hasWaxSeal: true,
      affection: 300,
      copies: 1,
    },
  ]);

  it("enforces 6-step N -> R -> SR -> SSR -> UR -> UR Wax Seal promotion ladder & rename unlock", () => {
    assert.equal(CAT_PROMOTION_TIERS.length, 6);
    assert.equal(getCatTierIndex("N", false), 0);
    assert.equal(getCatTierIndex("UR", false), 4);
    assert.equal(getCatTierIndex("UR", true), 5);
    assert.equal(getCatCraftDisplayLabel("UR", "gold", true), "UR · 传世火漆");

    // N cat cannot rename yet, can promote when bond >= 40 and fish >= 30
    assert.equal(canRenameCat(sampleCats[0]), false);
    assert.equal(canPromoteCat(sampleCats[0], 29), false);
    assert.equal(canPromoteCat(sampleCats[0], 30), true);
    assert.equal(getNextPromotionSpec(sampleCats[0])?.next.rarity, "R");

    // R cat can rename, promotes to SR
    assert.equal(canRenameCat(sampleCats[1]), true);
    assert.equal(getNextPromotionSpec(sampleCats[1])?.next.craft, "silver");

    // UR + Wax Seal cat is maxed out
    assert.equal(getNextPromotionSpec(sampleCats[2]), null);
    assert.equal(canPromoteCat(sampleCats[2], 999), false);

    // Nickname sanitization
    assert.equal(sanitizeCatNickname("  小棉花\u0000  "), "小棉花");
    assert.equal(sanitizeCatNickname("   "), null);
    assert.equal(sanitizeCatNickname("一二三四五六七八九十十一"), "一二三四五六七八九十");
  });

  it("enforces Study 3x/day feeding limit and 4-hour cooldown accurately", () => {
    const today = "2026-12-07";
    const t0 = Date.parse("2026-12-07T08:00:00+08:00");

    // Fresh day
    const fresh = normalizeStudyFeedState({}, today);
    assert.equal(getStudyFeedAvailability(fresh, today, t0).canFeed, true);
    assert.equal(getStudyFeedAvailability(fresh, today, t0).remainingToday, STUDY_DAILY_FEED_LIMIT);

    // 2 hours after first feed -> blocked by 4h cooldown
    const afterOne = { date: today, count: 1, lastFedAtMs: t0 };
    const mid = getStudyFeedAvailability(afterOne, today, t0 + STUDY_FEED_COOLDOWN_MS / 2);
    assert.equal(mid.canFeed, false);
    assert.equal(mid.reason, "cooldown");
    assert.equal(mid.cooldownRemainingMs, STUDY_FEED_COOLDOWN_MS / 2);

    // Exactly 4 hours after first feed -> allowed again
    const ready = getStudyFeedAvailability(afterOne, today, t0 + STUDY_FEED_COOLDOWN_MS);
    assert.equal(ready.canFeed, true);
    assert.equal(ready.remainingToday, 2);

    // 3 feeds today -> blocked by daily limit even after 4h
    const maxed = getStudyFeedAvailability(
      { date: today, count: 3, lastFedAtMs: t0 },
      today,
      t0 + STUDY_FEED_COOLDOWN_MS * 2,
    );
    assert.equal(maxed.canFeed, false);
    assert.equal(maxed.reason, "daily_limit");

    // Next Shanghai day resets daily count (still respects 4h cooldown if fed 1h before midnight)
    const nextDay = normalizeStudyFeedState({ date: "2026-12-06", count: 3, lastFedAtMs: t0 }, today);
    assert.equal(nextDay.count, 0);
  });

  it("maintains strict spatial exclusivity between Study Nook and Cat Cafe Bar", () => {
    const cafeSet = new Set([sampleCats[1].id]);
    const studyIds = normalizeStudyCatIds(
      [sampleCats[0].id, sampleCats[1].id, sampleCats[2].id],
      sampleCats[1].id,
      sampleCats,
      cafeSet,
    );
    assert.deepEqual(studyIds, [sampleCats[0].id, sampleCats[2].id]);
  });

  it("computes isolated Cat Cafe recipes (named + universal dual combo), tip jar banking & daily cap", () => {
    const today = "2026-12-07";
    const t0 = Date.parse("2026-12-07T08:00:00+08:00");
    const cafe = normalizeCafeState(
      {
        barSlots: [sampleCats[1].id, sampleCats[0].id], // nuomi + mianmian -> named combo
        equipLevels: { espresso: 2, dome: 2, vinyl: 2 },
        jarUpdatedAtMs: t0,
        bankedFish: 10,
        orderDate: today,
        orderCount: 2,
      },
      sampleCats,
      today,
      t0,
    );

    const unlocked = getUnlockedCafeRecipes(cafe.barSlots, sampleCats);
    assert.equal(unlocked.length, 3);
    assert.equal(unlocked[2].id, "combo_cloud_latte");
    assert.equal(unlocked[2].combo, true);

    // Universal dual combo fallback for any non-named pair (mianmian + mantou)
    const fallbackRecipes = getUnlockedCafeRecipes([sampleCats[0].id, sampleCats[2].id], sampleCats);
    assert.equal(fallbackRecipes.length, 3);
    assert.equal(fallbackRecipes[2].id, "combo_house_duet");

    // Tip jar accrual & banking over 4 hours
    const rate = computeCafeHourlyRate(cafe.barSlots, sampleCats, cafe.equipLevels);
    assert.equal(rate, Math.round(9 * (1.15 + 1.0))); // 19 fish/h
    const jarAfter4h = computeCafeTipJar(cafe, sampleCats, t0 + 4 * 3_600_000);
    assert.equal(jarAfter4h.capHours, 36);
    assert.equal(jarAfter4h.totalFish, 10 + 4 * rate);

    const banked = bankCafeTipJar(cafe, sampleCats, t0 + 4 * 3_600_000);
    assert.equal(banked.bankedFish, 10 + 4 * rate);
    assert.equal(banked.jarUpdatedAtMs, t0 + 4 * 3_600_000);

    // Regular order reward (matches 林同学 wantTag "热饮" -> 2x tip, ZERO affection)
    const reward = computeRegularOrderReward(unlocked[2], CAFE_REGULARS[0], [sampleCats[1], sampleCats[0]], cafe.equipLevels);
    assert.equal(reward.isPerfect, true);
    assert.ok(reward.fishEarned > 40);
    assert.equal(CAFE_DAILY_ORDER_LIMIT, 3);
  });

  it("builds and normalizes paw-print typo letters cleanly", () => {
    const w = buildWelcomeLetter(sampleCats[1], "2026-12-07");
    const r = buildReunionLetter(sampleCats[1], "2026-12-07", 5);
    const p = buildPromotionLetter(sampleCats[0], "UR · 传世火漆", true, "2026-12-07");
    const c = buildCafeMilestoneLetter("糯米", "2026-12-07");

    const list = normalizeCompanionLetters([w, r, p, c, w]);
    assert.equal(list.length, 4);
    assert.equal(list[2].kind, "wax_seal");
    assert.equal(list[2].giftFish, 25);
  });

  it("keeps copy dictionary and sprite manifest in sync with NookCatalog and CAT_CARD_POOL", () => {
    const itemKeys = Object.keys(NookCatalog) as Array<keyof typeof NookCatalog>;
    assert.equal(itemKeys.length, 22);
    for (const kind of itemKeys) {
      assert.ok(NOOK_ITEM_COPY[kind]?.name.trim().length > 0, `missing copy name for ${kind}`);
      assert.ok(NOOK_ITEM_COPY[kind]?.tag.trim().length > 0, `missing copy tag for ${kind}`);
      const sprite = NOOK_ITEM_SPRITES[kind];
      assert.ok(sprite && sprite.spriteBox.width > 0 && sprite.spriteBox.height > 0, `invalid spriteBox for ${kind}`);
    }

    for (const tpl of CAT_CARD_POOL) {
      const code = tpl.templateCode as keyof typeof CAT_BINDER_COPY.templates;
      assert.ok(CAT_BINDER_COPY.templates[code]?.defaultName.trim().length > 0, `missing cat copy for ${code}`);
      assert.ok(CAT_BINDER_COPY.templates[code]?.quote.trim().length > 0, `missing cat quote for ${code}`);
      assert.ok(code in CAT_TEMPLATE_SPRITES, `missing sprite slot for ${code}`);
      if (tpl.artStyle === "pixel") {
        assert.equal(CAT_TEMPLATE_SPRITES[code]?.pixelated, true, `expected pixelated flag for ${code}`);
      }
    }

    assert.equal(PREVIEW_RESIDENT_CAT.sprites, CAT_TEMPLATE_SPRITES.journal_nuomi);

    // Every configured cat WebP URL in CAT_TEMPLATE_SPRITES must exist on disk with valid WebP header
    const publicRoot = path.resolve(process.cwd(), "public");
    for (const [code, spec] of Object.entries(CAT_TEMPLATE_SPRITES)) {
      const urls = [spec.spriteUrl, spec.cardUrl].filter(
        (u): u is string => Boolean(u),
      );
      for (const relUrl of urls) {
        const diskPath = path.join(publicRoot, relUrl.replace(/^\/+/, ""));
        assert.equal(fs.existsSync(diskPath), true, `missing cat sprite file on disk: ${code} -> ${relUrl}`);
        const header = fs.readFileSync(diskPath).subarray(0, 12);
        assert.equal(matchesImageMagicBytes(header, "image/webp"), true, `invalid WebP header: ${relUrl}`);
      }
    }
  });

  it("finds auto-placement spots on surfaces first and prevents diagonal cat corner-cutting", () => {
    const placed = [
      { id: "t1", kind: "side_table" as const, layer: "floor" as const, flipX: false, gx: 1.0, gy: 1.0 },
    ];
    const firstStack = findAutoSpot(placed, "vermilion_diary");
    assert.deepEqual(firstStack, { layer: "surface", parentId: "t1", slotIdx: 0 });

    // Once side_table's single slot is occupied, next stackable item falls back to floor
    const withStacked = [
      ...placed,
      { id: "d1", kind: "vermilion_diary" as const, layer: "surface" as const, flipX: false, parentId: "t1", slotIdx: 0 },
    ];
    const fallbackFloor = findAutoSpot(withStacked, "ceramic_bowl");
    assert.equal(fallbackFloor?.layer, "floor");

    // Two diagonal solid blocks sharing a corner must not be cut diagonally by BFS
    const diagonalWall = [
      { id: "b1", kind: "side_table" as const, layer: "floor" as const, flipX: false, gx: 2.0, gy: 1.5 },
      { id: "b2", kind: "side_table" as const, layer: "floor" as const, flipX: false, gx: 3.0, gy: 2.5 },
    ];
    const path = findCatWalkPath(diagonalWall, 3.5, 1.5, 1.5, 3.0);
    assert.ok(path.length >= 2);
    for (const pt of path) {
      assert.equal(isFloorPointBlockedForCat(diagonalWall, pt.gx, pt.gy), false);
    }
  });
});

describe("auth open-redirect guard, credential rules & scrypt password crypto", () => {
  it("allows safe internal paths and blocks open-redirect or auth-loop vectors", () => {
    assert.equal(safeAuthNext("/timeline"), "/timeline");
    assert.equal(safeAuthNext("/timeline?tab=drafts&day=2026-12-07#reader"), "/timeline?tab=drafts&day=2026-12-07#reader");
    assert.equal(safeAuthNext("/hachimi"), "/hachimi");

    assert.equal(safeAuthNext(null), null);
    assert.equal(safeAuthNext("https://evil.example/timeline"), null);
    assert.equal(safeAuthNext("//evil.example"), null);
    assert.equal(safeAuthNext("/%2f/evil.example"), null);
    assert.equal(safeAuthNext("/%2f%2fevil.example"), null);
    assert.equal(safeAuthNext("/\\evil.example"), null);
    assert.equal(safeAuthNext("/%5cevil.example"), null);
    assert.equal(safeAuthNext("javascript:alert(1)"), null);
    assert.equal(safeAuthNext("/timeline\u0000"), null);
    assert.equal(safeAuthNext("/timeline\r\nX-Injected: 1"), null);
    assert.equal(safeAuthNext("/login"), null);
    assert.equal(safeAuthNext("/register?next=/timeline"), null);
    assert.equal(safeAuthNext("/timeline/../login"), null);

    assert.equal(authPageHref("/login", "/hachimi?scene=cafe"), "/login?next=%2Fhachimi%3Fscene%3Dcafe");
    assert.equal(authPageHref("/register", null), "/register");
  });

  it("validates usernames and UTF-16 / UTF-8 password boundaries", () => {
    assert.equal(normalizeUsername("  Puzv_2026 "), "puzv_2026");
    assert.equal(normalizeUsername("ab"), null);
    assert.equal(normalizeUsername("a".repeat(33)), null);
    assert.equal(normalizeUsername("bad-name"), null);
    assert.equal(usernameValidationMessage("ok_user"), null);
    assert.ok(usernameValidationMessage("x"));

    assert.ok(passwordValidationMessage("short77"));
    assert.equal(passwordValidationMessage("valid-pass-123"), null);
    assert.ok(passwordValidationMessage("a".repeat(129)));
    assert.equal(confirmPasswordValidationMessage("valid-pass-123", ""), "请再次输入密码。");
    assert.equal(confirmPasswordValidationMessage("valid-pass-123", "mismatch"), "两次输入的密码不一致。");
    assert.equal(confirmPasswordValidationMessage("valid-pass-123", "valid-pass-123"), null);
  });

  it("hashes and verifies scrypt$v1 passwords in constant time and fails closed on tampering", async () => {
    const encoded = await hashPassword("correct-horse-battery-staple");
    assert.ok(encoded.startsWith("scrypt$v1$32768$8$1$"));
    assert.equal(await verifyPassword("correct-horse-battery-staple", encoded), true);
    assert.equal(await verifyPassword("wrong-horse-battery-staple", encoded), false);

    // Malformed / tampered encodings fail closed
    assert.equal(await verifyPassword("correct-horse-battery-staple", `${encoded}$extra`), false);
    assert.equal(await verifyPassword("correct-horse-battery-staple", "scrypt$v2$32768$8$1$abc$def"), false);
    assert.equal(await verifyPassword("correct-horse-battery-staple", "not-a-hash"), false);
    assert.equal(await verifyDummyPassword("any-password"), false);

    const digest = digestSessionToken("sample-session-token");
    assert.equal(digest.length, 64);
    assert.equal(digest, digestSessionToken("sample-session-token"));
  });
});

describe("login dual-bucket rate limiter", () => {
  it("extracts bounded client IPs and enforces concurrent pending + failure lockouts", () => {
    const h1 = new Headers({ "x-forwarded-for": " 203.0.113.9 , 10.0.0.1 " });
    assert.equal(readClientIp(h1), "203.0.113.9");

    const h2 = new Headers({ "x-real-ip": "FE80::1" });
    assert.equal(readClientIp(h2), "fe80::1");

    const hLong = new Headers({ "x-forwarded-for": "1".repeat(200) });
    assert.equal(readClientIp(hLong), "unknown");

    const runtime = globalThis as typeof globalThis & {
      hachimiLoginRateLimit?: {
        usernames: Map<string, unknown>;
        ips: Map<string, unknown>;
        nextSweepAt: number;
      };
    };
    runtime.hachimiLoginRateLimit?.usernames.clear();
    runtime.hachimiLoginRateLimit?.ips.clear();

    try {
      const user = "rate_limit_unit_user";
      const ip = "198.51.100.42";

      // 4 recorded failures + 1 in-flight pending reservation must block a 6th concurrent attempt
      for (let i = 0; i < 4; i++) {
        const attempt = beginLoginAttempt(user, ip);
        assert.ok("finish" in attempt);
        attempt.finish("failure");
      }
      const inFlight = beginLoginAttempt(user, ip);
      assert.ok("finish" in inFlight);

      const blockedConcurrent = beginLoginAttempt(user, ip);
      assert.ok("retryAfterMinutes" in blockedConcurrent);
      assert.ok(blockedConcurrent.retryAfterMinutes >= 1);

      // If the 5th attempt succeeds, the username failure bucket resets cleanly
      inFlight.finish("success");
      const afterSuccess = beginLoginAttempt(user, ip);
      assert.ok("finish" in afterSuccess);
      afterSuccess.finish("ignored");
    } finally {
      runtime.hachimiLoginRateLimit?.usernames.clear();
      runtime.hachimiLoginRateLimit?.ips.clear();
    }
  });
});

describe("diary entry helpers & Asia/Shanghai calendar date boundaries", () => {
  it("validates calendar dates, extracts fallback titles, and computes Asia/Shanghai today across UTC midnight", () => {
    assert.equal(isMood(3), true);
    assert.equal(isMood(0), false);
    assert.equal(moodLabel(5), "满足");
    assert.equal(moodLabel(9), null);

    assert.equal(isValidEntryDate("2024-02-29"), true);
    assert.equal(isValidEntryDate("2026-02-29"), false);
    assert.equal(isValidEntryDate("2026-04-31"), false);
    assert.equal(isValidEntryDate("0000-01-01"), false);
    assert.equal(isValidEntryDate("2026-12-07"), true);

    assert.equal(entryTitle({ title: "  冬夜记  ", body: "正文首行" }), "冬夜记");
    assert.equal(entryTitle({ title: "   ", body: "\r\n  第一行作为标题 \r\n第二行" }), "第一行作为标题");
    assert.equal(entryTitle({ title: null, body: " \n\t " }), "无题");

    assert.equal(formatDiaryDate("2026-12-07"), "2026 年 12 月 7 日 · 周一");

    // 15:59:59Z is 23:59:59+08:00 (same day); 16:00:01Z is 00:00:01+08:00 (next day in Shanghai!)
    assert.equal(todayInDiaryZone(new Date("2026-12-07T15:59:59.000Z")), "2026-12-07");
    assert.equal(todayInDiaryZone(new Date("2026-12-07T16:00:01.000Z")), "2026-12-08");
  });
});

describe("EditorDraft CAS write queue & sessionStorage tab recovery", () => {
  function withMockBrowserEnv<T>(fn: (storage: Map<string, string>) => Promise<T>): Promise<T> {
    const backing = new Map<string, string>();
    const mockStorage = {
      get length() {
        return backing.size;
      },
      key(index: number) {
        return Array.from(backing.keys())[index] ?? null;
      },
      getItem(k: string) {
        return backing.has(k) ? backing.get(k)! : null;
      },
      setItem(k: string, v: string) {
        backing.set(k, String(v));
      },
      removeItem(k: string) {
        backing.delete(k);
      },
      clear() {
        backing.clear();
      },
    } as Storage;

    const g = globalThis as unknown as Record<string, unknown>;
    const prevSession = g.sessionStorage;
    const prevWindow = g.window;
    g.sessionStorage = mockStorage;
    g.window = {
      location: { href: "https://diary.example/entries/new" },
      history: { replaceState() {} },
    };

    return fn(backing).finally(() => {
      if (prevSession === undefined) delete g.sessionStorage;
      else g.sessionStorage = prevSession;
      if (prevWindow === undefined) delete g.window;
      else g.window = prevWindow;
    });
  }

  it("defaults new drafts to Asia/Shanghai today, drains queued edits sequentially, and recovers unsynced tab text", async () => {
    await withMockBrowserEnv(async () => {
      const calls: Array<{ revision: number; body: string }> = [];
      let releaseFirstSave: (() => void) | null = null;

      const editor = new EditorDraft(
        {
          ownerId: "00000000-0000-4000-8000-000000000010",
          scope: "scope-a",
          entryId: null,
          baseVersion: null,
          requestedId: null,
          initial: { date: "", title: "", body: "", mood: "", tags: "" },
          draft: null,
        },
        async (input) => {
          calls.push({ revision: input.revision, body: input.fields.body });
          if (calls.length === 1) {
            await new Promise<void>((resolve) => {
              releaseFirstSave = resolve;
            });
          }
          return { ok: true, revision: input.revision + 1 };
        },
      );

      assert.equal(editor.attach(), null);
      assert.equal(editor.snapshot().fields.date, todayInDiaryZone());

      editor.change("body", "第一句");
      const draftId = editor.snapshot().id!;
      assert.ok(draftId);
      assert.equal(pendingNewId("scope-a"), draftId);

      // Start flushing first edit, mutate again mid-flight, then release first save
      const flushing = editor.flush();
      editor.change("body", "第一句 + 第二句");
      releaseFirstSave!();
      assert.equal(await flushing, true);

      assert.equal(calls.length, 2);
      assert.equal(calls[0].revision, 0);
      assert.equal(calls[1].revision, 1);
      assert.equal(calls[1].body, "第一句 + 第二句");
      assert.equal(editor.snapshot().status, "saved");
      assert.equal(editor.snapshot().revision, 2);
      assert.equal(readPending("scope-a", draftId), null);

      // Simulate tab crash recovery when server revision matches vs conflicts
      const crashedFields = { date: "2026-12-07", title: "断网暂存", body: "还没同步完", mood: "3", tags: "夜记" };
      assert.equal(
        writePending("scope-b", {
          id: draftId,
          entryId: null,
          baseVersion: null,
          revision: 2,
          fields: crashedFields,
          sending: null,
          writer: "old-tab",
        }),
        true,
      );
      assert.equal(sameFields(crashedFields, { ...crashedFields }), true);

      const conflicted = new EditorDraft(
        {
          ownerId: "00000000-0000-4000-8000-000000000010",
          scope: "scope-b",
          entryId: null,
          baseVersion: null,
          requestedId: draftId,
          initial: crashedFields,
          draft: {
            id: draftId,
            entryId: null,
            baseVersion: null,
            revision: 5, // Server moved ahead in another tab
            fields: { ...crashedFields, body: "另一标签页已改" },
          },
        },
        async () => ({ ok: true, revision: 6 }),
      );

      conflicted.attach();
      assert.equal(conflicted.snapshot().status, "conflict");
      assert.equal(conflicted.snapshot().fields.body, "还没同步完");
      const forkedId = conflicted.saveAsNew();
      assert.ok(forkedId && forkedId !== draftId);
      assert.equal(readPending("scope-b", forkedId)?.revision, 0);

      clearEditorRecovery();
      assert.equal(readPending("scope-b", forkedId!), null);
    });
  });
});

describe("cleanCopy emoji stripping & Hachimi pure sandbox simulator", () => {
  it("strips leading decorative emojis and status glyphs while preserving body text", () => {
    assert.equal(cleanCopy("🃏 猫包与猫册"), "猫包与猫册");
    assert.equal(cleanCopy("🛋️ 家具与小铺"), "家具与小铺");
    assert.equal(cleanCopy("✓ ✨ 🐾 已收下随信小鱼干"), "已收下随信小鱼干");
    assert.equal(cleanCopy("无前缀文案"), "无前缀文案");
    // Pure emoji input falls back to original string instead of empty string
    assert.equal(cleanCopy("🐾"), "🐾");
  });

  it("simulates sandbox feeding, 5-step promotion, 3-way cat dispatch, pack pulls & cafe milestones purely in memory", () => {
    const today = "2026-12-07";
    const t0 = 1_765_100_000_000;
    const snap = buildDevSandboxSnapshot(today, t0);

    // Spatial exclusivity invariant on initial snapshot
    const barIds = new Set(snap.cafeState.barSlots.filter(Boolean));
    for (const studyId of snap.studyCatIds) {
      assert.equal(barIds.has(studyId), false);
    }

    // 1. Study feeding with ceramic_bowl floor bonus (+18 affection, -5 fish)
    const feedRes = simulateSandboxFeedStudy({
      fish: snap.fish,
      cats: snap.cats,
      studyCatIds: snap.studyCatIds,
      placed: [{ id: "bowl-1", kind: "ceramic_bowl", layer: "floor", gx: 1, gy: 1, flipX: false }],
      usedToday: 0,
      today,
      nowMs: t0 + 1000,
    });
    assert.equal(feedRes.ok, true);
    if (!feedRes.ok) throw new Error("expected sandbox feed ok");
    assert.equal(feedRes.bondGain, 18);
    assert.equal(feedRes.fish, snap.fish - 5);

    // 2. Promote Nuomi consecutively from N -> R -> SR -> SSR -> UR -> UR Wax Seal
    let cats = feedRes.cats;
    let fish = feedRes.fish;
    let letters = snap.letters;
    for (let step = 0; step < 5; step++) {
      const promo = simulateSandboxPromoteCat({
        catId: "sandbox-cat-nuomi",
        fish,
        cats,
        letters,
        today,
      });
      assert.equal(promo.ok, true);
      if (!promo.ok) throw new Error("expected sandbox promote ok");
      cats = promo.cats;
      fish = promo.fish;
      letters = promo.letters;
    }
    const maxedNuomi = cats.find((c) => c.id === "sandbox-cat-nuomi")!;
    assert.equal(maxedNuomi.rarity, "UR");
    assert.equal(maxedNuomi.hasWaxSeal, true);
    assert.equal(
      simulateSandboxPromoteCat({ catId: "sandbox-cat-nuomi", fish, cats, letters, today }).ok,
      false,
    );

    // 3. Dispatch cafe cat into Study (up to 3 max, removing it from Cafe barSlots)
    const disp = simulateSandboxDispatchCat({
      catId: "sandbox-cat-mantou",
      target: "study",
      cats,
      studyCatIds: snap.studyCatIds,
      cafeState: snap.cafeState,
      nowMs: t0 + 3_600_000,
    });
    assert.equal(disp.ok, true);
    if (!disp.ok) throw new Error("expected sandbox dispatch ok");
    assert.equal(disp.studyCatIds.includes("sandbox-cat-mantou"), true);
    assert.equal(disp.cafeState.barSlots.includes("sandbox-cat-mantou"), false);
    assert.ok(disp.cafeState.bankedFish > snap.cafeState.bankedFish);

    // 4th study cat must be rejected when Study already holds 3 cats
    const overflow = simulateSandboxDispatchCat({
      catId: "sandbox-cat-mianmian",
      target: "study",
      cats,
      studyCatIds: disp.studyCatIds,
      cafeState: disp.cafeState,
      nowMs: t0 + 3_600_000,
    });
    assert.equal(overflow.ok, false);

    // 4. Pack pull duplicate awards +25 fish & +15 affection
    const dupPull = simulateSandboxPullPack({
      payMode: "pack",
      rollPercent: 0, // N tier, intraRoll 0 -> journal_nuomi (already owned)
      intraRoll: 0,
      nowMs: t0 + 5000,
      stamps: snap.stamps,
      fish,
      unopenedPacks: 2,
      cats,
      studyCatIds: snap.studyCatIds,
    });
    assert.equal(dupPull.isDuplicate, true);
    assert.equal(dupPull.fishBonus, 25);
    assert.equal(dupPull.unopenedPacks, 1);

    // 5. Serve 3 cafe regulars to unlock cafe_guest_milestone_3 letter & claim its gift
    const cafeState = { ...snap.cafeState, totalOrdersServed: 2 };
    const serveRes = simulateSandboxServeCafe({
      recipeId: "sig_mantou",
      fish,
      cats,
      cafeState,
      letters: [],
      today,
    });
    assert.equal(serveRes.ok, true);
    if (!serveRes.ok) throw new Error("expected sandbox serve ok");
    assert.equal(serveRes.letters[0]?.id, "cafe_guest_milestone_3");

    const giftRes = simulateSandboxClaimLetterGift({
      letterId: "cafe_guest_milestone_3",
      fish: serveRes.fish,
      letters: serveRes.letters,
    });
    assert.equal(giftRes.ok, true);
    if (giftRes.ok) {
      assert.equal(giftRes.fish, serveRes.fish + 12);
      assert.equal(giftRes.letters[0]?.giftClaimed, true);
    }
  });

  it("includes representative cats across all active art styles in the dev sandbox snapshot", () => {
    const snap = buildDevSandboxSnapshot("2026-12-12", 1_765_500_000_000);
    const codes = new Set(snap.cats.map((c) => c.templateCode));
    for (const code of ["journal_nuomi", "journal_guihua", "pixel_mantou"]) {
      assert.equal(codes.has(code), true, `sandbox missing representative cat ${code}`);
    }
  });

  it("supports 8x5.5 3-wall room state, backward-compatible wallSide defaults, and exact 2.5D raycast round-trips", () => {
    const inv = normalizeInventory(null);
    // Built-in 3-wall presets must both validate cleanly
    assert.equal(validateRoomStateStructure(buildReadCornerPreset(inv), inv).ok, true);
    assert.equal(validateRoomStateStructure(buildStudyCornerPreset(inv), inv).ok, true);

    // Three items at identical col=1 on Back / Left / Right walls must not collide
    const threeWalls = validateRoomStateStructure(
      {
        version: 2,
        activePreset: "custom",
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [
          { id: "w_back", kind: "win_arch", layer: "wall", flipX: false, col: 1, wallY: 140 }, // legacy missing wallSide -> "back"
          { id: "w_left", kind: "lamp_sconce", layer: "wall", wallSide: "left", flipX: false, col: 1, wallY: 140 },
          { id: "w_right", kind: "wall_note", layer: "wall", wallSide: "right", flipX: false, col: 1, wallY: 72, noteText: "右墙高挂" },
          { id: "w_shelf", kind: "shelf_wall", layer: "wall", wallSide: "left", flipX: false, col: 3.5, wallY: 150 },
          { id: "s_plant", kind: "potted_plant", layer: "surface", flipX: false, parentId: "w_shelf", slotIdx: 0 },
          { id: "f_wide", kind: "ceramic_bowl", layer: "floor", flipX: false, gx: 6.5, gy: 4.5 },
        ],
      },
      inv,
    );
    assert.equal(threeWalls.ok, true);
    if (!threeWalls.ok) throw new Error("expected 3-wall room valid");

    // Stacked surface item on a Left-wall shelf must resolve inside the Left wall plane (x near -roomW/2 + 16)
    const plantWorld = getItemWorldPosition3D(
      threeWalls.state.placed.find((p) => p.id === "s_plant")!,
      threeWalls.state.placed,
    );
    assert.ok(plantWorld);
    assert.ok(plantWorld.world.x < -300, `expected left-wall shelf plant near left wall, got x=${plantWorld.world.x}`);

    // Exact analytic project3D <-> raycastStudyFloor & raycastStudyWalls round-trip (< 0.01 grid error)
    for (const yawDeg of [-22, 0, 22]) {
      const cam = computeStudyCamera3D({
        stageW: 1440,
        stageH: 840,
        arranging: true,
        desktopCuriosOpen: true,
        isMobile: false,
        yawDeg,
      });

      // Floor round-trip
      const fw = gridFloorToWorld(4.5, 3.0);
      const fp = project3D(fw.x, fw.y, fw.z, cam);
      const fHit = raycastStudyFloor(fp.sx, fp.sy, cam);
      assert.ok(fHit, `floor raycast missed at yaw=${yawDeg}`);
      assert.ok(Math.abs(fHit.gx - 4.5) < 0.01);
      assert.ok(Math.abs(fHit.gy - 3.0) < 0.01);

      // Back wall round-trip
      const bw = wallToWorld("back", 4.0, 140);
      const bp = project3D(bw.x, bw.y, bw.z, cam);
      const bHit = raycastStudyWalls(bp.sx, bp.sy, cam);
      assert.equal(bHit?.side, "back");
      assert.ok(Math.abs((bHit?.col ?? 0) - 4.0) < 0.01);
      assert.ok(Math.abs((bHit?.wallY ?? 0) - 140) < 0.5);
    }

    // Left wall & Right wall raycast accuracy when looking toward each side
    const leftCam = computeStudyCamera3D({
      stageW: 1440,
      stageH: 840,
      arranging: true,
      desktopCuriosOpen: false,
      isMobile: false,
      yawDeg: -22,
    });
    const lw = wallToWorld("left", 3.0, 148);
    const lp = project3D(lw.x, lw.y, lw.z, leftCam);
    const lHit = raycastStudyWalls(lp.sx, lp.sy, leftCam);
    assert.equal(lHit?.side, "left");
    assert.ok(Math.abs((lHit?.col ?? 0) - 3.0) < 0.01);

    const rightCam = computeStudyCamera3D({
      stageW: 1440,
      stageH: 840,
      arranging: true,
      desktopCuriosOpen: false,
      isMobile: false,
      yawDeg: 22,
    });
    const rw = wallToWorld("right", 2.5, 148);
    const rp = project3D(rw.x, rw.y, rw.z, rightCam);
    const rHit = raycastStudyWalls(rp.sx, rp.sy, rightCam);
    assert.equal(rHit?.side, "right");
    assert.ok(Math.abs((rHit?.col ?? 0) - 2.5) < 0.01);

    // Mobile portrait (390x844) must expose > 50% viewport width of Left & Right walls in both play & arrange modes
    for (const arranging of [false, true]) {
      const mobLeftCam = computeStudyCamera3D({
        stageW: 390,
        stageH: 844,
        arranging,
        desktopCuriosOpen: false,
        isMobile: true,
        yawDeg: -46,
      });
      const backLeftCorner = project3D(-344, 126, -236.5, mobLeftCam);
      assert.ok(backLeftCorner.sx > 210, `expected mobile left wall >210px wide (arranging=${arranging}), got ${backLeftCorner.sx}`);
      const mlw = wallToWorld("left", 3.0, 148);
      const mlp = project3D(mlw.x, mlw.y, mlw.z, mobLeftCam);
      assert.equal(raycastStudyWalls(mlp.sx, mlp.sy, mobLeftCam)?.side, "left");

      const mobRightCam = computeStudyCamera3D({
        stageW: 390,
        stageH: 844,
        arranging,
        desktopCuriosOpen: false,
        isMobile: true,
        yawDeg: 46,
      });
      const backRightCorner = project3D(344, 126, -236.5, mobRightCam);
      assert.ok(390 - backRightCorner.sx > 210, `expected mobile right wall >210px wide (arranging=${arranging}), got ${390 - backRightCorner.sx}`);
      const mrw = wallToWorld("right", 2.5, 148);
      const mrp = project3D(mrw.x, mrw.y, mrw.z, mobRightCam);
      assert.equal(raycastStudyWalls(mrp.sx, mrp.sy, mobRightCam)?.side, "right");
    }

    // Cat BFS pathfinding across the full 8x5.5 floor
    const pathToFarRight = findCatWalkPath([], 1.5, 2.0, 7.0, 4.5);
    assert.ok(pathToFarRight.length > 0);
    assert.equal(pathToFarRight[pathToFarRight.length - 1]?.gx, 7.0);
    assert.equal(pathToFarRight[pathToFarRight.length - 1]?.gy, 4.5);

    // Ceiling layer validation, overlap guard, auto-spot, upward pitch raycast & partial yaw follow-through
    const ceilingValid = validateRoomStateStructure(
      {
        version: 2,
        activePreset: "custom",
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [
          { id: "c_pend", kind: "ceiling_pendant", layer: "ceiling", flipX: false, gx: 3.0, gy: 1.5, lit: true },
          { id: "c_ivy", kind: "ceiling_ivy", layer: "ceiling", flipX: false, gx: 1.0, gy: 1.0 },
        ],
      },
      inv,
    );
    assert.equal(ceilingValid.ok, true);

    const ceilingOverlap = validateRoomStateStructure(
      {
        version: 2,
        activePreset: "custom",
        wallpaperId: "wall_plaster",
        flooringId: "floor_oak",
        placed: [
          { id: "c_pend", kind: "ceiling_pendant", layer: "ceiling", flipX: false, gx: 2.0, gy: 1.5 },
          { id: "c_ivy", kind: "ceiling_ivy", layer: "ceiling", flipX: false, gx: 2.5, gy: 1.5 },
        ],
      },
      inv,
    );
    assert.equal(ceilingOverlap.ok, false);

    const autoCeilSpot = findAutoSpot(
      [{ id: "c_pend", kind: "ceiling_pendant", layer: "ceiling", flipX: false, gx: 1.0, gy: 1.0 }],
      "ceiling_ivy",
    );
    assert.equal(autoCeilSpot?.layer, "ceiling");

    for (const [w, h, isMobile] of [
      [1440, 840, false],
      [390, 844, true],
    ] as const) {
      const ceilCam = computeStudyCamera3D({
        stageW: w,
        stageH: h,
        arranging: true,
        desktopCuriosOpen: false,
        isMobile,
        yawDeg: 0,
        pitchOffsetDeg: -21,
      });
      const cw = gridCeilingToWorld(4.0, 2.5);
      const cp = project3D(cw.x, cw.y, cw.z, ceilCam);
      const cHit = raycastStudyCeiling(cp.sx, cp.sy, ceilCam);
      assert.ok(cHit, `ceiling raycast missed on ${w}x${h}`);
      assert.ok(Math.abs(cHit.gx - 4.0) < 0.01);
      assert.ok(Math.abs(cHit.gy - 2.5) < 0.01);
    }

    // True 3D world-locked thick diorama standee projection vs small billboard items
    for (const kind of [
      "bookcase",
      "desk_oak",
      "armchair",
      "cat_tower",
      "cardboard_box",
      "side_table",
      "cat_cushion",
      "ceiling_garland",
    ] as const) {
      assert.equal(getStandeeProjectionMode(kind), "world3d", `${kind} should use true 3D world-locked projection`);
    }
    for (const kind of [
      "vermilion_diary",
      "ceramic_bowl",
      "yarn_ball",
      "potted_plant",
      "lamp_desk",
      "ceiling_pendant",
      "ceiling_ivy",
      "ceiling_mobile",
    ] as const) {
      assert.equal(getStandeeProjectionMode(kind), "billboard", `${kind} should stay upright billboard`);
    }

    // Thick silhouette extrusion + flat floor shadow specs for large furniture
    const armchairExt = getStandeeExtrusionSpec("armchair");
    assert.ok(armchairExt.depth >= 16 && armchairExt.slices >= 6 && armchairExt.shadow !== null);
    const { frontZ, backZs } = getStandeeExtrusionSliceOffsets(armchairExt);
    assert.equal(frontZ, armchairExt.depth / 2);
    assert.equal(backZs.length, armchairExt.slices);
    assert.equal(backZs[0], -armchairExt.depth / 2);
    assert.ok(backZs[backZs.length - 1] < frontZ);
    assert.equal(getStandeeExtrusionSpec("ceiling_garland").depth, 0);
    assert.equal(getStandeeExtrusionSpec("ceramic_bowl").shadow, null);

    const leftShelfPlaced = [
      { id: "ls1", kind: "shelf_wall" as const, layer: "wall" as const, wallSide: "left" as const, col: 2, wallY: 150, flipX: false },
      { id: "rs1", kind: "shelf_wall" as const, layer: "wall" as const, wallSide: "right" as const, col: 2, wallY: 150, flipX: false },
      { id: "d1", kind: "vermilion_diary" as const, layer: "surface" as const, parentId: "ls1", slotIdx: 0, flipX: false },
      { id: "d2", kind: "vermilion_diary" as const, layer: "surface" as const, parentId: "rs1", slotIdx: 0, flipX: false },
      { id: "bk1", kind: "bookcase" as const, layer: "floor" as const, gx: 0.5, gy: 0, flipX: false },
    ];
    assert.equal(getStandeeWorldYawDeg(leftShelfPlaced[2], leftShelfPlaced), 90);
    assert.equal(getStandeeWorldYawDeg(leftShelfPlaced[3], leftShelfPlaced), -90);
    assert.equal(getStandeeWorldYawDeg(leftShelfPlaced[4], leftShelfPlaced), 0);

    const sampleWorld = gridFloorToWorld(1.25, 0.62);
    const card3d = buildStandeeWorld3dCardTransform(rightCam, sampleWorld, 0);
    assert.ok(card3d.startsWith(`${buildCameraWorldCssTransform(rightCam)} translate3d(`));
    assert.ok(!card3d.endsWith("deg)"), "0deg worldYaw should omit trailing rotateY");
    const card3dSide = buildStandeeWorld3dCardTransform(rightCam, sampleWorld, 90);
    assert.ok(card3dSide.endsWith(" rotateY(90.00deg)"));
  });

  it("simulates sandbox cafe tip jar claim, equipment upgrades, regular cycling, shop buys & cat rename", () => {
    const today = "2026-12-12";
    const t0 = 1_765_500_000_000;
    const snap = buildDevSandboxSnapshot(today, t0);

    // 1. Claim tip jar resets bankedFish & jarUpdatedAtMs and adds fish
    const claimRes = simulateSandboxClaimCafeJar({
      fish: 100,
      cats: snap.cats,
      cafeState: snap.cafeState,
      nowMs: t0 + 2 * 3_600_000,
    });
    assert.equal(claimRes.ok, true);
    if (claimRes.ok) {
      assert.ok(claimRes.fish > 100);
      assert.equal(claimRes.cafeState.bankedFish, 0);
      assert.equal(claimRes.cafeState.jarUpdatedAtMs, t0 + 2 * 3_600_000);
    }

    // Empty jar claim returns ok=false
    const emptyClaim = simulateSandboxClaimCafeJar({
      fish: 100,
      cats: snap.cats,
      cafeState: { ...snap.cafeState, bankedFish: 0, jarUpdatedAtMs: t0 },
      nowMs: t0,
    });
    assert.equal(emptyClaim.ok, false);

    // 2. Upgrade espresso Lv1 -> Lv2 -> Lv3, reject insufficient fish & Lv3 max
    const poorUpgrade = simulateSandboxUpgradeCafeEquip({
      equipId: "espresso",
      fish: 10,
      cats: snap.cats,
      cafeState: snap.cafeState,
      nowMs: t0,
    });
    assert.equal(poorUpgrade.ok, false);

    const lv2 = simulateSandboxUpgradeCafeEquip({
      equipId: "espresso",
      fish: 300,
      cats: snap.cats,
      cafeState: snap.cafeState,
      nowMs: t0 + 3_600_000,
    });
    assert.equal(lv2.ok, true);
    if (!lv2.ok) throw new Error("expected espresso lv2 upgrade ok");
    assert.equal(lv2.cafeState.equipLevels.espresso, 2);
    assert.ok(lv2.cafeState.bankedFish > snap.cafeState.bankedFish);

    const lv3 = simulateSandboxUpgradeCafeEquip({
      equipId: "espresso",
      fish: lv2.fish,
      cats: snap.cats,
      cafeState: lv2.cafeState,
      nowMs: t0 + 3_600_000,
    });
    assert.equal(lv3.ok, true);
    if (!lv3.ok) throw new Error("expected espresso lv3 upgrade ok");
    assert.equal(lv3.cafeState.equipLevels.espresso, 3);

    const lv4 = simulateSandboxUpgradeCafeEquip({
      equipId: "espresso",
      fish: 500,
      cats: snap.cats,
      cafeState: lv3.cafeState,
      nowMs: t0 + 3_600_000,
    });
    assert.equal(lv4.ok, false);

    // 3. Advance cafe regular cycles customerIdx and enforces daily 3-order cap
    const adv = simulateSandboxAdvanceCafeRegular({
      ...snap.cafeState,
      customerIdx: 3,
      customerServed: true,
      orderCount: 2,
    });
    assert.equal(adv.ok, true);
    if (adv.ok) {
      assert.equal(adv.cafeState.customerIdx, 0);
      assert.equal(adv.cafeState.customerServed, false);
    }
    assert.equal(
      simulateSandboxAdvanceCafeRegular({ ...snap.cafeState, orderCount: CAFE_DAILY_ORDER_LIMIT }).ok,
      false,
    );

    // 4. Buy wall / floor / item unlocks in sandbox inventory cleanly
    const baseInv = normalizeInventory({});
    const buyWall = simulateSandboxBuyEntry({
      targetType: "wall",
      targetId: "wall_sage",
      displayName: "灰绿墙纸",
      price: 25,
      fish: 100,
      inventory: baseInv,
    });
    assert.equal(buyWall.fish, 75);
    assert.equal(buyWall.inventory.ownedWalls.includes("wall_sage"), true);

    const buyItem = simulateSandboxBuyEntry({
      targetType: "item",
      targetId: "cat_tower",
      displayName: "猫爬架",
      price: 45,
      fish: buyWall.fish,
      inventory: buyWall.inventory,
    });
    assert.equal(buyItem.fish, 30);
    assert.equal(buyItem.inventory.ownedItems.includes("cat_tower"), true);

    // 5. Rename cat trims and rejects blank names
    assert.equal(
      simulateSandboxRenameCat({ catId: "sandbox-cat-nuomi", rawName: "   ", cats: snap.cats }).ok,
      false,
    );
    const renamed = simulateSandboxRenameCat({
      catId: "sandbox-cat-nuomi",
      rawName: "  小糯米团子  ",
      cats: snap.cats,
    });
    assert.equal(renamed.ok, true);
    if (renamed.ok) {
      assert.equal(renamed.cats.find((c) => c.id === "sandbox-cat-nuomi")?.name, "小糯米团子");
    }
  });
});

describe("privacy lock parser, edition/theme readers, tags serialization & cat/cafe helpers", () => {
  it("parses valid privacy-lock configs and fails closed on malformed JSON or missing fields", () => {
    assert.equal(parsePrivacyConfig(null), null);
    assert.equal(parsePrivacyConfig(""), null);
    assert.equal(parsePrivacyConfig("{not-json"), null);
    assert.equal(parsePrivacyConfig(JSON.stringify({ enabled: true, salt: "abc" })), null);

    const defaultTimeout = parsePrivacyConfig(
      JSON.stringify({ enabled: true, salt: "s1", pinHash: "h1" }),
    );
    assert.deepEqual(defaultTimeout, {
      enabled: true,
      salt: "s1",
      pinHash: "h1",
      credentialId: undefined,
      timeoutMs: PRIVACY_LOCK_TIMEOUT_MS,
    });

    const full = parsePrivacyConfig(
      JSON.stringify({ enabled: false, salt: "s2", pinHash: "h2", credentialId: "cred-1", timeoutMs: 60_000 }),
    );
    assert.deepEqual(full, {
      enabled: false,
      salt: "s2",
      pinHash: "h2",
      credentialId: "cred-1",
      timeoutMs: 60_000,
    });
  });

  it("normalizes edition and theme cookies, serializes tags, and resolves cat/cafe metadata fallbacks", () => {
    assert.equal(readEdition("hachimi"), "hachimi");
    assert.equal(readEdition("minimal"), "minimal");
    assert.equal(readEdition("unknown"), "minimal");
    assert.equal(readEdition(undefined), "minimal");

    assert.equal(readThemeMode("dark"), "dark");
    assert.equal(readThemeMode("light"), "light");
    assert.equal(readThemeMode("sepia"), "light");

    assert.equal(serializeTags([" #春风 ", "手记", "春风"]), "春风\n手记");
    assert.equal(serializeTags([]), "");

    assert.equal(getCatTemplate("nonexistent_code").templateCode, "journal_nuomi");
    assert.equal(normalizeOwnedCat(null), null);
    const normalized = normalizeOwnedCat({ id: "c1", templateCode: "journal_nuomi", rarity: "UR", hasWaxSeal: true });
    assert.ok(normalized);
    assert.equal(getCatTierMeta(normalized).hasWaxSeal, true);
    assert.equal(getSignatureRecipeForTemplate("journal_nuomi").reqTemplates[0], "journal_nuomi");
    assert.equal(getSignatureRecipeForTemplate("unknown_tpl").reqTemplates.length, 1);
  });
});
