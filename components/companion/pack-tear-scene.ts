import type { CatCraft } from "@/lib/nook-catalog";
import {
  CRAFT_RGB,
  type GlHandles,
  TEAR_V,
  buildMatrices,
  buildSubdividedSheet,
  drawMesh,
} from "./pack-tear-webgl.ts";

export type PackSimState = {
  rotX: number;
  rotY: number;
  targetRotX: number;
  targetRotY: number;
  tearP: number;
  targetTearP: number;
  lastTickP: number;
  detached: boolean;
  detachTime: number;
  dragMode: "tear" | "rotate" | null;
  dragStartX: number;
  dragStartY: number;
  dragMoved: boolean;
  baseRotX: number;
  baseRotY: number;
};

export function createInitialPackSim(): PackSimState {
  return {
    rotX: 0.08,
    rotY: -0.22,
    targetRotX: 0.08,
    targetRotY: -0.22,
    tearP: 0,
    targetTearP: 0,
    lastTickP: 0,
    detached: false,
    detachTime: 0,
    dragMode: null,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
    baseRotX: 0.08,
    baseRotY: -0.22,
  };
}

export function renderPackWebGLFrame(params: {
  handles: GlHandles;
  canvas: HTMLCanvasElement;
  cw: number;
  ch: number;
  nowMs: number;
  motionOn: boolean;
  isShowcase: boolean;
  craft: CatCraft;
  sim: PackSimState;
}): void {
  const { handles, canvas, cw, ch, nowMs, motionOn, isShowcase, craft, sim: s } = params;

  const tSec = nowMs * 0.001;
  s.rotX += (s.targetRotX - s.rotX) * 0.14;
  s.rotY += (s.targetRotY - s.rotY) * 0.14;
  s.tearP += (s.targetTearP - s.tearP) * 0.24;

  const idleY = !motionOn || s.dragMode ? 0 : Math.sin(tSec * 2.1) * 0.035;
  const idleRY =
    !motionOn || s.dragMode
      ? 0
      : Math.sin(tSec * (isShowcase ? 0.95 : 1.15)) * (isShowcase ? 0.14 : 0.06);

  let bodyTy = idleY - (isShowcase ? 0.02 : 0.12);
  let bodyAlpha = 1.0;
  let capExtraX = 0;
  let capExtraY = 0;
  let capExtraZ = 0;
  let capAlpha = 1.0;

  if (s.detached) {
    const dt = (nowMs - s.detachTime) / 1000;
    capExtraX = dt * 3.1;
    capExtraY = dt * 1.6 - dt * dt * 1.2;
    capExtraZ = dt * 1.4;
    capAlpha = Math.max(0, 1 - dt * 2.1);

    const dropT = Math.max(0, dt - 0.14);
    bodyTy = idleY - 0.12 - dropT * dropT * 6.5;
    bodyAlpha = Math.max(0, 1 - dropT * 2.2);
  }

  const { gl } = handles;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  const aspect = cw / ch;
  const { mvp, normMat } = buildMatrices(aspect, s.rotX, s.rotY + idleRY, bodyTy, 1.02);
  const glowRgb = CRAFT_RGB[craft] ?? CRAFT_RGB.gold;
  const tp = s.tearP;

  const innerCard = buildSubdividedSheet(
    4,
    4,
    (uc, vr) => {
      const x = (uc - 0.5) * 1.66;
      const lift = s.detached ? Math.min(0.32, (nowMs - s.detachTime) * 0.0007) : 0;
      const y = (0.5 - vr) * 2.28 - 0.05 + lift;
      return [x, y, 0.0, uc, vr];
    },
    false,
  );
  drawMesh(handles, innerCard, handles.cardTex, 1, bodyAlpha, mvp, normMat, glowRgb, tSec);

  const evalLower =
    (sign: number) =>
    (uc: number, vr: number): [number, number, number, number, number] => {
      const v = TEAR_V + vr * (1.0 - TEAR_V);
      const x = (uc - 0.5) * 2.02;
      let y = (0.5 - v) * 2.86;
      if (vr === 0 && uc < tp) {
        y += Math.sin(uc * 125.0) * 0.014;
      }
      if (vr === 1) {
        const tooth = 1 - Math.abs(((uc * 22) % 1) * 2 - 1);
        y -= tooth * 0.044;
      }
      let halfZ: number;
      if (v > 0.895) {
        halfZ = 0.015 + 0.014 * Math.sin(uc * 175.0);
      } else {
        const hEnv = Math.pow(Math.sin(Math.PI * uc), 0.46);
        const vNorm = (v - TEAR_V) / (0.895 - TEAR_V);
        const vEnv = Math.pow(Math.sin(Math.PI * vNorm), 0.36);
        halfZ = 0.016 + 0.24 * hEnv * vEnv;
        if (tp > 0.02 && uc < tp) {
          const mouthSpan = Math.sin((Math.PI * uc) / tp);
          const nearTop = Math.exp(-(v - TEAR_V) * 12.0);
          halfZ += (sign > 0 ? 0.16 : 0.11) * mouthSpan * nearTop;
        }
      }
      return [x, y, sign * halfZ, uc, v];
    };

  const lowerFront = buildSubdividedSheet(40, 28, evalLower(1), false);
  const lowerBack = buildSubdividedSheet(40, 28, evalLower(-1), true);
  drawMesh(handles, lowerFront, handles.packTex, 0, bodyAlpha, mvp, normMat, glowRgb, tSec);
  drawMesh(handles, lowerBack, handles.packTex, 0, bodyAlpha, mvp, normMat, glowRgb, tSec);

  if (capAlpha > 0.01) {
    const capMat = s.detached
      ? buildMatrices(aspect, s.rotX - 0.25, s.rotY + 0.35, bodyTy, 1.02)
      : { mvp, normMat };

    const evalCap = (uc: number, vr: number): [number, number, number, number, number] => {
      const v = vr * TEAR_V;
      let x = (uc - 0.5) * 2.02;
      const seamY = (0.5 - TEAR_V) * 2.86;
      const localUp = (TEAR_V - v) * 2.86;
      let y = seamY + localUp;
      let z = 0.022 + 0.014 * Math.sin(uc * 175.0);

      if (vr === 0) {
        const tooth = 1 - Math.abs(((uc * 22) % 1) * 2 - 1);
        y += tooth * 0.044;
      }

      if (uc < tp) {
        const d = tp - uc;
        const peelAngle = Math.min(d * 2.75, 2.38);
        const liftY = 0.64 * Math.pow(d, 0.86);
        const curlForwardZ = 0.62 * Math.sin(Math.min(d * 2.35, 1.95));
        const pullRightX = 0.28 * Math.pow(d, 1.32);

        x += pullRightX;
        y = seamY + liftY + localUp * Math.cos(peelAngle * 0.78) + 0.11 * Math.sin(peelAngle);
        z = 0.026 + curlForwardZ + localUp * Math.sin(peelAngle * 0.82);

        if (vr === 1) y += Math.sin(uc * 125.0) * 0.014;
      }

      return [x + capExtraX, y + capExtraY, z + capExtraZ, uc, v];
    };

    const capMesh = buildSubdividedSheet(42, 7, evalCap, false);
    drawMesh(handles, capMesh, handles.packTex, 0, capAlpha, capMat.mvp, capMat.normMat, glowRgb, tSec);
  }

  if (tp > 0.04 && bodyAlpha > 0.05) {
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    const beamHeight = 0.25 + tp * 0.72;
    const seamY = (0.5 - TEAR_V) * 2.86;
    const beamMesh = buildSubdividedSheet(
      16,
      4,
      (uc, vr) => {
        const uSpan = 0.03 + uc * Math.max(0.02, tp - 0.05);
        const x = (uSpan - 0.5) * 2.02;
        const y = seamY - 0.04 + vr * beamHeight;
        const z = 0.02 + vr * 0.16;
        return [x, y, z, uc, vr];
      },
      false,
    );
    drawMesh(
      handles,
      beamMesh,
      handles.packTex,
      2,
      Math.min(0.85, tp * 0.95) * bodyAlpha,
      mvp,
      normMat,
      glowRgb,
      tSec,
    );
    gl.depthMask(true);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
}
