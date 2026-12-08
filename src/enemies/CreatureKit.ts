/**
 * CreatureKit - one table that maps an enemy type to its model + rig functions,
 * so the engine drives every gun creature (naga, lizard) the same way.
 */

import * as THREE from 'three';
import type { CreatureInput } from './CoverBrain';
import {
  createNagaModel, updateNagaRig, triggerNagaFire, triggerNagaHit, triggerNagaDeath,
  isNagaDeathComplete, getNagaMuzzle,
} from './NagaRig';
import {
  createLizardModel, updateLizardRig, triggerLizardFire, triggerLizardHit, triggerLizardDeath,
  isLizardDeathComplete, getLizardMuzzle,
} from './LizardRig';

export interface CreatureKit {
  create(seed?: number): THREE.Group;
  update(group: THREE.Group, dt: number, input: CreatureInput): void;
  fire(group: THREE.Group): void;
  hit(group: THREE.Group): void;
  death(group: THREE.Group): void;
  deathComplete(group: THREE.Group): boolean;
  muzzle(group: THREE.Group): THREE.Object3D;
}

const kits: Record<string, CreatureKit> = {
  // Lizard gunman (pistol) takes the old HEAVY slot
  HEAVY: {
    create: createLizardModel,
    update: updateLizardRig,
    fire: triggerLizardFire,
    hit: triggerLizardHit,
    death: triggerLizardDeath,
    deathComplete: isLizardDeathComplete,
    muzzle: getLizardMuzzle,
  },
  // Naga gunner (SMG) takes the old SOLDIER slot
  SOLDIER: {
    create: createNagaModel,
    update: updateNagaRig,
    fire: triggerNagaFire,
    hit: triggerNagaHit,
    death: triggerNagaDeath,
    deathComplete: isNagaDeathComplete,
    muzzle: getNagaMuzzle,
  },
};

export function getCreatureKit(enemyType: string): CreatureKit | null {
  return kits[enemyType] ?? null;
}

/** Register a kit (used to add the lizard without touching this file's callers). */
export function registerCreatureKit(enemyType: string, kit: CreatureKit): void {
  kits[enemyType] = kit;
}
