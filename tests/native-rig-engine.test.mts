import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { CAT_CARD_POOL } from "../lib/nook/cat-pool.ts";
import { NativeRigCore, type NativeRigBundleData, evalCubicBezierY } from "../lib/nook/native-rig-engine.ts";
import { parseHexRgb01 } from "../lib/nook/native-rig-webgl2.ts";
import { matchesImageMagicBytes } from "../lib/photo-guard.ts";

const BUNDLE_PATH = path.resolve(process.cwd(), "public/nook/rig/study-cat-rig.json");
const BUNDLE_DATA = JSON.parse(fs.readFileSync(BUNDLE_PATH, "utf-8")) as NativeRigBundleData;
const PIXEL_BUNDLE_PATH = path.resolve(process.cwd(), "public/nook/rig/pixel-cat-rig.json");
const PIXEL_BUNDLE_DATA = JSON.parse(fs.readFileSync(PIXEL_BUNDLE_PATH, "utf-8")) as NativeRigBundleData;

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

test("Shipped skeletal rig bundles (study, pixel) preserve bind-pose identity, zero triangle inversions, and all 40 WebP atlases exist", () => {
  const bundles = [
    { file: "study-cat-rig.json", earsBehindHead: false },
    { file: "pixel-cat-rig.json", earsBehindHead: true },
  ];

  for (const { file, earsBehindHead } of bundles) {
    const bundlePath = path.resolve(process.cwd(), "public/nook/rig", file);
    const bundle = JSON.parse(fs.readFileSync(bundlePath, "utf-8")) as NativeRigBundleData;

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
    assert.ok(earRIdx < headHappyIdx, `${file}: far ear must draw behind head`);
    if (earsBehindHead) {
      assert.ok(earLIdx < headHappyIdx, `${file}: near ear must draw behind round head dome`);
    } else {
      assert.ok(earLIdx > headOpenIdx, `${file}: watercolor near ear draws over head to preserve Nuomi's feathered ear`);
    }
    assert.ok(neckAccIdx > headOpenIdx, `${file}: collar accessory must draw in front of lower chin/neck junction`);
    assert.ok(headAccIdx > neckAccIdx, `${file}: head accessory must draw last over forehead bangs`);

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

  const allActiveCats = CAT_CARD_POOL.map((c) => c.templateCode);
  assert.equal(allActiveCats.length, 40);
  for (const code of allActiveCats) {
    const atlasPath = path.resolve(process.cwd(), "public/nook/rig/atlases", `${code}.webp`);
    assert.ok(fs.existsSync(atlasPath), `Missing WebP atlas for ${code}`);
    assert.ok(fs.statSync(atlasPath).size > 4096, `Unexpectedly small WebP atlas for ${code}`);
    const header = fs.readFileSync(atlasPath).subarray(0, 12);
    assert.equal(matchesImageMagicBytes(header, "image/webp"), true, `Invalid WebP header for ${code}`);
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

test("V7 60fps rigs keep WalkGroundShadow floor-pinned during hops and lock pixel head/ear snap with zero shear", () => {
  // 1. Floor-pinned ground shadow check on study-cat-rig.json
  const studyCore = new NativeRigCore(BUNDLE_DATA);
  studyCore.playLinearAnimation("Stand");
  const verts0 = new Float32Array(studyCore.maxVertexCount * 5);
  const inds0 = new Uint16Array(studyCore.maxIndexCount);
  const vertsHop = new Float32Array(studyCore.maxVertexCount * 5);
  const indsHop = new Uint16Array(studyCore.maxIndexCount);
  studyCore.buildWebGL2Buffers(672, 656, verts0, inds0, { tx: 0, ty: 0, scaleX: 0.72, scaleY: 0.72, hopOffsetPx: 0 }, false, false);
  studyCore.buildWebGL2Buffers(672, 656, vertsHop, indsHop, { tx: 0, ty: 0, scaleX: 0.72, scaleY: 0.72, hopOffsetPx: 14 }, false, false);
  // Vertex 0..3 belong to WalkGroundShadow (drawable 0): its clip Y must remain identical on floor!
  assert.ok(Math.abs(verts0[1] - vertsHop[1]) < 1e-5, "WalkGroundShadow must stay pinned on floor during hop");
  // Subsequent cat mesh vertex must lift upward (+clipY) during hop!
  assert.ok(vertsHop[4 * 5 + 1] > verts0[4 * 5 + 1] + 0.05, "Cat body mesh must lift upward during hop");

  // 2. Rigid head-assembly pixel snap check on pixel-cat-rig.json:
  // EarLImg & EarRImg must preserve exact Euclidean distance to HeadOpenImg center under pixelSnapHead=true!
  const pixelPath = path.resolve(process.cwd(), "public/nook/rig/pixel-cat-rig.json");
  const pixelBundle = JSON.parse(fs.readFileSync(pixelPath, "utf-8")) as NativeRigBundleData;
  const pixelCore = new NativeRigCore(pixelBundle);

  const getQuadCenterPx = (verts: Float32Array, startVert: number): [number, number] => {
    let sx = 0;
    let sy = 0;
    for (let k = 0; k < 4; k++) {
      sx += verts[(startVert + k) * 5] * 112 * 0.5;
      sy += verts[(startVert + k) * 5 + 1] * 109 * 0.5;
    }
    return [sx * 0.25, sy * 0.25];
  };

  for (const [animName, tSec] of [
    ["Walk", 0.15],
    ["Walk", 0.45],
    ["Play", 0.3],
    ["PurrNuzzle", 0.4],
  ] as const) {
    pixelCore.playLinearAnimation(animName);
    pixelCore.advance(tSec);

    const vUnsnap = new Float32Array(pixelCore.maxVertexCount * 5);
    const iUnsnap = new Uint16Array(pixelCore.maxIndexCount);
    const vSnap = new Float32Array(pixelCore.maxVertexCount * 5);
    const iSnap = new Uint16Array(pixelCore.maxIndexCount);
    pixelCore.buildWebGL2Buffers(112, 109, vUnsnap, iUnsnap, { tx: 0, ty: 0, scaleX: 0.74, scaleY: 0.74 }, true, false);
    pixelCore.buildWebGL2Buffers(112, 109, vSnap, iSnap, { tx: 0, ty: 0, scaleX: 0.74, scaleY: 0.74 }, true, true);

    // Find vertex offsets of EarRImg, EarLImg, HeadOpenImg among visible drawables
    const visible = pixelCore.evaluateDrawablesArtboard(false).filter((d) => d.name !== "WalkGroundShadow");
    const offsets = new Map<string, number>();
    let cursor = 0;
    for (const d of visible) {
      offsets.set(d.name, cursor);
      cursor += d.points.length / 2;
    }
    const headOff = offsets.get("HeadOpenImg");
    const earLOff = offsets.get("EarLImg");
    const earROff = offsets.get("EarRImg");
    assert.ok(headOff !== undefined && earLOff !== undefined && earROff !== undefined);

    const [hx0, hy0] = getQuadCenterPx(vUnsnap, headOff);
    const [lx0, ly0] = getQuadCenterPx(vUnsnap, earLOff);
    const [rx0, ry0] = getQuadCenterPx(vUnsnap, earROff);
    const [hx1, hy1] = getQuadCenterPx(vSnap, headOff);
    const [lx1, ly1] = getQuadCenterPx(vSnap, earLOff);
    const [rx1, ry1] = getQuadCenterPx(vSnap, earROff);

    const distL0 = Math.hypot(lx0 - hx0, ly0 - hy0);
    const distL1 = Math.hypot(lx1 - hx1, ly1 - hy1);
    const distR0 = Math.hypot(rx0 - hx0, ry0 - hy0);
    const distR1 = Math.hypot(rx1 - hx1, ry1 - hy1);
    assert.ok(Math.abs(distL1 - distL0) < 1e-4, `${animName}: EarL sheared relative to HeadOpen under pixelSnapHead`);
    assert.ok(Math.abs(distR1 - distR0) < 1e-4, `${animName}: EarR sheared relative to HeadOpen under pixelSnapHead`);
  }
});

test("pixel-cat-rig.json executes full StudyCatSM state transitions, dual-layer pet trigger, extended poses & gaze clamping", () => {
  const core = new NativeRigCore(PIXEL_BUNDLE_DATA);
  assert.equal(core.getLayerStateIds().Posture, "0:510"); // Sit
  assert.equal(core.getLayerStateIds().Eyes, "0:520"); // NaturalBlink
  assert.equal(core.getLayerStateIds().PetReaction, "0:530"); // PetNeutral

  // Walk -> Stand (1.2s residual speed) -> SitDown -> Sit
  core.setBoolean("isWalking", true);
  core.setNumber("pose", 1);
  core.setNumber("speed", 0.7);
  stepMs(core, 450);
  assert.equal(core.getLayerStateIds().Posture, "0:511"); // Walk

  core.setBoolean("isWalking", false);
  core.setNumber("pose", 0);
  stepMs(core, 60);
  assert.equal(core.getLayerStateIds().Posture, "0:517"); // Stand

  stepMs(core, 1250);
  assert.equal(core.getLayerStateIds().Posture, "0:523"); // SitDown

  stepMs(core, 650);
  assert.equal(core.getLayerStateIds().Posture, "0:510"); // Sit

  // Sit -> SitToSleep -> Sleep -> wake directly
  core.setBoolean("isSleeping", true);
  core.setNumber("pose", 2);
  stepMs(core, 40);
  assert.equal(core.getLayerStateIds().Posture, "0:525"); // SitToSleep
  stepMs(core, 380);
  assert.equal(core.getLayerStateIds().Posture, "0:512"); // Sleep
  core.setBoolean("isSleeping", false);
  core.setNumber("pose", 0);
  stepMs(core, 1200);
  assert.equal(core.getLayerStateIds().Posture, "0:510"); // Sit

  // Dual-layer pet trigger + retrigger
  core.fireTrigger("pet");
  core.advance(1 / 60);
  assert.equal(core.getLayerStateIds().Eyes, "0:521");
  assert.equal(core.getLayerStateIds().PetReaction, "0:531");
  stepMs(core, 400);
  core.fireTrigger("pet");
  core.advance(1 / 60);
  stepMs(core, 700);
  assert.equal(core.getLayerStateIds().PetReaction, "0:531");
  stepMs(core, 350);
  assert.equal(core.getLayerStateIds().PetReaction, "0:530");
  assert.equal(core.getLayerStateIds().Eyes, "0:520");

  // Extended poses + extreme gaze clamping remain finite
  for (const { boolName, poseCode, expectedState } of [
    { boolName: "isEating", poseCode: 4, expectedState: "0:514" },
    { boolName: "isPlaying", poseCode: 5, expectedState: "0:515" },
    { boolName: "isGrooming", poseCode: 6, expectedState: "0:522" },
    { boolName: "isStretching", poseCode: 7, expectedState: "0:516" },
  ]) {
    core.setBoolean(boolName, true);
    core.setNumber("pose", poseCode);
    core.setNumber("lookX", 100);
    core.setNumber("lookY", -100);
    stepMs(core, 700);
    assert.equal(core.getLayerStateIds().Posture, expectedState);
    const meshes = core.evaluateDrawablesArtboard(false);
    for (const m of meshes) {
      for (let j = 0; j < m.points.length; j++) {
        assert.ok(Number.isFinite(m.points[j]), `Non-finite vertex in pixel rig ${m.name} during ${boolName}`);
      }
    }
    core.setBoolean(boolName, false);
    core.setNumber("pose", 0);
    stepMs(core, 900);
    assert.equal(core.getLayerStateIds().Posture, "0:510");
  }
});

test("parseHexRgb01 converts valid 6-digit hex strings and falls back safely on invalid input", () => {
  const fb: [number, number, number] = [0.2, 0.3, 0.4];
  assert.deepEqual(parseHexRgb01("#ff8000", fb), [1, 128 / 255, 0]);
  assert.deepEqual(parseHexRgb01("  #00FF00  ", fb), [0, 1, 0]);
  assert.deepEqual(parseHexRgb01("336699", fb), [0x33 / 255, 0x66 / 255, 0x99 / 255]);

  assert.equal(parseHexRgb01(undefined, fb), fb);
  assert.equal(parseHexRgb01("", fb), fb);
  assert.equal(parseHexRgb01("#fff", fb), fb);
  assert.equal(parseHexRgb01("#12345g", fb), fb);
  assert.equal(parseHexRgb01("#1234567", fb), fb);
});
