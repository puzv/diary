"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

import type { CatCraft } from "@/lib/nook-catalog";
import { playFoilTearSnap, playFoilTearTick, unlockGachaAudio } from "./gacha-sound";
import styles from "./gacha-stage.module.css";

const TEAR_V = 0.146;

const CRAFT_RGB: Record<CatCraft, [number, number, number]> = {
  linen: [0.93, 0.89, 0.8],
  paper: [1.0, 0.94, 0.78],
  silver: [0.84, 0.94, 1.0],
  holo: [0.82, 0.68, 1.0],
  gold: [1.0, 0.82, 0.24],
};

type SubdividedMesh = {
  pos: Float32Array;
  norm: Float32Array;
  uv: Float32Array;
  idx: Uint16Array;
};

type GlHandles = {
  gl: WebGLRenderingContext;
  prog: WebGLProgram;
  vsh: WebGLShader;
  fsh: WebGLShader;
  aPos: number;
  aNorm: number;
  aUv: number;
  uMvp: WebGLUniformLocation | null;
  uNormMat: WebGLUniformLocation | null;
  uMode: WebGLUniformLocation | null;
  uGlowColor: WebGLUniformLocation | null;
  uAlpha: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  packTex: WebGLTexture;
  cardTex: WebGLTexture;
  posBuf: WebGLBuffer;
  normBuf: WebGLBuffer;
  uvBuf: WebGLBuffer;
  idxBuf: WebGLBuffer;
};

function drawRoundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad);
  g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad);
  g.arcTo(x, y, x + w, y, rad);
  g.closePath();
}

function createPackPrintTextureCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 720;
  const g = c.getContext("2d");
  if (!g) return c;

  const baseGrad = g.createLinearGradient(0, 0, 512, 720);
  baseGrad.addColorStop(0, "#ede2cd");
  baseGrad.addColorStop(0.32, "#d8c29f");
  baseGrad.addColorStop(0.55, "#f2e7d2");
  baseGrad.addColorStop(0.8, "#c7ac82");
  baseGrad.addColorStop(1, "#e6d8be");
  g.fillStyle = baseGrad;
  g.fillRect(0, 0, 512, 720);

  const drawCrimp = (y0: number, h: number) => {
    for (let x = 0; x < 512; x += 10) {
      g.fillStyle = "rgba(255,255,255,0.28)";
      g.fillRect(x, y0, 4, h);
      g.fillStyle = "rgba(92,68,42,0.18)";
      g.fillRect(x + 4, y0, 5, h);
    }
  };
  drawCrimp(0, 102);
  drawCrimp(640, 80);

  g.fillStyle = "#5c452d";
  g.font = "700 18px system-ui, sans-serif";
  g.fillText("OPEN  ▶▶▶", 34, 72);

  g.fillStyle = "#c84b38";
  drawRoundRect(g, 342, 48, 136, 36, 18);
  g.fill();
  g.fillStyle = "#fffaf2";
  g.font = "700 18px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  g.textAlign = "center";
  g.fillText("向右撕封", 410, 72);

  g.strokeStyle = "#c84b38";
  g.lineWidth = 5;
  g.setLineDash([14, 10]);
  g.beginPath();
  g.moveTo(0, 105);
  g.lineTo(512, 105);
  g.stroke();
  g.setLineDash([]);

  g.fillStyle = "rgba(252, 248, 239, 0.93)";
  g.strokeStyle = "rgba(124, 94, 58, 0.45)";
  g.lineWidth = 3;
  drawRoundRect(g, 44, 134, 424, 482, 26);
  g.fill();
  g.stroke();

  g.strokeStyle = "rgba(180, 146, 98, 0.35)";
  g.lineWidth = 1.5;
  drawRoundRect(g, 56, 146, 400, 458, 20);
  g.stroke();

  g.fillStyle = "#8a6d4b";
  g.font = "700 18px system-ui, sans-serif";
  g.textAlign = "center";
  g.fillText("HACHIMI  ·  VOL. 01", 256, 192);

  g.fillStyle = "#f2e5cb";
  g.beginPath();
  g.arc(256, 312, 86, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#b89668";
  g.lineWidth = 2.5;
  g.stroke();

  g.strokeStyle = "#46392e";
  g.lineWidth = 4;
  g.fillStyle = "#b68158";
  g.beginPath();
  g.moveTo(212, 294);
  g.lineTo(198, 250);
  g.lineTo(238, 272);
  g.closePath();
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(300, 294);
  g.lineTo(314, 250);
  g.lineTo(274, 272);
  g.closePath();
  g.fill();
  g.stroke();

  g.fillStyle = "#fffaf0";
  g.beginPath();
  g.ellipse(256, 314, 56, 46, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();

  g.fillStyle = "#46392e";
  g.beginPath();
  g.arc(236, 310, 6.5, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(276, 310, 6.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#eab5a8";
  g.beginPath();
  g.ellipse(221, 323, 8, 4.5, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(291, 323, 8, 4.5, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(250, 322);
  g.lineTo(256, 327);
  g.lineTo(262, 322);
  g.stroke();

  g.fillStyle = "#261f18";
  g.font = "700 44px 'Songti SC', Georgia, serif";
  g.fillText("今日哈基米", 256, 462);

  g.fillStyle = "#6c5944";
  g.font = "500 20px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  g.fillText("书房伴读猫卡 · 1 枚入", 256, 502);

  g.fillStyle = "#c84b38";
  drawRoundRect(g, 82, 536, 348, 42, 21);
  g.fill();
  g.fillStyle = "#fffaf2";
  g.font = "700 17px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  g.fillText("素笺 · 压纹 · 烫银 · 全息 · 鎏金", 256, 563);

  return c;
}

function createCardBackTextureCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 360;
  const g = c.getContext("2d");
  if (!g) return c;

  const grad = g.createLinearGradient(0, 0, 256, 360);
  grad.addColorStop(0, "#2b2119");
  grad.addColorStop(0.5, "#17120e");
  grad.addColorStop(1, "#271e16");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 360);

  g.strokeStyle = "#eab308";
  g.lineWidth = 5;
  g.strokeRect(10, 10, 236, 340);
  g.strokeStyle = "rgba(254, 240, 138, 0.5)";
  g.lineWidth = 2;
  g.strokeRect(20, 20, 216, 320);

  g.fillStyle = "#fde047";
  g.font = "700 24px Georgia, serif";
  g.textAlign = "center";
  g.fillText("今日哈基米", 128, 224);
  return c;
}

const VS_SOURCE = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  attribute vec2 aUv;
  uniform mat4 uMvp;
  uniform mat3 uNormMat;
  varying vec3 vNorm;
  varying vec2 vUv;
  void main() {
    gl_Position = uMvp * vec4(aPos, 1.0);
    vNorm = normalize(uNormMat * aNorm);
    vUv = aUv;
  }
`;

const FS_SOURCE = `
  precision mediump float;
  uniform sampler2D uTex;
  uniform int uMode;
  uniform vec3 uGlowColor;
  uniform float uAlpha;
  uniform float uTime;
  varying vec3 vNorm;
  varying vec2 vUv;

  void main() {
    if (uMode == 2) {
      float fadeY = smoothstep(1.0, 0.0, vUv.y);
      float edgeX = sin(vUv.x * 3.14159);
      float pulse = 0.85 + 0.15 * sin(uTime * 5.0 + vUv.x * 8.0);
      vec3 col = uGlowColor;
      if (uGlowColor.b > 0.9 && uGlowColor.r > 0.7) {
        col = 0.62 + 0.38 * cos(6.2831 * (vUv.x * 0.9 + uTime * 0.3 + vec3(0.0, 0.33, 0.67)));
      }
      gl_FragColor = vec4(col * 1.35, fadeY * edgeX * uAlpha * pulse);
      return;
    }

    vec3 N = normalize(gl_FrontFacing ? vNorm : -vNorm);
    if (uMode == 0) {
      float w1 = sin(vUv.x * 46.0 + vUv.y * 22.0) * 0.045;
      float w2 = cos(vUv.x * 29.0 - vUv.y * 54.0) * 0.035;
      N = normalize(N + vec3(w1, w2, 0.0));
    }

    vec3 L1 = normalize(vec3(-0.55, 0.72, 1.05));
    vec3 L2 = normalize(vec3(0.78, -0.25, 0.72));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);

    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);
    float spec1 = pow(max(dot(N, H1), 0.0), 46.0);
    float spec2 = pow(max(dot(N, H2), 0.0), 22.0);
    float broad = pow(max(dot(N, H1), 0.0), 7.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);

    vec4 texel = texture2D(uTex, vUv);

    if (uMode == 0 && !gl_FrontFacing) {
      vec3 silver = vec3(0.76, 0.79, 0.83) * (0.48 + 0.52 * diff1 + 0.28 * diff2);
      silver += vec3(1.0, 0.99, 0.96) * (spec1 * 1.35 + spec2 * 0.55 + broad * 0.25);
      gl_FragColor = vec4(silver, uAlpha);
      return;
    }

    vec3 baseCol = texel.rgb * (0.46 + 0.56 * diff1 + 0.26 * diff2);
    if (uMode == 0) {
      float isLabel = step(0.11, vUv.x) * step(vUv.x, 0.89) * step(0.20, vUv.y) * step(vUv.y, 0.84);
      float metalBoost = mix(1.18, 0.36, isLabel);
      baseCol += vec3(1.0, 0.97, 0.88) * (spec1 * 0.82 * metalBoost + broad * 0.18 * metalBoost);
      baseCol += vec3(0.84, 0.92, 1.0) * (spec2 * 0.32 + fresnel * 0.24);
    } else {
      baseCol += vec3(1.0, 0.92, 0.65) * (spec1 * 0.45);
    }

    gl_FragColor = vec4(baseCol, uAlpha);
  }
`;

function initGlHandles(canvas: HTMLCanvasElement): GlHandles | null {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
  });
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vsh = compile(gl.VERTEX_SHADER, VS_SOURCE);
  const fsh = compile(gl.FRAGMENT_SHADER, FS_SOURCE);
  if (!vsh || !fsh) return null;

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vsh);
  gl.attachShader(prog, fsh);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    gl.deleteShader(vsh);
    gl.deleteShader(fsh);
    return null;
  }
  gl.useProgram(prog);

  const makeTex = (srcCanvas: HTMLCanvasElement) => {
    const tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
    return tex;
  };

  const packTex = makeTex(createPackPrintTextureCanvas());
  const cardTex = makeTex(createCardBackTextureCanvas());
  const posBuf = gl.createBuffer();
  const normBuf = gl.createBuffer();
  const uvBuf = gl.createBuffer();
  const idxBuf = gl.createBuffer();
  if (!packTex || !cardTex || !posBuf || !normBuf || !uvBuf || !idxBuf) {
    return null;
  }

  const aPos = gl.getAttribLocation(prog, "aPos");
  const aNorm = gl.getAttribLocation(prog, "aNorm");
  const aUv = gl.getAttribLocation(prog, "aUv");
  gl.enableVertexAttribArray(aPos);
  gl.enableVertexAttribArray(aNorm);
  gl.enableVertexAttribArray(aUv);

  return {
    gl,
    prog,
    vsh,
    fsh,
    aPos,
    aNorm,
    aUv,
    uMvp: gl.getUniformLocation(prog, "uMvp"),
    uNormMat: gl.getUniformLocation(prog, "uNormMat"),
    uMode: gl.getUniformLocation(prog, "uMode"),
    uGlowColor: gl.getUniformLocation(prog, "uGlowColor"),
    uAlpha: gl.getUniformLocation(prog, "uAlpha"),
    uTime: gl.getUniformLocation(prog, "uTime"),
    packTex,
    cardTex,
    posBuf,
    normBuf,
    uvBuf,
    idxBuf,
  };
}

function buildMatrices(aspect: number, rx: number, ry: number, ty: number, scale: number) {
  const fov = (34 * Math.PI) / 180;
  const f = 1 / Math.tan(fov / 2);
  const near = 0.5;
  const far = 20.0;
  const nf = 1 / (near - far);

  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);

  const r00 = cy;
  const r01 = 0;
  const r02 = -sy;
  const r10 = sx * sy;
  const r11 = cx;
  const r12 = sx * cy;
  const r20 = cx * sy;
  const r21 = -sx;
  const r22 = cx * cy;

  const tz = -6.28;
  const mv = [
    r00 * scale,
    r10 * scale,
    r20 * scale,
    0,
    r01 * scale,
    r11 * scale,
    r21 * scale,
    0,
    r02 * scale,
    r12 * scale,
    r22 * scale,
    0,
    0,
    ty,
    tz,
    1,
  ];

  const p00 = f / aspect;
  const p11 = f;
  const p22 = (far + near) * nf;
  const p32 = 2 * far * near * nf;

  const mvp = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    const x = mv[col * 4 + 0];
    const y = mv[col * 4 + 1];
    const z = mv[col * 4 + 2];
    const w = mv[col * 4 + 3];
    mvp[col * 4 + 0] = p00 * x;
    mvp[col * 4 + 1] = p11 * y;
    mvp[col * 4 + 2] = p22 * z + p32 * w;
    mvp[col * 4 + 3] = -z;
  }

  const normMat = new Float32Array([r00, r10, r20, r01, r11, r21, r02, r12, r22]);
  return { mvp, normMat };
}

function buildSubdividedSheet(
  cols: number,
  rows: number,
  evalPoint: (uc: number, vr: number) => [number, number, number, number, number],
  flipWinding: boolean,
): SubdividedMesh {
  const vCount = (cols + 1) * (rows + 1);
  const pos = new Float32Array(vCount * 3);
  const norm = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);

  for (let r = 0; r <= rows; r++) {
    const vr = r / rows;
    for (let c = 0; c <= cols; c++) {
      const uc = c / cols;
      const idx = r * (cols + 1) + c;
      const p = evalPoint(uc, vr);
      pos[idx * 3] = p[0];
      pos[idx * 3 + 1] = p[1];
      pos[idx * 3 + 2] = p[2];
      uv[idx * 2] = p[3];
      uv[idx * 2 + 1] = p[4];
    }
  }

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const iL = r * (cols + 1) + Math.max(0, c - 1);
      const iR = r * (cols + 1) + Math.min(cols, c + 1);
      const iU = Math.max(0, r - 1) * (cols + 1) + c;
      const iD = Math.min(rows, r + 1) * (cols + 1) + c;

      const dux = pos[iR * 3] - pos[iL * 3];
      const duy = pos[iR * 3 + 1] - pos[iL * 3 + 1];
      const duz = pos[iR * 3 + 2] - pos[iL * 3 + 2];

      const dvx = pos[iD * 3] - pos[iU * 3];
      const dvy = pos[iD * 3 + 1] - pos[iU * 3 + 1];
      const dvz = pos[iD * 3 + 2] - pos[iU * 3 + 2];

      let nx = duy * -dvz - duz * -dvy;
      let ny = duz * -dvx - dux * -dvz;
      let nz = dux * -dvy - duy * -dvx;
      if (flipWinding) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = r * (cols + 1) + c;
      norm[idx * 3] = nx / len;
      norm[idx * 3 + 1] = ny / len;
      norm[idx * 3 + 2] = nz / len;
    }
  }

  const idxArr = new Uint16Array(cols * rows * 6);
  let k = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + (cols + 1);
      const e = d + 1;
      if (!flipWinding) {
        idxArr[k++] = a;
        idxArr[k++] = d;
        idxArr[k++] = b;
        idxArr[k++] = b;
        idxArr[k++] = d;
        idxArr[k++] = e;
      } else {
        idxArr[k++] = a;
        idxArr[k++] = b;
        idxArr[k++] = d;
        idxArr[k++] = b;
        idxArr[k++] = e;
        idxArr[k++] = d;
      }
    }
  }

  return { pos, norm, uv, idx: idxArr };
}

function drawMesh(
  h: GlHandles,
  mesh: SubdividedMesh,
  tex: WebGLTexture,
  mode: number,
  alpha: number,
  mvp: Float32Array,
  normMat: Float32Array,
  glowColor: [number, number, number],
  tSec: number,
) {
  const { gl } = h;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniformMatrix4fv(h.uMvp, false, mvp);
  gl.uniformMatrix3fv(h.uNormMat, false, normMat);
  gl.uniform1i(h.uMode, mode);
  gl.uniform1f(h.uAlpha, alpha);
  gl.uniform3fv(h.uGlowColor, glowColor);
  gl.uniform1f(h.uTime, tSec);

  gl.bindBuffer(gl.ARRAY_BUFFER, h.posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.pos, gl.DYNAMIC_DRAW);
  gl.vertexAttribPointer(h.aPos, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, h.normBuf);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.norm, gl.DYNAMIC_DRAW);
  gl.vertexAttribPointer(h.aNorm, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, h.uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.uv, gl.DYNAMIC_DRAW);
  gl.vertexAttribPointer(h.aUv, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, h.idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.DYNAMIC_DRAW);
  gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_SHORT, 0);
}

type PackTearCanvasProps = {
  craft: CatCraft;
  muted: boolean;
  onDetachStart?: () => void;
  onTearComplete: () => void;
};

export function PackTearCanvas({
  craft,
  muted,
  onDetachStart,
  onTearComplete,
}: PackTearCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const pctRef = useRef<HTMLSpanElement | null>(null);

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [fallbackPct, setFallbackPct] = useState(0);

  const mutedRef = useRef(muted);
  const craftRef = useRef(craft);
  const onDetachRef = useRef(onDetachStart);
  const onCompleteRef = useRef(onTearComplete);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    craftRef.current = craft;
  }, [craft]);
  useEffect(() => {
    onDetachRef.current = onDetachStart;
  }, [onDetachStart]);
  useEffect(() => {
    onCompleteRef.current = onTearComplete;
  }, [onTearComplete]);

  const simRef = useRef({
    rotX: 0.08,
    rotY: -0.22,
    targetRotX: 0.08,
    targetRotY: -0.22,
    tearP: 0,
    targetTearP: 0,
    lastTickP: 0,
    detached: false,
    detachTime: 0,
    dragMode: null as "tear" | "rotate" | null,
    dragStartX: 0,
    dragStartY: 0,
    baseRotX: 0.08,
    baseRotY: -0.22,
  });

  const timersRef = useRef<number[]>([]);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const finishTear = useCallback(() => {
    const s = simRef.current;
    if (s.detached) return;
    s.detached = true;
    s.dragMode = null;
    s.targetTearP = 1.0;
    s.detachTime = performance.now();
    playFoilTearSnap(mutedRef.current);
    onDetachRef.current?.();
    scheduleTimer(() => {
      onCompleteRef.current();
    }, 640);
  }, [scheduleTimer]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const handles = initGlHandles(canvas);
    if (!handles) {
      const rafId = window.requestAnimationFrame(() => setWebglUnavailable(true));
      return () => window.cancelAnimationFrame(rafId);
    }

    let rafId = 0;
    let alive = true;

    const renderFrame = (nowMs: number) => {
      if (!alive) return;
      const s = simRef.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = wrap.clientWidth || 390;
      const ch = wrap.clientHeight || 455;
      const targetW = Math.max(1, Math.round(cw * dpr));
      const targetH = Math.max(1, Math.round(ch * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const tSec = nowMs * 0.001;
      s.rotX += (s.targetRotX - s.rotX) * 0.14;
      s.rotY += (s.targetRotY - s.rotY) * 0.14;
      s.tearP += (s.targetTearP - s.tearP) * 0.24;

      const idleY = s.dragMode ? 0 : Math.sin(tSec * 2.1) * 0.035;
      const idleRY = s.dragMode ? 0 : Math.sin(tSec * 1.15) * 0.06;

      let bodyTy = idleY - 0.12;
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
      const glowRgb = CRAFT_RGB[craftRef.current] ?? CRAFT_RGB.gold;
      const tp = s.tearP;

      // 1. Inner 3D Card Back peeking inside the pouch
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

      // 2. Lower Volumetric Pillowed Pouch (Front & Back Sheets)
      const evalLower = (sign: number) => (uc: number, vr: number): [number, number, number, number, number] => {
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

      // 3. Top Curling Foil Tear Strip (left of tearP curls forward/upward; right stays sealed)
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

      // 4. Additive Volumetric Rarity Light Beam rising from torn left mouth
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

      if (handleRef.current) {
        if (!s.detached) {
          const handlePctX = 16 + tp * 68;
          handleRef.current.style.left = `${handlePctX.toFixed(1)}%`;
          handleRef.current.style.top = "21.5%";
          handleRef.current.style.opacity = tp > 0.8 ? "0" : "1";
          handleRef.current.textContent =
            tp > 0.05 ? `↔ 继续向右 (${Math.round(tp * 100)}%)` : "↔ 按住向右撕";
        } else {
          handleRef.current.style.opacity = "0";
        }
      }
      if (fillRef.current) {
        fillRef.current.style.width = `${Math.round(tp * 100)}%`;
      }
      if (pctRef.current) {
        pctRef.current.textContent = `${Math.round(tp * 100)}%`;
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    const onPointerMove = (e: PointerEvent) => {
      const s = simRef.current;
      if (s.detached || !s.dragMode) return;
      if (s.dragMode === "tear") {
        const rect = wrap.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
        const uPos = Math.max(0, Math.min(1, (relX - 0.14) / 0.72));
        if (uPos > s.targetTearP) {
          s.targetTearP = uPos;
          if (s.targetTearP - s.lastTickP >= 0.028) {
            s.lastTickP = s.targetTearP;
            playFoilTearTick(s.targetTearP, mutedRef.current);
          }
        }
        s.targetRotY = -0.12 + s.targetTearP * 0.22;
        if (s.targetTearP >= 0.84) {
          finishTear();
        }
      } else if (s.dragMode === "rotate") {
        const dx = e.clientX - s.dragStartX;
        const dy = e.clientY - s.dragStartY;
        s.targetRotY = Math.max(-0.98, Math.min(0.98, s.baseRotY + dx * 0.009));
        s.targetRotX = Math.max(-0.46, Math.min(0.46, s.baseRotX + dy * 0.007));
      }
    };

    const onPointerUp = () => {
      simRef.current.dragMode = null;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    const activeTimers = timersRef.current;
    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      for (const tid of activeTimers) window.clearTimeout(tid);
      activeTimers.length = 0;

      const { gl } = handles;
      gl.deleteBuffer(handles.posBuf);
      gl.deleteBuffer(handles.normBuf);
      gl.deleteBuffer(handles.uvBuf);
      gl.deleteBuffer(handles.idxBuf);
      gl.deleteTexture(handles.packTex);
      gl.deleteTexture(handles.cardTex);
      gl.deleteProgram(handles.prog);
      gl.deleteShader(handles.vsh);
      gl.deleteShader(handles.fsh);
    };
  }, [finishTear]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const s = simRef.current;
    if (s.detached || !wrapRef.current) return;
    unlockGachaAudio(mutedRef.current);

    const rect = wrapRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const relY = (e.clientY - rect.top) / Math.max(1, rect.height);

    s.dragStartX = e.clientX;
    s.dragStartY = e.clientY;
    s.baseRotX = s.targetRotX;
    s.baseRotY = s.targetRotY;

    if (relY <= 0.34) {
      s.dragMode = "tear";
      s.targetRotX = 0.14;
      s.targetRotY = -0.1;
      const uTarget = (relX - 0.14) / 0.72;
      if (uTarget > s.targetTearP) {
        s.targetTearP = Math.max(s.targetTearP, Math.min(1, uTarget));
      }
    } else {
      s.dragMode = "rotate";
    }
    try {
      wrapRef.current.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture optional on synthetic events.
    }
  }

  function handleQuickTear() {
    unlockGachaAudio(mutedRef.current);
    if (webglUnavailable) {
      setFallbackPct(100);
      finishTear();
      return;
    }
    const stepSweep = () => {
      const s = simRef.current;
      if (s.detached) return;
      s.targetTearP = Math.min(1, s.targetTearP + 0.08);
      playFoilTearTick(s.targetTearP, mutedRef.current);
      if (s.targetTearP >= 0.86) {
        finishTear();
      } else {
        scheduleTimer(stepSweep, 36);
      }
    };
    stepSweep();
  }

  if (webglUnavailable) {
    return (
      <div className={styles.packStage}>
        <div className={styles.fallbackPackBox}>
          <strong>今日哈基米 · 伴读猫包</strong>
          <input
            type="range"
            min={0}
            max={100}
            value={fallbackPct}
            className={styles.fallbackRange}
            aria-label="向右滑动撕开猫包"
            onChange={(e) => {
              const next = Math.max(fallbackPct, Number(e.target.value));
              setFallbackPct(next);
              playFoilTearTick(next / 100, mutedRef.current);
              if (next >= 84) finishTear();
            }}
          />
          <button type="button" className={styles.overlayChip} onClick={handleQuickTear}>
            直接拆开 ✨
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.packStage}>
      <div ref={wrapRef} className={styles.packCanvasWrap} onPointerDown={handlePointerDown}>
        <canvas ref={canvasRef} className={styles.packCanvas} aria-label="哈基米伴读猫包，沿顶部虚线向右划开" />
        <div ref={handleRef} className={styles.tearHandle}>
          ↔ 按住向右撕
        </div>
      </div>

      <div className={styles.tearProgressBar}>
        <div className={styles.tearMetaRow}>
          <span>封口撕开进度</span>
          <span ref={pctRef}>0%</span>
        </div>
        <div className={styles.tearTrack}>
          <div ref={fillRef} className={styles.tearFill} />
        </div>
        <div className={styles.tearControlsRow}>
          <button type="button" className={styles.overlayChip} onClick={handleQuickTear}>
            直接拆开 ✨
          </button>
        </div>
      </div>
    </div>
  );
}
