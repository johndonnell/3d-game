/**
 * CameraShake - trauma-based shake plus a recoil "punch" spring for the world camera.
 *
 * add(trauma) stacks up to 1; the shake angle grows with trauma squared, so small
 * bumps stay subtle and big blasts really rattle. punch() kicks the view up and the
 * spring returns it. Offsets are applied on top of the player's aim, never into it.
 * Pure maths (no Three.js objects), so it is unit-testable.
 */

import { stepSpring, Spring } from '../weapons/ViewModelAnimation';

/** Smooth 1D noise in [-1, 1] from a few incommensurate sines (cheap, no tables). */
function wobble(t: number, seed: number): number {
  return (Math.sin(t * 1.0 + seed) * 0.5 + Math.sin(t * 2.31 + seed * 1.7) * 0.3 + Math.sin(t * 4.67 + seed * 2.9) * 0.2);
}

export class CameraShake {
  trauma = 0;
  /** Output offsets in radians, valid after update(). */
  pitch = 0;
  yaw = 0;
  roll = 0;
  /** Scales everything (0.3 for reduced motion). */
  intensity = 1;

  private t = 0;
  private punchPitch: Spring = { x: 0, v: 0 };
  private punchYaw: Spring = { x: 0, v: 0 };

  constructor(public maxPitch = 0.07, public maxYaw = 0.06, public maxRoll = 0.08, public decay = 1.5, public frequency = 26) {}

  add(amount: number): void {
    if (amount > 0) this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Upward kick (radians per second of initial velocity) with a little random yaw. */
  punch(pitchVelocity: number, yawVelocity = 0): void {
    this.punchPitch.v += pitchVelocity;
    this.punchYaw.v += yawVelocity;
  }

  update(dt: number): void {
    this.t += dt * this.frequency;
    this.trauma = Math.max(0, this.trauma - this.decay * dt);
    stepSpring(this.punchPitch, 0, 120, 14, dt);
    stepSpring(this.punchYaw, 0, 120, 14, dt);
    const s = this.trauma * this.trauma * this.intensity;
    this.pitch = s * this.maxPitch * wobble(this.t, 1.3) + this.punchPitch.x * this.intensity;
    this.yaw = s * this.maxYaw * wobble(this.t, 7.1) + this.punchYaw.x * this.intensity;
    this.roll = s * this.maxRoll * wobble(this.t * 0.8, 3.7);
  }

  reset(): void {
    this.trauma = 0;
    this.pitch = this.yaw = this.roll = 0;
    this.punchPitch.x = this.punchPitch.v = 0;
    this.punchYaw.x = this.punchYaw.v = 0;
  }
}

/** Trauma for an explosion `distance` metres away (0 beyond `reach`). */
export function blastTrauma(distance: number, radius: number, reach = 34): number {
  if (distance >= reach) return 0;
  const near = distance <= radius ? 0.35 * (1 - distance / radius) : 0;
  const far = 1 - distance / reach;
  return Math.min(1, 0.55 * far * far + near + 0.08);
}
