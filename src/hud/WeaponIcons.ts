/**
 * WeaponIcons - Flat SVG weapon silhouettes (viewBox 64x32, fill: currentColor)
 */

const PISTOL = '<polygon points="6,6 55,6 58,9 58,16 37,16 34,20 27,20 23,30 13,30 17,16 6,16"/>';
const RIFLE = '<polygon points="2,12 14,11 18,9 36,9 36,6 44,6 44,9 52,9 52,7 62,7 62,11 52,11 52,13 46,13 44,16 38,16 38,28 31,28 30,16 24,16 21,20 14,20 11,17 2,17"/>';
const LASER = '<path fill-rule="evenodd" d="M4 14 10 9H24L28 6H44L48 9H60L62 12V16L58 19H46L42 22H34L32 29H24L26 22H16L10 19H4ZM30 11H44V14H30Z"/>';
const GENERIC = '<polygon points="4,10 50,10 60,14 50,18 28,18 24,26 16,26 20,18 4,18"/>';

export type WeaponIconKind = 'pistol' | 'rifle' | 'laser' | 'generic';

export function weaponIconKind(id: string | undefined, name: string | undefined): WeaponIconKind {
  const key = `${id ?? ''} ${name ?? ''}`.toLowerCase();
  if (key.includes('pistol')) return 'pistol';
  if (key.includes('machine') || key.includes('rifle')) return 'rifle';
  if (key.includes('laser')) return 'laser';
  return 'generic';
}

export function weaponIconSvg(kind: WeaponIconKind): string {
  const body = kind === 'pistol' ? PISTOL : kind === 'rifle' ? RIFLE : kind === 'laser' ? LASER : GENERIC;
  return `<svg viewBox="0 0 64 32" aria-hidden="true" fill="currentColor">${body}</svg>`;
}
