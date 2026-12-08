/**
 * Rocket flight, collision and blast damage: falloff with distance, cover blocking,
 * reduced self-damage, knockback, and swept hits on walls / floor / enemies.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { EntityManager } from '../../../src/core/EntityManager';
import { RenderSystem } from '../../../src/systems/RenderSystem';
import { ProjectileSystem, ROCKET_BLAST, ExplosionEvent } from '../../../src/systems/ProjectileSystem';
import { HealthComponent } from '../../../src/components/HealthComponent';
import { MovementComponent } from '../../../src/components/MovementComponent';
import { EntityType } from '../../../src/types';
import { Entity } from '../../../src/core/Entity';
import { blastFalloff, blastDamage, distanceToBody } from '../../../src/systems/ExplosionDamage';
import { ROCKET } from '../../../src/weapons/definitions';

describe('blast falloff', () => {
  it('is full in the core, falls monotonically, and is zero past the radius', () => {
    expect(blastFalloff(0, ROCKET_BLAST)).toBe(1);
    expect(blastFalloff(ROCKET.coreRadius, ROCKET_BLAST)).toBe(1);
    let prev = 1;
    for (let d = 1; d <= ROCKET.radius; d += 0.25) {
      const f = blastFalloff(d, ROCKET_BLAST);
      expect(f).toBeLessThanOrEqual(prev + 1e-9);
      expect(f).toBeGreaterThanOrEqual(ROCKET.minFraction - 1e-9);
      prev = f;
    }
    expect(blastFalloff(ROCKET.radius + 0.01, ROCKET_BLAST)).toBe(0);
    expect(blastFalloff(Number.NaN, ROCKET_BLAST)).toBe(0);
    expect(blastDamage(3.5, ROCKET_BLAST)).toBeLessThan(blastDamage(1.5, ROCKET_BLAST));
  });

  it('measures to the nearest point of the body, so a rocket at the feet is a direct hit', () => {
    expect(distanceToBody(0, 0, 0, 0, 0, 1.8, 0)).toBe(0);
    expect(distanceToBody(0, 3, 0, 0, 0, 1.8, 0)).toBeCloseTo(1.2);
    expect(distanceToBody(3, 1, 4, 0, 0, 1.8, 0)).toBeCloseTo(5);
  });

  it('gives the shooter 40% at the centre', () => {
    expect(blastDamage(0, ROCKET_BLAST, ROCKET.selfDamageScale)).toBeCloseTo(ROCKET.damage * 0.4);
  });
});

function makeWorld() {
  const em = new EntityManager();
  const rs = new RenderSystem();
  const level = new THREE.Group();
  level.name = 'level';
  rs.scene.add(level);
  const ps = new ProjectileSystem(em, rs);
  const events: ExplosionEvent[] = [];
  ps.onExplosion = (e) => events.push(e);
  const addBox = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz));
    m.position.set(cx, cy, cz);
    level.add(m);
    level.updateMatrixWorld(true);
  };
  const enemy = (x: number, z: number, hp = 500): Entity => {
    const e = em.createEntity(EntityType.ENEMY);
    e.position.set(x, 1, z);
    e.addComponent(new HealthComponent(hp));
    return e;
  };
  const player = em.createEntity(EntityType.PLAYER);
  player.position.set(0, 0.9, 0);
  player.addComponent(new HealthComponent(100, 0));
  player.addComponent(new MovementComponent(5, 7.5, 2.5));
  const fire = (from: THREE.Vector3, dir: THREE.Vector3) => {
    ps.addPlayerProjectile({ position: from.clone(), velocity: dir.clone().normalize().multiplyScalar(ROCKET.speed), damage: ROCKET.damage, owner: player.id }, 'primary', 'rocket-launcher');
  };
  const run = (seconds: number) => { for (let t = 0; t < seconds; t += 1 / 60) ps.update(1 / 60, player); };
  const hp = (e: Entity) => e.getComponent<HealthComponent>('HealthComponent')!.health;
  return { em, rs, ps, events, addBox, enemy, player, fire, run, hp };
}

describe('rocket projectile', () => {
  let w: ReturnType<typeof makeWorld>;
  beforeEach(() => { w = makeWorld(); });

  it('flies at ~32 m/s with a visible pooled mesh, then explodes on a wall (swept, no tunnelling)', () => {
    w.addBox(0, 2, -20, 10, 4, 0.2); // thin wall 20 m ahead
    w.fire(new THREE.Vector3(0, 1.5, -1), new THREE.Vector3(0, 0, -1));
    expect(w.ps.fx.stats.rockets).toBe(1);
    w.run(0.25);
    expect(w.events).toHaveLength(0);
    expect(w.ps.rocketsInFlight).toBe(1);
    w.run(0.6);
    expect(w.events).toHaveLength(1);
    const e = w.events[0];
    expect(e.rocket).toBe(true);
    expect(e.position.z).toBeGreaterThan(-20); // near side of the wall
    expect(e.position.z).toBeLessThan(-19.3);
    expect(w.ps.rocketsInFlight).toBe(0);
    expect(w.ps.fx.stats.rockets).toBe(0); // mesh back in the pool
  });

  it('explodes on the floor', () => {
    w.fire(new THREE.Vector3(0, 1.5, -1), new THREE.Vector3(0, -0.3, -1));
    w.run(1);
    expect(w.events).toHaveLength(1);
    expect(w.events[0].position.y).toBeLessThan(0.4);
  });

  it('hits an enemy in its path and damages the group around it with falloff', () => {
    const near = w.enemy(0, -12);
    const side = w.enemy(2.5, -12);
    const far = w.enemy(6, -12);
    const outside = w.enemy(12, -12);
    w.fire(new THREE.Vector3(0, 1.2, -1), new THREE.Vector3(0, 0, -1));
    w.run(1);
    expect(w.events).toHaveLength(1);
    const e = w.events[0];
    expect(e.position.z).toBeGreaterThan(-12.2); // stopped at the first enemy, not beyond
    const dNear = 500 - w.hp(near), dSide = 500 - w.hp(side), dFar = 500 - w.hp(far);
    expect(dNear).toBeCloseTo(ROCKET.damage, 0);
    expect(dSide).toBeGreaterThan(dFar);
    expect(dFar).toBeGreaterThan(0);
    expect(w.hp(outside)).toBe(500);
    expect(e.hits.map((h) => h.entity)).toEqual(expect.arrayContaining([near, side, far]));
    // Knockback: the side enemy was shoved away from the blast
    expect(side.position.x).toBeGreaterThan(2.5);
  });

  it('solid cover blocks the blast', () => {
    w.addBox(0, 2, -20, 10, 4, 0.2); // wall the rocket hits
    w.addBox(3, 1.5, -18.5, 0.4, 3, 3); // cover between the blast and the hidden enemy
    const hidden = w.enemy(5, -18.5);
    const open = w.enemy(-2, -18.5);
    w.fire(new THREE.Vector3(0, 1.5, -1), new THREE.Vector3(0, 0, -1));
    w.run(1);
    expect(w.events).toHaveLength(1);
    expect(w.hp(hidden)).toBe(500);
    expect(w.hp(open)).toBeLessThan(500);
  });

  it('hurts the shooter at reduced strength when close, not at all when far or behind cover', () => {
    w.addBox(0, 2, -3, 10, 4, 0.2); // wall 3 m ahead
    w.fire(new THREE.Vector3(0, 1.5, -0.5), new THREE.Vector3(0, 0, -1));
    w.run(0.3);
    const e = w.events[0];
    const d = distanceToBody(e.position.x, e.position.y, e.position.z, 0, 0, 1.8, 0);
    expect(e.playerDamage).toBeCloseTo(blastDamage(d, ROCKET_BLAST, ROCKET.selfDamageScale), 5);
    expect(e.playerDamage).toBeGreaterThan(0);
    expect(e.playerDamage).toBeLessThan(ROCKET.damage * 0.4 + 1e-6);
    expect(w.hp(w.player)).toBeCloseTo(100 - e.playerDamage, 5);

    const w2 = makeWorld();
    w2.addBox(0, 2, -20, 10, 4, 0.2);
    w2.fire(new THREE.Vector3(0, 1.5, -1), new THREE.Vector3(0, 0, -1));
    w2.run(1);
    expect(w2.events[0].playerDamage).toBe(0);
  });

  it('releases rocket meshes and stops flight sounds when cleared', () => {
    let stopped = 0;
    w.ps.onRocketLaunched = () => ({ update: () => {}, stop: () => { stopped++; } });
    w.fire(new THREE.Vector3(0, 1.5, -1), new THREE.Vector3(0, 0, -1));
    w.fire(new THREE.Vector3(1, 1.5, -1), new THREE.Vector3(0, 0, -1));
    w.run(0.1);
    expect(w.ps.fx.stats.rockets).toBe(2);
    w.ps.clear();
    expect(w.ps.fx.stats.rockets).toBe(0);
    expect(stopped).toBe(2);
  });
});
