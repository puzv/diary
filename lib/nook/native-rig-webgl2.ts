import type { NativeRigCore } from "./native-rig-core.ts";
import type { LoadedNativeRigBundle, NativeRigBundleData } from "./native-rig-types.ts";
import type { RigRenderStyle } from "./rive-manifest.ts";

const rigDataPromiseCache = new Map<string, Promise<NativeRigBundleData>>();
const rigDataResolvedCache = new Map<string, NativeRigBundleData>();
const atlasImagePromiseCache = new Map<string, Promise<HTMLImageElement>>();
const atlasImageResolvedCache = new Map<string, HTMLImageElement>();

export function getCachedNativeRigBundle(src: string, atlasUrlOverride?: string): LoadedNativeRigBundle | null {
  const data = rigDataResolvedCache.get(src);
  if (!data) return null;
  const atlasUrl = atlasUrlOverride || data.atlas.url;
  const image = atlasImageResolvedCache.get(atlasUrl);
  if (!image) return null;
  return { src, atlasUrl, data, image };
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  const existing = atlasImagePromiseCache.get(url);
  if (existing) return existing;
  const task = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      atlasImageResolvedCache.set(url, img);
      resolve(img);
    };
    img.onerror = () => {
      atlasImagePromiseCache.delete(url);
      reject(new Error(`Failed to load rig atlas image: ${url}`));
    };
    img.src = url;
  });
  atlasImagePromiseCache.set(url, task);
  return task;
}

function loadRigData(src: string): Promise<NativeRigBundleData> {
  const existing = rigDataPromiseCache.get(src);
  if (existing) return existing;
  const task = (async () => {
    const res = await fetch(src, { cache: "default" });
    if (!res.ok) {
      throw new Error(`Failed to fetch rig bundle (${res.status}): ${src}`);
    }
    const data = (await res.json()) as NativeRigBundleData;
    rigDataResolvedCache.set(src, data);
    return data;
  })().catch((err) => {
    rigDataPromiseCache.delete(src);
    throw err;
  });
  rigDataPromiseCache.set(src, task);
  return task;
}

export async function loadNativeRigBundle(
  src: string,
  atlasUrlOverride?: string,
): Promise<LoadedNativeRigBundle> {
  if (atlasUrlOverride) {
    // Fetch shared rig JSON and per-cat atlas image in parallel for minimum startup latency!
    const [data, image] = await Promise.all([loadRigData(src), loadImageElement(atlasUrlOverride)]);
    return { src, atlasUrl: atlasUrlOverride, data, image };
  }
  const data = await loadRigData(src);
  const atlasUrl = data.atlas.url;
  const image = await loadImageElement(atlasUrl);
  return { src, atlasUrl, data, image };
}

const VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
layout(location = 1) in vec2 a_uv;
layout(location = 2) in float a_opacity;
out vec2 v_uv;
out float v_opacity;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
  v_uv = a_uv;
  v_opacity = a_opacity;
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;
uniform sampler2D u_atlas;
in vec2 v_uv;
in float v_opacity;
out vec4 outColor;
void main() {
  // Atlas is uploaded with UNPACK_PREMULTIPLY_ALPHA_WEBGL = true,
  // so multiplying all 4 channels by v_opacity preserves exact premultiplied alpha.
  outColor = texture(u_atlas, v_uv) * v_opacity;
}
`;

// Pass-1 fragment shader for crisp retro pixel art: 1-bit hard alpha cutoff, un-premultiplied flat palette RGB
const PIXEL_INTERIOR_FRAG_SRC = `#version 300 es
precision highp float;
uniform sampler2D u_atlas;
in vec2 v_uv;
in float v_opacity;
out vec4 outColor;
void main() {
  vec4 tex = texture(u_atlas, v_uv);
  float a = tex.a * v_opacity;
  if (a < 0.5) discard;
  vec3 flatRgb = tex.a > 0.001 ? clamp(tex.rgb / tex.a, 0.0, 1.0) : vec3(0.0);
  outColor = vec4(flatRgb, 1.0);
}
`;

const POST_VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);
out vec2 v_uv;
void main() {
  vec2 p = POS[gl_VertexID];
  gl_Position = vec4(p, 0.0, 1.0);
  v_uv = p * 0.5 + 0.5;
}
`;

// Pass-2 shader for collage cats: dynamic warm-white die-cut paper sticker border + down-right craft shadow
const COLLAGE_STICKER_FRAG_SRC = `#version 300 es
precision highp float;
uniform sampler2D u_scene;
uniform vec2 u_texelSize;
uniform float u_pxPerCss;
in vec2 v_uv;
out vec4 outColor;

void main() {
  vec4 cat = texture(u_scene, v_uv);
  float borderR = 1.12 * u_pxPerCss;
  float maxA = cat.a;

  // 16-angle x 2-ring circular dilation for delicate thin die-cut paper edge (~1.1 CSS px)
  for (int i = 0; i < 16; i++) {
    float ang = float(i) * 0.3926990817;
    vec2 dir = vec2(cos(ang), sin(ang)) * u_texelSize;
    maxA = max(maxA, texture(u_scene, v_uv + dir * borderR).a);
    maxA = max(maxA, texture(u_scene, v_uv + dir * (borderR * 0.52)).a);
  }
  float borderMask = smoothstep(0.14, 0.56, maxA);

  // Subtle down-right craft paper shadow: look up-left (-X, +V) in FBO UV space
  vec2 shCenter = v_uv + vec2(-0.85 * u_pxPerCss, 1.45 * u_pxPerCss) * u_texelSize;
  float shR = borderR + 0.85 * u_pxPerCss;
  float shAcc = texture(u_scene, shCenter).a;
  for (int i = 0; i < 8; i++) {
    float ang = float(i) * 0.7853981634;
    vec2 dir = vec2(cos(ang), sin(ang)) * u_texelSize;
    shAcc += texture(u_scene, shCenter + dir * shR).a;
    shAcc += texture(u_scene, shCenter + dir * (shR * 0.55)).a;
  }
  float shMask = clamp(shAcc / 11.0, 0.0, 1.0);
  vec4 shadow = vec4(0.16, 0.12, 0.08, 1.0) * (0.26 * shMask);

  // Warm paper-white die-cut backing (#FBF7EF)
  vec4 paper = vec4(0.984, 0.969, 0.937, 1.0) * borderMask;

  // Premultiplied over compositing: cat OVER paper OVER shadow
  vec4 under = paper + shadow * (1.0 - paper.a);
  outColor = cat + under * (1.0 - cat.a);
}
`;

// Pass-2 shader for pixel cats: exact integer 1px outer silhouette outline + crisp 2-row flat pixel shadow bar
const PIXEL_OUTLINE_FRAG_SRC = `#version 300 es
precision highp float;
uniform sampler2D u_scene;
uniform ivec2 u_size;
uniform vec3 u_outlineRgb;
uniform vec4 u_shadowBar; // (centerX, floorRowGl, halfW1, halfW2)
in vec2 v_uv;
out vec4 outColor;

void main() {
  ivec2 p = clamp(ivec2(floor(v_uv * vec2(u_size))), ivec2(0), u_size - ivec2(1));
  vec4 c = texelFetch(u_scene, p, 0);
  if (c.a > 0.5) {
    outColor = vec4(c.rgb, 1.0);
    return;
  }
  float nL = p.x > 0 ? texelFetch(u_scene, p + ivec2(-1, 0), 0).a : 0.0;
  float nR = p.x + 1 < u_size.x ? texelFetch(u_scene, p + ivec2(1, 0), 0).a : 0.0;
  float nD = p.y > 0 ? texelFetch(u_scene, p + ivec2(0, -1), 0).a : 0.0;
  float nU = p.y + 1 < u_size.y ? texelFetch(u_scene, p + ivec2(0, 1), 0).a : 0.0;
  if (max(max(nL, nR), max(nD, nU)) > 0.5) {
    outColor = vec4(u_outlineRgb, 1.0);
    return;
  }
  // Crisp 2-row retro pixel shadow bar directly beneath paws in logical 112x109 grid (upsampled 6x hard-edge!)
  int floorRow = int(round(u_shadowBar.y));
  float dx = abs(float(p.x) + 0.5 - u_shadowBar.x);
  if ((p.y == floorRow && dx <= u_shadowBar.z) || (p.y == floorRow - 1 && dx <= u_shadowBar.w)) {
    outColor = vec4(0.18, 0.14, 0.11, 1.0) * 0.22;
    return;
  }
  outColor = vec4(0.0);
}
`;

export function parseHexRgb01(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex) return fallback;
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function compileProgram(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string): WebGLProgram | null {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  if (!vs || !fs) return null;
  gl.shaderSource(vs, vertSrc);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.shaderSource(fs, fragSrc);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

class SharedRigWebGL2Renderer {
  private readonly offscreen: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly pixelInteriorProgram: WebGLProgram;
  private readonly collagePostProgram: WebGLProgram;
  private readonly pixelPostProgram: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly postVao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  private readonly ebo: WebGLBuffer;
  private readonly fbo: WebGLFramebuffer;
  private readonly fboTex: WebGLTexture;
  private fboW = 0;
  private fboH = 0;
  private fboNearest = false;
  private readonly texByUrl = new Map<string, WebGLTexture>();
  private contextLost = false;

  private readonly uCollageTexelSize: WebGLUniformLocation | null;
  private readonly uCollagePxPerCss: WebGLUniformLocation | null;
  private readonly uPixelSize: WebGLUniformLocation | null;
  private readonly uPixelOutlineRgb: WebGLUniformLocation | null;
  private readonly uPixelShadowBar: WebGLUniformLocation | null;

  private constructor(
    offscreen: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
    pixelInteriorProgram: WebGLProgram,
    collagePostProgram: WebGLProgram,
    pixelPostProgram: WebGLProgram,
    vao: WebGLVertexArrayObject,
    postVao: WebGLVertexArrayObject,
    vbo: WebGLBuffer,
    ebo: WebGLBuffer,
    fbo: WebGLFramebuffer,
    fboTex: WebGLTexture,
  ) {
    this.offscreen = offscreen;
    this.gl = gl;
    this.program = program;
    this.pixelInteriorProgram = pixelInteriorProgram;
    this.collagePostProgram = collagePostProgram;
    this.pixelPostProgram = pixelPostProgram;
    this.vao = vao;
    this.postVao = postVao;
    this.vbo = vbo;
    this.ebo = ebo;
    this.fbo = fbo;
    this.fboTex = fboTex;

    this.uCollageTexelSize = gl.getUniformLocation(collagePostProgram, "u_texelSize");
    this.uCollagePxPerCss = gl.getUniformLocation(collagePostProgram, "u_pxPerCss");
    this.uPixelSize = gl.getUniformLocation(pixelPostProgram, "u_size");
    this.uPixelOutlineRgb = gl.getUniformLocation(pixelPostProgram, "u_outlineRgb");
    this.uPixelShadowBar = gl.getUniformLocation(pixelPostProgram, "u_shadowBar");

    offscreen.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.texByUrl.clear();
    });
  }

  static create(): SharedRigWebGL2Renderer | null {
    if (typeof document === "undefined") return null;
    try {
      const offscreen = document.createElement("canvas");
      offscreen.width = 336;
      offscreen.height = 328;
      const gl = offscreen.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: true,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
      });
      if (!gl) return null;

      const program = compileProgram(gl, VERT_SRC, FRAG_SRC);
      const pixelInteriorProgram = compileProgram(gl, VERT_SRC, PIXEL_INTERIOR_FRAG_SRC);
      const collagePostProgram = compileProgram(gl, POST_VERT_SRC, COLLAGE_STICKER_FRAG_SRC);
      const pixelPostProgram = compileProgram(gl, POST_VERT_SRC, PIXEL_OUTLINE_FRAG_SRC);
      if (!program || !pixelInteriorProgram || !collagePostProgram || !pixelPostProgram) return null;

      const vao = gl.createVertexArray();
      const postVao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      const ebo = gl.createBuffer();
      const fbo = gl.createFramebuffer();
      const fboTex = gl.createTexture();
      if (!vao || !postVao || !vbo || !ebo || !fbo || !fboTex) return null;

      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
      const stride = 5 * 4;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 8);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 16);
      gl.bindVertexArray(null);

      for (const prog of [program, pixelInteriorProgram]) {
        gl.useProgram(prog);
        const uAtlas = gl.getUniformLocation(prog, "u_atlas");
        if (uAtlas) gl.uniform1i(uAtlas, 0);
      }
      for (const prog of [collagePostProgram, pixelPostProgram]) {
        gl.useProgram(prog);
        const uScene = gl.getUniformLocation(prog, "u_scene");
        if (uScene) gl.uniform1i(uScene, 0);
      }

      return new SharedRigWebGL2Renderer(
        offscreen,
        gl,
        program,
        pixelInteriorProgram,
        collagePostProgram,
        pixelPostProgram,
        vao,
        postVao,
        vbo,
        ebo,
        fbo,
        fboTex,
      );
    } catch {
      return null;
    }
  }

  isAvailable(): boolean {
    return !this.contextLost && !this.gl.isContextLost();
  }

  private ensureFbo(w: number, h: number, nearest: boolean): void {
    const gl = this.gl;
    if (this.fboW === w && this.fboH === h && this.fboNearest === nearest) return;
    gl.bindTexture(gl.TEXTURE_2D, this.fboTex);
    const filt = nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fboTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.fboW = w;
    this.fboH = h;
    this.fboNearest = nearest;
  }

  private ensureAtlasTexture(bundle: LoadedNativeRigBundle, pixelated: boolean): WebGLTexture | null {
    const key = `${bundle.atlasUrl}|${pixelated ? "nearest" : "linear"}`;
    const existing = this.texByUrl.get(key);
    if (existing) return existing;

    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) return null;
    const filter = pixelated ? gl.NEAREST : gl.LINEAR;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bundle.image);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.texByUrl.set(key, tex);
    return tex;
  }

  render(
    targetCanvas: HTMLCanvasElement,
    bundle: LoadedNativeRigBundle,
    verts: Float32Array,
    indices: Uint16Array,
    vertexCount: number,
    indexCount: number,
    renderStyle: RigRenderStyle,
    pixelated: boolean,
    outlineRgb: [number, number, number],
    stageTransform: { tx: number; ty: number; scaleX: number; scaleY: number },
  ): boolean {
    if (!this.isAvailable()) return false;
    const targetW = targetCanvas.width;
    const targetH = targetCanvas.height;
    if (targetW <= 0 || targetH <= 0) return true;

    const ctx2d = targetCanvas.getContext("2d");
    if (!ctx2d) return false;

    const gl = this.gl;
    if (this.offscreen.width < targetW || this.offscreen.height < targetH) {
      this.offscreen.width = Math.max(this.offscreen.width, targetW);
      this.offscreen.height = Math.max(this.offscreen.height, targetH);
    }

    const useNearestAtlas = pixelated || renderStyle === "pixel";
    const tex = this.ensureAtlasTexture(bundle, useNearestAtlas);
    if (!tex) return false;

    const vpY = this.offscreen.height - targetH;

    if (renderStyle === "collage" || renderStyle === "pixel") {
      // Pass 1: Render assembled cat into offscreen FBO texture.
      // For `pixel`, lock Pass 1 to the binder-matched 112x109 logical pixel grid (~47px tall cat),
      // then let Pass 2 hard-edge texelFetch-upsample 6x onto the 672x656 HiDPI canvas so
      // Chromium's `.standeeAnchor` GPU layer scaling NEVER blurs pixel edges!
      const fboW = renderStyle === "pixel" ? 112 : targetW;
      const fboH = renderStyle === "pixel" ? 109 : targetH;
      this.ensureFbo(fboW, fboH, renderStyle === "pixel");
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, fboW, fboH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      if (indexCount > 0 && vertexCount > 0) {
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.DEPTH_TEST);
        if (renderStyle === "pixel") {
          gl.disable(gl.BLEND);
          gl.useProgram(this.pixelInteriorProgram);
        } else {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.useProgram(this.program);
        }
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.bindVertexArray(this.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
        gl.bufferData(gl.ARRAY_BUFFER, verts.subarray(0, vertexCount * 5), gl.STREAM_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ebo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices.subarray(0, indexCount), gl.STREAM_DRAW);
        gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
        gl.bindVertexArray(null);
      }

      // Pass 2: Style post-process to default framebuffer top-left region at full HiDPI targetW x targetH
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, vpY, targetW, targetH);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, vpY, targetW, targetH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.BLEND);

      if (renderStyle === "collage") {
        gl.useProgram(this.collagePostProgram);
        if (this.uCollageTexelSize) gl.uniform2f(this.uCollageTexelSize, 1 / targetW, 1 / targetH);
        if (this.uCollagePxPerCss) gl.uniform1f(this.uCollagePxPerCss, targetW / 168);
      } else {
        gl.useProgram(this.pixelPostProgram);
        if (this.uPixelSize) gl.uniform2i(this.uPixelSize, fboW, fboH);
        if (this.uPixelOutlineRgb) gl.uniform3f(this.uPixelOutlineRgb, outlineRgb[0], outlineRgb[1], outlineRgb[2]);
        // Foot anchor in logical FBO coordinates (y=0 at bottom)
        const pxPerCss = fboW / 168;
        const centerX = (84 + stageTransform.tx) * pxPerCss;
        const floorFromTop = (128 + stageTransform.ty) * pxPerCss;
        const floorRowGl = fboH - 1 - floorFromTop - 0.5;
        const absScale = Math.abs(stageTransform.scaleX);
        const halfW1 = 22 * absScale * pxPerCss;
        const halfW2 = 16 * absScale * pxPerCss;
        if (this.uPixelShadowBar) gl.uniform4f(this.uPixelShadowBar, centerX, floorRowGl, halfW1, halfW2);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fboTex);
      gl.bindVertexArray(this.postVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    } else {
      // Single-pass soft watercolor (`journal`)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, vpY, targetW, targetH);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, vpY, targetW, targetH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      if (indexCount > 0 && vertexCount > 0) {
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

        gl.useProgram(this.program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.bindVertexArray(this.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
        gl.bufferData(gl.ARRAY_BUFFER, verts.subarray(0, vertexCount * 5), gl.STREAM_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ebo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices.subarray(0, indexCount), gl.STREAM_DRAW);
        gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
        gl.bindVertexArray(null);
      }
    }

    ctx2d.imageSmoothingEnabled = renderStyle !== "pixel" && !pixelated;
    ctx2d.clearRect(0, 0, targetW, targetH);
    ctx2d.drawImage(this.offscreen, 0, 0, targetW, targetH, 0, 0, targetW, targetH);
    return true;
  }
}

let sharedWebGL2Checked = false;
let sharedWebGL2Renderer: SharedRigWebGL2Renderer | null = null;

export function getSharedWebGL2Renderer(): SharedRigWebGL2Renderer | null {
  if (!sharedWebGL2Checked) {
    sharedWebGL2Checked = true;
    sharedWebGL2Renderer = SharedRigWebGL2Renderer.create();
  }
  if (sharedWebGL2Renderer && !sharedWebGL2Renderer.isAvailable()) {
    sharedWebGL2Renderer = SharedRigWebGL2Renderer.create();
  }
  return sharedWebGL2Renderer;
}

/**
 * Software Canvas2D textured-triangle fallback when WebGL2 is unavailable.
 */
export function renderCanvas2DFallback(
  targetCanvas: HTMLCanvasElement,
  bundle: LoadedNativeRigBundle,
  core: NativeRigCore,
  pixelated: boolean,
  stageTransform: { tx: number; ty: number; scaleX: number; scaleY: number },
): void {
  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return;
  const cw = targetCanvas.width;
  const ch = targetCanvas.height;
  ctx.imageSmoothingEnabled = !pixelated;
  ctx.clearRect(0, 0, cw, ch);

  const abW = bundle.data.artboard.width;
  const abH = bundle.data.artboard.height;
  const fitScale = Math.min(cw / abW, ch / abH);
  const offX = (cw - abW * fitScale) * 0.5;
  const offY = ch - abH * fitScale;
  const aw = bundle.data.atlas.width;
  const ah = bundle.data.atlas.height;
  const pivotX = abW * 0.5;
  const pivotY = 256;
  const stx = stageTransform.tx * 2;
  const sty = stageTransform.ty * 2;
  const ssx = stageTransform.scaleX;
  const ssy = stageTransform.scaleY;

  const drawables = core.evaluateDrawablesArtboard(false);
  for (let di = 0; di < drawables.length; di++) {
    const d = drawables[di];
    ctx.save();
    ctx.globalAlpha = d.opacity;
    const pts = d.points;
    const uvs = d.uvs;
    const inds = d.indices;

    for (let k = 0; k < inds.length; k += 3) {
      const i0 = inds[k] * 2;
      const i1 = inds[k + 1] * 2;
      const i2 = inds[k + 2] * 2;

      const x0 = offX + (pivotX + (pts[i0] - pivotX) * ssx + stx) * fitScale;
      const y0 = offY + (pivotY + (pts[i0 + 1] - pivotY) * ssy + sty) * fitScale;
      const x1 = offX + (pivotX + (pts[i1] - pivotX) * ssx + stx) * fitScale;
      const y1 = offY + (pivotY + (pts[i1 + 1] - pivotY) * ssy + sty) * fitScale;
      const x2 = offX + (pivotX + (pts[i2] - pivotX) * ssx + stx) * fitScale;
      const y2 = offY + (pivotY + (pts[i2 + 1] - pivotY) * ssy + sty) * fitScale;

      const u0 = uvs[i0] * aw;
      const v0 = uvs[i0 + 1] * ah;
      const u1 = uvs[i1] * aw;
      const v1 = uvs[i1 + 1] * ah;
      const u2 = uvs[i2] * aw;
      const v2 = uvs[i2 + 1] * ah;

      const denom = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1);
      if (Math.abs(denom) < 1e-6) continue;

      const a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / denom;
      const b = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / denom;
      const c = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / denom;
      const dd = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / denom;
      const e = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / denom;
      const f = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / denom;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.clip();
      ctx.transform(a, b, c, dd, e, f);
      ctx.drawImage(bundle.image, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
}
