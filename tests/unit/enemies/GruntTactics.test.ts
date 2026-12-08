import { describe, it, expect } from 'vitest';
import {
  rollPersonality, desiredRange, separation, steer, nextCooldown, shotPlan, orbitDirAt,
  SEPARATION_RADIUS, Personality,
} from '../../../src/enemies/GruntTactics';

/** Small deterministic RNG (mulberry32) */
function seeded(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('GruntTactics', () => {
  it('rolls a mix of tactics and attack styles across a swarm', () => {
    const rng = seeded(7);
    const swarm = Array.from({ length: 65 }, () => rollPersonality(15, rng));
    const tactics = new Set(swarm.map(p => p.tactic));
    const attacks = new Set(swarm.map(p => p.attack));
    expect(tactics.size).toBe(4);
    expect(attacks.size).toBe(4);
    // Each bug keeps a different distance and speed
    expect(new Set(swarm.map(p => p.preferredRange.toFixed(2))).size).toBeGreaterThan(40);
    expect(new Set(swarm.map(p => p.speedMul.toFixed(2))).size).toBeGreaterThan(20);
  });

  it('keeps preferred ranges inside the attack range', () => {
    const rng = seeded(3);
    for (let i = 0; i < 200; i++) {
      const p = rollPersonality(15, rng);
      expect(p.preferredRange).toBeGreaterThan(2);
      expect(p.preferredRange).toBeLessThan(15);
      for (let t = 0; t < 10; t += 0.5) expect(desiredRange(p, t)).toBeLessThan(15);
    }
  });

  it('skirmishers dart in and out over time', () => {
    const rng = seeded(11);
    let p: Personality;
    do { p = rollPersonality(15, rng); } while (p.tactic !== 'skirmisher');
    const samples = Array.from({ length: 50 }, (_, i) => desiredRange(p, (i / 50) * p.cyclePeriod));
    expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(4);
  });

  it('snipers flip strafe direction, rushers do not', () => {
    const rng = seeded(5);
    let sniper: Personality, rusher: Personality;
    do { sniper = rollPersonality(15, rng); } while (sniper.tactic !== 'sniper');
    do { rusher = rollPersonality(15, rng); } while (rusher.tactic !== 'rusher');
    const dirs = new Set(Array.from({ length: 40 }, (_, i) => orbitDirAt(sniper, i * 0.5)));
    expect(dirs.size).toBe(2);
    const rdirs = new Set(Array.from({ length: 40 }, (_, i) => orbitDirAt(rusher, i * 0.5)));
    expect(rdirs.size).toBe(1);
  });

  it('separation pushes bugs apart and ignores far ones', () => {
    const push = separation({ x: 0, z: 0 }, [{ x: 1, z: 0 }]);
    expect(push.x).toBeLessThan(0);
    const none = separation({ x: 0, z: 0 }, [{ x: SEPARATION_RADIUS + 0.1, z: 0 }]);
    expect(none.x).toBe(0);
    expect(none.z).toBe(0);
    // Exactly stacked bugs still split (different tie-break angles)
    const a = separation({ x: 0, z: 0 }, [{ x: 0, z: 0 }], 0);
    const b = separation({ x: 0, z: 0 }, [{ x: 0, z: 0 }], Math.PI);
    expect(Math.hypot(a.x, a.z)).toBeGreaterThan(0);
    expect(a.x * b.x + a.z * b.z).toBeLessThan(0);
  });

  it('closes distance when far and orbits when at range', () => {
    const p = rollPersonality(15, seeded(1));
    p.weaveAmp = 0;
    const far = steer(p, 0, { x: 0, z: 40 }, { x: 0, z: 0 });
    expect(far.z).toBeGreaterThan(0.5); // mostly toward the player
    const at = steer(p, 0, { x: 0, z: desiredRange(p, 0) }, { x: 0, z: 0 });
    expect(Math.abs(at.x)).toBeGreaterThan(Math.abs(at.z)); // mostly sideways
  });

  it('two bugs in the same spot steer apart', () => {
    const rng = seeded(9);
    const p = rollPersonality(15, rng);
    const toPlayer = { x: 0, z: 10 };
    const a = steer(p, 0, toPlayer, separation({ x: 0, z: 0 }, [{ x: 0.3, z: 0 }]));
    const b = steer(p, 0, toPlayer, separation({ x: 0.3, z: 0 }, [{ x: 0, z: 0 }]));
    expect(a.x).toBeLessThan(b.x);
  });

  it('jitters cooldowns and makes bursts / spreads cost more', () => {
    const rng = seeded(2);
    const p = rollPersonality(15, rng);
    const values = new Set(Array.from({ length: 20 }, () => nextCooldown(p, 2, rng).toFixed(3)));
    expect(values.size).toBeGreaterThan(15);
    const single = { ...p, attack: 'single' as const, cooldownMul: 1 };
    const burst = { ...p, attack: 'burst' as const, cooldownMul: 1 };
    const mid = () => 0.5;
    expect(nextCooldown(burst, 2, mid)).toBeGreaterThan(nextCooldown(single, 2, mid));
  });

  it('shot plans match their style', () => {
    expect(shotPlan('burst').shots).toBe(3);
    expect(shotPlan('spread').pellets).toBe(3);
    expect(shotPlan('single')).toMatchObject({ shots: 1, pellets: 1 });
    expect(shotPlan('lead')).toMatchObject({ shots: 1, pellets: 1 });
  });
});
