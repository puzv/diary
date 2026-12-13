"use client";

import {
  DataType,
  Rive,
  RuntimeLoader,
  StateMachineInputType,
  type StateMachineInput,
  type ViewModelInstance,
} from "@rive-app/webgl2";

import type { CatCoatPalette } from "./cat-pool";
import {
  RIVE_WASM_FALLBACK_URL,
  RIVE_WASM_URL,
  type RiveAvailableInput,
  type RiveCoatBindingMap,
  type RiveInputKind,
  hexToRiveColorInt,
} from "./rive-manifest";

let wasmConfigured = false;
let webgl2SupportedCache: boolean | null = null;

/** Configure `@rive-app/webgl2` to load self-hosted WASM from `/rive/*` (zero external CDN). */
export function ensureRiveWasmConfigured(): void {
  if (wasmConfigured || typeof window === "undefined") return;
  RuntimeLoader.setWasmUrl(RIVE_WASM_URL);
  RuntimeLoader.setWasmFallbackUrl(RIVE_WASM_FALLBACK_URL);
  (Rive as unknown as { suppressDeprecationWarnings?: string[] }).suppressDeprecationWarnings = [
    "state-machine-inputs",
  ];
  wasmConfigured = true;
}

/** Detect browser WebGL2 support once so unsupported environments gracefully fall back to static sprites. */
export function isWebGL2Supported(): boolean {
  if (typeof document === "undefined") return false;
  if (webgl2SupportedCache !== null) return webgl2SupportedCache;
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2", { failIfMajorPerformanceCaveat: false });
    webgl2SupportedCache = Boolean(gl);
    if (gl) {
      const ext = gl.getExtension("WEBGL_lose_context");
      ext?.loseContext();
    }
  } catch {
    webgl2SupportedCache = false;
  }
  return webgl2SupportedCache;
}

export type UnifiedRiveInputHandle = {
  name: string;
  kind: RiveInputKind;
  source: "stateMachine" | "viewModel";
  setBoolean?: (val: boolean) => void;
  setNumber?: (val: number) => void;
  fire?: () => void;
  getValue?: () => boolean | number | null;
};

export type InspectedRiveFile = {
  activeArtboard: string;
  artboards: {
    name: string;
    animations: string[];
    stateMachines: string[];
  }[];
  activeStateMachine: string | null;
  animations: string[];
  stateMachines: string[];
  handles: UnifiedRiveInputHandle[];
  availableInputs: RiveAvailableInput[];
  viewModelName: string | null;
  viewModelProperties: { name: string; type: string }[];
};

function mapSmiType(type: StateMachineInputType): RiveInputKind {
  if (type === StateMachineInputType.Boolean) return "boolean";
  if (type === StateMachineInputType.Trigger) return "trigger";
  return "number";
}

function mapDataTypeLabel(type: DataType): string {
  switch (type) {
    case DataType.boolean:
      return "boolean";
    case DataType.number:
      return "number";
    case DataType.color:
      return "color";
    case DataType.trigger:
      return "trigger";
    case DataType.string:
      return "string";
    case DataType.enumType:
      return "enum";
    default:
      return "other";
  }
}

/**
 * Inspect a loaded `Rive` instance and build unified write handles covering both classic
 * State Machine Inputs and modern Rive Data Binding ViewModel properties.
 */
export function inspectRiveInstance(
  rive: Rive,
  preferredStateMachine?: string | null,
): InspectedRiveFile {
  const contents = rive.contents;
  const artboards = (contents?.artboards ?? []).map((ab) => ({
    name: ab.name,
    animations: [...(ab.animations ?? [])],
    stateMachines: (ab.stateMachines ?? []).map((sm) => sm.name),
  }));

  const stateMachines = [...(rive.stateMachineNames ?? [])];
  const animations = [...(rive.animationNames ?? [])];
  const activeStateMachine =
    preferredStateMachine && stateMachines.includes(preferredStateMachine)
      ? preferredStateMachine
      : (stateMachines[0] ?? null);

  const handles: UnifiedRiveInputHandle[] = [];
  const seenNames = new Set<string>();

  if (activeStateMachine) {
    const rawInputs: StateMachineInput[] = rive.stateMachineInputs(activeStateMachine) ?? [];
    for (const smi of rawInputs) {
      const kind = mapSmiType(smi.type);
      seenNames.add(`${kind}:${smi.name.toLowerCase()}`);
      handles.push({
        name: smi.name,
        kind,
        source: "stateMachine",
        setBoolean:
          kind === "boolean"
            ? (val: boolean) => {
                if (smi.value !== val) smi.value = val;
              }
            : undefined,
        setNumber:
          kind === "number"
            ? (val: number) => {
                if (smi.value !== val) smi.value = val;
              }
            : undefined,
        fire:
          kind === "trigger"
            ? () => {
                smi.fire();
              }
            : undefined,
        getValue: () => (kind === "trigger" ? null : (smi.value as boolean | number)),
      });
    }
  }

  const vmi: ViewModelInstance | null = rive.viewModelInstance;
  const viewModelProperties: { name: string; type: string }[] = [];
  if (vmi) {
    for (const prop of vmi.properties ?? []) {
      const label = mapDataTypeLabel(prop.type);
      viewModelProperties.push({ name: prop.name, type: label });
      if (label === "boolean" || label === "number" || label === "trigger") {
        const key = `${label}:${prop.name.toLowerCase()}`;
        if (seenNames.has(key)) continue;
        seenNames.add(key);

        if (label === "boolean") {
          const boolProp = vmi.boolean(prop.name);
          if (boolProp) {
            handles.push({
              name: prop.name,
              kind: "boolean",
              source: "viewModel",
              setBoolean: (val: boolean) => {
                if (boolProp.value !== val) boolProp.value = val;
              },
              getValue: () => boolProp.value,
            });
          }
        } else if (label === "number") {
          const numProp = vmi.number(prop.name);
          if (numProp) {
            handles.push({
              name: prop.name,
              kind: "number",
              source: "viewModel",
              setNumber: (val: number) => {
                if (numProp.value !== val) numProp.value = val;
              },
              getValue: () => numProp.value,
            });
          }
        } else if (label === "trigger") {
          const trigProp = vmi.trigger(prop.name);
          if (trigProp) {
            handles.push({
              name: prop.name,
              kind: "trigger",
              source: "viewModel",
              fire: () => {
                trigProp.trigger();
              },
              getValue: () => null,
            });
          }
        }
      }
    }
  }

  return {
    activeArtboard: rive.activeArtboard,
    artboards,
    activeStateMachine,
    animations,
    stateMachines,
    handles,
    availableInputs: handles.map((h) => ({ name: h.name, kind: h.kind })),
    viewModelName: vmi ? vmi.viewModelName : null,
    viewModelProperties,
  };
}

/**
 * Push a collectible cat's coat palette (`body`, `patch`, `ear`, `tail`, `eye`, `crown`, `stripes`)
 * into a `.riv` file's ViewModel Data Binding properties when present.
 */
export function applyCoatToRiveViewModel(
  rive: Rive,
  coat: CatCoatPalette,
  bindings?: RiveCoatBindingMap,
): void {
  const vmi = rive.viewModelInstance;
  if (!vmi) return;

  const setColor = (candidates: readonly (string | undefined)[], hex: string) => {
    const argb = hexToRiveColorInt(hex);
    if (argb === null) return;
    for (const name of candidates) {
      if (!name) continue;
      const prop = vmi.color(name);
      if (prop) {
        prop.value = argb;
        return;
      }
    }
  };

  const setBool = (candidates: readonly (string | undefined)[], val: boolean) => {
    for (const name of candidates) {
      if (!name) continue;
      const prop = vmi.boolean(name);
      if (prop) {
        prop.value = val;
        return;
      }
    }
  };

  setColor([bindings?.bodyColor, "bodyColor", "coatBody", "body"], coat.body);
  setColor([bindings?.patchColor, "patchColor", "coatPatch", "patch"], coat.patch);
  setColor([bindings?.earColor, "earColor", "coatEar", "ear"], coat.ear);
  setColor([bindings?.tailColor, "tailColor", "coatTail", "tail"], coat.tail);
  setColor([bindings?.eyeColor, "eyeColor", "coatEye", "eye"], coat.eye);
  setBool([bindings?.hasCrown, "hasCrown", "crown"], Boolean(coat.crown));
  setBool([bindings?.hasStripes, "hasStripes", "stripes"], Boolean(coat.stripes));
}
