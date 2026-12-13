import type { InspectedRiveFile, UnifiedRiveInputHandle } from "./rive-runtime";
import type { RigRenderStyle, RiveInputKind } from "./rive-manifest";

// =============================================================================
// Compiled Rig Bundle Schema (emitted by `scripts/compile_study_cat_rig.py`)
// =============================================================================

export type RigNodeDef = {
  id: string;
  name: string;
  tag: "Node" | "RootBone" | "Bone" | "Shape";
  parentId: string | null;
  constraintTargetId: string | null;
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  length: number;
};

export type RigMeshDrawableDef = {
  kind: "mesh";
  id: string;
  name: string;
  assetId: string;
  opacityNodeIds: string[];
  tendons: string[];
  /** Stride-12 flattened vertex buffer: `[bx, by, u, v, i0, w0, i1, w1, i2, w2, i3, w3]`. */
  vertices: number[];
  indices: number[];
};

export type RigQuadDrawableDef = {
  kind: "quad";
  id: string;
  name: string;
  assetId: string;
  parentNodeId: string;
  opacityNodeIds: string[];
  localX: number;
  localY: number;
  scaleX: number;
  scaleY: number;
  width: number;
  height: number;
  uvRect: [number, number, number, number];
};

export type RigDrawableDef = RigMeshDrawableDef | RigQuadDrawableDef;

/** `[frame, value, interpCode (0=hold, 1=linear, 2=cubic), x1?, y1?, x2?, y2?]` */
export type RigKeyframeTuple =
  | [number, number, 0 | 1]
  | [number, number, 2, number, number, number, number];

export type RigTrackDef = {
  objectId: string;
  property: string;
  keyframes: RigKeyframeTuple[];
};

export type RigAnimationDef = {
  id: string;
  name: string;
  fps: number;
  durationFrames: number;
  loop: "loop" | "oneShot";
  tracks: RigTrackDef[];
};

export type RigTransitionConditionDef = {
  prop: string;
  kind: RiveInputKind;
  op: "equal" | "notEqual" | "greaterThan";
  value?: boolean | number;
};

export type RigTransitionDef = {
  stateToId: string;
  durationMs: number;
  exitTimeMs: number | null;
  ease: [number, number, number, number] | null;
  conditions: RigTransitionConditionDef[];
};

export type RigStateDef = {
  id: string;
  animationId: string;
  reset: boolean;
  transitions: RigTransitionDef[];
};

export type RigLayerDef = {
  id: string;
  name: string;
  entryStateId: string;
  states: Record<string, RigStateDef>;
};

export type RigViewModelPropDef = {
  id: string;
  name: string;
  kind: RiveInputKind;
  defaultValue: boolean | number | null;
};

export type RigGazeBindingDef = {
  nodeId: string;
  nodeProperty: "x" | "y" | "rotation";
  sourceProp: string;
  minInput: number;
  maxInput: number;
  minOutput: number;
  maxOutput: number;
  durationSec: number;
};

export type NativeRigBundleData = {
  version: 1;
  artboard: {
    name: string;
    width: number;
    height: number;
  };
  atlas: {
    url: string;
    width: number;
    height: number;
    rects: Record<string, [number, number, number, number]>;
  };
  nodes: RigNodeDef[];
  opacityDefaults: Record<string, number>;
  /** `[a, c, tx, b, d, ty]` inverse rest-pose world affine matrix per bone ID. */
  bindWorldInv: Record<string, [number, number, number, number, number, number]>;
  drawables: RigDrawableDef[];
  animations: RigAnimationDef[];
  stateMachine: {
    id: string;
    name: string;
    layers: RigLayerDef[];
  };
  viewModel: {
    name: string;
    properties: RigViewModelPropDef[];
  };
  gaze: {
    bindings: RigGazeBindingDef[];
  };
};

// =============================================================================
// Pure Math Helpers
// =============================================================================

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function evalCubicBezierY(u: number, x1: number, y1: number, x2: number, y2: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 18; i++) {
    const t = 0.5 * (lo + hi);
    const mt = 1 - t;
    const x = 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t;
    if (x < u) {
      lo = t;
    } else {
      hi = t;
    }
  }
  const t = 0.5 * (lo + hi);
  const mt = 1 - t;
  return 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t;
}

function evalTrack(kfs: readonly RigKeyframeTuple[], frame: number): number {
  const n = kfs.length;
  if (n === 0) return 0;
  if (n === 1 || frame <= kfs[0][0]) return kfs[0][1];
  if (frame >= kfs[n - 1][0]) return kfs[n - 1][1];

  // Binary search segment [lo, lo + 1]
  let lo = 0;
  let hi = n - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (kfs[mid][0] <= frame) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  const k0 = kfs[lo];
  const k1 = kfs[lo + 1];
  const f0 = k0[0];
  const v0 = k0[1];
  const it = k0[2];
  const f1 = k1[0];
  const v1 = k1[1];
  if (it === 0 || f1 === f0) return v0;
  let u = (frame - f0) / (f1 - f0);
  if (it === 2) {
    u = evalCubicBezierY(u, k0[3], k0[4], k0[5], k0[6]);
  }
  return v0 + (v1 - v0) * u;
}

// =============================================================================
// Pure Headless Rig Core (State Machine + FK + LBS — Zero DOM Dependency!)
// =============================================================================

type LayerBlendState = {
  from: Map<string, number>;
  elapsedMs: number;
  durationMs: number;
  ease: [number, number, number, number] | null;
};

type LayerRuntime = {
  def: RigLayerDef;
  currentStateId: string;
  stateElapsedMs: number;
  ownedKeys: string[];
  blend: LayerBlendState | null;
};

type CompiledDrawable =
  | {
      kind: "mesh";
      name: string;
      opacityKeys: string[];
      tendonNodeIndices: number[];
      tendonBindInv: Float64Array;
      /** Stride-12 Float64Array copy of vertices. */
      vertices: Float64Array;
      vertCount: number;
      indices: Uint16Array;
    }
  | {
      kind: "quad";
      name: string;
      parentNodeIndex: number;
      opacityKeys: string[];
      localX: number;
      localY: number;
      scaleX: number;
      scaleY: number;
      halfW: number;
      halfH: number;
      u0: number;
      v0: number;
      u1: number;
      v1: number;
    };

export type EvaluatedDrawableMesh = {
  name: string;
  kind: "mesh" | "quad";
  opacity: number;
  /** Interleaved `[x0, y0, x1, y1, ...]` in artboard pixel space. */
  points: Float32Array;
  /** Interleaved `[u0, v0, u1, v1, ...]` in normalized atlas UV space. */
  uvs: Float32Array;
  indices: Uint16Array;
};

export class NativeRigCore {
  readonly data: NativeRigBundleData;

  private readonly nodeIndexById = new Map<string, number>();
  private readonly parentIndexByNode: Int32Array;
  private readonly constraintIndexByNode: Int32Array;
  private readonly animById = new Map<string, RigAnimationDef>();
  private readonly animByName = new Map<string, RigAnimationDef>();
  private readonly restPropDefaults = new Map<string, number>();
  private readonly compiledDrawables: CompiledDrawable[];
  private readonly layers: LayerRuntime[];

  private readonly booleans = new Map<string, boolean>();
  private readonly numbers = new Map<string, number>();
  private readonly pendingTriggers = new Set<string>();
  private readonly gazeCurrent: Float64Array;

  private readonly activeOverrides = new Map<string, number>();
  private readonly worldMats: Float64Array;
  private readonly scratchDeltas = new Float64Array(8 * 6);

  private linearPreviewAnim: RigAnimationDef | null = null;
  private linearPreviewElapsedSec = 0;

  readonly maxVertexCount: number;
  readonly maxIndexCount: number;

  constructor(data: NativeRigBundleData) {
    this.data = data;

    const nodeCount = data.nodes.length;
    this.parentIndexByNode = new Int32Array(nodeCount);
    this.constraintIndexByNode = new Int32Array(nodeCount);
    this.worldMats = new Float64Array(nodeCount * 6);

    for (let i = 0; i < nodeCount; i++) {
      const n = data.nodes[i];
      this.nodeIndexById.set(n.id, i);
      this.restPropDefaults.set(`${n.id}|x`, n.x);
      this.restPropDefaults.set(`${n.id}|y`, n.y);
      this.restPropDefaults.set(`${n.id}|rotation`, n.rotation);
      this.restPropDefaults.set(`${n.id}|scaleX`, n.scaleX);
      this.restPropDefaults.set(`${n.id}|scaleY`, n.scaleY);
      this.restPropDefaults.set(`${n.id}|opacity`, n.opacity);
    }
    for (const [oid, op] of Object.entries(data.opacityDefaults)) {
      this.restPropDefaults.set(`${oid}|opacity`, op);
    }
    for (let i = 0; i < nodeCount; i++) {
      const n = data.nodes[i];
      this.parentIndexByNode[i] = n.parentId !== null ? (this.nodeIndexById.get(n.parentId) ?? -1) : -1;
      this.constraintIndexByNode[i] =
        n.constraintTargetId !== null ? (this.nodeIndexById.get(n.constraintTargetId) ?? -1) : -1;
    }

    for (const anim of data.animations) {
      this.animById.set(anim.id, anim);
      this.animByName.set(anim.name, anim);
    }

    // Initialize ViewModel defaults
    for (const prop of data.viewModel.properties) {
      if (prop.kind === "boolean") {
        this.booleans.set(prop.name, Boolean(prop.defaultValue));
      } else if (prop.kind === "number") {
        this.numbers.set(prop.name, typeof prop.defaultValue === "number" ? prop.defaultValue : 0);
      }
    }

    this.gazeCurrent = new Float64Array(data.gaze.bindings.length);

    // Pre-compile drawables for fast zero-GC per-frame skinning
    let totalVerts = 0;
    let totalIndices = 0;
    this.compiledDrawables = data.drawables.map((d) => {
      const opacityKeys = d.opacityNodeIds.map((oid) => `${oid}|opacity`);
      if (d.kind === "mesh") {
        const vertCount = d.vertices.length / 12;
        totalVerts += vertCount;
        totalIndices += d.indices.length;
        const tendonNodeIndices = d.tendons.map((bid) => this.nodeIndexById.get(bid) ?? 0);
        const tendonBindInv = new Float64Array(d.tendons.length * 6);
        for (let t = 0; t < d.tendons.length; t++) {
          const inv = data.bindWorldInv[d.tendons[t]];
          tendonBindInv.set(inv, t * 6);
        }
        return {
          kind: "mesh",
          name: d.name,
          opacityKeys,
          tendonNodeIndices,
          tendonBindInv,
          vertices: Float64Array.from(d.vertices),
          vertCount,
          indices: Uint16Array.from(d.indices),
        };
      }
      totalVerts += 4;
      totalIndices += 6;
      return {
        kind: "quad",
        name: d.name,
        parentNodeIndex: this.nodeIndexById.get(d.parentNodeId) ?? 0,
        opacityKeys,
        localX: d.localX,
        localY: d.localY,
        scaleX: d.scaleX,
        scaleY: d.scaleY,
        halfW: d.width * 0.5,
        halfH: d.height * 0.5,
        u0: d.uvRect[0],
        v0: d.uvRect[1],
        u1: d.uvRect[2],
        v1: d.uvRect[3],
      };
    });
    this.maxVertexCount = totalVerts;
    this.maxIndexCount = totalIndices;

    // Build 3-layer runtime structures
    this.layers = data.stateMachine.layers.map((layerDef) => {
      const ownedSet = new Set<string>();
      for (const st of Object.values(layerDef.states)) {
        const anim = this.animById.get(st.animationId);
        if (!anim) continue;
        for (const tr of anim.tracks) {
          ownedSet.add(`${tr.objectId}|${tr.property}`);
        }
      }
      return {
        def: layerDef,
        currentStateId: layerDef.entryStateId,
        stateElapsedMs: 0,
        ownedKeys: Array.from(ownedSet),
        blend: null,
      };
    });

    // Populate initial frame 0 pose immediately
    this.evaluateCurrentPose();
  }

  // ---------------------------------------------------------------------------
  // ViewModel Inputs & Mode Switching
  // ---------------------------------------------------------------------------

  setBoolean(name: string, value: boolean): void {
    this.booleans.set(name, value);
  }

  getBoolean(name: string): boolean {
    return this.booleans.get(name) ?? false;
  }

  setNumber(name: string, value: number): void {
    this.numbers.set(name, value);
  }

  getNumber(name: string): number {
    return this.numbers.get(name) ?? 0;
  }

  fireTrigger(name: string): void {
    this.pendingTriggers.add(name);
  }

  playLinearAnimation(animName: string | null): void {
    if (!animName) {
      this.linearPreviewAnim = null;
      this.linearPreviewElapsedSec = 0;
      this.evaluateCurrentPose();
      return;
    }
    const found = this.animByName.get(animName) ?? null;
    this.linearPreviewAnim = found;
    this.linearPreviewElapsedSec = 0;
    this.evaluateCurrentPose();
  }

  getActiveLinearAnimationName(): string | null {
    return this.linearPreviewAnim?.name ?? null;
  }

  getLayerStateIds(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const layer of this.layers) {
      out[layer.def.name] = layer.currentStateId;
    }
    return out;
  }

  /**
   * Build the exact `InspectedRiveFile` descriptor expected by `StudyRiveCat`
   * and `/rig-lab` (`RiveCatWorkbench`).
   */
  inspect(): InspectedRiveFile {
    const handles: UnifiedRiveInputHandle[] = this.data.viewModel.properties.map((p) => {
      if (p.kind === "boolean") {
        return {
          name: p.name,
          kind: "boolean",
          source: "viewModel",
          setBoolean: (val: boolean) => this.setBoolean(p.name, val),
          getValue: () => this.getBoolean(p.name),
        };
      }
      if (p.kind === "number") {
        return {
          name: p.name,
          kind: "number",
          source: "viewModel",
          setNumber: (val: number) => this.setNumber(p.name, val),
          getValue: () => this.getNumber(p.name),
        };
      }
      return {
        name: p.name,
        kind: "trigger",
        source: "viewModel",
        fire: () => this.fireTrigger(p.name),
        getValue: () => null,
      };
    });

    const animNames = this.data.animations.map((a) => a.name);
    const smNames = [this.data.stateMachine.name];

    return {
      activeArtboard: this.data.artboard.name,
      artboards: [
        {
          name: this.data.artboard.name,
          animations: animNames,
          stateMachines: smNames,
        },
      ],
      activeStateMachine: this.data.stateMachine.name,
      animations: animNames,
      stateMachines: smNames,
      handles,
      availableInputs: handles.map((h) => ({ name: h.name, kind: h.kind })),
      viewModelName: this.data.viewModel.name,
      viewModelProperties: this.data.viewModel.properties.map((p) => ({
        name: p.name,
        type: p.kind,
      })),
    };
  }

  /**
   * Fast-forward initial mount state (e.g. when a Study Nook cat is already sleeping
   * on the cushion when `/hachimi` loads) without firing spurious startup transitions.
   */
  settleInitialPose(shouldFastForward: boolean): void {
    this.snapGazeToTarget();
    if (shouldFastForward && !this.linearPreviewAnim) {
      this.pendingTriggers.clear();
      for (let i = 0; i < 12; i++) {
        this.advance(0.1);
      }
    } else {
      this.evaluateCurrentPose();
    }
  }

  // ---------------------------------------------------------------------------
  // State Machine Evaluation & Stepping
  // ---------------------------------------------------------------------------

  private checkConditions(conds: readonly RigTransitionConditionDef[]): boolean {
    for (let i = 0; i < conds.length; i++) {
      const c = conds[i];
      if (c.kind === "trigger") {
        if (!this.pendingTriggers.has(c.prop)) return false;
      } else if (c.kind === "boolean") {
        const cur = this.booleans.get(c.prop) ?? false;
        const target = Boolean(c.value);
        if (c.op === "notEqual") {
          if (cur === target) return false;
        } else if (cur !== target) {
          return false;
        }
      } else {
        const cur = this.numbers.get(c.prop) ?? 0;
        const target = typeof c.value === "number" ? c.value : 0;
        if (c.op === "equal") {
          if (Math.abs(cur - target) >= 1e-4) return false;
        } else if (c.op === "notEqual") {
          if (Math.abs(cur - target) < 1e-4) return false;
        } else if (c.op === "greaterThan") {
          if (!(cur > target)) return false;
        }
      }
    }
    return true;
  }

  private evalAnimFrame(anim: RigAnimationDef, elapsedSec: number): number {
    const rawFrame = elapsedSec * anim.fps;
    if (anim.durationFrames <= 0) return 0;
    if (anim.loop === "oneShot") {
      return rawFrame >= anim.durationFrames ? anim.durationFrames : Math.max(0, rawFrame);
    }
    const mod = rawFrame % anim.durationFrames;
    return mod < 0 ? mod + anim.durationFrames : mod;
  }

  private evalStateValues(stateId: string, elapsedMs: number, ownedKeys: readonly string[], out: Map<string, number>, layersMap: Record<string, RigStateDef>): void {
    for (let i = 0; i < ownedKeys.length; i++) {
      const k = ownedKeys[i];
      out.set(k, this.restPropDefaults.get(k) ?? 0);
    }
    const st = layersMap[stateId];
    if (!st) return;
    const anim = this.animById.get(st.animationId);
    if (!anim) return;
    const frame = this.evalAnimFrame(anim, elapsedMs / 1000);
    for (let i = 0; i < anim.tracks.length; i++) {
      const tr = anim.tracks[i];
      out.set(`${tr.objectId}|${tr.property}`, evalTrack(tr.keyframes, frame));
    }
  }

  private computeLayerBlendedValues(layer: LayerRuntime, out: Map<string, number>): void {
    this.evalStateValues(layer.currentStateId, layer.stateElapsedMs, layer.ownedKeys, out, layer.def.states);
    const blend = layer.blend;
    if (!blend || blend.durationMs <= 0) return;

    const u = clamp(blend.elapsedMs / blend.durationMs, 0, 1);
    const w = blend.ease ? evalCubicBezierY(u, blend.ease[0], blend.ease[1], blend.ease[2], blend.ease[3]) : u;
    for (let i = 0; i < layer.ownedKeys.length; i++) {
      const k = layer.ownedKeys[i];
      const toVal = out.get(k) ?? this.restPropDefaults.get(k) ?? 0;
      const fromVal = blend.from.get(k) ?? toVal;
      out.set(k, fromVal + (toVal - fromVal) * w);
    }
  }

  private tryFireLayerTransition(layer: LayerRuntime): boolean {
    const st = layer.def.states[layer.currentStateId];
    if (!st) return false;
    for (let i = 0; i < st.transitions.length; i++) {
      const tr = st.transitions[i];
      if (tr.exitTimeMs !== null && layer.stateElapsedMs < tr.exitTimeMs) {
        continue;
      }
      if (!this.checkConditions(tr.conditions)) {
        continue;
      }
      // Snapshot current blended values so mid-blend interrupts and self-retriggers are C0-seamless
      const snapshot = new Map<string, number>();
      this.computeLayerBlendedValues(layer, snapshot);

      layer.currentStateId = tr.stateToId;
      layer.stateElapsedMs = 0;
      if (tr.durationMs > 0) {
        layer.blend = {
          from: snapshot,
          elapsedMs: 0,
          durationMs: tr.durationMs,
          ease: tr.ease,
        };
      } else {
        layer.blend = null;
      }
      return true;
    }
    return false;
  }

  private snapGazeToTarget(): void {
    const bindings = this.data.gaze.bindings;
    for (let i = 0; i < bindings.length; i++) {
      const b = bindings[i];
      const raw = clamp(this.numbers.get(b.sourceProp) ?? 0, b.minInput, b.maxInput);
      const t = b.maxInput === b.minInput ? 0.5 : (raw - b.minInput) / (b.maxInput - b.minInput);
      this.gazeCurrent[i] = b.minOutput + (b.maxOutput - b.minOutput) * t;
    }
  }

  private stepGaze(dtSec: number): void {
    const bindings = this.data.gaze.bindings;
    for (let i = 0; i < bindings.length; i++) {
      const b = bindings[i];
      const raw = clamp(this.numbers.get(b.sourceProp) ?? 0, b.minInput, b.maxInput);
      const t = b.maxInput === b.minInput ? 0.5 : (raw - b.minInput) / (b.maxInput - b.minInput);
      const target = b.minOutput + (b.maxOutput - b.minOutput) * t;
      if (dtSec <= 0) continue;
      const tau = Math.max(0.015, b.durationSec / 3);
      const alpha = 1 - Math.exp(-dtSec / tau);
      this.gazeCurrent[i] += (target - this.gazeCurrent[i]) * alpha;
    }
  }

  advance(dtSec: number): void {
    const safeDt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;

    if (this.linearPreviewAnim) {
      this.linearPreviewElapsedSec += safeDt;
      this.stepGaze(safeDt);
      this.pendingTriggers.clear();
      this.evaluateCurrentPose();
      return;
    }

    const dtMs = safeDt * 1000;
    const transitioned = new Uint8Array(this.layers.length);

    // 1. Evaluate transitions BEFORE time step across all layers (same-tick multi-layer trigger delivery!)
    for (let li = 0; li < this.layers.length; li++) {
      if (this.tryFireLayerTransition(this.layers[li])) {
        transitioned[li] = 1;
      }
    }

    // 2. Advance each layer clock + blend timer
    for (let li = 0; li < this.layers.length; li++) {
      const layer = this.layers[li];
      layer.stateElapsedMs += dtMs;
      if (layer.blend) {
        layer.blend.elapsedMs += dtMs;
        if (layer.blend.elapsedMs >= layer.blend.durationMs) {
          layer.blend = null;
        }
      }
    }

    // 3. Re-check transitions for layers that did not fire yet (catches exitTime reached within dt)
    for (let li = 0; li < this.layers.length; li++) {
      if (!transitioned[li]) {
        this.tryFireLayerTransition(this.layers[li]);
      }
    }

    // 4. Clear one-shot triggers ONLY AFTER every layer has had a chance to observe them
    this.pendingTriggers.clear();

    // 5. Smooth gaze damping & solve world matrices
    this.stepGaze(safeDt);
    this.evaluateCurrentPose();
  }

  /** Compute all active property overrides + topological 2×3 world matrices. */
  evaluateCurrentPose(): void {
    this.activeOverrides.clear();

    if (this.linearPreviewAnim) {
      const frame = this.evalAnimFrame(this.linearPreviewAnim, this.linearPreviewElapsedSec);
      for (let i = 0; i < this.linearPreviewAnim.tracks.length; i++) {
        const tr = this.linearPreviewAnim.tracks[i];
        this.activeOverrides.set(`${tr.objectId}|${tr.property}`, evalTrack(tr.keyframes, frame));
      }
    } else {
      const layerOut = new Map<string, number>();
      for (let li = 0; li < this.layers.length; li++) {
        layerOut.clear();
        this.computeLayerBlendedValues(this.layers[li], layerOut);
        for (const [k, v] of layerOut) {
          this.activeOverrides.set(k, v);
        }
      }
    }

    // Apply gaze DataBind overrides onto HeadLookOffset (0:129)
    const gazeBindings = this.data.gaze.bindings;
    for (let i = 0; i < gazeBindings.length; i++) {
      const b = gazeBindings[i];
      this.activeOverrides.set(`${b.nodeId}|${b.nodeProperty}`, this.gazeCurrent[i]);
    }

    this.solveWorldMatrices();
  }

  /** Evaluate an explicit rest pose (zero overrides) for bind-pose QA tests. */
  evaluateRestPose(): void {
    this.activeOverrides.clear();
    this.solveWorldMatrices();
  }

  private getProp(oid: string, prop: string, fallback: number): number {
    const val = this.activeOverrides.get(`${oid}|${prop}`);
    return val !== undefined ? val : fallback;
  }

  private solveWorldMatrices(): void {
    const nodes = this.data.nodes;
    const wm = this.worldMats;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const pid = this.parentIndexByNode[i];
      const cid = this.constraintIndexByNode[i];
      const dst = i * 6;

      if (cid >= 0) {
        const src = cid * 6;
        wm[dst] = wm[src];
        wm[dst + 1] = wm[src + 1];
        wm[dst + 2] = wm[src + 2];
        wm[dst + 3] = wm[src + 3];
        wm[dst + 4] = wm[src + 4];
        wm[dst + 5] = wm[src + 5];
        continue;
      }

      const tx = n.tag === "Bone" && pid >= 0 ? nodes[pid].length : this.getProp(n.id, "x", n.x);
      const ty = n.tag === "Bone" && pid >= 0 ? 0 : this.getProp(n.id, "y", n.y);
      const rot = this.getProp(n.id, "rotation", n.rotation);
      const sx = this.getProp(n.id, "scaleX", n.scaleX);
      const sy = this.getProp(n.id, "scaleY", n.scaleY);

      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const la = cos * sx;
      const lc = -sin * sy;
      const lb = sin * sx;
      const ld = cos * sy;

      if (pid < 0) {
        wm[dst] = la;
        wm[dst + 1] = lc;
        wm[dst + 2] = tx;
        wm[dst + 3] = lb;
        wm[dst + 4] = ld;
        wm[dst + 5] = ty;
      } else {
        const p = pid * 6;
        const pa = wm[p];
        const pc = wm[p + 1];
        const ptx = wm[p + 2];
        const pb = wm[p + 3];
        const pd = wm[p + 4];
        const pty = wm[p + 5];

        wm[dst] = pa * la + pc * lb;
        wm[dst + 1] = pa * lc + pc * ld;
        wm[dst + 2] = pa * tx + pc * ty + ptx;
        wm[dst + 3] = pb * la + pd * lb;
        wm[dst + 4] = pb * lc + pd * ld;
        wm[dst + 5] = pb * tx + pd * ty + pty;
      }
    }
  }

  private computeDrawableOpacity(opacityKeys: readonly string[]): number {
    let op = 1;
    for (let i = 0; i < opacityKeys.length; i++) {
      const key = opacityKeys[i];
      const v = this.activeOverrides.get(key);
      op *= v !== undefined ? v : (this.restPropDefaults.get(key) ?? 1);
      if (op <= 0.004) return 0;
    }
    return clamp(op, 0, 1);
  }

  /**
   * Stream all visible back-to-front drawables directly into a WebGL2 interleaved vertex
   * buffer (`[clipX, clipY, u, v, opacity]`, 5 floats/vertex) and `Uint16Array` index buffer,
   * using exact `Fit.Contain + Alignment.BottomCenter` mapping from artboard space to clip space,
   * plus optional stage transform `(txCss, tyCss, scaleX, scaleY)` around the `(168, 256)` foot anchor.
   */
  buildWebGL2Buffers(
    targetW: number,
    targetH: number,
    outVerts: Float32Array,
    outIndices: Uint16Array,
    stageTransform?: { tx: number; ty: number; scaleX: number; scaleY: number },
    skipGroundShadow = false,
    pixelSnapHead = false,
  ): { vertexCount: number; indexCount: number } {
    const abW = this.data.artboard.width;
    const abH = this.data.artboard.height;
    const fitScale = Math.min(targetW / abW, targetH / abH);
    const offX = (targetW - abW * fitScale) * 0.5;
    const offY = targetH - abH * fitScale;
    const invW2 = 2 / targetW;
    const invH2 = 2 / targetH;
    const baseScaleX = fitScale * invW2;
    const baseBiasX = offX * invW2 - 1;
    const baseScaleY = -fitScale * invH2;
    const baseBiasY = 1 - offY * invH2;

    const stx = stageTransform ? stageTransform.tx * 2 : 0;
    const sty = stageTransform ? stageTransform.ty * 2 : 0;
    const ssx = stageTransform ? stageTransform.scaleX : 1;
    const ssy = stageTransform ? stageTransform.scaleY : 1;
    const pivotX = abW * 0.5; // 168
    const pivotY = 256;

    // Combined affine map: px -> clipX = px * scaleXClip + biasXClip
    const scaleXClip = ssx * baseScaleX;
    const biasXClip = (pivotX * (1 - ssx) + stx) * baseScaleX + baseBiasX;
    const scaleYClip = ssy * baseScaleY;
    const biasYClip = (pivotY * (1 - ssy) + sty) * baseScaleY + baseBiasY;

    const wm = this.worldMats;
    const deltas = this.scratchDeltas;
    let vCursor = 0;
    let iCursor = 0;

    for (let di = 0; di < this.compiledDrawables.length; di++) {
      const d = this.compiledDrawables[di];
      if (skipGroundShadow && d.name === "WalkGroundShadow") continue;
      const op = this.computeDrawableOpacity(d.opacityKeys);
      if (op <= 0.004) continue;

      const baseVertex = vCursor;

      if (d.kind === "mesh") {
        const tCount = d.tendonNodeIndices.length;
        for (let t = 0; t < tCount; t++) {
          const wOff = d.tendonNodeIndices[t] * 6;
          const bOff = t * 6;
          const wa = wm[wOff];
          const wc = wm[wOff + 1];
          const wtx = wm[wOff + 2];
          const wb = wm[wOff + 3];
          const wd = wm[wOff + 4];
          const wty = wm[wOff + 5];

          const ia = d.tendonBindInv[bOff];
          const ic = d.tendonBindInv[bOff + 1];
          const itx = d.tendonBindInv[bOff + 2];
          const ib = d.tendonBindInv[bOff + 3];
          const id = d.tendonBindInv[bOff + 4];
          const ity = d.tendonBindInv[bOff + 5];

          deltas[bOff] = wa * ia + wc * ib;
          deltas[bOff + 1] = wa * ic + wc * id;
          deltas[bOff + 2] = wa * itx + wc * ity + wtx;
          deltas[bOff + 3] = wb * ia + wd * ib;
          deltas[bOff + 4] = wb * ic + wd * id;
          deltas[bOff + 5] = wb * itx + wd * ity + wty;
        }

        const verts = d.vertices;
        for (let vi = 0; vi < d.vertCount; vi++) {
          const vb = vi * 12;
          const bx = verts[vb];
          const by = verts[vb + 1];
          const u = verts[vb + 2];
          const v = verts[vb + 3];

          let px = 0;
          let py = 0;
          for (let s = 0; s < 4; s++) {
            const w = verts[vb + 5 + s * 2];
            if (w <= 0) continue;
            const dOff = verts[vb + 4 + s * 2] * 6;
            px += w * (deltas[dOff] * bx + deltas[dOff + 1] * by + deltas[dOff + 2]);
            py += w * (deltas[dOff + 3] * bx + deltas[dOff + 4] * by + deltas[dOff + 5]);
          }

          const o = vCursor * 5;
          outVerts[o] = px * scaleXClip + biasXClip;
          outVerts[o + 1] = py * scaleYClip + biasYClip;
          outVerts[o + 2] = u;
          outVerts[o + 3] = v;
          outVerts[o + 4] = op;
          vCursor++;
        }

        const inds = d.indices;
        for (let k = 0; k < inds.length; k++) {
          outIndices[iCursor++] = baseVertex + inds[k];
        }
      } else {
        const pOff = d.parentNodeIndex * 6;
        let pa = wm[pOff];
        let pc = wm[pOff + 1];
        let ptx = wm[pOff + 2];
        let pb = wm[pOff + 3];
        let pd = wm[pOff + 4];
        let pty = wm[pOff + 5];

        // On pixel cats, suppress sub-5° walk micro-rotations on the head/collar quads and snap
        // head translation to integer logical pixels so multi-pixel eyes & mouth never shatter!
        if (
          pixelSnapHead &&
          (d.name === "HeadOpenImg" || d.name === "HeadHappyImg" || d.name === "NeckAccessoryImg")
        ) {
          const rot = Math.atan2(pb, pa);
          const absRot = Math.abs(rot);
          const snappedRot = absRot < 0.09 ? 0 : Math.sign(rot) * (absRot - 0.09);
          const scaleLenX = Math.hypot(pa, pb) || 1;
          const scaleLenY = Math.hypot(pc, pd) || 1;
          const cosR = Math.cos(snappedRot);
          const sinR = Math.sin(snappedRot);
          pa = cosR * scaleLenX;
          pb = sinR * scaleLenX;
          pc = -sinR * scaleLenY;
          pd = cosR * scaleLenY;
          ptx = Math.round(ptx * 0.5) * 2;
          pty = Math.round(pty * 0.5) * 2;
        }

        // World * Local(localX, localY, scaleX, scaleY)
        const ma = pa * d.scaleX;
        const mc = pc * d.scaleY;
        const mtx = pa * d.localX + pc * d.localY + ptx;
        const mb = pb * d.scaleX;
        const md = pd * d.scaleY;
        const mty = pb * d.localX + pd * d.localY + pty;

        const hw = d.halfW;
        const hh = d.halfH;
        const corners: [number, number, number, number][] = [
          [-hw, -hh, d.u0, d.v0],
          [hw, -hh, d.u1, d.v0],
          [hw, hh, d.u1, d.v1],
          [-hw, hh, d.u0, d.v1],
        ];
        for (let c = 0; c < 4; c++) {
          const [lx, ly, u, v] = corners[c];
          const px = ma * lx + mc * ly + mtx;
          const py = mb * lx + md * ly + mty;
          const o = vCursor * 5;
          outVerts[o] = px * scaleXClip + biasXClip;
          outVerts[o + 1] = py * scaleYClip + biasYClip;
          outVerts[o + 2] = u;
          outVerts[o + 3] = v;
          outVerts[o + 4] = op;
          vCursor++;
        }
        outIndices[iCursor++] = baseVertex;
        outIndices[iCursor++] = baseVertex + 1;
        outIndices[iCursor++] = baseVertex + 2;
        outIndices[iCursor++] = baseVertex;
        outIndices[iCursor++] = baseVertex + 2;
        outIndices[iCursor++] = baseVertex + 3;
      }
    }

    return { vertexCount: vCursor, indexCount: iCursor };
  }

  /**
   * Evaluate deformed drawable geometry in artboard pixel space (used by unit tests
   * and the automatic Canvas2D fallback when WebGL2 is unavailable).
   */
  evaluateDrawablesArtboard(includeHidden = false): EvaluatedDrawableMesh[] {
    const out: EvaluatedDrawableMesh[] = [];
    const wm = this.worldMats;
    const deltas = this.scratchDeltas;

    for (let di = 0; di < this.compiledDrawables.length; di++) {
      const d = this.compiledDrawables[di];
      const op = this.computeDrawableOpacity(d.opacityKeys);
      if (!includeHidden && op <= 0.004) continue;

      if (d.kind === "mesh") {
        const tCount = d.tendonNodeIndices.length;
        for (let t = 0; t < tCount; t++) {
          const wOff = d.tendonNodeIndices[t] * 6;
          const bOff = t * 6;
          const wa = wm[wOff];
          const wc = wm[wOff + 1];
          const wtx = wm[wOff + 2];
          const wb = wm[wOff + 3];
          const wd = wm[wOff + 4];
          const wty = wm[wOff + 5];

          const ia = d.tendonBindInv[bOff];
          const ic = d.tendonBindInv[bOff + 1];
          const itx = d.tendonBindInv[bOff + 2];
          const ib = d.tendonBindInv[bOff + 3];
          const id = d.tendonBindInv[bOff + 4];
          const ity = d.tendonBindInv[bOff + 5];

          deltas[bOff] = wa * ia + wc * ib;
          deltas[bOff + 1] = wa * ic + wc * id;
          deltas[bOff + 2] = wa * itx + wc * ity + wtx;
          deltas[bOff + 3] = wb * ia + wd * ib;
          deltas[bOff + 4] = wb * ic + wd * id;
          deltas[bOff + 5] = wb * itx + wd * ity + wty;
        }

        const points = new Float32Array(d.vertCount * 2);
        const uvs = new Float32Array(d.vertCount * 2);
        const verts = d.vertices;
        for (let vi = 0; vi < d.vertCount; vi++) {
          const vb = vi * 12;
          const bx = verts[vb];
          const by = verts[vb + 1];
          uvs[vi * 2] = verts[vb + 2];
          uvs[vi * 2 + 1] = verts[vb + 3];
          let px = 0;
          let py = 0;
          for (let s = 0; s < 4; s++) {
            const w = verts[vb + 5 + s * 2];
            if (w <= 0) continue;
            const dOff = verts[vb + 4 + s * 2] * 6;
            px += w * (deltas[dOff] * bx + deltas[dOff + 1] * by + deltas[dOff + 2]);
            py += w * (deltas[dOff + 3] * bx + deltas[dOff + 4] * by + deltas[dOff + 5]);
          }
          points[vi * 2] = px;
          points[vi * 2 + 1] = py;
        }
        out.push({ name: d.name, kind: "mesh", opacity: op, points, uvs, indices: d.indices });
      } else {
        const pOff = d.parentNodeIndex * 6;
        const pa = wm[pOff];
        const pc = wm[pOff + 1];
        const ptx = wm[pOff + 2];
        const pb = wm[pOff + 3];
        const pd = wm[pOff + 4];
        const pty = wm[pOff + 5];

        const ma = pa * d.scaleX;
        const mc = pc * d.scaleY;
        const mtx = pa * d.localX + pc * d.localY + ptx;
        const mb = pb * d.scaleX;
        const md = pd * d.scaleY;
        const mty = pb * d.localX + pd * d.localY + pty;

        const hw = d.halfW;
        const hh = d.halfH;
        const points = new Float32Array([
          ma * -hw + mc * -hh + mtx,
          mb * -hw + md * -hh + mty,
          ma * hw + mc * -hh + mtx,
          mb * hw + md * -hh + mty,
          ma * hw + mc * hh + mtx,
          mb * hw + md * hh + mty,
          ma * -hw + mc * hh + mtx,
          mb * -hw + md * hh + mty,
        ]);
        const uvs = new Float32Array([d.u0, d.v0, d.u1, d.v0, d.u1, d.v1, d.u0, d.v1]);
        out.push({
          name: d.name,
          kind: "quad",
          opacity: op,
          points,
          uvs,
          indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
        });
      }
    }

    return out;
  }
}

// =============================================================================
// Browser Bundle Cache + Shared Singleton Offscreen WebGL2 Compositor + rAF Loop
// =============================================================================

export type LoadedNativeRigBundle = {
  src: string;
  atlasUrl: string;
  data: NativeRigBundleData;
  image: HTMLImageElement;
};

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

function parseHexRgb01(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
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

function getSharedWebGL2Renderer(): SharedRigWebGL2Renderer | null {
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
function renderCanvas2DFallback(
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
  private stageTransform = { tx: 0, ty: 0, scaleX: 1, scaleY: 1 };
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
  setStageTransform(tx: number, ty: number, scaleX: number, scaleY: number): void {
    this.stageTransform.tx = tx;
    this.stageTransform.ty = ty;
    this.stageTransform.scaleX = scaleX;
    this.stageTransform.scaleY = scaleY;
  }

  /** Hot-swap the cat's WebP atlas & style options without resetting state machine progress. */
  setAtlas(
    bundle: LoadedNativeRigBundle,
    options?: { renderStyle?: RigRenderStyle; pixelated?: boolean; outlineColor?: string },
  ): void {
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
      const skipShadow = this.renderStyle === "collage" || this.renderStyle === "pixel";
      const pixelSnapHead = this.renderStyle === "pixel";
      const bufW = this.renderStyle === "pixel" ? 112 : this.canvas.width;
      const bufH = this.renderStyle === "pixel" ? 109 : this.canvas.height;
      const { vertexCount, indexCount } = this.core.buildWebGL2Buffers(
        bufW,
        bufH,
        this.vertBuf,
        this.indexBuf,
        this.stageTransform,
        skipShadow,
        pixelSnapHead,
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
