/**
 * WeaponSelector - Slim weapon slots with key numbers and SVG silhouettes.
 * Fades out when idle and reappears when the active weapon changes.
 */

import { HUDElement, h } from './HUDElement';
import { Weapon } from '../weapons/Weapon';
import { weaponIconKind, weaponIconSvg } from './WeaponIcons';

export interface WeaponSelectorData {
  weapons: Weapon[];
  activeIndex: number;
}

export const SLOT_COUNT = 4;
const IDLE_MS = 2500;

export class WeaponSelector extends HUDElement {
  private slots: HTMLDivElement[] = [];
  private icons: string[] = [];
  private lastActive = -1;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    super();
    this.container.className = 'hud-wsel';
    for (let i = 0; i < SLOT_COUNT; i++) {
      const slot = h('div', 'ws-slot');
      slot.dataset.empty = 'true';
      slot.dataset.active = 'false';
      slot.appendChild(h('span', 'ws-key', `${i + 1}`));
      this.slots.push(slot);
      this.icons.push('');
      this.container.appendChild(slot);
    }
    this.wake();
  }

  /** Show the selector, then fade it after a pause. */
  private wake(): void {
    this.container.dataset.idle = 'false';
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this.container.dataset.idle = 'true';
    }, IDLE_MS);
  }

  update(data: WeaponSelectorData): void {
    for (let i = 0; i < SLOT_COUNT; i++) {
      const weapon = data.weapons[i] ?? null;
      const slot = this.slots[i];
      const kind = weapon ? weaponIconKind(weapon.id, weapon.name) : '';
      if (kind !== this.icons[i]) {
        this.icons[i] = kind;
        slot.querySelector('svg')?.remove();
        if (weapon) slot.insertAdjacentHTML('beforeend', weaponIconSvg(kind as ReturnType<typeof weaponIconKind>));
        slot.dataset.empty = weapon ? 'false' : 'true';
      }
      const active = String(i === data.activeIndex);
      if (slot.dataset.active !== active) slot.dataset.active = active;
    }

    if (data.activeIndex !== this.lastActive) {
      const first = this.lastActive === -1;
      this.lastActive = data.activeIndex;
      if (!first) this.wake();
    }
  }

  dispose(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    super.dispose();
  }
}
