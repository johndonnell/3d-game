/**
 * WeaponDisplay - Weapon name, large magazine number with small reserve, pip bar and reload state.
 *
 * Handles both ammo models:
 *  - single number (`ammo` only): shown as the big number, bar scaled to the peak seen per weapon
 *  - magazine/reserve pair (`magazine` present): big magazine number, small reserve, optional RELOADING
 */

import { HUDElement, h, flash } from './HUDElement';
import { weaponIconKind, weaponIconSvg } from './WeaponIcons';

export interface WeaponData {
  name: string;
  /** Ammunition from the ammunition map (total when there is no magazine, else the reserve). */
  ammo: number;
  weaponId?: string;
  /** Rounds in the magazine, when the weapon has one. */
  magazine?: number;
  reserve?: number;
  magazineSize?: number;
  reloading?: boolean;
  /** 0..1 when the reload exposes progress; otherwise an indeterminate sweep is shown. */
  reloadProgress?: number;
  lastFireTime?: number;
}

export type AmmoState = 'ok' | 'low' | 'crit' | 'empty';

const BAR_SEGMENTS = 20;
const BAR_WIDTH = 224;

export function ammoState(current: number, capacity: number): AmmoState {
  if (current <= 0) return 'empty';
  const ratio = capacity > 0 ? current / capacity : 1;
  return ratio <= 0.12 ? 'crit' : ratio <= 0.3 ? 'low' : 'ok';
}

export class WeaponDisplay extends HUDElement {
  private icon = h('span', 'ha-icon');
  private name = h('span', 'ha-name');
  private tag = h('span', 'ha-tag');
  private mag = h('span', 'ha-mag');
  private sep = h('span', 'ha-sep', '/');
  private reserve = h('span', 'ha-res');
  private fill = h('i', 'fill');
  private reload = h('i', 'ha-reload-fill');

  private peak = new Map<string, number>();
  private lastKey = '';
  private lastSegments = 0;
  private lastIcon = '';
  private lastName = '';
  private lastMag = NaN;
  private lastReserve = NaN;
  private lastState = '';
  private lastFill = -1;
  private lastReloading = false;
  private lastProgress = -2;

  constructor() {
    super();
    this.container.className = 'hud-ammo';

    const panel = h('div', 'hud-panel ha-panel');
    const inner = h('div', 'hud-unskew');
    const head = h('div', 'ha-head');
    head.append(this.icon, this.name, this.tag);
    const nums = h('div', 'ha-nums');
    nums.append(this.mag, this.sep, this.reserve);
    const bar = h('div', 'seg-bar ha-bar');
    bar.appendChild(this.fill);
    const reloadTrack = h('div', 'ha-reload');
    reloadTrack.appendChild(this.reload);
    inner.append(head, nums, bar, reloadTrack);
    panel.appendChild(inner);
    this.container.appendChild(panel);
    this.container.dataset.state = 'ok';
    this.setSegments(BAR_SEGMENTS, bar);
    this.bar = bar;
  }

  private bar: HTMLElement;

  private setSegments(n: number, bar: HTMLElement = this.bar): void {
    this.lastSegments = n;
    bar.style.setProperty('--seg-w', `${BAR_WIDTH / n}px`);
    bar.style.setProperty('--bar-w', `${BAR_WIDTH}px`);
  }

  update(data: WeaponData): void {
    const hasMag = data.magazine !== undefined;
    const current = hasMag ? (data.magazine as number) : data.ammo;

    // Capacity for the bar and the low-ammo threshold
    const key = data.weaponId ?? data.name;
    let capacity: number;
    if (hasMag && data.magazineSize && data.magazineSize > 0) {
      capacity = data.magazineSize;
    } else {
      capacity = Math.max(this.peak.get(key) ?? 0, current);
      this.peak.set(key, capacity);
    }

    if (data.name !== this.lastName) {
      this.lastName = data.name;
      this.name.textContent = data.name.toUpperCase();
    }
    const kind = weaponIconKind(data.weaponId, data.name);
    if (kind !== this.lastIcon) {
      this.lastIcon = kind;
      this.icon.innerHTML = weaponIconSvg(kind);
    }

    // Magazine pips: one per round for small magazines, 20 segments otherwise
    const segments = hasMag && data.magazineSize && data.magazineSize <= 40 ? data.magazineSize : BAR_SEGMENTS;
    if (segments !== this.lastSegments) this.setSegments(segments);

    const reloading = !!data.reloading;
    const state: AmmoState = ammoState(current, capacity);
    const stateKey = reloading ? 'reloading' : state;
    if (stateKey !== this.lastState) {
      this.lastState = stateKey;
      this.container.dataset.state = stateKey;
      this.tag.textContent = reloading ? 'RELOADING' : state === 'empty' ? 'EMPTY' : state === 'crit' ? 'LOW AMMO' : '';
    }

    if (current !== this.lastMag || key !== this.lastKey) {
      if (key === this.lastKey) {
        flash(this.mag, [{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 120);
      }
      this.lastMag = current;
      this.mag.textContent = `${Math.floor(current)}`;
      const ratio = capacity > 0 ? Math.min(1, current / capacity) : 0;
      if (ratio !== this.lastFill) {
        this.lastFill = ratio;
        this.fill.style.transform = `scaleX(${ratio})`;
      }
    }
    this.lastKey = key;

    if (hasMag) {
      const reserve = data.reserve ?? data.ammo;
      if (reserve !== this.lastReserve) {
        this.lastReserve = reserve;
        this.reserve.textContent = `${Math.floor(reserve)}`;
      }
    }
    this.sep.hidden = !hasMag;
    this.reserve.hidden = !hasMag;

    if (reloading !== this.lastReloading) {
      this.lastReloading = reloading;
      this.reload.parentElement!.dataset.active = reloading ? 'true' : 'false';
    }
    const progress = reloading ? (data.reloadProgress ?? -1) : -1;
    if (progress !== this.lastProgress) {
      this.lastProgress = progress;
      this.container.dataset.progress = progress >= 0 ? 'known' : 'unknown';
      this.reload.style.transform = progress >= 0 ? `scaleX(${Math.min(1, progress)})` : '';
    }
  }
}
