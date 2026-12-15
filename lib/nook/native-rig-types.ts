import type { RiveInputKind } from "./rive-manifest.ts";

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

export type NativeRigStageTransform = {
  tx: number;
  ty: number;
  scaleX: number;
  scaleY: number;
  /** Vertical hop height in CSS px (`>= 0`). Shifts the cat upward while keeping ground shadows pinned to the floor. */
  hopOffsetPx?: number;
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

export type LoadedNativeRigBundle = {
  src: string;
  atlasUrl: string;
  data: NativeRigBundleData;
  image: HTMLImageElement;
};
