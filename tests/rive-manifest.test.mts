import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { CAT_CARD_POOL } from "../lib/nook/cat-pool.ts";
import {
  RIVE_POSE_CODES,
  type RiveAvailableInput,
  type RiveCatManifest,
  hexToRiveColorInt,
  isNativeRigSrc,
  mapCatRigFrameToRive,
  resolveRiveCatConfig,
  resolveRiveInputBindings,
  serializeRiveConfigSnippet,
} from "../lib/nook/rive-manifest.ts";

test("isNativeRigSrc identifies compiled JSON rig bundles and all 10 Series 01 cats ship with native WebGL2 atlases", () => {
  assert.equal(isNativeRigSrc("/nook/rig/study-cat-rig.json"), true);
  assert.equal(isNativeRigSrc("/nook/rig/study-cat-rig.json?v=2"), true);
  assert.equal(isNativeRigSrc("/nook/rive/study-cat.riv"), false);
  assert.equal(isNativeRigSrc(null), false);

  for (const tpl of CAT_CARD_POOL) {
    const cfg = resolveRiveCatConfig(tpl.templateCode, tpl.artStyle);
    assert.ok(cfg, `Missing rig config for ${tpl.templateCode}`);
    const expectedSrc =
      tpl.artStyle === "collage"
        ? "/nook/rig/collage-cat-rig.json"
        : tpl.artStyle === "pixel"
          ? "/nook/rig/pixel-cat-rig.json"
          : "/nook/rig/study-cat-rig.json";
    assert.equal(cfg.src, expectedSrc);
    assert.equal(cfg.renderStyle, tpl.artStyle);
    assert.equal(cfg.atlasUrl, `/nook/rig/atlases/${tpl.templateCode}.webp`);
    assert.equal(cfg.fallbackSleepToStatic, false);
    assert.equal(Boolean(cfg.pixelated), tpl.artStyle === "pixel");
    if (tpl.artStyle === "pixel") {
      assert.match(cfg.outlineColor ?? "", /^#[0-9a-fA-F]{6}$/);
    }
    const absRig = path.resolve(process.cwd(), "public", cfg.src.replace(/^\//, ""));
    assert.ok(fs.existsSync(absRig), `Missing compiled rig JSON on disk: ${absRig}`);
    const absAtlas = path.resolve(process.cwd(), "public", cfg.atlasUrl.replace(/^\//, ""));
    assert.ok(fs.existsSync(absAtlas), `Missing compiled atlas on disk: ${absAtlas}`);
  }
});

test("resolveRiveCatConfig enforces template > style > defaultCat > null precedence", () => {
  const manifest: RiveCatManifest = {
    defaultCat: { src: "/nook/rive/default.riv" },
    byStyle: {
      journal: { src: "/nook/rive/journal.riv" },
    },
    byTemplate: {
      journal_nuomi: { src: "/nook/rive/nuomi.riv", scale: 1.15 },
    },
  };

  assert.equal(resolveRiveCatConfig("journal_nuomi", "journal", manifest)?.src, "/nook/rive/nuomi.riv");
  assert.equal(resolveRiveCatConfig("journal_guihua", "journal", manifest)?.src, "/nook/rive/journal.riv");
  assert.equal(resolveRiveCatConfig("pixel_mantou", "pixel", manifest)?.src, "/nook/rive/default.riv");

  const emptyManifest: RiveCatManifest = { defaultCat: null, byStyle: {}, byTemplate: {} };
  assert.equal(resolveRiveCatConfig("journal_nuomi", "journal", emptyManifest), null);
});

test("resolveRiveInputBindings matches default aliases and explicit overrides", () => {
  const communityInputs: RiveAvailableInput[] = [
    { name: "Walk", kind: "boolean" },
    { name: "Velocity", kind: "number" },
    { name: "Tap", kind: "trigger" },
    { name: "CustomNap", kind: "boolean" },
  ];

  const auto = resolveRiveInputBindings(communityInputs);
  assert.equal(auto.isWalking, "Walk");
  assert.equal(auto.speed, "Velocity");
  assert.equal(auto.petTrigger, "Tap");
  assert.equal(auto.isSleeping, null);

  const overridden = resolveRiveInputBindings(communityInputs, { isSleeping: "CustomNap" });
  assert.equal(overridden.isSleeping, "CustomNap");
});

test("mapCatRigFrameToRive gracefully falls back for missing sleep and optional poses", () => {
  // Minimal community `.riv` with only Walk boolean + Pet trigger
  const bindings = resolveRiveInputBindings([
    { name: "isWalking", kind: "boolean" },
    { name: "pet", kind: "trigger" },
  ]);

  const sleepCmd = mapCatRigFrameToRive(
    { pose: "sleep", eyeState: "open", speedNorm: 0, walkBlend: 0, lookX: 0, lookY: 0 },
    bindings,
    { fallbackSleepToStatic: true },
  );
  assert.equal(sleepCmd.useStaticSleepFallback, true);
  assert.equal(sleepCmd.booleans.isWalking, false);

  const groomCmd = mapCatRigFrameToRive(
    { pose: "groom", eyeState: "open", speedNorm: 0, walkBlend: 0, lookX: 0, lookY: 0 },
    bindings,
  );
  assert.equal(groomCmd.effectivePose, "sit");

  const walkPetCmd = mapCatRigFrameToRive(
    { pose: "walk", eyeState: "happy", speedNorm: 0.75, walkBlend: 0.8, lookX: 0.2, lookY: -0.1 },
    bindings,
    { shouldFirePetTrigger: true },
  );
  assert.equal(walkPetCmd.booleans.isWalking, true);
  assert.equal(walkPetCmd.firePetTrigger, true);
  assert.equal(walkPetCmd.isHappyActive, true);
});

test("mapCatRigFrameToRive drives full numeric pose contract and optional channels", () => {
  const bindings = resolveRiveInputBindings([
    { name: "pose", kind: "number" },
    { name: "speed", kind: "number" },
    { name: "lookX", kind: "number" },
    { name: "lookY", kind: "number" },
    { name: "isDark", kind: "boolean" },
  ]);

  const happySit = mapCatRigFrameToRive(
    { pose: "sit", eyeState: "happy", speedNorm: 0, walkBlend: 0, lookX: 1.5, lookY: -2 },
    bindings,
    { isDark: true },
  );
  assert.equal(happySit.numbers.pose, RIVE_POSE_CODES.happy);
  assert.equal(happySit.numbers.lookX, 1);
  assert.equal(happySit.numbers.lookY, -1);
  assert.equal(happySit.booleans.isDark, true);
  assert.equal(happySit.useStaticSleepFallback, false);

  const nativeSleep = mapCatRigFrameToRive(
    { pose: "sleep", eyeState: "open", speedNorm: 0, walkBlend: 0, lookX: 0, lookY: 0 },
    bindings,
    { fallbackSleepToStatic: true },
  );
  assert.equal(nativeSleep.numbers.pose, RIVE_POSE_CODES.sleep);
  assert.equal(nativeSleep.useStaticSleepFallback, false);

  // Post-walk stopping frame carries residual walkBlend on speed while clearing isWalking immediately
  const postWalkStop = mapCatRigFrameToRive(
    { pose: "sit", eyeState: "open", speedNorm: 0, walkBlend: 0.65, lookX: 0, lookY: 0 },
    resolveRiveInputBindings([
      { name: "isWalking", kind: "boolean" },
      { name: "speed", kind: "number" },
    ]),
  );
  assert.equal(postWalkStop.booleans.isWalking, false);
  assert.equal(postWalkStop.numbers.speed, 0.65);
});

test("hexToRiveColorInt converts 3-digit and 6-digit hex to ARGB unsigned 32-bit int", () => {
  assert.equal(hexToRiveColorInt("#ffffff"), 0xffffffff);
  assert.equal(hexToRiveColorInt("#c84b38"), 0xffc84b38);
  assert.equal(hexToRiveColorInt("#0f0"), 0xff00ff00);
  assert.equal(hexToRiveColorInt("invalid"), null);
});

test("serializeRiveConfigSnippet outputs clean copy-paste manifest entry", () => {
  const snippet = serializeRiveConfigSnippet("journal_nuomi", {
    src: "/nook/rive/nuomi.riv",
    artboard: "Cat",
    stateMachine: "Main",
    scale: 1.1,
    offsetX: 0,
    offsetY: -4,
    defaultFacing: -1,
    inputMap: { isWalking: "Walk" },
  });
  assert.match(snippet, /^journal_nuomi:/);
  assert.match(snippet, /"src": "\/nook\/rive\/nuomi\.riv"/);
  assert.match(snippet, /"offsetY": -4/);
  assert.match(snippet, /"defaultFacing": -1/);
  assert.doesNotMatch(snippet, /"offsetX"/);
});
