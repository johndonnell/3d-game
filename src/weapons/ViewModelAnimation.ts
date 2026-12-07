/**
 * ViewModelAnimation - pure, dt-driven animation maths for the first-person weapon.
 * No Three.js scene objects here, so it is unit-testable.
 */

export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Normalised position of t inside [a, b]. */
export const seg = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));
export const easeInOut = (x: number): number => x * x * (3 - 2 * x);
export const easeOut = (x: number): number => 1 - (1 - x) * (1 - x);
export const easeIn = (x: number): number => x * x;

/** Phase boundaries of a reload, as fractions of its duration. */
export const RELOAD_PHASES = {
  poseIn: [0.0, 0.16],
  magOut: [0.1, 0.3],
  handToMag: [0.16, 0.3],
  magIn: [0.44, 0.66],
  handBack: [0.66, 0.78],
  rack: [0.7, 0.86],
  poseOut: [0.84, 1.0],
} as const;

export interface ReloadFrame {
  /** 0 = hip pose, 1 = full reload pose (gun rolled to show the mag well). */
  pose: number;
  /** 0 = magazine seated, 1 = fully out of the gun. */
  mag: number;
  /** 0 = support hand at rest, 1 = support hand on the magazine. */
  hand: number;
  /** 0..1..0 slide / charging-handle pull. */
  rack: number;
  /** Short jolt when the new magazine seats. */
  seat: number;
  phase: 'idle' | 'mag-out' | 'mag-in' | 'rack' | 'finish';
}

/** Reload pose at normalised time t (0..1). t outside the range returns the idle frame. */
export function reloadFrame(t: number): ReloadFrame {
  if (t <= 0 || t >= 1) return { pose: 0, mag: 0, hand: 0, rack: 0, seat: 0, phase: 'idle' };
  const P = RELOAD_PHASES;
  const pose = easeInOut(seg(t, P.poseIn[0], P.poseIn[1])) * (1 - easeInOut(seg(t, P.poseOut[0], P.poseOut[1])));
  const out = easeIn(seg(t, P.magOut[0], P.magOut[1]));
  const ins = easeOut(seg(t, P.magIn[0], P.magIn[1]));
  const mag = t < P.magIn[0] ? out : 1 - ins;
  const hand = easeInOut(seg(t, P.handToMag[0], P.handToMag[1])) * (1 - easeInOut(seg(t, P.handBack[0], P.handBack[1])));
  const r = seg(t, P.rack[0], P.rack[1]);
  // Fast pull, snap release
  const rack = r < 0.55 ? easeOut(r / 0.55) : 1 - easeIn((r - 0.55) / 0.45);
  const s = seg(t, P.magIn[1], P.magIn[1] + 0.06);
  const seat = s > 0 && s < 1 ? Math.sin(s * Math.PI) : 0;
  const phase = t < P.magIn[0] ? 'mag-out' : t < P.magIn[1] ? 'mag-in' : t < P.rack[1] ? 'rack' : 'finish';
  return { pose, mag, hand, rack, seat, phase };
}

/**
 * Tracks one reload: dt-driven timer with a callback-free API.
 * start() refuses while already running.
 */
export class ReloadTimer {
  private elapsed = 0;
  private duration = 0;
  private running = false;

  start(duration: number): boolean {
    if (this.running || duration <= 0) return false;
    this.running = true;
    this.duration = duration;
    this.elapsed = 0;
    return true;
  }

  cancel(): void {
    this.running = false;
    this.elapsed = 0;
  }

  /** Advance; returns true on the frame the reload finishes. */
  update(dt: number): boolean {
    if (!this.running) return false;
    this.elapsed += dt;
    if (this.elapsed >= this.duration) {
      this.running = false;
      this.elapsed = 0;
      return true;
    }
    return false;
  }

  get active(): boolean {
    return this.running;
  }

  /** Normalised progress 0..1 (0 when idle). */
  get t(): number {
    return this.running ? this.elapsed / this.duration : 0;
  }
}

/** Damped spring state. */
export interface Spring {
  x: number;
  v: number;
}

/**
 * Advance a damped spring toward target. Sub-stepped so the result does not
 * depend on frame rate (stable up to dt = 0.1 s).
 */
export function stepSpring(s: Spring, target: number, stiffness: number, damping: number, dt: number): void {
  const h = 1 / 240;
  let left = Math.min(dt, 0.1);
  while (left > 1e-6) {
    const step = Math.min(h, left);
    const a = -stiffness * (s.x - target) - damping * s.v;
    s.v += a * step;
    s.x += s.v * step;
    left -= step;
  }
}

/** Frame-rate independent exponential smoothing factor. */
export function damp(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

/** Weapon-switch state: lower the old gun, swap, raise the new one. */
export class SwitchState {
  /** 1 = fully raised, 0 = fully lowered. */
  equip = 0;
  private pending: string | null = null;
  private lowering = false;

  constructor(public lowerTime = 0.16, public raiseTime = 0.3) {}

  /**
   * Begin switching to id (current = the id now in hand). Returns false when
   * nothing changes. Asking for the gun already in hand while lowering cancels.
   */
  request(id: string, current: string): boolean {
    if (id === current) {
      if (!this.lowering) return false;
      this.lowering = false;
      this.pending = null;
      return true;
    }
    if (this.pending === id) return false;
    this.pending = id;
    this.lowering = true;
    return true;
  }

  /** Advance; returns the id to swap to on the frame the old gun is fully lowered. */
  update(dt: number): string | null {
    if (this.lowering) {
      this.equip = Math.max(0, this.equip - dt / this.lowerTime);
      if (this.equip <= 0) {
        this.lowering = false;
        const id = this.pending;
        this.pending = null;
        return id;
      }
      return null;
    }
    this.equip = Math.min(1, this.equip + dt / this.raiseTime);
    return null;
  }

  get switching(): boolean {
    return this.lowering || this.equip < 1;
  }
}
