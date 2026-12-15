import type { InspectedRiveFile, UnifiedRiveInputHandle } from "./rive-runtime.ts";
import type {
  EvaluatedDrawableMesh,
  NativeRigBundleData,
  NativeRigStageTransform,
  RigAnimationDef,
  RigKeyframeTuple,
  RigLayerDef,
  RigStateDef,
  RigTransitionConditionDef,
} from "./native-rig-types.ts";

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
// Pure Headless Rig Core (State Machine + FK + LBS 鈥?Zero DOM Dependency!)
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

export class NativeRigCore {
  readonly data: NativeRigBundleData;

  private readonly nodeIndexById = new Map<string, number>();
  private readonly headVisualNodeIndex: number;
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
    this.headVisualNodeIndex = this.nodeIndexById.get("0:200") ?? -1;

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

    // 2. Advance each layer clock + blend timer strictly 1:1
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

  /** Compute all active property overrides + topological 2脳3 world matrices. */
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
    stageTransform?: NativeRigStageTransform,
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
    const baseSty = stageTransform ? stageTransform.ty * 2 : 0;
    const hopOffsetPx = Math.max(0, stageTransform?.hopOffsetPx ?? 0);
    const styCat = baseSty - hopOffsetPx * 2;
    const ssx = stageTransform ? stageTransform.scaleX : 1;
    const ssy = stageTransform ? stageTransform.scaleY : 1;
    const pivotX = abW * 0.5; // 168
    const pivotY = 256;

    // Combined affine map for cat body (includes vertical hop lift)
    const scaleXClip = ssx * baseScaleX;
    const biasXClip = (pivotX * (1 - ssx) + stx) * baseScaleX + baseBiasX;
    const scaleYClip = ssy * baseScaleY;
    const biasYClip = (pivotY * (1 - ssy) + styCat) * baseScaleY + baseBiasY;

    // Floor-pinned affine map for WalkGroundShadow (never floats up when cat hops!)
    const shadowScaleShrink = 1 - clamp(hopOffsetPx / 60, 0, 0.28);
    const shadowAlphaFade = 1 - clamp(hopOffsetPx / 48, 0, 0.35);
    const shScaleXClip = ssx * shadowScaleShrink * baseScaleX;
    const shBiasXClip = (pivotX * (1 - ssx * shadowScaleShrink) + stx) * baseScaleX + baseBiasX;
    const shScaleYClip = ssy * baseScaleY;
    const shBiasYClip = (pivotY * (1 - ssy) + baseSty) * baseScaleY + baseBiasY;

    const wm = this.worldMats;
    const deltas = this.scratchDeltas;
    let vCursor = 0;
    let iCursor = 0;

    // On pixel cats, compute one rigid head-snap delta `M_snap * inv(M_raw)` from HeadVisual (0:200)
    // and apply it across ALL 6 head-assembly quads so eyes stay sharp AND ears never shear off!
    let hasHeadSnapDelta = false;
    let hda = 1;
    let hdc = 0;
    let hdtx = 0;
    let hdb = 0;
    let hdd = 1;
    let hdty = 0;
    if (pixelSnapHead && this.headVisualNodeIndex >= 0) {
      const hOff = this.headVisualNodeIndex * 6;
      const ra = wm[hOff];
      const rc = wm[hOff + 1];
      const rtx = wm[hOff + 2];
      const rb = wm[hOff + 3];
      const rd = wm[hOff + 4];
      const rty = wm[hOff + 5];
      const det = ra * rd - rc * rb;
      if (Math.abs(det) > 1e-6) {
        const rot = Math.atan2(rb, ra);
        const absRot = Math.abs(rot);
        const snappedRot = absRot < 0.09 ? 0 : Math.sign(rot) * (absRot - 0.09);
        const scaleLenX = Math.hypot(ra, rb) || 1;
        const scaleLenY = Math.hypot(rc, rd) || 1;
        const cosR = Math.cos(snappedRot);
        const sinR = Math.sin(snappedRot);
        const sa = cosR * scaleLenX;
        const sb = sinR * scaleLenX;
        const sc = -sinR * scaleLenY;
        const sd = cosR * scaleLenY;
        const stx = Math.round(rtx * 0.5) * 2;
        const sty = Math.round(rty * 0.5) * 2;

        const invDet = 1 / det;
        const ia = rd * invDet;
        const ic = -rc * invDet;
        const ib = -rb * invDet;
        const id = ra * invDet;
        const itx = -(ia * rtx + ic * rty);
        const ity = -(ib * rtx + id * rty);

        hda = sa * ia + sc * ib;
        hdc = sa * ic + sc * id;
        hdtx = sa * itx + sc * ity + stx;
        hdb = sb * ia + sd * ib;
        hdd = sb * ic + sd * id;
        hdty = sb * itx + sd * ity + sty;
        hasHeadSnapDelta = true;
      }
    }

    for (let di = 0; di < this.compiledDrawables.length; di++) {
      const d = this.compiledDrawables[di];
      const isGroundShadow = d.name === "WalkGroundShadow";
      if (skipGroundShadow && isGroundShadow) continue;
      const rawOp = this.computeDrawableOpacity(d.opacityKeys);
      const op = isGroundShadow ? rawOp * shadowAlphaFade : rawOp;
      if (op <= 0.004) continue;

      const curScaleXClip = isGroundShadow ? shScaleXClip : scaleXClip;
      const curBiasXClip = isGroundShadow ? shBiasXClip : biasXClip;
      const curScaleYClip = isGroundShadow ? shScaleYClip : scaleYClip;
      const curBiasYClip = isGroundShadow ? shBiasYClip : biasYClip;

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
          outVerts[o] = px * curScaleXClip + curBiasXClip;
          outVerts[o + 1] = py * curScaleYClip + curBiasYClip;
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

        // On pixel cats, suppress sub-5掳 walk micro-rotations on the head/collar quads and snap
        // head translation to integer logical pixels so multi-pixel eyes & mouth never shatter!
        if (
          hasHeadSnapDelta &&
          (d.name === "HeadOpenImg" ||
            d.name === "HeadHappyImg" ||
            d.name === "EarLImg" ||
            d.name === "EarRImg" ||
            d.name === "NeckAccessoryImg" ||
            d.name === "HeadAccessoryImg")
        ) {
          const na = hda * pa + hdc * pb;
          const nc = hda * pc + hdc * pd;
          const ntx = hda * ptx + hdc * pty + hdtx;
          const nb = hdb * pa + hdd * pb;
          const nd = hdb * pc + hdd * pd;
          const nty = hdb * ptx + hdd * pty + hdty;
          pa = na;
          pc = nc;
          ptx = ntx;
          pb = nb;
          pd = nd;
          pty = nty;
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
          outVerts[o] = px * curScaleXClip + curBiasXClip;
          outVerts[o + 1] = py * curScaleYClip + curBiasYClip;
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
