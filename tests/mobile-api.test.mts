import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { hasBearerAuthorizationScheme, readBearerToken } from "../lib/bearer-token.ts";
import { parseEntryJsonPayload } from "../lib/mobile-entry-validation.ts";
import {
  STUDY_DAILY_FEED_LIMIT,
  STUDY_FEED_COOLDOWN_MS,
  getStudyFeedAvailability,
} from "../lib/nook/cat-pool.ts";
import {
  buildMobileCatCatalog,
  resolveMobileActiveCatId,
} from "../lib/nook/mobile-helpers.ts";
import {
  DEFAULT_MOBILE_SCENE_ID,
  MOBILE_ACCESSORY_CATALOG,
  MOBILE_SCENE_CATALOG,
  canCatEquipMobileAccessory,
  hasRequiredCatForMobileCosmetic,
  normalizeMobileCosmetics,
} from "../lib/nook/mobile-cosmetics.ts";
import { isTransientDbConnectionError, withTransientDbRetry } from "../lib/prisma.ts";

describe("bearer token parsing", () => {
  it("accepts valid URL-safe bearer tokens case-insensitively with whitespace", () => {
    const token = "AbCdEf0123456789_-xyz";
    assert.equal(hasBearerAuthorizationScheme(`Bearer ${token}`), true);
    assert.equal(readBearerToken(`Bearer ${token}`), token);
    assert.equal(hasBearerAuthorizationScheme(`  bearer   ${token}  `), true);
    assert.equal(readBearerToken(`  bearer   ${token}  `), token);
  });

  it("rejects empty, non-bearer, too-short, too-long, or malformed headers", () => {
    assert.equal(hasBearerAuthorizationScheme(null), false);
    assert.equal(readBearerToken(null), null);
    assert.equal(hasBearerAuthorizationScheme("Basic dXNlcjpwYXNz"), false);
    assert.equal(readBearerToken("Basic dXNlcjpwYXNz"), null);
    assert.equal(hasBearerAuthorizationScheme("Bearer"), true);
    assert.equal(readBearerToken("Bearer"), null);
    assert.equal(readBearerToken("Bearer short_token"), null);
    assert.equal(readBearerToken(`Bearer ${"a".repeat(129)}`), null);
    assert.equal(readBearerToken("Bearer invalid!token@value12345"), null);
    assert.equal(readBearerToken(`Bearer ${"a".repeat(24)} extra`), null);
  });
});

describe("mobile companion helpers", () => {
  const sampleCats = [{ id: "cat-1" }, { id: "cat-2" }, { id: "cat-3" }];

  it("resolves active cat id with mobileFeatured -> roaming -> oldest fallback", () => {
    assert.equal(resolveMobileActiveCatId(sampleCats, "cat-3", "cat-2"), "cat-3");
    assert.equal(resolveMobileActiveCatId(sampleCats, "stale-id", "cat-2"), "cat-2");
    assert.equal(resolveMobileActiveCatId(sampleCats, null, "cat-2"), "cat-2");
    assert.equal(resolveMobileActiveCatId(sampleCats, "stale-a", "stale-b"), "cat-1");
    assert.equal(resolveMobileActiveCatId([], "cat-1", "cat-2"), null);
  });

  it("builds mobile cat catalog for all 40 Series 01 cats", () => {
    const catalog = buildMobileCatCatalog();
    assert.equal(catalog.length, 40);

    const seen = new Set<string>();
    for (const item of catalog) {
      assert.equal(seen.has(item.templateCode), false);
      seen.add(item.templateCode);
      assert.equal(item.cardImagePath, `/nook/cats/${item.templateCode}/card.webp`);
      assert.ok(item.craftLabel.length > 0);
      assert.ok(item.defaultName.length > 0);
      assert.ok(item.quote.length > 0);
      assert.ok(item.coat.body.length > 0);
    }
  });
});

describe("study feed availability", () => {
  const today = "2026-12-19";
  const baseNowMs = 1_766_100_000_000;

  it("allows feeding on a fresh day or after previous day resets", () => {
    const fresh = getStudyFeedAvailability(
      { date: today, count: 0, lastFedAtMs: 0 },
      today,
      baseNowMs,
    );
    assert.deepEqual(fresh, {
      usedToday: 0,
      remainingToday: STUDY_DAILY_FEED_LIMIT,
      cooldownRemainingMs: 0,
      canFeed: true,
      reason: "ok",
    });

    const rolledDay = getStudyFeedAvailability(
      { date: "2026-12-18", count: STUDY_DAILY_FEED_LIMIT, lastFedAtMs: baseNowMs - STUDY_FEED_COOLDOWN_MS - 1000 },
      today,
      baseNowMs,
    );
    assert.equal(rolledDay.canFeed, true);
    assert.equal(rolledDay.usedToday, 0);
    assert.equal(rolledDay.remainingToday, STUDY_DAILY_FEED_LIMIT);
    assert.equal(rolledDay.reason, "ok");
  });

  it("reports remaining cooldown within the 4-hour window", () => {
    const remaining = 45 * 60_000;
    const state = getStudyFeedAvailability(
      { date: today, count: 1, lastFedAtMs: baseNowMs - (STUDY_FEED_COOLDOWN_MS - remaining) },
      today,
      baseNowMs,
    );
    assert.equal(state.canFeed, false);
    assert.equal(state.usedToday, 1);
    assert.equal(state.remainingToday, STUDY_DAILY_FEED_LIMIT - 1);
    assert.equal(state.cooldownRemainingMs, remaining);
    assert.equal(state.reason, "cooldown");
  });

  it("reports daily limit reached once count hits STUDY_DAILY_FEED_LIMIT", () => {
    const state = getStudyFeedAvailability(
      { date: today, count: STUDY_DAILY_FEED_LIMIT, lastFedAtMs: baseNowMs - 10_000 },
      today,
      baseNowMs,
    );
    assert.equal(state.canFeed, false);
    assert.equal(state.usedToday, STUDY_DAILY_FEED_LIMIT);
    assert.equal(state.remainingToday, 0);
    assert.equal(state.reason, "daily_limit");
  });
});

describe("mobile entry JSON validation", () => {
  it("normalizes CRLF, blank title -> null, tags, and valid photos on create", () => {
    const photoId = "550e8400-e29b-41d4-a716-446655440000";
    const parsed = parseEntryJsonPayload(
      {
        title: "   ",
        body: "第一行\r\n第二行",
        mood: 4,
        tags: [" 日常 ", "日常", "猫"],
        photos: [{ id: photoId, caption: "窗边" }],
      },
      false,
    );
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.input.title, null);
    assert.equal(parsed.input.body, "第一行\n第二行");
    assert.equal(parsed.input.mood, 4);
    assert.match(parsed.input.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual(parsed.input.tags, ["日常", "猫"]);
    assert.deepEqual(parsed.input.photos, [{ id: photoId, caption: "窗边" }]);
    assert.equal(parsed.version, 0);
  });

  it("rejects missing version on edit, >3 photos, invalid photo UUID, and blank body", () => {
    assert.equal(
      parseEntryJsonPayload({ date: "2026-12-19", body: "hi" }, true).ok,
      false,
    );
    assert.equal(
      parseEntryJsonPayload({ date: "2026-12-19", body: "   " }, false).ok,
      false,
    );
    assert.equal(
      parseEntryJsonPayload(
        {
          date: "2026-12-19",
          body: "hi",
          photos: [
            { id: "550e8400-e29b-41d4-a716-446655440001" },
            { id: "550e8400-e29b-41d4-a716-446655440002" },
            { id: "550e8400-e29b-41d4-a716-446655440003" },
            { id: "550e8400-e29b-41d4-a716-446655440004" },
          ],
        },
        false,
      ).ok,
      false,
    );
    assert.equal(
      parseEntryJsonPayload(
        { date: "2026-12-19", body: "hi", photos: [{ id: "not-a-uuid" }] },
        false,
      ).ok,
      false,
    );
  });
});

describe("transient database retry helper", () => {
  it("classifies transient Prisma/socket connection errors accurately", () => {
    assert.equal(isTransientDbConnectionError({ code: "P1001" }), true);
    assert.equal(isTransientDbConnectionError({ code: "P1017" }), true);
    assert.equal(isTransientDbConnectionError({ code: "P2024" }), true);
    assert.equal(isTransientDbConnectionError(new Error("Server has closed the connection.")), true);
    assert.equal(isTransientDbConnectionError(new Error("read ECONNRESET")), true);

    assert.equal(isTransientDbConnectionError({ code: "P2002" }), false);
    assert.equal(isTransientDbConnectionError({ code: "P2025" }), false);
    assert.equal(isTransientDbConnectionError(new Error("bad input")), false);
    assert.equal(isTransientDbConnectionError(null), false);
  });

  it("retries once on transient errors and succeeds on the second attempt", async () => {
    let calls = 0;
    const result = await withTransientDbRetry(
      async () => {
        calls += 1;
        if (calls === 1) {
          throw Object.assign(new Error("Server has closed the connection."), { code: "P1017" });
        }
        return "ok";
      },
      { delayMs: 0 },
    );

    assert.equal(result, "ok");
    assert.equal(calls, 2);
  });

  it("does not retry non-transient errors", async () => {
    let calls = 0;
    await assert.rejects(
      withTransientDbRetry(
        async () => {
          calls += 1;
          throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
        },
        { delayMs: 0 },
      ),
    );
    assert.equal(calls, 1);
  });

  it("rethrows when the retry attempt also fails transiently", async () => {
    let calls = 0;
    await assert.rejects(
      withTransientDbRetry(
        async () => {
          calls += 1;
          throw new Error("Connection terminated unexpectedly");
        },
        { delayMs: 0 },
      ),
      /Connection terminated unexpectedly/,
    );
    assert.equal(calls, 2);
  });
});

describe("mobile cosmetics catalog and normalization", () => {
  it("matches all 30 accessories, 10 scenes, and valid Series 01 cat codes", () => {
    assert.equal(MOBILE_ACCESSORY_CATALOG.length, 30);
    assert.equal(MOBILE_SCENE_CATALOG.length, 10);

    const catalogCodes = new Set(buildMobileCatCatalog().map((c) => c.templateCode));
    const accIds = new Set<string>();
    for (const item of MOBILE_ACCESSORY_CATALOG) {
      assert.equal(accIds.has(item.id), false);
      accIds.add(item.id);
      assert.ok(item.priceFish > 0);
      for (const code of item.requiredCatCodes ?? []) {
        assert.equal(catalogCodes.has(code), true, `Missing cat code ${code} for ${item.id}`);
      }
    }

    const sceneIds = new Set<string>();
    for (const scene of MOBILE_SCENE_CATALOG) {
      assert.equal(sceneIds.has(scene.id), false);
      sceneIds.add(scene.id);
      if (scene.id === DEFAULT_MOBILE_SCENE_ID) {
        assert.equal(scene.priceFish, 0);
      } else if (scene.kind === "ur_exclusive") {
        assert.equal(scene.priceFish, 180);
      } else {
        assert.ok(scene.priceFish > 0);
      }
      for (const code of scene.requiredCatCodes ?? []) {
        assert.equal(catalogCodes.has(code), true, `Missing cat code ${code} for ${scene.id}`);
      }
    }
  });

  it("normalizes cosmetics safely and drops unowned or invalid entries", () => {
    const normalized = normalizeMobileCosmetics(
      {
        ownedAccessoryIds: ["neck_crimson_bow", "fake_item", "neck_crimson_bow"],
        ownedSceneIds: ["tea_veranda", "fake_scene"],
        selectedSceneId: "midnight_lantern",
        autoMatchUr: false,
        loadoutsByCatId: {
          "cat-1": { neck: "neck_crimson_bow", head: "head_beret", aura: "none" },
          "cat-stale": { neck: "neck_crimson_bow" },
          __proto__: { neck: "neck_crimson_bow" },
        },
      },
      new Set(["cat-1"]),
    );

    assert.deepEqual(normalized.ownedAccessoryIds, ["neck_crimson_bow"]);
    assert.deepEqual(normalized.ownedSceneIds.sort(), [DEFAULT_MOBILE_SCENE_ID, "tea_veranda"].sort());
    assert.equal(normalized.selectedSceneId, DEFAULT_MOBILE_SCENE_ID);
    assert.equal(normalized.autoMatchUr, false);
    assert.deepEqual(normalized.loadoutsByCatId, {
      "cat-1": { neck: "neck_crimson_bow", aura: "none" },
    });
  });

  it("enforces rarity slot and cat-ownership rules", () => {
    const genNeck = MOBILE_ACCESSORY_CATALOG.find((x) => x.id === "neck_crimson_bow")!;
    const srNeck = MOBILE_ACCESSORY_CATALOG.find((x) => x.id === "neck_lanyard")!;
    const srHead = MOBILE_ACCESSORY_CATALOG.find((x) => x.id === "head_beret")!;
    const ssrAura = MOBILE_ACCESSORY_CATALOG.find((x) => x.id === "aura_aurora_eye")!;

    assert.equal(canCatEquipMobileAccessory("N", genNeck).ok, true);
    assert.equal(canCatEquipMobileAccessory("N", srNeck).ok, false);
    assert.equal(canCatEquipMobileAccessory("R", srNeck).ok, true);
    assert.equal(canCatEquipMobileAccessory("R", srHead).ok, false);
    assert.equal(canCatEquipMobileAccessory("SR", srHead).ok, true);
    assert.equal(canCatEquipMobileAccessory("SR", ssrAura).ok, false);
    assert.equal(canCatEquipMobileAccessory("SSR", ssrAura).ok, true);

    assert.equal(
      hasRequiredCatForMobileCosmetic(["journal_yantai"], new Set(["journal_guihua"])),
      false,
    );
    assert.equal(
      hasRequiredCatForMobileCosmetic(["journal_yantai"], new Set(["journal_yantai"])),
      true,
    );
  });
});
