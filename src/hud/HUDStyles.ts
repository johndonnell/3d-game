/**
 * HUDStyles - Palette constants shared by HUD code. Layout and look live in the
 * `#hud` stylesheet in index.html; only values needed from script are kept here.
 */

export const HUDStyles = {
  colors: {
    cyan: '#22e6ff',
    pink: '#ff4fa8',
    orange: '#ffa229',
    danger: '#ff3b5c',
    ink: '#0a0f24',
  },
  fonts: {
    family: "'Orbitron', 'Rajdhani', 'Exo 2', 'Roboto', sans-serif",
  },
};

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
