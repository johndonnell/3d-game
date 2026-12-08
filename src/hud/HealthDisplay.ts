/**
 * HealthDisplay - Segmented health bar with a trailing damage "ghost" and optional armour row.
 * Look and animation live in the #hud stylesheet (index.html); this only toggles
 * data attributes, transforms and text when values change.
 */

import { HUDElement, h, flash } from './HUDElement';

export interface HealthData {
  current: number;
  max: number;
  armor?: number;
  /** shield is refilling this frame */
  shieldRegen?: boolean;
  maxArmor?: number;
}

export type HealthState = 'ok' | 'warn' | 'low';

const CROSS_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/></svg>';
const SHIELD_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2 20 5v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z"/></svg>';

export function healthState(percent: number): HealthState {
  return percent > 0.6 ? 'ok' : percent > 0.3 ? 'warn' : 'low';
}

export class HealthDisplay extends HUDElement {
  private num = h('div', 'hh-num');
  private fill = h('i', 'fill');
  private ghost = h('i', 'ghost');
  private armorRow = h('div', 'hh-armor');
  private armorFill = h('i', 'fill');
  private armorNum = h('span', 'hh-armor-num');

  private lastCurrent = NaN;
  private lastPercent = 1;
  private lastArmor = NaN;
  private lastMaxArmor = NaN;

  constructor() {
    super();
    this.container.className = 'hud-health';
    this.container.dataset.state = 'ok';

    // Armour row (hidden until the entity has armour capacity)
    const shield = h('span', 'hh-armor-icon');
    shield.innerHTML = SHIELD_ICON;
    const armorBar = h('div', 'seg-bar');
    armorBar.appendChild(this.armorFill);
    this.armorRow.append(shield, armorBar, this.armorNum);
    this.armorRow.hidden = true;

    // Main panel
    const panel = h('div', 'hud-panel hh-panel');
    const inner = h('div', 'hud-unskew');
    const icon = h('div', 'hh-icon');
    icon.innerHTML = CROSS_ICON;
    const col = h('div', 'hh-col');
    const bar = h('div', 'seg-bar');
    bar.append(this.ghost, this.fill);
    col.append(h('div', 'hh-label', 'VITALS'), bar);
    inner.append(icon, this.num, col);
    panel.appendChild(inner);

    this.container.append(this.armorRow, panel);
  }

  update(data: HealthData): void {
    const max = data.max > 0 ? data.max : 1;
    const percent = Math.min(1, Math.max(0, data.current / max));

    if (data.current !== this.lastCurrent) {
      if (data.current < this.lastCurrent) {
        flash(this.num, [{ transform: 'scale(1.3)', opacity: 0.6 }, { transform: 'scale(1)', opacity: 1 }], 220);
      }
      this.lastCurrent = data.current;
      this.num.textContent = `${Math.ceil(data.current)}`;
      const scale = `scaleX(${percent})`;
      this.fill.style.transform = scale;
      this.ghost.style.transform = scale;
      if (percent !== this.lastPercent) {
        this.lastPercent = percent;
        this.container.dataset.state = healthState(percent);
      }
    }

    this.updateArmor(data.armor ?? 0, data.maxArmor ?? 0);
    const regen = data.shieldRegen ? 'on' : 'off';
    if (this.armorRow.dataset.regen !== regen) this.armorRow.dataset.regen = regen;
  }

  private updateArmor(armor: number, maxArmor: number): void {
    if (armor === this.lastArmor && maxArmor === this.lastMaxArmor) return;
    this.lastArmor = armor;
    this.lastMaxArmor = maxArmor;
    this.armorRow.hidden = maxArmor <= 0;
    if (maxArmor <= 0) return;
    this.armorFill.style.transform = `scaleX(${Math.min(1, Math.max(0, armor / maxArmor))})`;
    this.armorNum.textContent = `${Math.ceil(armor)}`;
  }
}
