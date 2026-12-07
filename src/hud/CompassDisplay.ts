/**
 * CompassDisplay - Top-centre heading strip. The track is built once; updates only move it.
 */

import { HUDElement, h } from './HUDElement';

const PX_PER_DEG = 3;
const VIEW_WIDTH = 420;
const LABELS: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

export class CompassDisplay extends HUDElement {
  private track = h('div', 'cp-track');
  private readout = h('div', 'cp-readout', '000');
  private lastHeading = NaN;

  constructor() {
    super();
    this.container.className = 'hud-compass';

    // Three laps so the strip wraps seamlessly across 0/360
    let html = '';
    for (let lap = 0; lap < 3; lap++) {
      for (let deg = 0; deg < 360; deg += 15) {
        const left = (lap * 360 + deg) * PX_PER_DEG;
        const label = LABELS[deg];
        html += `<i class="cp-tick${label ? ' cp-major' : ''}" style="left:${left}px"></i>`;
        if (label) {
          html += `<b class="cp-label${deg === 0 ? ' cp-north' : ''}" style="left:${left}px">${label}</b>`;
        }
      }
    }
    this.track.innerHTML = html;

    const window_ = h('div', 'cp-window');
    window_.appendChild(this.track);
    this.container.append(window_, h('div', 'cp-pointer'), this.readout);
  }

  update(heading: number): void {
    const rounded = Math.round(heading * 4) / 4;
    if (rounded === this.lastHeading) return;
    this.lastHeading = rounded;
    const x = VIEW_WIDTH / 2 - (360 + rounded) * PX_PER_DEG;
    this.track.style.transform = `translate3d(${x}px,0,0)`;
    this.readout.textContent = String(Math.round(rounded) % 360).padStart(3, '0');
  }
}
