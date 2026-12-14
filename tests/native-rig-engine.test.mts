import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { NativeRigCore, type NativeRigBundleData, evalCubicBezierY } from "../lib/nook/native-rig-engine.ts";

const BUNDLE_PATH = path.resolve(process.cwd(), "public/nook/rig/study-cat-rig.json");
const BUNDLE_DATA = JSON.parse(fs.readFileSync(BUNDLE_PATH, "utf-8")) as NativeRigBundleData;

function triSignedArea(pts: Float32Array, a: number, b: number, c: number): number {
  const x0 = pts[a * 2];
  const y0 = pts[a * 2 + 1];
  const x1 = pts[b * 2];
  const y1 = pts[b * 2 + 1];
  const x2 = pts[c * 2];
  const y2 = pts[c * 2 + 1];
  return 0.5 * ((x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0));
}

function stepMs(core: NativeRigCore, totalMs: number, stepSizeMs = 16.6667): void {
  let remaining = totalMs;
  while (remaining > 1e-6) {
    const dtMs = Math.min(remaining, stepSizeMs);
    core.advance(dtMs / 1000);
    remaining -= dtMs;
  }
}

test("NativeRigCore inspects all 13 StudyCatVM inputs, 17 timelines, and enters Sit (0:510) by default", () => {
  const core = new NativeRigCore(BUNDLE_DATA);
  const info = core.inspect();

  assert.equal(info.activeArtboard, "StudyCat");
  assert.equal(info.activeStateMachine, "StudyCatSM");
  assert.equal(info.viewModelName, "StudyCatVM");
  assert.equal(info.handles.length, 13);
  assert.equal(info.animations.length, 17);

  const states = core.getLayerStateIds();
  assert.equal(states.Posture, "0:510"); // Sit
  assert.equal(states.Eyes, "0:520"); // NaturalBlink
  assert.equal(states.PetReaction, "0:530"); // PetNeutral
});

test("NativeRigCore reproduces bind-pose LBS identity and maintains zero triangle inversions across all 8 poses + PurrNuzzle", () => {
  const core = new NativeRigCore(BUNDLE_DATA);
  core.evaluateRestPose();
  const restDrawables = core.evaluateDrawablesArtboard(true);
  const restAreas = new Map<string, number[]>();

  for (const d of BUNDLE_DATA.drawables) {
    if (d.kind !== "mesh") continue;
    const evalD = restDrawables.find((x) => x.name === d.name);
    assert.ok(evalD, `Missing evaluated mesh ${d.name}`);
    const nVerts = d.vertices.length / 12;
    let maxErr = 0;
    for (let i = 0; i < nVerts; i++) {
      const bx = d.vertices[i * 12];
      const by = d.vertices[i * 12 + 1];
      const err = Math.hypot(evalD.points[i * 2] - bx, evalD.points[i * 2 + 1] - by);
      if (err > maxErr) maxErr = err;
    }
    assert.ok(maxErr < 1e-3, `Bind-pose LBS drift on ${d.name}: ${maxErr}`);

    const areas: number[] = [];
    for (let k = 0; k < evalD.indices.length; k += 3) {
      areas.push(triSignedArea(evalD.points, evalD.indices[k], evalD.indices[k + 1], evalD.indices[k + 2]));
    }
    restAreas.set(d.name, areas);
  }

  const animsToAudit = ["Sit", "Walk", "Stand", "Eat", "Play", "Groom", "Stretch", "Sleep", "PurrNuzzle"];
  for (const animName of animsToAudit) {
    const animDef = BUNDLE_DATA.animations.find((a) => a.name === animName);
    assert.ok(animDef, `Missing animation ${animName}`);
    core.playLinearAnimation(animName);
    const durSec = animDef.durationFrames / animDef.fps;
    for (let step = 0; step <= 8; step++) {
      core.playLinearAnimation(animName);
      core.advance((durSec * step) / 8);
      const visible = core.evaluateDrawablesArtboard(false);
      for (const m of visible) {
        if (m.kind !== "mesh") continue;
        const baseAreas = restAreas.get(m.name);
        assert.ok(baseAreas);
        for (let k = 0; k < m.indices.length; k += 3) {
          const curA = triSignedArea(m.points, m.indices[k], m.indices[k + 1], m.indices[k + 2]);
          const ratio = curA / baseAreas[k / 3];
          assert.ok(
            ratio > 0,
            `Triangle fold in ${m.name} during ${animName} step ${step} tri ${k / 3}: ratio=${ratio}`,
          );
        }
      }
    }
  }
});

test("NativeRigCore routes Walk stop with residual speed via 1.2s Stand, and manual Walk->Sit immediately via SitDown", () => {
  // Case A: Natural post-walk stop (`speed = 0.65`) -> Stand (0:517) for 1.20s -> SitDown (0:523) -> Sit (0:510)
  const coreA = new NativeRigCore(BUNDLE_DATA);
  coreA.setBoolean("isWalking", true);
  coreA.setNumber("pose", 1);
  coreA.setNumber("speed", 0.65);
  stepMs(coreA, 500);
  assert.equal(coreA.getLayerStateIds().Posture, "0:511"); // Walk

  // Stop walking while carrying residual speed > 0.1
  coreA.setBoolean("isWalking", false);
  coreA.setNumber("pose", 0);
  stepMs(coreA, 60);
  assert.equal(coreA.getLayerStateIds().Posture, "0:517"); // Stand

  // Still standing at 900ms
  stepMs(coreA, 850);
  assert.equal(coreA.getLayerStateIds().Posture, "0:517");

  // Past 1200ms -> SitDown (0:523)
  stepMs(coreA, 400);
  assert.equal(coreA.getLayerStateIds().Posture, "0:523");

  // Past 550ms in SitDown -> Sit (0:510)
  stepMs(coreA, 620);
  assert.equal(coreA.getLayerStateIds().Posture, "0:510");

  // Case B: Manual Sit click (`speed = 0`) -> skips Stand and enters SitDown (0:523) immediately
  const coreB = new NativeRigCore(BUNDLE_DATA);
  coreB.setBoolean("isWalking", true);
  coreB.setNumber("pose", 1);
  coreB.setNumber("speed", 0.7);
  stepMs(coreB, 500);
  assert.equal(coreB.getLayerStateIds().Posture, "0:511");

  coreB.setBoolean("isWalking", false);
  coreB.setNumber("pose", 0);
  coreB.setNumber("speed", 0);
  stepMs(coreB, 50);
  assert.equal(coreB.getLayerStateIds().Posture, "0:523"); // Direct SitDown!
});

test("NativeRigCore curls directly from Sit -> SitToSleep -> Sleep without standing up", () => {
  const core = new NativeRigCore(BUNDLE_DATA);
  assert.equal(core.getLayerStateIds().Posture, "0:510"); // Sit

  core.setBoolean("isSleeping", true);
  core.setNumber("pose", 2);
  stepMs(core, 40);
  assert.equal(core.getLayerStateIds().Posture, "0:525"); // SitToSleep (never StandUp 0:524!)

  stepMs(core, 360);
  assert.equal(core.getLayerStateIds().Posture, "0:512"); // Sleep
});

test("NativeRigCore delivers single pet trigger to BOTH Eyes and PetReaction simultaneously and self-retriggers smoothly", () => {
  const core = new NativeRigCore(BUNDLE_DATA);
  core.fireTrigger("pet");
  core.advance(1 / 60);

  assert.equal(core.getLayerStateIds().Eyes, "0:521"); // HappyEyesHold
  assert.equal(core.getLayerStateIds().PetReaction, "0:531"); // PurrNuzzle

  // Rapid re-click at 400ms resets PurrNuzzle cleanly (stays in 0:531 for another ~930ms)
  stepMs(core, 400);
  core.fireTrigger("pet");
  core.advance(1 / 60);
  assert.equal(core.getLayerStateIds().PetReaction, "0:531");
  assert.equal(core.getLayerStateIds().Eyes, "0:521");

  // At +700ms after re-click, still inside the fresh PurrNuzzle cycle (would have exited if not reset!)
  stepMs(core, 700);
  assert.equal(core.getLayerStateIds().PetReaction, "0:531");
  assert.equal(core.getLayerStateIds().Eyes, "0:521");

  // At +350ms more (> 960ms since re-click), both return cleanly to neutral/blink
  stepMs(core, 350);
  assert.equal(core.getLayerStateIds().PetReaction, "0:530");
  assert.equal(core.getLayerStateIds().Eyes, "0:520");
});

test("All 3 shipped rig bundles (study, collage, pixel) preserve bind-pose identity, zero triangle inversions, and all 10 WebP atlases exist", () => {
  const bundles = [
    { file: "study-cat-rig.json", checkCollageOrder: false },
    { file: "collage-cat-rig.json", checkCollageOrder: true },
    { file: "pixel-cat-rig.json", checkCollageOrder: false },
  ];

  for (const { file, checkCollageOrder } of bundles) {
    const bundlePath = path.resolve(process.cwd(), "public/nook/rig", file);
    const bundle = JSON.parse(fs.readFileSync(bundlePath, "utf-8")) as NativeRigBundleData;

    if (checkCollageOrder) {
      const drawableNames = bundle.drawables.map((d) => d.name);
      const earRIdx = drawableNames.indexOf("EarRImg");
      const earLIdx = drawableNames.indexOf("EarLImg");
      const headHappyIdx = drawableNames.indexOf("HeadHappyImg");
      const headOpenIdx = drawableNames.indexOf("HeadOpenImg");
      const neckAccIdx = drawableNames.indexOf("NeckAccessoryImg");
      const headAccIdx = drawableNames.indexOf("HeadAccessoryImg");
      assert.ok(
        earRIdx >= 0 && earLIdx >= 0 && headOpenIdx >= 0 && headHappyIdx >= 0 && neckAccIdx >= 0 && headAccIdx >= 0,
      );
      assert.ok(earRIdx < headHappyIdx && earLIdx < headHappyIdx, "Both ears must draw behind head temple paper");
      assert.ok(neckAccIdx > headOpenIdx, "Collar accessory must draw in front of lower chin/neck junction");
      assert.ok(headAccIdx > neckAccIdx, "Head accessory must draw last over forehead bangs");
    }

    const core = new NativeRigCore(bundle);
    core.evaluateRestPose();
    const restDrawables = core.evaluateDrawablesArtboard(true);
    const restAreas = new Map<string, number[]>();

    for (const d of bundle.drawables) {
      if (d.kind !== "mesh") continue;
      const evalD = restDrawables.find((x) => x.name === d.name);
      assert.ok(evalD, `Missing evaluated mesh ${d.name} in ${file}`);
      const nVerts = d.vertices.length / 12;
      let maxErr = 0;
      for (let i = 0; i < nVerts; i++) {
        const bx = d.vertices[i * 12];
        const by = d.vertices[i * 12 + 1];
        const err = Math.hypot(evalD.points[i * 2] - bx, evalD.points[i * 2 + 1] - by);
        if (err > maxErr) maxErr = err;
      }
      assert.ok(maxErr < 1e-3, `Bind-pose LBS drift on ${file} ${d.name}: ${maxErr}`);

      const areas: number[] = [];
      for (let k = 0; k < evalD.indices.length; k += 3) {
        areas.push(triSignedArea(evalD.points, evalD.indices[k], evalD.indices[k + 1], evalD.indices[k + 2]));
      }
      restAreas.set(d.name, areas);
    }

    for (const animName of ["Sit", "Walk", "Stand", "Eat", "Play", "Groom", "Stretch", "Sleep", "PurrNuzzle"]) {
      const animDef = bundle.animations.find((a) => a.name === animName);
      assert.ok(animDef, `Missing animation ${animName} in ${file}`);
      const durSec = animDef.durationFrames / animDef.fps;
      for (let step = 0; step <= 8; step++) {
        core.playLinearAnimation(animName);
        core.advance((durSec * step) / 8);
        const visible = core.evaluateDrawablesArtboard(false);
        for (const m of visible) {
          if (m.kind !== "mesh") continue;
          const baseAreas = restAreas.get(m.name);
          assert.ok(baseAreas);
          for (let k = 0; k < m.indices.length; k += 3) {
            const curA = triSignedArea(m.points, m.indices[k], m.indices[k + 1], m.indices[k + 2]);
            const ratio = curA / baseAreas[k / 3];
            assert.ok(
              ratio > 0,
              `Triangle fold in ${file} ${m.name} during ${animName} step ${step} tri ${k / 3}: ratio=${ratio}`,
            );
          }
        }
      }
    }
  }

  const allTenCats = [
    "journal_nuomi",
    "journal_mianmian",
    "journal_guihua",
    "collage_zhituan",
    "collage_yunduo",
    "collage_hupo",
    "pixel_mantou",
    "pixel_youtiao",
    "pixel_zhishi",
    "pixel_meiqiu",
  ];
  for (const code of allTenCats) {
    const atlasPath = path.resolve(process.cwd(), "public/nook/rig/atlases", `${code}.webp`);
    assert.ok(fs.existsSync(atlasPath), `Missing WebP atlas for ${code}`);
    assert.ok(fs.statSync(atlasPath).size > 4096, `Unexpectedly small WebP atlas for ${code}`);
  }
});

test("evalCubicBezierY satisfies endpoints, linear identity, steep curves, and overshoot", () => {
  assert.equal(evalCubicBezierY(-0.5, 0.25, 0.1, 0.25, 1), 0);
  assert.equal(evalCubicBezierY(0, 0.25, 0.1, 0.25, 1), 0);
  assert.equal(evalCubicBezierY(1, 0.25, 0.1, 0.25, 1), 1);
  assert.equal(evalCubicBezierY(1.5, 0.25, 0.1, 0.25, 1), 1);

  for (const u of [0.1, 0.25, 0.5, 0.75, 0.9]) {
    assert.ok(Math.abs(evalCubicBezierY(u, 0.25, 0.25, 0.75, 0.75) - u) < 1e-4);
  }

  // Steep ease-out curve stays monotonically increasing
  let prev = 0;
  for (let i = 1; i <= 10; i++) {
    const cur = evalCubicBezierY(i / 10, 0.16, 1, 0.3, 1);
    assert.ok(cur >= prev - 1e-6);
    prev = cur;
  }

  // Overshoot control point exceeds 1 mid-curve
  assert.ok(evalCubicBezierY(0.7, 0.34, 1.56, 0.64, 1) > 1);
});

test("NativeRigCore transitions through extended poses, wakes from Sleep to Walk, and survives rapid thrashing", () => {
  const core = new NativeRigCore(BUNDLE_DATA);

  // Extended pose transitions from Sit (0:510)
  const extended: Array<{ boolName: string; poseCode: number; expectedState: string }> = [
    { boolName: "isEating", poseCode: 4, expectedState: "0:514" },
    { boolName: "isPlaying", poseCode: 5, expectedState: "0:515" },
    { boolName: "isGrooming", poseCode: 6, expectedState: "0:522" },
    { boolName: "isStretching", poseCode: 7, expectedState: "0:516" },
  ];

  for (const { boolName, poseCode, expectedState } of extended) {
    core.setBoolean(boolName, true);
    core.setNumber("pose", poseCode);
    stepMs(core, 700);
    assert.equal(core.getLayerStateIds().Posture, expectedState, `expected ${expectedState} for ${boolName}`);

    core.setBoolean(boolName, false);
    core.setNumber("pose", 0);
    stepMs(core, 900);
    assert.equal(core.getLayerStateIds().Posture, "0:510", `expected return to Sit after ${boolName}`);
  }

  // Sleep -> WakeUp -> Walk interruption
  core.setBoolean("isSleeping", true);
  core.setNumber("pose", 2);
  stepMs(core, 450);
  assert.equal(core.getLayerStateIds().Posture, "0:512");

  core.setBoolean("isSleeping", false);
  core.setBoolean("isWalking", true);
  core.setNumber("pose", 1);
  core.setNumber("speed", 0.8);
  stepMs(core, 600);
  assert.equal(core.getLayerStateIds().Posture, "0:511");

  // Rapid mid-blend pose thrashing with extreme gaze values must never produce NaN vertices
  for (let i = 0; i < 20; i++) {
    const code = i % 8;
    core.setNumber("pose", code);
    core.setBoolean("isWalking", code === 1);
    core.setBoolean("isSleeping", code === 2);
    core.setBoolean("isEating", code === 4);
    core.setBoolean("isPlaying", code === 5);
    core.setBoolean("isGrooming", code === 6);
    core.setBoolean("isStretching", code === 7);
    core.setNumber("lookX", i % 2 === 0 ? 5 : -5);
    core.setNumber("lookY", i % 2 === 0 ? -5 : 5);
    core.advance(0.03);
    const meshes = core.evaluateDrawablesArtboard(false);
    for (const m of meshes) {
      for (let j = 0; j < m.points.length; j++) {
        assert.ok(Number.isFinite(m.points[j]), `Non-finite vertex coord in ${m.name} at step ${i}`);
      }
    }
  }
});

test("NativeRigCore settleInitialPose fast-forwards directly into Sleep without firing stale triggers", () => {
  const core = new NativeRigCore(BUNDLE_DATA);
  core.setBoolean("isSleeping", true);
  core.setNumber("pose", 2);
  core.fireTrigger("pet");
  core.settleInitialPose(true);

  const states = core.getLayerStateIds();
  assert.equal(states.Posture, "0:512");
  assert.equal(states.PetReaction, "0:530");
});
