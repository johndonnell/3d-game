/**
 * ExplosionDamage - pure blast maths (no scene access), shared by the projectile
 * system and the tests.
 *
 * Distance is measured to the closest point of the target's vertical body segment
 * (feet to head), so a rocket at someone's feet counts as a direct hit.
 */

export interface BlastSpec {
  damage: number;
  radius: number;
  /** Full damage inside this distance. */
  coreRadius: number;
  /** Fraction of full damage at the edge of the radius. */
  minFraction: number;
}

/** 1 inside the core, easing down to minFraction at the radius, 0 beyond it. */
export function blastFalloff(distance: number, spec: BlastSpec): number {
  if (!(distance <= spec.radius)) return 0;
  if (distance <= spec.coreRadius) return 1;
  const t = (distance - spec.coreRadius) / Math.max(1e-6, spec.radius - spec.coreRadius);
  // Quadratic ease-out: stays high near the centre, drops off toward the edge
  const k = 1 - t * t * (0.35 + 0.65 * t);
  return spec.minFraction + (1 - spec.minFraction) * Math.max(0, k);
}

/** Distance from point p to the vertical segment x,z between y0 and y1. */
export function distanceToBody(px: number, py: number, pz: number, x: number, y0: number, y1: number, z: number): number {
  const cy = py < y0 ? y0 : py > y1 ? y1 : py;
  const dx = px - x, dy = py - cy, dz = pz - z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Damage for a target `distance` away. selfScale < 1 for the shooter's own blast. */
export function blastDamage(distance: number, spec: BlastSpec, selfScale = 1): number {
  return spec.damage * blastFalloff(distance, spec) * selfScale;
}
