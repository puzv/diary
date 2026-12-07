import type { CatCraft } from "@/lib/nook-catalog";

export const TEAR_V = 0.146;

export const CRAFT_RGB: Record<CatCraft, [number, number, number]> = {
  linen: [0.93, 0.89, 0.8],
  paper: [1.0, 0.94, 0.78],
  silver: [0.84, 0.94, 1.0],
  holo: [0.82, 0.68, 1.0],
  gold: [1.0, 0.82, 0.24],
};

export type SubdividedMesh = {
  pos: Float32Array;
  norm: Float32Array;
  uv: Float32Array;
  idx: Uint16Array;
};

export type GlHandles = {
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

export function initGlHandles(canvas: HTMLCanvasElement): GlHandles | null {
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

export function disposeGlHandles(handles: GlHandles) {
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
}

export function buildMatrices(
  aspect: number,
  rx: number,
  ry: number,
  ty: number,
  scale: number,
) {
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

export function buildSubdividedSheet(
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

export function drawMesh(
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
