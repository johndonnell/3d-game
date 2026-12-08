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

/** Overshooting ease-out (back-out): peaks a little above 1 and settles at exactly 1. s = 0 is a plain cubic ease-out. */
export const easeOutBack = (x: number, s = 1.2): number => {
  const u = x - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
};
/** Anticipate (small pull back), travel, then overshoot and settle. */
export const anticipate = (x: number, s = 0.9): number =>
  x < 0.5 ? 0.5 * (1 - easeOutBack(1 - 2 * x, s)) : 0.5 + 0.5 * easeOutBack(2 * x - 1, s);
/** 0 -> 1 -> 0 bump over [a, b]. */
const bump = (t: number, a: number, b: number): number => {
  const s = seg(t, a, b);
  return s > 0 && s < 1 ? Math.sin(s * Math.PI) : 0;
};

/**
 * Phase boundaries of a reload, as fractions of its duration. The support hand
 * leaves the grip, takes the magazine (or energy cell) out, swaps it, seats it,
 * works the rack part (slide / bolt catch / cell twist) and goes back to the grip.
 */
export const RELOAD_PHASES = {
  poseIn: [0.0, 0.14],
  release: [0.02, 0.08], // support fingers let go of the grip
  reach: [0.03, 0.17], // hand: grip -> magazine
  grab: [0.14, 0.2], // fingers close on the magazine
  out: [0.2, 0.3], // magazine slides out of the well
  away: [0.3, 0.42], // old magazine carried to the pouch
  back: [0.46, 0.58], // new magazine carried to the well mouth
  in: [0.58, 0.66], // slid into the well
  seat: [0.66, 0.71], // palm push; the gun jolts
  letGo: [0.7, 0.74], // fingers open off the magazine
  toRack: [0.72, 0.8], // hand: magazine -> rack part
  rackGrab: [0.77, 0.81],
  rack: [0.81, 0.9], // pull back, then snap home from RACK_PEAK of the span
  rackLetGo: [0.87, 0.9],
  home: [0.88, 0.99], // hand: rack part -> grip
  regrip: [0.94, 0.99],
  poseOut: [0.86, 1.0],
} as const;
/** Fraction of the rack span spent pulling; the rest is the snap home. */
export const RACK_PEAK = 0.6;

export type ReloadPhases = { readonly [K in keyof typeof RELOAD_PHASES]: readonly [number, number] };

/**
 * Rocket launcher: the tube is already empty, so the support hand goes straight to
 * the rocket on the hip, brings it up behind the tube, pushes it in from the rear,
 * slaps it home and returns to the front grip. (Used with GunRig.loadFromPouch,
 * which keeps the "magazine" at the pouch until `back` starts.)
 */
export const ROCKET_RELOAD_PHASES: ReloadPhases = {
  poseIn: [0.0, 0.24],
  release: [0.02, 0.07],
  reach: [0.03, 0.22], // hand: grip -> rocket at the hip
  grab: [0.18, 0.24],
  out: [0.24, 0.25],
  away: [0.25, 0.26],
  back: [0.26, 0.5], // rocket carried up behind the tube
  in: [0.5, 0.7], // pushed in from the rear
  seat: [0.7, 0.76], // palm slap; the launcher jolts
  letGo: [0.75, 0.79],
  toRack: [0.77, 0.86], // (no rack part: hand heads for the grip)
  rackGrab: [0.84, 0.86],
  rack: [0.86, 0.87],
  rackLetGo: [0.86, 0.87],
  home: [0.86, 0.97],
  regrip: [0.93, 0.99],
  poseOut: [0.78, 1.0],
};

/** What the support hand is attached to. */
export type HandAnchor = 'grip' | 'mag' | 'rack';
export type ReloadPhase = 'idle' | 'reach' | 'out' | 'swap' | 'in' | 'seat' | 'rack' | 'return';

export interface ReloadFrame {
  /** 0 = hip pose, 1 = full reload pose (gun turned to show the mag well). */
  pose: number;
  /** 0 = magazine seated, 1 = clear of the well (along the well axis). */
  magSlide: number;
  /** 0 = at the well mouth, 1 = stowed in the pouch (swap point). */
  magAway: number;
  /** 1 while the magazine is out of the gun. */
  empty: number;
  /** 0..1..0 push when the new magazine seats. */
  seat: number;
  /** Rack part travel 0..1..0: pull, then snap home. */
  rack: number;
  /** The hand's place on the rack part: follows the pull, then stays back while the part snaps home. */
  handRack: number;
  /** 1 while the bolt is held open, until the rack phase releases it. */
  boltHeld: number;
  /** 0..1..0 jolt when the rack part snaps home. */
  snap: number;
  /** Support-hand target between two anchors. blend overshoots 0..1 slightly (anticipation / overshoot). */
  hand: { from: HandAnchor; to: HandAnchor; blend: number };
  /** Support-hand fingers: 0 = open, 1 = closed on the part it holds. */
  close: number;
  phase: ReloadPhase;
}

function idleFrame(): ReloadFrame {
  return {
    pose: 0, magSlide: 0, magAway: 0, empty: 0, seat: 0, rack: 0, handRack: 0, boltHeld: 0, snap: 0,
    hand: { from: 'grip', to: 'grip', blend: 0 }, close: 1, phase: 'idle',
  };
}

/** Reload state at normalised time t (0..1). t outside the range returns the idle frame. */
export function reloadFrame(t: number, P: ReloadPhases = RELOAD_PHASES): ReloadFrame {
  if (!(t > 0 && t < 1)) return idleFrame();
  const pose = easeInOut(seg(t, P.poseIn[0], P.poseIn[1])) * (1 - easeInOut(seg(t, P.poseOut[0], P.poseOut[1])));

  const magSlide = t < P.in[0] ? easeIn(seg(t, P.out[0], P.out[1])) : 1 - easeOut(seg(t, P.in[0], P.in[1]));
  const magAway = t < P.back[0]
    ? easeInOut(seg(t, P.away[0], P.away[1]))
    : 1 - easeInOut(seg(t, P.back[0], P.back[1]));
  const empty = Math.max(magSlide, magAway > 0 ? 1 : 0);
  const seat = bump(t, P.seat[0], P.seat[1]);

  const r = seg(t, P.rack[0], P.rack[1]);
  const pulling = r < RACK_PEAK;
  const rack = r <= 0 || r >= 1 ? 0 : pulling ? easeOut(r / RACK_PEAK) : 1 - easeIn((r - RACK_PEAK) / (1 - RACK_PEAK));
  const handRack = r <= 0 ? 0 : pulling ? easeOut(r / RACK_PEAK) : 1;
  const peakT = P.rack[0] + (P.rack[1] - P.rack[0]) * RACK_PEAK;
  const boltHeld = t < peakT ? 1 : 0;
  const snap = bump(t, peakT, peakT + 0.06);

  let hand: ReloadFrame['hand'];
  if (t < P.toRack[0]) hand = { from: 'grip', to: 'mag', blend: anticipate(seg(t, P.reach[0], P.reach[1])) };
  else if (t < P.home[0]) hand = { from: 'mag', to: 'rack', blend: anticipate(seg(t, P.toRack[0], P.toRack[1])) };
  else hand = { from: 'rack', to: 'grip', blend: anticipate(seg(t, P.home[0], P.home[1])) };

  let close: number;
  if (t < P.grab[0]) close = 1 - easeInOut(seg(t, P.release[0], P.release[1]));
  else if (t < P.letGo[0]) close = easeOut(seg(t, P.grab[0], P.grab[1]));
  else if (t < P.rackGrab[0]) close = 1 - easeInOut(seg(t, P.letGo[0], P.letGo[1]));
  else if (t < P.rackLetGo[0]) close = easeOut(seg(t, P.rackGrab[0], P.rackGrab[1]));
  else if (t < P.regrip[0]) close = 1 - easeInOut(seg(t, P.rackLetGo[0], P.rackLetGo[1]));
  else close = easeOut(seg(t, P.regrip[0], P.regrip[1]));

  const phase: ReloadPhase = t < P.out[0] ? 'reach' : t < P.away[0] ? 'out' : t < P.in[0] ? 'swap'
    : t < P.seat[0] ? 'in' : t < P.toRack[0] ? 'seat' : t < P.home[0] ? 'rack' : 'return';
  return { pose, magSlide, magAway, empty, seat, rack, handRack, boltHeld, snap, hand, close, phase };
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
