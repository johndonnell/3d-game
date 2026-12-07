/**
 * ObjectiveDisplay - Level objective / kill counter chip under the compass
 */

import { HUDElement, h, flash } from './HUDElement';

export interface ObjectiveData {
  type: 'eliminate_all' | 'reach_exit' | 'collect_items' | 'survive_time';
  current: number;
  target: number;
}

const TITLES: Record<ObjectiveData['type'], string> = {
  eliminate_all: 'ELIMINATE',
  reach_exit: 'REACH EXIT',
  collect_items: 'COLLECT',
  survive_time: 'SURVIVE',
};

export class ObjectiveDisplay extends HUDElement {
  private title = h('span', 'ob-title');
  private current = h('span', 'ob-current');
  private target = h('span', 'ob-target');
  private fill = h('i', 'fill');
  private lastType = '';
  private lastCurrent = NaN;
  private lastTarget = NaN;

  constructor() {
    super();
    this.container.className = 'hud-objective';
    this.container.hidden = true;
    const panel = h('div', 'hud-panel ob-panel');
    const inner = h('div', 'hud-unskew');
    const count = h('span', 'ob-count');
    count.append(this.current, h('span', 'ob-slash', '/'), this.target);
    const bar = h('div', 'ob-bar');
    bar.appendChild(this.fill);
    inner.append(this.title, count);
    panel.append(inner, bar);
    this.container.appendChild(panel);
  }

  update(data: ObjectiveData | null): void {
    if (!data) {
      this.container.hidden = true;
      return;
    }
    this.container.hidden = false;
    if (data.type !== this.lastType) {
      this.lastType = data.type;
      this.title.textContent = TITLES[data.type];
    }
    if (data.target !== this.lastTarget) {
      this.lastTarget = data.target;
      this.target.textContent = `${data.target}`;
    }
    if (data.current !== this.lastCurrent) {
      if (data.current > this.lastCurrent) {
        flash(this.current, [{ transform: 'scale(1.35)', opacity: 0.7 }, { transform: 'scale(1)', opacity: 1 }], 260);
      }
      this.lastCurrent = data.current;
      this.current.textContent = `${data.current}`;
      const ratio = data.target > 0 ? Math.min(1, data.current / data.target) : 0;
      this.fill.style.transform = `scaleX(${ratio})`;
    }
  }
}
