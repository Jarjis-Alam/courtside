/**
 * d3motion.ts — Zero-dependency Spring Physics & Deterministic Easing Kit
 * Ported directly from d3motion-pro/scripts/d3motion-core.js for TypeScript + React.
 */

export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, p: number): number => a + (b - a) * p;
export const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));

// From-rest damped spring (zeta ~0.55, ~12% overshoot, normalized to 1 at p=1)
const sprRaw = (p: number): number =>
  1 - Math.exp(-6.5 * p) * (Math.cos(9.86 * p) + (6.5 / 9.86) * Math.sin(9.86 * p));
export const springEase = (p: number): number =>
  p <= 0 ? 0 : p >= 1 ? 1 : sprRaw(p) / sprRaw(1);

// Critically damped (zero overshoot, zero initial velocity — ideal for crossfades & color mixes)
export const softEase = (p: number): number => {
  const f = (q: number) => 1 - Math.exp(-7 * q) * (1 + 7 * q);
  return p <= 0 ? 0 : p >= 1 ? 1 : f(p) / f(1);
};

// Ease-out expo (small opacity reveals only)
export const expoEase = (p: number): number =>
  p <= 0 ? 0 : p >= 1 ? 1 : (1 - Math.pow(2, -10 * p)) / (1 - Math.pow(2, -10));

export type SpringConfig = {
  stiffness: number;
  damping: number;
};

export type SpringPresetName =
  | "follow"
  | "settle"
  | "soft"
  | "lead"
  | "trail"
  | "pop"
  | "fade";

export const SPRING_PRESETS: Record<SpringPresetName, SpringConfig> = {
  follow: { stiffness: 900, damping: 50 },
  settle: { stiffness: 280, damping: 22 },
  soft: { stiffness: 260, damping: 24 },
  lead: { stiffness: 620, damping: 36 },
  trail: { stiffness: 190, damping: 19 },
  pop: { stiffness: 520, damping: 16 },
  fade: { stiffness: 420, damping: 32 },
};

export interface SpringSolver {
  readonly value: number;
  readonly velocity: number;
  setTarget(next: number, overridePreset?: SpringPresetName | SpringConfig): void;
  snap(next: number): void;
  step(dt?: number): number;
  isSettled(eps?: number): boolean;
}

export function createSpring(
  initial = 0,
  preset: SpringPresetName | SpringConfig = "settle"
): SpringSolver {
  const base =
    typeof preset === "string"
      ? SPRING_PRESETS[preset] || SPRING_PRESETS.settle
      : preset;
  const cfg: SpringConfig = { stiffness: base.stiffness, damping: base.damping };
  let x = initial;
  let v = 0;
  let target = initial;

  return {
    get value() {
      return x;
    },
    get velocity() {
      return v;
    },
    setTarget(next: number, overridePreset?: SpringPresetName | SpringConfig) {
      target = next;
      if (overridePreset) {
        const c =
          typeof overridePreset === "string"
            ? SPRING_PRESETS[overridePreset]
            : overridePreset;
        if (c) {
          cfg.stiffness = c.stiffness;
          cfg.damping = c.damping;
        }
      }
    },
    snap(next: number) {
      x = next;
      target = next;
      v = 0;
    },
    step(dt = 1 / 60) {
      const clampedDt = Math.min(dt, 0.05);
      const steps = Math.max(1, Math.ceil(clampedDt / (1 / 120)));
      const h = clampedDt / steps;
      for (let i = 0; i < steps; i++) {
        const force = -cfg.stiffness * (x - target) - cfg.damping * v;
        v += force * h;
        x += v * h;
      }
      return x;
    },
    isSettled(eps = 0.001) {
      return Math.abs(x - target) < eps && Math.abs(v) < eps;
    },
  };
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
