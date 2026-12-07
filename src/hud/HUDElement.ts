/**
 * HUDElement - Base class for HUD UI elements, plus small DOM helpers
 */

import { prefersReducedMotion } from './HUDStyles';

/** Create an element with a class name and optional text. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/**
 * One-shot transform/opacity animation (Web Animations API). Under
 * prefers-reduced-motion only the opacity keyframes are kept.
 */
export function flash(el: HTMLElement, keyframes: Keyframe[], duration: number): void {
  if (typeof el.animate !== 'function') return;
  const frames = prefersReducedMotion()
    ? keyframes.map(({ opacity, offset }) => ({ opacity, offset } as Keyframe))
    : keyframes;
  el.animate(frames, { duration, easing: 'ease-out' });
}

export abstract class HUDElement {
  protected container: HTMLDivElement;

  constructor() {
    this.container = document.createElement('div');
  }

  getElement(): HTMLDivElement {
    return this.container;
  }

  abstract update(data: any): void;

  dispose(): void {
    if (this.container.parentElement) {
      this.container.parentElement.removeChild(this.container);
    }
  }
}
