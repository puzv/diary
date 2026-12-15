import { NativeRigCore } from "./native-rig-core.ts";
import type { LoadedNativeRigBundle, NativeRigStageTransform } from "./native-rig-types.ts";
import {
  getSharedWebGL2Renderer,
  parseHexRgb01,
  renderCanvas2DFallback,
} from "./native-rig-webgl2.ts";
import type { RigRenderStyle } from "./rive-manifest.ts";
import type { InspectedRiveFile } from "./rive-runtime.ts";

export { NativeRigCore, evalCubicBezierY } from "./native-rig-core.ts";
export type {
  EvaluatedDrawableMesh,
  LoadedNativeRigBundle,
  NativeRigBundleData,
  NativeRigStageTransform,
  RigAnimationDef,
  RigDrawableDef,
  RigGazeBindingDef,
  RigKeyframeTuple,
  RigLayerDef,
  RigMeshDrawableDef,
  RigNodeDef,
  RigQuadDrawableDef,
  RigStateDef,
  RigTrackDef,
  RigTransitionConditionDef,
  RigTransitionDef,
  RigViewModelPropDef,
} from "./native-rig-types.ts";
export { getCachedNativeRigBundle, loadNativeRigBundle } from "./native-rig-webgl2.ts";

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

// =============================================================================
// Shared 60fps/120fps requestAnimationFrame Scheduler + NativeRigPlayer
// =============================================================================

const activePlayers = new Set<NativeRigPlayer>();
let sharedRafId: number | null = null;
let sharedLastTs = 0;

function tickActivePlayers(now: number): void {
  if (activePlayers.size === 0) {
    sharedRafId = null;
    sharedLastTs = 0;
    return;
  }
  const dtSec = sharedLastTs > 0 ? clamp((now - sharedLastTs) / 1000, 0, 0.05) : 1 / 60;
  sharedLastTs = now;
  for (const player of activePlayers) {
    player.tickAndRender(dtSec);
  }
  sharedRafId = window.requestAnimationFrame(tickActivePlayers);
}

function ensureTickerRunning(): void {
  if (sharedRafId === null && activePlayers.size > 0 && typeof window !== "undefined") {
    sharedLastTs = 0;
    sharedRafId = window.requestAnimationFrame(tickActivePlayers);
  }
}

export class NativeRigPlayer {
  bundle: LoadedNativeRigBundle;
  readonly core: NativeRigCore;
  private readonly canvas: HTMLCanvasElement;
  private readonly vertBuf: Float32Array;
  private readonly indexBuf: Uint16Array;
  private renderStyle: RigRenderStyle;
  private pixelated: boolean;
  private outlineRgb: [number, number, number];
  private stageTransform: NativeRigStageTransform = { tx: 0, ty: 0, scaleX: 1, scaleY: 1, hopOffsetPx: 0 };
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    bundle: LoadedNativeRigBundle,
    options?: { renderStyle?: RigRenderStyle; pixelated?: boolean; outlineColor?: string },
  ) {
    this.canvas = canvas;
    this.bundle = bundle;
    this.pixelated = Boolean(options?.pixelated);
    this.renderStyle = options?.renderStyle ?? (this.pixelated ? "pixel" : "journal");
    this.outlineRgb = parseHexRgb01(options?.outlineColor, [43 / 255, 32 / 255, 26 / 255]);
    this.core = new NativeRigCore(bundle.data);
    this.vertBuf = new Float32Array(this.core.maxVertexCount * 5);
    this.indexBuf = new Uint16Array(this.core.maxIndexCount);
  }

  /** Apply scale/flip/offset directly in WebGL2 projection around `(168, 256)` — zero CSS downscale blur! */
  setStageTransform(tx: number, ty: number, scaleX: number, scaleY: number, hopOffsetPx = 0): void {
    this.stageTransform.tx = tx;
    this.stageTransform.ty = ty;
    this.stageTransform.scaleX = scaleX;
    this.stageTransform.scaleY = scaleY;
    this.stageTransform.hopOffsetPx = Math.max(0, hopOffsetPx);
  }

  /** Hot-swap the cat's WebP atlas & style options without resetting state machine progress. */
  setAtlas(
    bundle: LoadedNativeRigBundle,
    options?: { renderStyle?: RigRenderStyle; pixelated?: boolean; outlineColor?: string },
  ): void {
    // Only hot-swap atlases that share the exact same rig topology (cross-rig switches remount NativeRigPlayer).
    if (bundle.data !== this.core.data) return;
    this.bundle = bundle;
    this.pixelated = Boolean(options?.pixelated);
    this.renderStyle = options?.renderStyle ?? (this.pixelated ? "pixel" : "journal");
    this.outlineRgb = parseHexRgb01(options?.outlineColor, [43 / 255, 32 / 255, 26 / 255]);
    this.renderNow();
  }

  inspect(): InspectedRiveFile {
    return this.core.inspect();
  }

  settleInitialPose(shouldFastForward: boolean): void {
    this.core.settleInitialPose(shouldFastForward);
  }

  playLinearAnimation(animName: string | null): void {
    this.core.playLinearAnimation(animName);
    this.renderNow();
  }

  play(): void {
    if (this.disposed) return;
    activePlayers.add(this);
    ensureTickerRunning();
  }

  pause(): void {
    activePlayers.delete(this);
  }

  tickAndRender(dtSec: number): void {
    if (this.disposed) return;
    this.core.advance(dtSec);
    this.renderNow();
  }

  renderNow(): void {
    if (this.disposed) return;
    const renderer = getSharedWebGL2Renderer();
    if (renderer) {
      const isPixelFbo = this.renderStyle === "pixel";
      const skipShadow = isPixelFbo;
      const bufW = isPixelFbo ? 112 : this.canvas.width;
      const bufH = isPixelFbo ? 109 : this.canvas.height;
      const { vertexCount, indexCount } = this.core.buildWebGL2Buffers(
        bufW,
        bufH,
        this.vertBuf,
        this.indexBuf,
        this.stageTransform,
        skipShadow,
        isPixelFbo,
      );
      if (
        renderer.render(
          this.canvas,
          this.bundle,
          this.vertBuf,
          this.indexBuf,
          vertexCount,
          indexCount,
          this.renderStyle,
          this.pixelated,
          this.outlineRgb,
          this.stageTransform,
        )
      ) {
        return;
      }
    }
    renderCanvas2DFallback(
      this.canvas,
      this.bundle,
      this.core,
      this.pixelated || this.renderStyle === "pixel",
      this.stageTransform,
    );
  }

  cleanup(): void {
    this.disposed = true;
    activePlayers.delete(this);
  }
}
