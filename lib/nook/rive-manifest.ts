import type { CatEyeState, CatPose, CatRigFrame } from "../../components/companion/cat-rig-types.ts";
import type { CatArtStyle } from "./catalog-data.ts";

/** Self-hosted WebGL2 WASM runtime paths (synced from `@rive-app/webgl2`). */
export const RIVE_WASM_URL = "/rive/rive.wasm";
export const RIVE_WASM_FALLBACK_URL = "/rive/rive_fallback.wasm";

/**
 * Standard numeric pose enum for custom `.riv` State Machines (`pose` number input).
 * Core 4 states: 0..3 (`sit`, `walk`, `sleep`, `happy`).
 * Optional extended states: 4..7 (`eat`, `play`, `groom`, `stretch`).
 */
export const RIVE_POSE_CODES = {
  sit: 0,
  walk: 1,
  sleep: 2,
  happy: 3,
  eat: 4,
  play: 5,
  groom: 6,
  stretch: 7,
} as const;

export type RiveInputKind = "boolean" | "number" | "trigger";

export type RiveAvailableInput = {
  name: string;
  kind: RiveInputKind;
};

/**
 * Optional alias overrides mapping Study Nook semantic signals to exact Rive State Machine
 * input names. Any omitted field falls back to case-insensitive standard aliases below.
 */
export type RiveInputMap = {
  poseNumber?: string;
  isWalking?: string;
  isSleeping?: string;
  isHappy?: string;
  isEating?: string;
  isPlaying?: string;
  isGrooming?: string;
  isStretching?: string;
  speed?: string;
  petTrigger?: string;
  lookX?: string;
  lookY?: string;
  isDark?: string;
};

/**
 * Optional Rive ViewModel / Data Binding property names for sharing one `.riv` skeleton
 * across all 10 collectible cat coats.
 */
export type RiveCoatBindingMap = {
  bodyColor?: string;
  patchColor?: string;
  earColor?: string;
  tailColor?: string;
  eyeColor?: string;
  hasCrown?: string;
  hasStripes?: string;
};

export type RigRenderStyle = "journal" | "collage" | "pixel";

export type RiveCatConfig = {
  /** Public URL to the compiled rig JSON (`"/nook/rig/study-cat-rig.json"`) or `.riv` file. */
  src: string;
  /** Optional per-cat lossless WebP atlas override sharing the base rig JSON topology. */
  atlasUrl?: string;
  /** Style-specific WebGL2 render pipeline: soft watercolor (`journal`), die-cut paper sticker (`collage`), or crisp logical-grid pixel art with 1px outer outline (`pixel`). */
  renderStyle?: RigRenderStyle;
  /** Hex outer silhouette outline color for `renderStyle: "pixel"` (default `"#2B201A"`). */
  outlineColor?: string;
  /** Optional Artboard name inside the `.riv` file (defaults to main Artboard). */
  artboard?: string;
  /** Optional State Machine name (defaults to the first State Machine in the Artboard). */
  stateMachine?: string;
  /** Uniform visual scale inside the 168×164 study standee box (default `1`). */
  scale?: number;
  /** Horizontal pixel offset relative to ground anchor `(84, 128)` (default `0`). */
  offsetX?: number;
  /** Vertical pixel offset relative to ground anchor `(84, 128)` (default `0`). */
  offsetY?: number;
  /**
   * Authored facing direction of the `.riv` artboard (`1` = faces right, `-1` = faces left).
   * When the cat walks left (`dir = -1`) and `defaultFacing = 1`, the outer container mirrors via `scaleX(-1)`.
   */
  defaultFacing?: 1 | -1;
  /**
   * When true (default), if the `.riv` does not expose a sleep input or numeric pose channel,
   * sleeping gracefully falls back to the cat's curled-up `sleep.webp` + floating `z Z`.
   */
  fallbackSleepToStatic?: boolean;
  /** Preserve crisp nearest-neighbor scaling for pixel-style `.riv` artboards. */
  pixelated?: boolean;
  /** Custom State Machine input name mapping (helpful for community `.riv` files). */
  inputMap?: RiveInputMap;
  /** Optional ViewModel / Data Binding coat property names. */
  coatBindings?: RiveCoatBindingMap;
};

export type RiveCatManifest = {
  /** Optional global fallback `.riv` shared across all cats unless overridden below. */
  defaultCat: RiveCatConfig | null;
  /** Optional per-art-style overrides (`journal` / `collage` / `pixel`). */
  byStyle: Partial<Record<CatArtStyle, RiveCatConfig>>;
  /** Optional per-cat template overrides (highest priority, e.g. `journal_nuomi`). */
  byTemplate: Partial<Record<string, RiveCatConfig>>;
};

/** Return true when `src` points to a compiled first-party native WebGL2 rig bundle (`.json`). */
export function isNativeRigSrc(src: string | null | undefined): boolean {
  if (!src) return false;
  const clean = src.split("?")[0]?.split("#")[0] ?? "";
  return clean.toLowerCase().endsWith(".json");
}

const SHARED_STUDY_RIG_BASE = {
  src: "/nook/rig/study-cat-rig.json",
  artboard: "StudyCat",
  stateMachine: "StudyCatSM",
  scale: 0.72,
  defaultFacing: 1 as const,
  fallbackSleepToStatic: false,
};

const SHARED_COLLAGE_RIG_BASE = {
  src: "/nook/rig/collage-cat-rig.json",
  artboard: "StudyCat",
  stateMachine: "StudyCatSM",
  scale: 0.72,
  defaultFacing: 1 as const,
  fallbackSleepToStatic: false,
  renderStyle: "collage" as const,
};

const SHARED_PIXEL_RIG_BASE = {
  src: "/nook/rig/pixel-cat-rig.json",
  artboard: "StudyCat",
  stateMachine: "StudyCatSM",
  scale: 0.74,
  defaultFacing: 1 as const,
  fallbackSleepToStatic: false,
  pixelated: true,
  renderStyle: "pixel" as const,
};

/**
 * Active Study Nook cat rig manifest.
 *
 * All 10 Series 01 collectible cats run on our zero-splash 60fps native WebGL2 rig engine
 * with style-authentic pipelines:
 * - `journal` (3 cats): soft storybook watercolor (`study-cat-rig.json`)
 * - `collage` (3 cats): cute cozy `1.16:1` torn-paper rig (`collage-cat-rig.json`, ears behind head) + delicate ~1.1px white die-cut sticker border & craft shadow
 * - `pixel` (4 cats): round-head `1.12:1` pixel rig (`pixel-cat-rig.json`) + binder-matched `112×109` logical FBO hard-edge `6×` supersampled onto `672×656`
 */
export const STUDY_RIVE_CAT_MANIFEST: RiveCatManifest = {
  defaultCat: null,
  byStyle: {},
  byTemplate: {
    journal_nuomi: {
      ...SHARED_STUDY_RIG_BASE,
      renderStyle: "journal",
      atlasUrl: "/nook/rig/atlases/journal_nuomi.webp",
    },
    journal_mianmian: {
      ...SHARED_STUDY_RIG_BASE,
      renderStyle: "journal",
      atlasUrl: "/nook/rig/atlases/journal_mianmian.webp",
    },
    journal_guihua: {
      ...SHARED_STUDY_RIG_BASE,
      renderStyle: "journal",
      atlasUrl: "/nook/rig/atlases/journal_guihua.webp",
    },
    collage_zhituan: {
      ...SHARED_COLLAGE_RIG_BASE,
      atlasUrl: "/nook/rig/atlases/collage_zhituan.webp",
    },
    collage_yunduo: {
      ...SHARED_COLLAGE_RIG_BASE,
      atlasUrl: "/nook/rig/atlases/collage_yunduo.webp",
    },
    collage_hupo: {
      ...SHARED_COLLAGE_RIG_BASE,
      atlasUrl: "/nook/rig/atlases/collage_hupo.webp",
    },
    pixel_mantou: {
      ...SHARED_PIXEL_RIG_BASE,
      atlasUrl: "/nook/rig/atlases/pixel_mantou.webp",
      outlineColor: "#2B201A",
    },
    pixel_youtiao: {
      ...SHARED_PIXEL_RIG_BASE,
      atlasUrl: "/nook/rig/atlases/pixel_youtiao.webp",
      outlineColor: "#2B1D12",
    },
    pixel_zhishi: {
      ...SHARED_PIXEL_RIG_BASE,
      atlasUrl: "/nook/rig/atlases/pixel_zhishi.webp",
      outlineColor: "#231F1D",
    },
    pixel_meiqiu: {
      ...SHARED_PIXEL_RIG_BASE,
      atlasUrl: "/nook/rig/atlases/pixel_meiqiu.webp",
      outlineColor: "#111017",
    },
  },
};

/**
 * Resolve Rive config for a Study Nook cat with strict precedence:
 * `byTemplate[templateCode]` > `byStyle[artStyle]` > `defaultCat` > `null`.
 */
export function resolveRiveCatConfig(
  templateCode?: string | null,
  artStyle?: CatArtStyle | null,
  manifest: RiveCatManifest = STUDY_RIVE_CAT_MANIFEST,
): RiveCatConfig | null {
  if (templateCode && manifest.byTemplate[templateCode]) {
    return manifest.byTemplate[templateCode] ?? null;
  }
  if (artStyle && manifest.byStyle[artStyle]) {
    return manifest.byStyle[artStyle] ?? null;
  }
  return manifest.defaultCat;
}

const DEFAULT_ALIASES: Record<keyof RiveInputMap, readonly string[]> = {
  poseNumber: ["pose", "state", "poseid", "catpose", "mode"],
  isWalking: ["iswalking", "walking", "walk", "iswalk", "ismoving", "moving", "move", "run", "isrunning"],
  isSleeping: ["issleeping", "sleeping", "sleep", "issleep", "nap", "isnap"],
  isHappy: ["ishappy", "happy", "purr", "ispurring", "joy", "love", "excited"],
  isEating: ["iseating", "eating", "eat", "feed"],
  isPlaying: ["isplaying", "playing", "play", "bat", "pounce"],
  isGrooming: ["isgrooming", "grooming", "groom", "lick"],
  isStretching: ["isstretching", "stretching", "stretch"],
  speed: ["speed", "walkspeed", "velocity", "walkblend", "movespeed"],
  petTrigger: ["pet", "pat", "happytrigger", "tap", "click", "touch", "boop", "interact"],
  lookX: ["lookx", "gazex", "eyex", "pointerx", "targetx", "x"],
  lookY: ["looky", "gazey", "eyey", "pointery", "targety", "y"],
  isDark: ["isdark", "night", "isnight", "darkmode"],
};

function findInput(
  available: readonly RiveAvailableInput[],
  expectedKind: RiveInputKind,
  explicitName: string | undefined,
  aliases: readonly string[],
): RiveAvailableInput | null {
  if (explicitName) {
    const exact = available.find(
      (inp) => inp.kind === expectedKind && inp.name.toLowerCase() === explicitName.toLowerCase(),
    );
    if (exact) return exact;
  }
  for (const alias of aliases) {
    const match = available.find(
      (inp) => inp.kind === expectedKind && inp.name.toLowerCase() === alias,
    );
    if (match) return match;
  }
  return null;
}

export type ResolvedRiveInputBindings = {
  poseNumber: string | null;
  isWalking: string | null;
  isSleeping: string | null;
  isHappy: string | null;
  isEating: string | null;
  isPlaying: string | null;
  isGrooming: string | null;
  isStretching: string | null;
  speed: string | null;
  petTrigger: string | null;
  lookX: string | null;
  lookY: string | null;
  isDark: string | null;
};

/** Inspect a loaded `.riv` State Machine's inputs and bind them to semantic Study Nook channels. */
export function resolveRiveInputBindings(
  availableInputs: readonly RiveAvailableInput[],
  inputMap?: RiveInputMap,
): ResolvedRiveInputBindings {
  return {
    poseNumber: findInput(availableInputs, "number", inputMap?.poseNumber, DEFAULT_ALIASES.poseNumber)?.name ?? null,
    isWalking: findInput(availableInputs, "boolean", inputMap?.isWalking, DEFAULT_ALIASES.isWalking)?.name ?? null,
    isSleeping: findInput(availableInputs, "boolean", inputMap?.isSleeping, DEFAULT_ALIASES.isSleeping)?.name ?? null,
    isHappy: findInput(availableInputs, "boolean", inputMap?.isHappy, DEFAULT_ALIASES.isHappy)?.name ?? null,
    isEating: findInput(availableInputs, "boolean", inputMap?.isEating, DEFAULT_ALIASES.isEating)?.name ?? null,
    isPlaying: findInput(availableInputs, "boolean", inputMap?.isPlaying, DEFAULT_ALIASES.isPlaying)?.name ?? null,
    isGrooming: findInput(availableInputs, "boolean", inputMap?.isGrooming, DEFAULT_ALIASES.isGrooming)?.name ?? null,
    isStretching: findInput(availableInputs, "boolean", inputMap?.isStretching, DEFAULT_ALIASES.isStretching)?.name ?? null,
    speed: findInput(availableInputs, "number", inputMap?.speed, DEFAULT_ALIASES.speed)?.name ?? null,
    petTrigger: findInput(availableInputs, "trigger", inputMap?.petTrigger, DEFAULT_ALIASES.petTrigger)?.name ?? null,
    lookX: findInput(availableInputs, "number", inputMap?.lookX, DEFAULT_ALIASES.lookX)?.name ?? null,
    lookY: findInput(availableInputs, "number", inputMap?.lookY, DEFAULT_ALIASES.lookY)?.name ?? null,
    isDark: findInput(availableInputs, "boolean", inputMap?.isDark, DEFAULT_ALIASES.isDark)?.name ?? null,
  };
}

export type RiveFrameCommand = {
  booleans: Record<string, boolean>;
  numbers: Record<string, number>;
  firePetTrigger: boolean;
  /** True when the cat is sleeping and this `.riv` lacks a dedicated sleep channel. */
  useStaticSleepFallback: boolean;
  /** Resolved semantic pose after graceful fallback (e.g. `groom` -> `sit` when unimplemented). */
  effectivePose: CatPose;
  /** True when the cat should visually show happy/purring state. */
  isHappyActive: boolean;
};

export type MapFrameOptions = {
  isDark?: boolean;
  shouldFirePetTrigger?: boolean;
  fallbackSleepToStatic?: boolean;
};

/**
 * Pure adapter translating a 60fps Study Nook `CatRigFrame` into concrete Rive State Machine
 * input values with graceful fallback for optional/unimplemented states.
 */
export function mapCatRigFrameToRive(
  frame: Pick<CatRigFrame, "pose" | "eyeState" | "speedNorm" | "walkBlend" | "lookX" | "lookY">,
  bindings: ResolvedRiveInputBindings,
  options: MapFrameOptions = {},
): RiveFrameCommand {
  const booleans: Record<string, boolean> = {};
  const numbers: Record<string, number> = {};
  const fallbackSleep = options.fallbackSleepToStatic ?? true;

  const isWalkingNow = frame.pose === "walk";
  const isSleepingNow = frame.pose === "sleep";
  const isHappyActive = frame.eyeState === "happy" && !isSleepingNow;

  // Determine whether the `.riv` natively supports sleeping
  const hasNativeSleep = Boolean(bindings.isSleeping || bindings.poseNumber);
  const useStaticSleepFallback = isSleepingNow && fallbackSleep && !hasNativeSleep;

  // Graceful fallback for extended optional poses when `.riv` only implements core 4 states
  let effectivePose: CatPose = frame.pose;
  if (frame.pose === "eat" && !bindings.isEating && !bindings.poseNumber) {
    effectivePose = "sit";
  } else if (frame.pose === "play" && !bindings.isPlaying && !bindings.poseNumber) {
    effectivePose = "sit";
  } else if (frame.pose === "groom" && !bindings.isGrooming && !bindings.poseNumber) {
    effectivePose = "sit";
  } else if (frame.pose === "stretch" && !bindings.isStretching && !bindings.poseNumber) {
    effectivePose = "sit";
  }

  if (bindings.poseNumber) {
    let code: number = RIVE_POSE_CODES[effectivePose];
    if (isHappyActive && effectivePose === "sit") {
      code = RIVE_POSE_CODES.happy;
    }
    numbers[bindings.poseNumber] = code;
  }

  if (bindings.isWalking) {
    booleans[bindings.isWalking] = isWalkingNow;
  }
  if (bindings.isSleeping) {
    booleans[bindings.isSleeping] = isSleepingNow;
  }
  if (bindings.isHappy) {
    booleans[bindings.isHappy] = isHappyActive;
  }
  if (bindings.isEating) {
    booleans[bindings.isEating] = frame.pose === "eat";
  }
  if (bindings.isPlaying) {
    booleans[bindings.isPlaying] = frame.pose === "play";
  }
  if (bindings.isGrooming) {
    booleans[bindings.isGrooming] = frame.pose === "groom";
  }
  if (bindings.isStretching) {
    booleans[bindings.isStretching] = frame.pose === "stretch";
  }
  if (bindings.speed) {
    const rawSpeed = isWalkingNow ? Math.max(frame.speedNorm, frame.walkBlend) : frame.walkBlend;
    numbers[bindings.speed] = Math.max(0, Math.min(1, rawSpeed));
  }
  if (bindings.lookX) {
    numbers[bindings.lookX] = Math.max(-1, Math.min(1, frame.lookX));
  }
  if (bindings.lookY) {
    numbers[bindings.lookY] = Math.max(-1, Math.min(1, frame.lookY));
  }
  if (bindings.isDark) {
    booleans[bindings.isDark] = Boolean(options.isDark);
  }

  return {
    booleans,
    numbers,
    firePetTrigger: Boolean(options.shouldFirePetTrigger && bindings.petTrigger),
    useStaticSleepFallback,
    effectivePose,
    isHappyActive,
  };
}

/**
 * Convert CSS `#rrggbb` or `#rgb` hex color string into the unsigned 32-bit `0xAARRGGBB`
 * integer expected by Rive ViewModel color properties.
 */
export function hexToRiveColorInt(hex: string): number | null {
  const cleaned = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return ((0xff << 24) | (r << 16) | (g << 8) | b) >>> 0;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    const rgb = parseInt(cleaned, 16);
    return ((0xff << 24) | rgb) >>> 0;
  }
  return null;
}

/** Build a clean copy-pasteable TypeScript config snippet for `lib/nook/rive-manifest.ts`. */
export function serializeRiveConfigSnippet(
  slotName: string,
  config: RiveCatConfig,
): string {
  const compact: Record<string, unknown> = {
    src: config.src,
  };
  if (config.atlasUrl) compact.atlasUrl = config.atlasUrl;
  if (config.artboard) compact.artboard = config.artboard;
  if (config.stateMachine) compact.stateMachine = config.stateMachine;
  if (typeof config.scale === "number" && config.scale !== 1) compact.scale = Number(config.scale.toFixed(2));
  if (typeof config.offsetX === "number" && config.offsetX !== 0) compact.offsetX = Math.round(config.offsetX);
  if (typeof config.offsetY === "number" && config.offsetY !== 0) compact.offsetY = Math.round(config.offsetY);
  if (config.defaultFacing === -1) compact.defaultFacing = -1;
  if (config.pixelated) compact.pixelated = true;
  if (config.fallbackSleepToStatic === false) compact.fallbackSleepToStatic = false;
  if (config.inputMap && Object.keys(config.inputMap).length > 0) {
    compact.inputMap = config.inputMap;
  }
  if (config.coatBindings && Object.keys(config.coatBindings).length > 0) {
    compact.coatBindings = config.coatBindings;
  }
  return `${slotName}: ${JSON.stringify(compact, null, 2)},`;
}

export type StudyRivePreviewState = {
  pose: CatPose;
  eyeState: CatEyeState;
  dir: 1 | -1;
  speedNorm: number;
  walkBlend: number;
  lookX: number;
  lookY: number;
};
