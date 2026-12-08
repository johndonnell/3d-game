/**
 * HUDSystem - Manages the heads-up display overlay
 */

import * as THREE from 'three';
import { Entity } from '../core/Entity';
import { Level } from '../levels/Level';
import { HealthDisplay, healthState } from '../hud/HealthDisplay';
import { WeaponDisplay } from '../hud/WeaponDisplay';
import { WeaponSelector } from '../hud/WeaponSelector';
import { Crosshair } from '../hud/Crosshair';
import { CompassDisplay } from '../hud/CompassDisplay';
import { ObjectiveDisplay } from '../hud/ObjectiveDisplay';
import { DamageFeedback } from '../hud/DamageFeedback';
import { CombatTracker } from '../hud/CombatTracker';
import { HUDDataExtractor } from '../hud/HUDDataExtractor';
import { h } from '../hud/HUDElement';

/** Read-only world access for the compass, objective tracker and hit detection. */
export interface HUDWorldSource {
  getLevel(): Level | null;
  getEnemies(): Entity[];
  getCamera(): THREE.Camera;
}

export class HUDSystem {
  private container: HTMLDivElement;
  private healthDisplay: HealthDisplay;
  private weaponDisplay: WeaponDisplay;
  private weaponSelector: WeaponSelector;
  private crosshair: Crosshair | null = null;
  private compass = new CompassDisplay();
  private objective = new ObjectiveDisplay();
  private damageFeedback = new DamageFeedback();
  private combat = new CombatTracker();
  private world: HUDWorldSource | null = null;
  private lastFireTime = 0;
  private heading = 0;

  constructor() {
    this.container = this.createContainer();
    this.healthDisplay = new HealthDisplay();
    this.weaponDisplay = new WeaponDisplay();
    this.weaponSelector = new WeaponSelector();

    const top = h('div', 'hud-top');
    top.append(this.compass.getElement(), this.objective.getElement());

    this.container.append(
      this.damageFeedback.getElement(),
      top,
      this.healthDisplay.getElement(),
      this.weaponSelector.getElement(),
      this.weaponDisplay.getElement()
    );
  }

  private createContainer(): HTMLDivElement {
    const container = document.createElement('div');
    container.id = 'hud';
    return container;
  }

  /** Optional: enables compass, objective tracker, hit markers and damage direction. */
  setWorldSource(source: HUDWorldSource): void {
    this.world = source;
  }

  initialize(): void {
    document.body.appendChild(this.container);
    this.crosshair = new Crosshair();
  }

  update(player: Entity | null): void {
    if (!player) {
      return;
    }

    const healthData = HUDDataExtractor.extractHealthData(player);
    if (healthData) {
      this.healthDisplay.update(healthData);
      const max = healthData.max > 0 ? healthData.max : 1;
      this.damageFeedback.update(healthState(healthData.current / max) === 'low' && healthData.current > 0);
    }

    const weaponData = HUDDataExtractor.extractWeaponData(player);
    if (weaponData) {
      this.weaponDisplay.update(weaponData);
      if (weaponData.lastFireTime !== undefined && weaponData.lastFireTime !== this.lastFireTime) {
        this.lastFireTime = weaponData.lastFireTime;
        this.crosshair?.fire();
      }
    }

    const selectorData = HUDDataExtractor.extractWeaponSelectorData(player);
    if (selectorData) {
      this.weaponSelector.update(selectorData);
    }

    if (this.world) {
      this.updateWorld(player, this.world);
    }
  }

  private updateWorld(player: Entity, world: HUDWorldSource): void {
    this.heading = HUDDataExtractor.extractHeading(world.getCamera());
    this.compass.update(this.heading);

    const frame = this.combat.update(world.getEnemies(), player);
    if (frame.hit) this.crosshair?.hit(frame.kill);
    if (frame.damaged) {
      const relative = frame.damageBearing === null ? null : frame.damageBearing - this.heading;
      this.damageFeedback.damaged(relative);
    }

    this.objective.update(
      HUDDataExtractor.extractObjectiveData(world.getLevel(), this.combat.kills, this.combat.totalSeen)
    );
  }

  /** Enemies the player has killed this run (from the combat tracker). */
  getKills(): number {
    return this.combat.kills;
  }

  /** New run: kill counter and hit tracking start from zero. */
  reset(): void {
    this.combat = new CombatTracker();
    this.lastFireTime = 0;
  }

  dispose(): void {
    this.healthDisplay.dispose();
    this.weaponDisplay.dispose();
    this.weaponSelector.dispose();
    this.compass.dispose();
    this.objective.dispose();
    this.damageFeedback.dispose();
    this.crosshair?.dispose();

    if (this.container.parentElement) {
      this.container.parentElement.removeChild(this.container);
    }
  }
}
