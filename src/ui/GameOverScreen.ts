/**
 * GameOverScreen - "MISSION FAILED" overlay with run stats, RETRY and MAIN MENU.
 *
 * Plain DOM + CSS (see gameOver.css), no libraries. The engine freezes the world and plays a
 * short camera beat; this screen runs the matching beat in CSS (colour drains, red vignette),
 * then reveals the title, stats and buttons.
 *
 * Phases: hidden -> dying (beat, input ignored) -> shown (buttons and keys live) -> hidden.
 * Keys while shown: Enter or R = retry, Esc = main menu.
 */

import './gameOver.css';

export type GameOverPhase = 'hidden' | 'dying' | 'shown';

export interface GameOverStats {
  kills: number;
  timeSeconds: number;
  shotsFired: number;
}

export interface GameOverHandlers {
  onRetry(): void;
  onMenu(): void;
}

export interface GameOverOptions {
  /** Length of the death beat before the buttons appear. */
  beatMs?: number;
  /** Where to mount the overlay (default: document.body). */
  parent?: HTMLElement;
}

const DEFAULT_BEAT_MS = 1000;
const REDUCED_BEAT_MS = 350;
const COUNT_UP_MS = 800;

/** m:ss, rounded down. */
export function formatRunTime(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function reducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

interface StatRow {
  root: HTMLElement;
  value: HTMLElement;
}

export class GameOverScreen {
  private root: HTMLElement;
  private retryBtn: HTMLButtonElement;
  private menuBtn: HTMLButtonElement;
  private stats: { kills: StatRow; time: StatRow; shots: StatRow };
  private _phase: GameOverPhase = 'hidden';
  private beatTimer: ReturnType<typeof setTimeout> | null = null;
  private countFrame: number | null = null;
  private beatMs: number;

  constructor(private handlers: GameOverHandlers, options: GameOverOptions = {}) {
    this.beatMs = options.beatMs ?? DEFAULT_BEAT_MS;

    this.root = el('div');
    this.root.id = 'gameover';
    this.root.dataset.phase = 'hidden';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'go-title');
    this.root.setAttribute('aria-hidden', 'true');

    const backdrop = el('div', 'go-backdrop');
    const vignette = el('div', 'go-vignette');
    const speed = el('div', 'go-speed');
    const band = el('div', 'go-band');
    const slash = el('div', 'go-slash');
    const scan = el('div', 'go-scan');

    // Title: kicker + big word. The big word is split into letters so they can slam in one by one.
    const title = el('h1', 'go-title');
    title.id = 'go-title';
    title.setAttribute('aria-label', 'Mission failed');
    const kicker = el('span', 'go-kicker', 'MISSION');
    kicker.setAttribute('aria-hidden', 'true');
    const word = el('span', 'go-word');
    word.setAttribute('aria-hidden', 'true');
    word.dataset.text = 'FAILED';
    [...'FAILED'].forEach((ch, i) => {
      const s = el('span', 'go-letter', ch);
      s.style.setProperty('--i', String(i));
      word.appendChild(s);
    });
    title.append(kicker, word);

    const sub = el('p', 'go-sub');
    sub.append(el('span', 'go-sub-dot'), document.createTextNode('SIGNAL LOST \u2014 PILOT DOWN'));

    const row = el('div', 'go-stats');
    this.stats = {
      kills: this.makeStat('KILLS', 'cyan'),
      time: this.makeStat('TIME SURVIVED', 'pink'),
      shots: this.makeStat('SHOTS FIRED', 'orange'),
    };
    row.append(this.stats.kills.root, this.stats.time.root, this.stats.shots.root);

    const actions = el('div', 'go-actions');
    this.retryBtn = this.makeButton('retry', 'RETRY', 'ENTER', true);
    this.menuBtn = this.makeButton('menu', 'MAIN MENU', 'ESC', false);
    actions.append(this.retryBtn, this.menuBtn);

    const panel = el('div', 'go-panel');
    panel.append(title, sub, row, actions);

    this.root.append(backdrop, vignette, speed, band, slash, scan, panel);
    (options.parent ?? document.body).appendChild(this.root);

    this.root.addEventListener('click', this.onClick);
    window.addEventListener('keydown', this.onKeyDown);
  }

  get phase(): GameOverPhase {
    return this._phase;
  }

  getElement(): HTMLElement {
    return this.root;
  }

  /** Start the death beat, then reveal the screen. Calling it again restarts it. */
  show(stats: GameOverStats): void {
    this.clearTimers();
    this.setStatText(stats, false);
    this.setPhase('dying');
    document.body.classList.add('go-active');
    const beat = reducedMotion() ? Math.min(this.beatMs, REDUCED_BEAT_MS) : this.beatMs;
    this.beatTimer = setTimeout(() => {
      this.beatTimer = null;
      this.setPhase('shown');
      this.retryBtn.focus({ preventScroll: true });
      this.setStatText(stats, !reducedMotion());
    }, beat);
  }

  /** Close the screen without choosing anything (used when the choice is made elsewhere). */
  hide(): void {
    this.clearTimers();
    this.setPhase('hidden');
    document.body.classList.remove('go-active');
    // Do not leave focus on a hidden button (a later Enter or Space would press it)
    if (this.root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }

  dispose(): void {
    this.clearTimers();
    window.removeEventListener('keydown', this.onKeyDown);
    this.root.removeEventListener('click', this.onClick);
    document.body.classList.remove('go-active');
    this.root.remove();
  }

  // ------------------------------------------------------------------ internals

  private setPhase(phase: GameOverPhase): void {
    this._phase = phase;
    this.root.dataset.phase = phase;
    this.root.setAttribute('aria-hidden', phase === 'hidden' ? 'true' : 'false');
  }

  private clearTimers(): void {
    if (this.beatTimer !== null) {
      clearTimeout(this.beatTimer);
      this.beatTimer = null;
    }
    if (this.countFrame !== null) {
      cancelAnimationFrame(this.countFrame);
      this.countFrame = null;
    }
  }

  private makeStat(label: string, accent: 'cyan' | 'pink' | 'orange'): StatRow {
    const root = el('div', 'hud-panel go-stat');
    root.style.setProperty('--accent', `var(--${accent})`);
    const inner = el('div', 'hud-unskew go-stat-inner');
    const value = el('span', 'go-stat-value', '0');
    inner.append(el('span', 'go-stat-label', label), value);
    root.appendChild(inner);
    return { root, value };
  }

  private makeButton(action: 'retry' | 'menu', label: string, key: string, primary: boolean): HTMLButtonElement {
    const b = el('button', `go-btn ${primary ? 'go-btn-primary' : 'go-btn-ghost'}`);
    b.type = 'button';
    b.dataset.action = action;
    const inner = el('span', 'go-btn-inner');
    inner.append(el('span', 'go-btn-label', label), el('kbd', '', key));
    b.appendChild(inner);
    return b;
  }

  /** Write the numbers, counting up from zero when animate is true. */
  private setStatText(stats: GameOverStats, animate: boolean): void {
    const targets: Array<[HTMLElement, number, (n: number) => string]> = [
      [this.stats.kills.value, stats.kills, (n) => String(Math.round(n))],
      [this.stats.time.value, stats.timeSeconds, formatRunTime],
      [this.stats.shots.value, stats.shotsFired, (n) => String(Math.round(n))],
    ];
    if (this.countFrame !== null) {
      cancelAnimationFrame(this.countFrame);
      this.countFrame = null;
    }
    if (!animate || typeof requestAnimationFrame !== 'function') {
      for (const [node, value, fmt] of targets) node.textContent = fmt(value);
      return;
    }
    for (const [node, , fmt] of targets) node.textContent = fmt(0);
    const start = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / COUNT_UP_MS);
      const e = 1 - Math.pow(1 - t, 3);
      for (const [node, value, fmt] of targets) node.textContent = fmt(value * e);
      this.countFrame = t < 1 ? requestAnimationFrame(step) : null;
    };
    this.countFrame = requestAnimationFrame(step);
  }

  private choose(action: 'retry' | 'menu'): void {
    if (this._phase !== 'shown') return;
    this.hide();
    if (action === 'retry') this.handlers.onRetry();
    else this.handlers.onMenu();
  }

  private onClick = (e: MouseEvent): void => {
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
    const action = target?.dataset.action;
    if (action === 'retry' || action === 'menu') this.choose(action);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this._phase === 'hidden') return;
    // Keys are swallowed during the beat so a held fire or move key cannot reach a button
    if (this._phase !== 'shown' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.key === 'Escape') {
      e.preventDefault();
      this.choose('menu');
    } else if (e.code === 'KeyR' || e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      this.choose('retry');
    } else if (e.code === 'Enter' || e.key === 'Enter') {
      e.preventDefault();
      // Enter on the focused MAIN MENU button means menu; anywhere else it is the primary action
      const focused = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-action]');
      this.choose(focused?.dataset.action === 'menu' ? 'menu' : 'retry');
    }
  };
}
