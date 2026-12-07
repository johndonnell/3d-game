/**
 * Unit tests for the HUD: data extraction (ammo model feature-detect), display state, combat tracking
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Entity } from '../../../src/core/Entity';
import { EntityType, AmmoType } from '../../../src/types';
import { HealthComponent } from '../../../src/components/HealthComponent';
import { WeaponComponent } from '../../../src/components/WeaponComponent';
import { createPistol } from '../../../src/weapons/definitions/Pistol';
import { HUDDataExtractor } from '../../../src/hud/HUDDataExtractor';
import { HealthDisplay, healthState } from '../../../src/hud/HealthDisplay';
import { WeaponDisplay, ammoState } from '../../../src/hud/WeaponDisplay';
import { CombatTracker } from '../../../src/hud/CombatTracker';

function makePlayer(): Entity {
  const player = new Entity('p', EntityType.PLAYER);
  player.addComponent(new HealthComponent(100, 100));
  player.addComponent(new WeaponComponent([createPistol()], new Map([[AmmoType.PISTOL, 50]])));
  return player;
}

describe('HUDDataExtractor', () => {
  it('reads magazine, reserve and capacity from the weapon component', () => {
    const player = makePlayer();
    const wc = player.getComponent<WeaponComponent>('WeaponComponent')!;
    const weapon = HUDDataExtractor.extractWeaponData(player)!;
    expect(weapon.magazine).toBe(wc.getCurrentMagazineAmmo());
    expect(weapon.magazineSize).toBe(wc.getMagazineCapacity());
    expect(weapon.reserve).toBe(weapon.ammo);
    expect(weapon.reloading).toBe(false);
    expect(HUDDataExtractor.extractHealthData(player)).toMatchObject({ current: 100, armor: 100, maxArmor: 100 });
  });

  it('reports reload state while reloading', () => {
    const player = makePlayer();
    const wc = player.getComponent<WeaponComponent>('WeaponComponent')!;
    // Empty part of the magazine so a reload is allowed
    const mag = wc.getMagazineState()!;
    mag.current = Math.max(0, mag.current - 3);
    wc.reload();
    const weapon = HUDDataExtractor.extractWeaponData(player)!;
    expect(weapon.reloading).toBe(wc.isReloading());
    expect(typeof weapon.reloadProgress).toBe('number');
  });
});

describe('HealthDisplay', () => {
  it('sets state, text and armour row from data', () => {
    const display = new HealthDisplay();
    display.update({ current: 20, max: 100, armor: 0, maxArmor: 100 });
    const el = display.getElement();
    expect(el.dataset.state).toBe('low');
    expect(el.querySelector('.hh-num')!.textContent).toBe('20');
    expect((el.querySelector('.hh-armor') as HTMLElement).hidden).toBe(false);
    expect(healthState(0.5)).toBe('warn');
  });
});

describe('WeaponDisplay', () => {
  it('shows magazine and reserve, and RELOADING', () => {
    const display = new WeaponDisplay();
    display.update({ name: 'Pistol', ammo: 60, weaponId: 'pistol', magazine: 3, reserve: 60, magazineSize: 12, reloading: true });
    const el = display.getElement();
    expect(el.querySelector('.ha-mag')!.textContent).toBe('3');
    expect(el.querySelector('.ha-res')!.textContent).toBe('60');
    expect(el.querySelector('.ha-tag')!.textContent).toBe('RELOADING');
    expect(el.dataset.state).toBe('reloading');
  });

  it('hides the reserve for a single ammo number and flags low ammo', () => {
    const display = new WeaponDisplay();
    display.update({ name: 'Pistol', ammo: 50, weaponId: 'pistol' });
    display.update({ name: 'Pistol', ammo: 5, weaponId: 'pistol' });
    const el = display.getElement();
    expect((el.querySelector('.ha-res') as HTMLElement).hidden).toBe(true);
    expect(el.dataset.state).toBe('crit');
    expect(ammoState(0, 10)).toBe('empty');
  });
});

describe('CombatTracker', () => {
  let tracker: CombatTracker;
  let player: Entity;
  let enemy: Entity;

  beforeEach(() => {
    tracker = new CombatTracker();
    player = makePlayer();
    enemy = new Entity('e1', EntityType.ENEMY);
    enemy.addComponent(new HealthComponent(30));
    enemy.position.set(0, 0, -10);
  });

  it('detects hits and kills from enemy health changes', () => {
    tracker.update([enemy], player);
    enemy.getComponent<HealthComponent>('HealthComponent')!.takeDamage(10);
    expect(tracker.update([enemy], player)).toMatchObject({ hit: true, kill: false });
    enemy.getComponent<HealthComponent>('HealthComponent')!.takeDamage(50);
    expect(tracker.update([enemy], player)).toMatchObject({ hit: true, kill: true });
    expect(tracker.update([], player).kill).toBe(false); // removal after death is not a second kill
    expect(tracker.kills).toBe(1);
  });

  it('counts an enemy that disappears while alive as a kill', () => {
    tracker.update([enemy], player);
    expect(tracker.update([], player).kill).toBe(true);
  });

  it('reports player damage with the bearing of the nearest enemy', () => {
    tracker.update([enemy], player);
    player.getComponent<HealthComponent>('HealthComponent')!.takeDamage(10);
    const frame = tracker.update([enemy], player);
    expect(frame.damaged).toBe(true);
    expect(frame.damageBearing).toBeCloseTo(0); // enemy at -Z = north
  });
});
