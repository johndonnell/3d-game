/**
 * Rocket launcher: definition, starting loadout, magazine / reload, ammo pickups,
 * slot-4 + wheel switching in the engine, and the hand-loaded reload timeline.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRocketLauncher, ROCKET, ROCKET_LAUNCHER_ID } from '../../../src/weapons/definitions';
import { WeaponFactory } from '../../../src/weapons/WeaponFactory';
import { WeaponComponent } from '../../../src/components/WeaponComponent';
import { AmmoType, EnemyType } from '../../../src/types';
import { DropTable } from '../../../src/drops/DropTable';
import { InputSystem } from '../../../src/systems/InputSystem';
import { reloadFrame, ROCKET_RELOAD_PHASES, RELOAD_PHASES } from '../../../src/weapons/ViewModelAnimation';
import { weaponIconKind } from '../../../src/hud/WeaponIcons';
import * as THREE from 'three';

afterEach(() => vi.restoreAllMocks());

describe('rocket launcher definition', () => {
  it('is a slow single-shot rocket weapon', () => {
    const w = createRocketLauncher();
    expect(w.id).toBe(ROCKET_LAUNCHER_ID);
    expect(w.ammoType).toBe(AmmoType.ROCKET);
    expect(w.projectileSpeed).toBe(32);
    expect(w.primaryFireMode.type).toBe('single');
    expect(w.primaryFireMode.ammoPerShot).toBe(1);
    expect(w.secondaryFireMode).toBeNull();
    expect(weaponIconKind(w.id, w.name)).toBe('rocket');
  });

  it('is in slot 4 of the starting loadout with 6 reserve rockets', () => {
    const { weapons, ammunition } = WeaponFactory.createStartingLoadout();
    expect(weapons.map((w) => w.id)).toEqual(['pistol', 'machinegun', 'laser-gun', ROCKET_LAUNCHER_ID]);
    expect(ammunition.get(AmmoType.ROCKET)).toBe(6);
    expect(WeaponFactory.createWeapon('rocket-launcher')?.id).toBe(ROCKET_LAUNCHER_ID);
  });

  it('holds one rocket per tube and reloads one from the reserve in 1.1 s', () => {
    const { weapons, ammunition } = WeaponFactory.createStartingLoadout();
    const wc = new WeaponComponent(weapons, ammunition);
    wc.switchWeapon(3);
    expect(wc.getMagazineCapacity()).toBe(1);
    expect(wc.getCurrentMagazineAmmo()).toBe(1);
    expect(wc.getReloadDuration()).toBeCloseTo(1.1);

    let now = 10000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const shot = wc.firePrimary(new THREE.Vector3(), new THREE.Vector3(0, 0, -1), 'p');
    expect(shot).toHaveLength(1);
    expect(shot![0].velocity.length()).toBeCloseTo(ROCKET.speed);
    expect(wc.getCurrentMagazineAmmo()).toBe(0);
    expect(wc.getMagazineAmmoFor(ROCKET_LAUNCHER_ID)).toBe(0);

    now += 50;
    expect(wc.firePrimary(new THREE.Vector3(), new THREE.Vector3(0, 0, -1), 'p')).toBeNull(); // empty tube: starts the reload
    expect(wc.isReloading()).toBe(true);
    now += 1000;
    wc.update(0.016);
    expect(wc.isReloading()).toBe(true);
    now += 150;
    wc.update(0.016);
    expect(wc.isReloading()).toBe(false);
    expect(wc.getCurrentMagazineAmmo()).toBe(1);
    expect(wc.getAmmo(AmmoType.ROCKET)).toBe(5);
  });

  it('picks rocket ammo up from heavies and soldiers', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const heavy = DropTable.getDropsForEnemy(EnemyType.HEAVY);
    const soldier = DropTable.getDropsForEnemy(EnemyType.SOLDIER);
    expect(heavy.some((d) => d.ammoType === AmmoType.ROCKET && d.amount > 0)).toBe(true);
    expect(soldier.some((d) => d.ammoType === AmmoType.ROCKET && d.amount > 0)).toBe(true);
    const wc = new WeaponComponent([createRocketLauncher()], new Map());
    wc.addAmmo(AmmoType.ROCKET, 2);
    expect(wc.getAmmo(AmmoType.ROCKET)).toBe(2);
  });
});

describe('weapon switching input', () => {
  it('binds slot 4 to Digit4 and counts wheel notches', () => {
    const input = new InputSystem();
    expect(input.keyBindings.get('SWITCH_WEAPON_4' as never)).toBe('Digit4');
    input.handleWheel({ deltaY: 100 });
    input.handleWheel({ deltaY: 100 });
    expect(input.consumeWheel()).toBe(2);
    expect(input.consumeWheel()).toBe(0);
    input.handleWheel({ deltaY: -3, deltaMode: 1 }); // 3 lines up
    expect(input.consumeWheel()).toBe(-1);
    input.handleWheel({ deltaY: 30 }); // trackpad nudge: not a notch yet
    expect(input.consumeWheel()).toBe(0);
  });
});

describe('rocket reload timeline', () => {
  it('fetches the rocket from the hip, then pushes it into the tube and returns to the grip', () => {
    const P = ROCKET_RELOAD_PHASES;
    for (const k of Object.keys(RELOAD_PHASES) as Array<keyof typeof RELOAD_PHASES>) {
      expect(P[k][0]).toBeLessThanOrEqual(P[k][1]);
    }
    const early = reloadFrame(0.1, P);
    expect(early.hand).toMatchObject({ from: 'grip', to: 'mag' });
    const pushing = reloadFrame((P.in[0] + P.in[1]) / 2, P);
    expect(pushing.magSlide).toBeGreaterThan(0);
    expect(pushing.magSlide).toBeLessThan(1);
    expect(reloadFrame(P.seat[1], P).magSlide).toBe(0); // seated
    const end = reloadFrame(0.995, P);
    expect(end.hand.to).toBe('grip');
  });
});
