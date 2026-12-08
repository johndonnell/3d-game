/**
 * GruntTactics - per-bug personalities so the swarm doesn't move as one blob.
 *
 * Each grunt rolls a tactic (how it moves) and an attack style (how it shoots)
 * when it spawns. Steering is a weighted sum of: hold a preferred range,
 * orbit / strafe around the player, weave, and push away from nearby bugs.
 * Everything here is pure so it can be unit tested without a scene.
 */

export type Tactic = 'rusher' | 'flanker' | 'skirmisher' | 'sniper';
export type AttackStyle = 'single' | 'burst' | 'spread' | 'lead';

export interface Personality {
  tactic: Tactic;
  attack: AttackStyle;
  /** Multiplier on the config move speed */
  speedMul: number;
  /** Distance (m) the bug tries to hold from the player */
  preferredRange: number;
  /** Skirmishers swing between preferredRange and this */
  farRange: number;
  /** Seconds for one in-and-out skirmish cycle */
  cyclePeriod: number;
  /** +1 / -1: which way it circles */
  orbitDir: number;
  /** How strongly it circles (0..1) */
  orbitWeight: number;
  /** Seconds between orbit-direction flips (0 = never) */
  flipPeriod: number;
  weaveFreq: number;
  weaveAmp: number;
  phase: number;
  /** Multiplier on the config attack cooldown */
  cooldownMul: number;
  /** Multiplier on projectile speed */
  projectileSpeedMul: number;
}

export type Rng = () => number;

const range = (rng: Rng, a: number, b: number) => a + (b - a) * rng();
const pick = <T>(rng: Rng, items: readonly T[]): T => items[Math.min(items.length - 1, Math.floor(rng() * items.length))];

const TACTICS: readonly Tactic[] = ['rusher', 'rusher', 'rusher', 'flanker', 'flanker', 'flanker', 'skirmisher', 'skirmisher', 'sniper', 'sniper'];

const ATTACKS_FOR: Record<Tactic, readonly AttackStyle[]> = {
  rusher: ['burst', 'spread', 'spread'],
  flanker: ['single', 'lead', 'burst'],
  skirmisher: ['burst', 'single', 'spread'],
  sniper: ['lead', 'lead', 'single'],
};

/** Roll a random personality. attackRange is the config max range. */
export function rollPersonality(attackRange: number, rng: Rng = Math.random): Personality {
  const tactic = pick(rng, TACTICS);
  const attack = pick(rng, ATTACKS_FOR[tactic]);
  const orbitDir = rng() < 0.5 ? -1 : 1;
  const phase = range(rng, 0, Math.PI * 2);
  const base = {
    tactic, attack, orbitDir, phase,
    cooldownMul: range(rng, 0.8, 1.3),
    projectileSpeedMul: 1,
    cyclePeriod: 0,
    flipPeriod: 0,
  };
  const r = attackRange;
  switch (tactic) {
    case 'rusher':
      return { ...base, speedMul: range(rng, 1.15, 1.4), preferredRange: range(rng, 0.25, 0.4) * r,
        farRange: 0, orbitWeight: range(rng, 0.15, 0.35), weaveFreq: range(rng, 2.5, 4), weaveAmp: range(rng, 0.5, 0.9) };
    case 'flanker':
      return { ...base, speedMul: range(rng, 1.0, 1.2), preferredRange: range(rng, 0.5, 0.7) * r,
        farRange: 0, orbitWeight: range(rng, 0.85, 1.1), flipPeriod: range(rng, 5, 9), weaveFreq: range(rng, 1, 2), weaveAmp: 0.2 };
    case 'skirmisher':
      return { ...base, speedMul: range(rng, 1.05, 1.25), preferredRange: range(rng, 0.35, 0.45) * r,
        farRange: range(rng, 0.8, 0.9) * r, cyclePeriod: range(rng, 3, 5), orbitWeight: range(rng, 0.4, 0.6),
        weaveFreq: range(rng, 1.5, 3), weaveAmp: 0.35 };
    case 'sniper':
      return { ...base, speedMul: range(rng, 0.7, 0.85), preferredRange: range(rng, 0.8, 0.93) * r,
        farRange: 0, orbitWeight: range(rng, 0.5, 0.7), flipPeriod: range(rng, 1.8, 3.2), weaveFreq: 0.8, weaveAmp: 0.1,
        cooldownMul: range(rng, 1.1, 1.4), projectileSpeedMul: range(rng, 1.4, 1.6) };
  }
}

/** Range the bug wants right now (skirmishers dart in and out). */
export function desiredRange(p: Personality, t: number): number {
  if (p.tactic !== 'skirmisher' || p.cyclePeriod <= 0) return p.preferredRange;
  // 0 = close, 1 = far; a smooth in/out swing
  const s = 0.5 - 0.5 * Math.cos((t / p.cyclePeriod) * Math.PI * 2 + p.phase);
  return p.preferredRange + (p.farRange - p.preferredRange) * s;
}

/** Orbit direction at time t (some tactics flip back and forth). */
export function orbitDirAt(p: Personality, t: number): number {
  if (p.flipPeriod <= 0) return p.orbitDir;
  return Math.floor(t / p.flipPeriod + p.phase) % 2 === 0 ? p.orbitDir : -p.orbitDir;
}

export interface Vec2 { x: number; z: number }

export const SEPARATION_RADIUS = 2.6;

/**
 * Push-away vector from neighbours inside SEPARATION_RADIUS.
 * Stronger the closer they are; bugs sitting exactly on top get a fixed nudge.
 */
export function separation(self: Vec2, others: readonly Vec2[], tieBreak = 0, out: Vec2 = { x: 0, z: 0 }): Vec2 {
  let x = 0, z = 0;
  const r2 = SEPARATION_RADIUS * SEPARATION_RADIUS;
  for (const o of others) {
    const dx = self.x - o.x;
    const dz = self.z - o.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r2) continue;
    if (d2 < 1e-6) {
      // Stacked exactly: push out along a per-bug angle so they split
      x += Math.cos(tieBreak) * 2;
      z += Math.sin(tieBreak) * 2;
      continue;
    }
    const d = Math.sqrt(d2);
    const w = (SEPARATION_RADIUS - d) / SEPARATION_RADIUS; // 1 at contact, 0 at edge
    x += (dx / d) * w * 2;
    z += (dz / d) * w * 2;
  }
  out.x = x; out.z = z;
  return out;
}

/**
 * Desired move direction (not normalised; length ~ urgency, capped at 1.5).
 * toPlayer is player - self on the ground plane.
 */
export function steer(p: Personality, t: number, toPlayer: Vec2, sep: Vec2, out: Vec2 = { x: 0, z: 0 }): Vec2 {
  const dist = Math.sqrt(toPlayer.x * toPlayer.x + toPlayer.z * toPlayer.z);
  if (dist < 1e-4) { out.x = sep.x; out.z = sep.z; return out; }
  const fx = toPlayer.x / dist;
  const fz = toPlayer.z / dist;
  // Tangent (circle around the player)
  const dir = orbitDirAt(p, t);
  const tx = -fz * dir;
  const tz = fx * dir;

  const want = desiredRange(p, t);
  const radial = Math.max(-1, Math.min(1, (dist - want) / 3)); // + approach, - back off

  // Weave: side-to-side zig-zag on top of the orbit
  const weave = Math.sin(t * p.weaveFreq + p.phase) * p.weaveAmp;
  // Far away: mostly close the gap. Near range: mostly orbit.
  const orbit = p.orbitWeight * (1 - Math.min(1, Math.abs(radial)) * 0.6);

  let x = fx * radial + tx * (orbit + weave) + sep.x * 1.6;
  let z = fz * radial + tz * (orbit + weave) + sep.z * 1.6;
  const len = Math.sqrt(x * x + z * z);
  if (len > 1.5) { x *= 1.5 / len; z *= 1.5 / len; }
  out.x = x; out.z = z;
  return out;
}

/** Cooldown for the next shot: style cost x personality x +/-25% jitter. */
export function nextCooldown(p: Personality, base: number, rng: Rng = Math.random): number {
  const styleMul = p.attack === 'burst' ? 1.6 : p.attack === 'spread' ? 1.4 : 1;
  return base * p.cooldownMul * styleMul * range(rng, 0.75, 1.25);
}

/** Shots in one attack and the gap between them. */
export function shotPlan(style: AttackStyle): { shots: number; gap: number; pellets: number; spreadDeg: number } {
  switch (style) {
    case 'burst': return { shots: 3, gap: 0.14, pellets: 1, spreadDeg: 0 };
    case 'spread': return { shots: 1, gap: 0, pellets: 3, spreadDeg: 9 };
    default: return { shots: 1, gap: 0, pellets: 1, spreadDeg: 0 };
  }
}
