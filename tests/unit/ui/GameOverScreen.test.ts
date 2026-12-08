/**
 * Unit tests for the game over screen: phases, keys, buttons, stats text.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GameOverScreen, formatRunTime } from '../../../src/ui/GameOverScreen';

const STATS = { kills: 12, timeSeconds: 125.9, shotsFired: 340 };

function key(code: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { code, key: code === 'Escape' ? 'Escape' : code === 'Enter' ? 'Enter' : code.replace('Key', ''), bubbles: true, cancelable: true, ...init });
  window.dispatchEvent(e);
  return e;
}

describe('formatRunTime', () => {
  it('formats m:ss and clamps bad input', () => {
    expect(formatRunTime(0)).toBe('0:00');
    expect(formatRunTime(59.9)).toBe('0:59');
    expect(formatRunTime(125.9)).toBe('2:05');
    expect(formatRunTime(-4)).toBe('0:00');
    expect(formatRunTime(NaN)).toBe('0:00');
  });
});

describe('GameOverScreen', () => {
  let onRetry: ReturnType<typeof vi.fn>;
  let onMenu: ReturnType<typeof vi.fn>;
  let screen: GameOverScreen;

  beforeEach(() => {
    vi.useFakeTimers();
    onRetry = vi.fn();
    onMenu = vi.fn();
    screen = new GameOverScreen({ onRetry, onMenu }, { beatMs: 1000 });
  });

  afterEach(() => {
    screen.dispose();
    vi.useRealTimers();
    document.body.className = '';
  });

  it('starts hidden and mounts one overlay', () => {
    expect(screen.phase).toBe('hidden');
    expect(document.querySelectorAll('#gameover')).toHaveLength(1);
    expect(screen.getElement().getAttribute('aria-hidden')).toBe('true');
  });

  it('plays the death beat, then shows the screen with the stats', () => {
    screen.show(STATS);
    expect(screen.phase).toBe('dying');
    expect(document.body.classList.contains('go-active')).toBe(true);
    vi.advanceTimersByTime(999);
    expect(screen.phase).toBe('dying');
    vi.advanceTimersByTime(2);
    expect(screen.phase).toBe('shown');
    expect(screen.getElement().getAttribute('aria-hidden')).toBe('false');
    expect(document.activeElement?.getAttribute('data-action')).toBe('retry');
  });

  it('ignores keys and clicks during the beat', () => {
    screen.show(STATS);
    key('Enter');
    key('KeyR');
    key('Escape');
    screen.getElement().querySelector<HTMLButtonElement>('[data-action="retry"]')!.click();
    expect(onRetry).not.toHaveBeenCalled();
    expect(onMenu).not.toHaveBeenCalled();
    expect(screen.phase).toBe('dying');
  });

  it.each([['Enter'], ['KeyR']])('%s retries once and closes the screen', (code) => {
    screen.show(STATS);
    vi.advanceTimersByTime(1000);
    const e = key(code);
    expect(e.defaultPrevented).toBe(true);
    key(code); // a second press must not fire again
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onMenu).not.toHaveBeenCalled();
    expect(screen.phase).toBe('hidden');
    expect(document.body.classList.contains('go-active')).toBe(false);
  });

  it('Escape goes to the main menu', () => {
    screen.show(STATS);
    vi.advanceTimersByTime(1000);
    key('Escape');
    expect(onMenu).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
    expect(screen.phase).toBe('hidden');
  });

  it('ignores held-key repeats and modifier combos', () => {
    screen.show(STATS);
    vi.advanceTimersByTime(1000);
    key('Enter', { repeat: true });
    key('KeyR', { ctrlKey: true });
    key('KeyR', { metaKey: true });
    expect(onRetry).not.toHaveBeenCalled();
    expect(screen.phase).toBe('shown');
  });

  it('buttons call their handler', () => {
    screen.show(STATS);
    vi.advanceTimersByTime(1000);
    screen.getElement().querySelector<HTMLButtonElement>('[data-action="menu"]')!.click();
    expect(onMenu).toHaveBeenCalledTimes(1);
    screen.show(STATS);
    vi.advanceTimersByTime(1000);
    screen.getElement().querySelector<HTMLButtonElement>('[data-action="retry"]')!.click();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('Enter on the focused MAIN MENU button chooses the menu', () => {
    screen.show(STATS);
    vi.advanceTimersByTime(1000);
    const menu = screen.getElement().querySelector<HTMLButtonElement>('[data-action="menu"]')!;
    menu.focus();
    menu.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true }));
    expect(onMenu).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
  });

  it('shows the final stats (no count-up animation under fake rAF-less timers)', () => {
    screen.show(STATS);
    // Before the reveal the real numbers are already in the DOM, so it reads correctly if the beat is skipped
    const text = screen.getElement().textContent ?? '';
    expect(text).toContain('12');
    expect(text).toContain('2:05');
    expect(text).toContain('340');
    expect(text).toContain('KILLS');
    expect(text).toContain('TIME SURVIVED');
  });

  it('a second show() restarts cleanly with new numbers', () => {
    screen.show(STATS);
    vi.advanceTimersByTime(1000);
    screen.hide();
    screen.show({ kills: 3, timeSeconds: 9, shotsFired: 50 });
    expect(screen.phase).toBe('dying');
    expect(screen.getElement().textContent).toContain('0:09');
  });

  it('dispose removes the overlay and the key listener', () => {
    screen.show(STATS);
    vi.advanceTimersByTime(1000);
    screen.dispose();
    expect(document.querySelectorAll('#gameover')).toHaveLength(0);
    key('Enter');
    expect(onRetry).not.toHaveBeenCalled();
  });
});
