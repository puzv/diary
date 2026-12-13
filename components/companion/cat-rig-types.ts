export type CatPose = "sit" | "walk" | "sleep" | "eat" | "play" | "groom" | "stretch";
export type CatEyeState = "open" | "blink" | "happy";
export type CatReactionPulse = {
  kind: "pet" | "feed";
  parity: "a" | "b";
};

/**
 * Representative V2 cats upgraded to the unified 60fps seamless 15-part textured 2D skeletal rig
 * (one per art style: watercolor `journal_nuomi`, torn-paper `collage_zhituan`, crisp pixel `pixel_mantou`).
 * Remaining 7 cats keep their crisp WebP sprites until the 3-cat V2 pilot is signed off.
 */
export const RIGGED_CAT_TEMPLATE_CODES: ReadonlySet<string> = new Set([
  "journal_nuomi",
  "collage_zhituan",
  "pixel_mantou",
]);

export function isRiggedCatTemplate(templateCode: string | undefined): boolean {
  return Boolean(templateCode && RIGGED_CAT_TEMPLATE_CODES.has(templateCode));
}

export type CatRigFrame = {
  /** Monotonic animation clock in seconds (phase-offset per cat) */
  time: number;
  pose: CatPose;
  eyeState: CatEyeState;
  /** Logical facing direction (1 = right, -1 = left); never interpolates through 0 */
  dir: 1 | -1;
  /** Normalized movement speed in [0, 1] (0 = stopped, ~0.65 = stroll, 1.0 = curious trot) */
  speedNorm: number;
  /** Smoothly interpolated walk-vs-sit posture blend in [0, 1] */
  walkBlend: number;
  /** Accumulated stride phase in radians (advances strictly proportional to ground travel) */
  walkCycle: number;
  /** Vertical hop/pounce height in SVG units (>= 0) */
  hopZ: number;
  /** Damped squash-and-stretch impulse (> 0 wider/lower, < 0 taller/slimmer) */
  squash: number;
  /** Smooth eyelid closure [0..1] */
  blinkAmt: number;
  /** Independent left/right ear twitch angles in radians */
  earTwitchL: number;
  earTwitchR: number;
  /** Subtle head/eye gaze bias in [-1, 1] */
  lookX: number;
  lookY: number;
  /** Continuous progress [0..1] within active micro-actions (groom / stretch / play) */
  posePhase: number;
  /** True when resting inside the cushion hollow */
  onCushion: boolean;
  /** Accessibility flag: disables oscillatory 60fps bone loops */
  reducedMotion: boolean;
};

export type CatRigHandle = {
  apply: (frame: CatRigFrame) => void;
};
