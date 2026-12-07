/**
 * WeaponTextures - procedural CanvasTextures for the first-person weapons.
 *
 * Every texture is drawn once and cached. Base textures are near-white so the
 * material colour sets the value band and the texture only adds wear/detail.
 */

import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

/** Small deterministic PRNG so textures look identical on every load. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finish(key: string, c: HTMLCanvasElement, repeat: number, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

/** Brushed metal with scratches and edge-wear speckle. UVs are in metres, so repeat ~1 tile / 8 cm. */
export function getMetalTexture(): THREE.Texture {
  const hit = cache.get('metal');
  if (hit) return hit;
  const [c, g] = canvas(256, 256);
  const r = rng(7);
  g.fillStyle = '#e4e4e4';
  g.fillRect(0, 0, 256, 256);
  // Brushed streaks
  for (let i = 0; i < 260; i++) {
    const y = r() * 256;
    g.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.07)';
    g.lineWidth = 0.5 + r();
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y + (r() - 0.5) * 3);
    g.stroke();
  }
  // Scratches (bright = bare metal)
  for (let i = 0; i < 40; i++) {
    const x = r() * 256, y = r() * 256, a = r() * Math.PI, l = 6 + r() * 26;
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  // Grime speckle
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(40,40,40,${0.05 + r() * 0.1})`;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
  }
  return finish('metal', c, 12);
}

/** Matte polymer: soft mottling. */
export function getPolymerTexture(): THREE.Texture {
  const hit = cache.get('polymer');
  if (hit) return hit;
  const [c, g] = canvas(128, 128);
  const r = rng(11);
  g.fillStyle = '#ececec';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
    g.fillRect(r() * 128, r() * 128, 1, 1);
  }
  return finish('polymer', c, 14);
}

/** Grip stippling: dense raised dots. */
export function getStippleTexture(): THREE.Texture {
  const hit = cache.get('stipple');
  if (hit) return hit;
  const [c, g] = canvas(128, 128);
  const r = rng(23);
  g.fillStyle = '#f2f2f2';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 6) {
    for (let x = (y / 6) % 2 ? 3 : 0; x < 128; x += 6) {
      const ox = (r() - 0.5) * 1.5, oy = (r() - 0.5) * 1.5;
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.beginPath();
      g.arc(x + ox + 0.6, y + oy + 0.6, 1.6, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.beginPath();
      g.arc(x + ox - 0.4, y + oy - 0.4, 0.9, 0, Math.PI * 2);
      g.fill();
    }
  }
  return finish('stipple', c, 40);
}

/** Leather/fabric glove grain with seams. */
export function getGloveTexture(): THREE.Texture {
  const hit = cache.get('glove');
  if (hit) return hit;
  const [c, g] = canvas(128, 128);
  const r = rng(31);
  g.fillStyle = '#e8e8e8';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1200; i++) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.09)';
    g.fillRect(r() * 128, r() * 128, 2, 1);
  }
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.setLineDash([3, 2]);
  g.lineWidth = 1;
  for (const y of [30, 94]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(128, y);
    g.stroke();
  }
  return finish('glove', c, 10);
}

/** Text decal (transparent background). Used on a small plane on the gun side. */
export function getDecalTexture(lines: string[], color: string, accent?: string): THREE.Texture {
  const key = `decal-${lines.join('|')}-${color}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const [c, g] = canvas(256, 64);
  g.clearRect(0, 0, 256, 64);
  if (accent) {
    g.fillStyle = accent;
    g.fillRect(4, 8, 6, 48);
  }
  g.fillStyle = color;
  g.textBaseline = 'middle';
  g.font = 'bold 26px "Arial Black", Arial, sans-serif';
  g.fillText(lines[0], accent ? 18 : 6, 22);
  if (lines[1]) {
    g.font = 'bold 15px monospace';
    g.fillText(lines[1], accent ? 18 : 6, 48);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

/** Flowing energy bands for laser coils/strips (used as emissiveMap, scrolled at runtime). */
export function getEnergyTexture(): THREE.Texture {
  const hit = cache.get('energy');
  if (hit) return hit;
  const [c, g] = canvas(64, 64);
  const grad = g.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.45, '#7fe9ff');
  grad.addColorStop(0.55, '#ffffff');
  grad.addColorStop(1, '#7fe9ff');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = finish('energy', c, 1);
  t.repeat.set(4, 1);
  return t;
}

/** Star-burst muzzle flash, additive sprite. */
export function getMuzzleFlashTexture(): THREE.Texture {
  const hit = cache.get('flash');
  if (hit) return hit;
  const [c, g] = canvas(128, 128);
  const cx = 64, cy = 64;
  const r = rng(5);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.3;
    const len = 34 + r() * 28;
    g.save();
    g.translate(cx, cy);
    g.rotate(a);
    const grad = g.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, 'rgba(255,250,220,1)');
    grad.addColorStop(0.4, 'rgba(255,190,80,0.8)');
    grad.addColorStop(1, 'rgba(255,90,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, -7);
    g.lineTo(len, 0);
    g.lineTo(0, 7);
    g.closePath();
    g.fill();
    g.restore();
  }
  const core = g.createRadialGradient(cx, cy, 0, cx, cy, 26);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.5, 'rgba(255,230,160,0.7)');
  core.addColorStop(1, 'rgba(255,160,40,0)');
  g.fillStyle = core;
  g.beginPath();
  g.arc(cx, cy, 26, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('flash', t);
  return t;
}

/** Soft round glow (laser muzzle). */
export function getGlowTexture(): THREE.Texture {
  const hit = cache.get('glow');
  if (hit) return hit;
  const [c, g] = canvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(160,250,255,0.9)');
  grad.addColorStop(1, 'rgba(0,200,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('glow', t);
  return t;
}
