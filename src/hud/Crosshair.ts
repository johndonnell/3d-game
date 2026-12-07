/**
 * Crosshair - Dynamic crosshair: four ticks whose gap widens while firing, and a hit marker.
 * Decorates the static #crosshair element from index.html (created if missing).
 */

import { flash } from './HUDElement';

export class Crosshair {
  private root: HTMLElement;
  private hitMarker: HTMLElement;
  private fireTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.root = document.getElementById('crosshair') ?? this.createRoot();
    this.root.innerHTML =
      '<i class="ch-t" style="--r:0deg"></i><i class="ch-t" style="--r:90deg"></i>' +
      '<i class="ch-t" style="--r:180deg"></i><i class="ch-t" style="--r:270deg"></i>' +
      '<i class="ch-dot"></i>' +
      '<span class="ch-hit"><i style="--r:45deg"></i><i style="--r:135deg"></i><i style="--r:225deg"></i><i style="--r:315deg"></i></span>';
    this.hitMarker = this.root.querySelector('.ch-hit') as HTMLElement;
  }

  private createRoot(): HTMLElement {
    const el = document.createElement('div');
    el.id = 'crosshair';
    document.body.appendChild(el);
    return el;
  }

  /** A shot was fired: widen the gap briefly (stays open while fire repeats). */
  fire(): void {
    this.root.classList.add('firing');
    if (this.fireTimer) clearTimeout(this.fireTimer);
    this.fireTimer = setTimeout(() => this.root.classList.remove('firing'), 110);
  }

  /** A shot connected; `kill` shows the heavier marker. */
  hit(kill: boolean): void {
    this.hitMarker.dataset.kill = kill ? 'true' : 'false';
    flash(
      this.hitMarker,
      [
        { opacity: 1, transform: 'scale(0.7)' },
        { opacity: 1, transform: 'scale(1)', offset: 0.25 },
        { opacity: 0, transform: `scale(${kill ? 1.5 : 1.2})` },
      ],
      kill ? 520 : 260
    );
  }

  dispose(): void {
    if (this.fireTimer) clearTimeout(this.fireTimer);
    this.root.innerHTML = '';
  }
}
