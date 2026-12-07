/**
 * One procedural CanvasTexture atlas shared by every effect sprite and decal.
 * Cells are 128px in a 4x2 grid; sprites tint the white/grey art with instance colour.
 */
import * as THREE from 'three';

export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 2;
const CELL = 128;

export const Cell = { Glow: 0, Star: 1, Ring: 2, Smoke: 3, Fire: 4, Hole: 5, Scorch: 6, Disc: 7 } as const;

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function radial(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, stops: Array<[number, string]>): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Fade the cell to nothing at its edge so neighbouring cells never bleed. */
function edgeMask(ctx: CanvasRenderingContext2D, c: number): void {
  ctx.globalCompositeOperation = 'destination-in';
  radial(ctx, c, c, c, [[0, '#fff'], [0.8, '#fff'], [1, 'rgba(255,255,255,0)']]);
  ctx.globalCompositeOperation = 'source-over';
}

function drawCell(ctx: CanvasRenderingContext2D, cell: number): void {
  const c = CELL / 2;
  const rand = rng(1234 + cell * 77);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, CELL, CELL);
  ctx.clip();

  switch (cell) {
    case Cell.Glow:
      radial(ctx, c, c, c, [[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,255,255,0.75)'], [0.35, 'rgba(255,255,255,0.22)'], [0.65, 'rgba(255,255,255,0.05)'], [1, 'rgba(255,255,255,0)']]);
      break;

    case Cell.Star: {
      radial(ctx, c, c, c * 0.55, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
      // Long thin rays: 4 major (axes), 4 minor (diagonals)
      for (let i = 0; i < 8; i++) {
        const major = i % 2 === 0;
        const len = c * (major ? 0.98 : 0.6);
        const w = major ? 5 : 3.5;
        ctx.save();
        ctx.translate(c, c);
        ctx.rotate((i * Math.PI) / 4);
        const g = ctx.createLinearGradient(0, 0, len, 0);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -w);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, w);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case Cell.Ring:
      radial(ctx, c, c, c, [[0, 'rgba(255,255,255,0)'], [0.6, 'rgba(255,255,255,0)'], [0.8, 'rgba(255,255,255,0.9)'], [0.86, 'rgba(255,255,255,1)'], [0.93, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']]);
      break;

    case Cell.Smoke:
    case Cell.Fire: {
      const fire = cell === Cell.Fire;
      const n = 11;
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2;
        const d = rand() * c * 0.38;
        const x = c + Math.cos(a) * d, y = c + Math.sin(a) * d;
        const r = c * (0.32 + rand() * 0.25);
        // Lit from the top-left: light centre, darker lower-right rim
        const lx = x - r * 0.25, ly = y - r * 0.3;
        const g = ctx.createRadialGradient(lx, ly, 0, x, y, r);
        if (fire) {
          g.addColorStop(0, 'rgba(255,255,235,0.95)');
          g.addColorStop(0.4, 'rgba(255,200,90,0.8)');
          g.addColorStop(0.8, 'rgba(255,90,20,0.5)');
          g.addColorStop(1, 'rgba(160,30,0,0)');
        } else {
          g.addColorStop(0, 'rgba(250,250,250,0.8)');
          g.addColorStop(0.55, 'rgba(190,190,195,0.6)');
          g.addColorStop(1, 'rgba(120,120,130,0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      edgeMask(ctx, c);
      break;
    }

    case Cell.Hole: {
      radial(ctx, c, c, c * 0.98, [[0, 'rgba(0,0,0,0.55)'], [0.5, 'rgba(0,0,0,0.3)'], [1, 'rgba(0,0,0,0)']]);
      // Short radial cracks
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 7; i++) {
        const a = rand() * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a) * c * 0.2, c + Math.sin(a) * c * 0.2);
        ctx.lineTo(c + Math.cos(a) * c * (0.4 + rand() * 0.35), c + Math.sin(a) * c * (0.4 + rand() * 0.35));
        ctx.stroke();
      }
      radial(ctx, c, c, c * 0.24, [[0, 'rgba(0,0,0,1)'], [0.8, 'rgba(0,0,0,0.95)'], [1, 'rgba(0,0,0,0)']]);
      break;
    }

    case Cell.Scorch: {
      for (let i = 0; i < 9; i++) {
        const a = rand() * Math.PI * 2;
        const d = rand() * c * 0.3;
        radial(ctx, c + Math.cos(a) * d, c + Math.sin(a) * d, c * (0.35 + rand() * 0.3), [[0, 'rgba(0,0,0,0.55)'], [0.6, 'rgba(0,0,0,0.3)'], [1, 'rgba(0,0,0,0)']]);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      for (let i = 0; i < 14; i++) {
        const a = rand() * Math.PI * 2;
        ctx.lineWidth = 1 + rand() * 2;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a) * c * 0.3, c + Math.sin(a) * c * 0.3);
        ctx.lineTo(c + Math.cos(a) * c * (0.6 + rand() * 0.35), c + Math.sin(a) * c * (0.6 + rand() * 0.35));
        ctx.stroke();
      }
      edgeMask(ctx, c);
      break;
    }

    case Cell.Disc:
    default:
      radial(ctx, c, c, c * 0.92, [[0, 'rgba(255,255,255,1)'], [0.82, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
      break;
  }
  ctx.restore();
}

export function createFxAtlas(): THREE.Texture {
  let tex: THREE.Texture;
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  let ctx: CanvasRenderingContext2D | null = null;
  if (canvas) {
    canvas.width = CELL * ATLAS_COLS;
    canvas.height = CELL * ATLAS_ROWS;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
  }
  if (canvas && ctx) {
    for (let i = 0; i < ATLAS_COLS * ATLAS_ROWS; i++) {
      ctx.save();
      ctx.translate((i % ATLAS_COLS) * CELL, Math.floor(i / ATLAS_COLS) * CELL);
      drawCell(ctx, i);
      ctx.restore();
    }
    tex = new THREE.CanvasTexture(canvas);
  } else {
    // No 2D canvas (tests / headless): a 1x1 white texel keeps the shaders valid
    tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    tex.needsUpdate = true;
  }
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}
