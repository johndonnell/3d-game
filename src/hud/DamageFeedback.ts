/**
 * DamageFeedback - Red screen-edge vignette (steady while low on health, flash on damage)
 * and directional damage arcs around the crosshair.
 */

import { HUDElement, h, flash } from './HUDElement';

const ARC_COUNT = 4;

export class DamageFeedback extends HUDElement {
  private vignette = h('div', 'hud-vignette');
  private flashLayer = h('div', 'hud-vignette hud-vignette-hit');
  private arcs: HTMLElement[] = [];
  private nextArc = 0;
  private lastLow = false;

  constructor() {
    super();
    this.container.className = 'hud-damage';
    const ring = h('div', 'hud-dmg');
    for (let i = 0; i < ARC_COUNT; i++) {
      const arc = h('i', 'dmg-arc');
      this.arcs.push(arc);
      ring.appendChild(arc);
    }
    this.container.append(this.vignette, this.flashLayer, ring);
  }

  update(lowHealth: boolean): void {
    if (lowHealth === this.lastLow) return;
    this.lastLow = lowHealth;
    this.vignette.dataset.low = String(lowHealth);
  }

  /** @param angleDeg direction of the source relative to where the player faces (0 = ahead, clockwise); null = unknown */
  damaged(angleDeg: number | null): void {
    flash(this.flashLayer, [{ opacity: 0.9 }, { opacity: 0 }], 450);
    if (angleDeg === null) return;
    const arc = this.arcs[this.nextArc];
    this.nextArc = (this.nextArc + 1) % ARC_COUNT;
    arc.style.transform = `rotate(${angleDeg}deg)`;
    flash(arc, [{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], 1400);
  }
}
