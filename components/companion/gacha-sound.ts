import type { CatCraft } from "@/lib/nook-catalog";

const MUTED_KEY = "hachimi:gacha-muted";

let sharedAudioCtx: AudioContext | null = null;

export function readGachaMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeGachaMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
  } catch {
    // Ignore restricted storage contexts.
  }
}

function getAudioContext(muted: boolean): AudioContext | null {
  if (muted || typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockGachaAudio(muted: boolean): void {
  getAudioContext(muted);
}

/**
 * Synthesizes a tactile aluminum-foil crinkle tick whose center frequency climbs
 * smoothly as the top seal tears from left (0) to right (1).
 */
export function playFoilTearTick(progress: number, muted: boolean): void {
  const ctx = getAudioContext(muted);
  if (!ctx) return;

  const now = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * 0.032));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = Math.sin((i / len) * Math.PI);
    data[i] = (Math.random() * 2 - 1) * env;
  }

  const src = ctx.createBufferSource();
  src.buffer = buf;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1050 + Math.max(0, Math.min(1, progress)) * 1450, now);
  filter.Q.setValueAtTime(3.6, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.11, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
}

/**
 * Crisp high-frequency snap when the top foil strip tears completely free.
 */
export function playFoilTearSnap(muted: boolean): void {
  const ctx = getAudioContext(muted);
  if (!ctx) return;

  const now = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * 0.11));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
  }

  const src = ctx.createBufferSource();
  src.buffer = buf;

  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.setValueAtTime(1600, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
}

const FLIP_CHORDS: Record<CatCraft, readonly number[]> = {
  linen: [440.0, 523.25],
  paper: [523.25, 659.25, 783.99],
  silver: [659.25, 987.77, 1318.5],
  holo: [587.33, 739.99, 880.0, 1174.66],
  gold: [440.0, 554.37, 659.25, 880.0, 1318.5],
};

/**
 * Craft-specific harmonic chord triggered as the 180-degree card flip reveals the front.
 */
export function playCardFlipChime(craft: CatCraft, muted: boolean): void {
  const ctx = getAudioContext(muted);
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = FLIP_CHORDS[craft] ?? FLIP_CHORDS.paper;
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = craft === "gold" || craft === "silver" ? "triangle" : "sine";
    const t0 = now + idx * 0.055;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(craft === "gold" ? 0.09 : 0.065, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.65);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.68);
  });
}
