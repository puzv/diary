/* Damped harmonic spring & motion helpers inspired by guanmo-ai/ui-moments (MIT). */

export function isMotionEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export type SpringController = {
  readonly value: number[];
  set: (next: number[]) => void;
  to: (target: number[], velocity?: number[]) => void;
  stop: () => void;
};

function clampSpeed(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createSpring(
  initial: number[],
  paint: (values: number[]) => void,
): SpringController {
  let value = [...initial];
  let frame = 0;

  function stop() {
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function set(next: number[]) {
    stop();
    value = [...next];
    paint(value);
  }

  function to(target: number[], velocity: number[] = []) {
    stop();
    if (!isMotionEnabled()) {
      set(target);
      return;
    }
    const from = [...value];
    const start = performance.now();

    function tick(now: number) {
      const time = Math.max(0, now - start) / 1000;
      if (!isMotionEnabled() || time >= 0.48) {
        set(target);
        return;
      }
      const decay = Math.exp(-15 * time);
      const cos = Math.cos(13 * time);
      const sin = Math.sin(13 * time);
      value = target.map((end, index) => {
        const distance = (from[index] ?? end) - end;
        const speed = clampSpeed(velocity[index] ?? 0, -1100, 1100);
        return end + decay * (distance * cos + ((speed + 15 * distance) / 13) * sin);
      });
      paint(value);
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
  }

  return {
    get value() {
      return value;
    },
    set,
    to,
    stop,
  };
}
