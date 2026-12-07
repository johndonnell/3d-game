/**
 * LevelArt - Procedural textures and set dressing for the facility levels.
 *
 * Everything is generated in code (canvas textures + simple geometry), so no
 * external assets are needed. Rules that keep gameplay intact:
 * - Decoration is merged into a few large BufferGeometry meshes. They are NOT
 *   BoxGeometry, so player/enemy collision and wall-crawl pathfinding ignore them.
 * - Solid props (pillars, crates) are real BoxGeometry meshes, so they block
 *   movement and act as cover, like walls.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------------------
// Deterministic random (same look every load)
// ---------------------------------------------------------------------------
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Canvas textures
// ---------------------------------------------------------------------------
function makeCanvas(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

function toTexture(ctx: CanvasRenderingContext2D | null): THREE.Texture | null {
  if (!ctx) return null;
  const tex = new THREE.CanvasTexture(ctx.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Soft painterly grime: low-alpha blotches. */
function grime(ctx: CanvasRenderingContext2D, rng: () => number, count: number, color: string): void {
  const { width, height } = ctx.canvas;
  for (let i = 0; i < count; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const r = 8 + rng() * 40;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/** Floor: 4m x 4m of 1m concrete tiles with grout and wear. */
function createFloorTexture(): THREE.Texture | null {
  const ctx = makeCanvas(512, 512);
  if (!ctx) return null;
  const rng = makeRng(7);
  const tile = 128;
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const v = Math.floor(160 + rng() * 18);
      ctx.fillStyle = `rgb(${v},${v - 4},${v - 14})`;
      ctx.fillRect(tx * tile, ty * tile, tile, tile);
      // Bevel: light top-left, dark bottom-right
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(tx * tile, ty * tile, tile, 4);
      ctx.fillRect(tx * tile, ty * tile, 4, tile);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(tx * tile, ty * tile + tile - 5, tile, 5);
      ctx.fillRect(tx * tile + tile - 5, ty * tile, 5, tile);
    }
  }
  // One metal access plate per texture
  ctx.fillStyle = '#7d8294';
  ctx.fillRect(268, 268, 104, 104);
  ctx.strokeStyle = '#4b4f60';
  ctx.lineWidth = 4;
  ctx.strokeRect(270, 270, 100, 100);
  ctx.fillStyle = '#4b4f60';
  for (const [x, y] of [[280, 280], [360, 280], [280, 360], [360, 360]]) {
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 6; i++) ctx.fillRect(290, 296 + i * 10, 60, 4);
  grime(ctx, rng, 40, 'rgba(60,50,40,0.10)');
  // Grout lines
  ctx.fillStyle = '#5a5650';
  for (let i = 0; i <= 4; i++) {
    ctx.fillRect(i * tile - 2, 0, 4, 512);
    ctx.fillRect(0, i * tile - 2, 512, 4);
  }
  return toTexture(ctx);
}

/** Wall: 4m wide x full wall height. Base band, panels, seams, rivets. */
function createWallTexture(): THREE.Texture | null {
  const W = 512;
  const H = 640; // 5m tall wall -> 128 px/m
  const ctx = makeCanvas(W, H);
  if (!ctx) return null;
  const rng = makeRng(11);
  const m = (meters: number) => H - meters * 128; // y from floor height

  // Body with a soft top-to-bottom gradient (fake ambient occlusion)
  const body = ctx.createLinearGradient(0, 0, 0, H);
  body.addColorStop(0, '#a3a9c2');
  body.addColorStop(1, '#7c829c');
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, W, H);

  // Upper band (above 3.4m)
  ctx.fillStyle = '#8c92ad';
  ctx.fillRect(0, 0, W, m(3.4));

  // Lower armour band (0 - 1.1m)
  ctx.fillStyle = '#5a5f78';
  ctx.fillRect(0, m(1.1), W, H - m(1.1));
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, m(1.1), W, 4);

  // Inset panels between 1.1m and 3.4m (two per 4m)
  for (let i = 0; i < 2; i++) {
    const x = i * 256 + 18;
    const y = m(3.25);
    const w = 220;
    const h = m(1.25) - y;
    ctx.fillStyle = '#9aa0ba';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x, y, w, 3);
    ctx.fillRect(x, y, 3, h);
    ctx.fillStyle = 'rgba(20,20,40,0.25)';
    ctx.fillRect(x, y + h - 4, w, 4);
    ctx.fillRect(x + w - 4, y, 4, h);
    // Vent grille on the first panel
    if (i === 0) {
      ctx.fillStyle = '#4b4f63';
      for (let s = 0; s < 7; s++) ctx.fillRect(x + 50, y + 40 + s * 12, 120, 5);
    }
    // Stencil block on the second panel
    if (i === 1) {
      ctx.fillStyle = 'rgba(40,44,70,0.55)';
      ctx.fillRect(x + 30, y + h - 70, 70, 22);
      ctx.fillRect(x + 110, y + h - 70, 30, 22);
    }
  }

  // Vertical seams every 2m
  for (let i = 0; i <= 2; i++) {
    const x = i * 256;
    ctx.fillStyle = '#3e4256';
    ctx.fillRect(x - 3, 0, 6, H);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(x + 3, 0, 2, H);
  }
  // Horizontal seams
  for (const y of [m(3.4), m(1.1)]) {
    ctx.fillStyle = '#3e4256';
    ctx.fillRect(0, y - 3, W, 5);
  }
  // Rivets along seams
  ctx.fillStyle = '#4a4e63';
  for (let i = 0; i < 2; i++) {
    for (let r = 0; r < 4; r++) {
      const y = m(1.1) + 20 + r * 30;
      ctx.beginPath();
      ctx.arc(i * 256 + 14, y, 4, 0, Math.PI * 2);
      ctx.arc(i * 256 + 242, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  grime(ctx, rng, 30, 'rgba(40,30,30,0.08)');
  // Dirt gathering at the floor
  const dirt = ctx.createLinearGradient(0, H - 60, 0, H);
  dirt.addColorStop(0, 'rgba(30,25,20,0)');
  dirt.addColorStop(1, 'rgba(30,25,20,0.35)');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, H - 60, W, 60);
  return toTexture(ctx);
}

/** Yellow/black hazard stripes. */
function createHazardTexture(): THREE.Texture | null {
  const ctx = makeCanvas(256, 64);
  if (!ctx) return null;
  ctx.fillStyle = '#f2c230';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1e1e28';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 24, 64);
    ctx.lineTo(x + 88, 0);
    ctx.lineTo(x + 64, 0);
    ctx.closePath();
    ctx.fill();
  }
  grime(ctx, makeRng(3), 12, 'rgba(0,0,0,0.15)');
  return toTexture(ctx);
}

/** Sci-fi supply crate face. */
function createCrateTexture(): THREE.Texture | null {
  const ctx = makeCanvas(256, 256);
  if (!ctx) return null;
  ctx.fillStyle = '#c96a3a';
  ctx.fillRect(0, 0, 256, 256);
  // Frame
  ctx.fillStyle = '#5b5f70';
  ctx.fillRect(0, 0, 256, 22);
  ctx.fillRect(0, 234, 256, 22);
  ctx.fillRect(0, 0, 22, 256);
  ctx.fillRect(234, 0, 22, 256);
  // Ribs
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let x = 44; x < 234; x += 34) ctx.fillRect(x, 22, 6, 212);
  // Label
  ctx.fillStyle = '#efe7d6';
  ctx.fillRect(70, 100, 116, 56);
  ctx.fillStyle = '#2a2a35';
  ctx.fillRect(80, 112, 60, 10);
  ctx.fillRect(80, 130, 90, 8);
  ctx.fillRect(150, 112, 26, 10);
  grime(ctx, makeRng(5), 14, 'rgba(40,20,10,0.15)');
  return toTexture(ctx);
}

function repeated(base: THREE.Texture | null, rx: number, ry: number): THREE.Texture | null {
  if (!base) return null;
  const t = base.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------------------
// Public builder
// ---------------------------------------------------------------------------
export class LevelArt {
  private floorTex = createFloorTexture();
  private wallTex = createWallTexture();
  private hazardTex = createHazardTexture();
  private crateTex = createCrateTexture();

  private floorMats = new Map<string, THREE.Material>();
  private wallMats = new Map<string, THREE.Material>();
  private crateMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.crateTex ?? null });

  // Decoration buckets, merged into one mesh per material at the end
  private decor = new Map<string, { material: THREE.Material; geos: THREE.BufferGeometry[] }>();

  private trimMat = new THREE.MeshStandardMaterial({ color: 0x3f4459 });
  private metalMat = new THREE.MeshStandardMaterial({ color: 0x80869c });
  private pipeMat = new THREE.MeshStandardMaterial({ color: 0x6f8a9a });
  private hazardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: this.hazardTex ?? null,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  constructor(private wallHeight: number) {}

  floorMaterial(width: number, depth: number): THREE.Material {
    const key = `${width}x${depth}`;
    let mat = this.floorMats.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: this.floorTex ? 0xffffff : 0x9a968c,
        map: repeated(this.floorTex, width / 4, depth / 4),
      });
      this.floorMats.set(key, mat);
    }
    return mat;
  }

  wallMaterial(width: number, depth: number, height: number = this.wallHeight): THREE.Material {
    const length = Math.max(width, depth);
    const key = `${length}x${height}`;
    let mat = this.wallMats.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: this.wallTex ? 0xffffff : 0x6b7088,
        map: repeated(this.wallTex, Math.max(0.25, length / 4), height / 5),
      });
      this.wallMats.set(key, mat);
    }
    return mat;
  }

  private addDecor(key: string, material: THREE.Material, geo: THREE.BufferGeometry, matrix: THREE.Matrix4): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    let bucket = this.decor.get(key);
    if (!bucket) {
      bucket = { material, geos: [] };
      this.decor.set(key, bucket);
    }
    bucket.geos.push(g);
  }

  private box(key: string, material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number): void {
    const geo = new THREE.BoxGeometry(w, h, d);
    this.addDecor(key, material, geo, new THREE.Matrix4().makeTranslation(x, y, z));
    geo.dispose();
  }

  private glowMaterial(color: number): THREE.Material {
    return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2 });
  }

  /** Baseboard, top cap and a glowing light strip on a wall. */
  decorateWall(x: number, z: number, width: number, depth: number, accent: number, height: number = this.wallHeight): void {
    const h = height;
    const alongX = width >= depth;
    const long = alongX ? width : depth;
    const thin = alongX ? depth : width;
    const dims = (l: number, t: number): [number, number] => (alongX ? [l, t] : [t, l]);

    let [w, d] = dims(long + 0.02, thin + 0.16);
    this.box('trim', this.trimMat, w, 0.32, d, x, 0.16, z);
    [w, d] = dims(long + 0.06, thin + 0.22);
    this.box('trim', this.trimMat, w, 0.2, d, x, h + 0.02, z);

    if (long >= 6) {
      [w, d] = dims(long * 0.8, thin + 0.06);
      this.box(`glow-${accent}`, this.glowMaterial(accent), w, 0.07, d, x, 3.55, z);
      [w, d] = dims(long * 0.8 + 0.1, thin + 0.03);
      this.box('metal', this.metalMat, w, 0.16, d, x, 3.55, z);
      if (h >= 9) {
        [w, d] = dims(long * 0.8, thin + 0.06);
        this.box(`glow-${accent}`, this.glowMaterial(accent), w, 0.07, d, x, h - 1.4, z);
        [w, d] = dims(long * 0.8 + 0.1, thin + 0.03);
        this.box('metal', this.metalMat, w, 0.16, d, x, h - 1.4, z);
      }
    }
  }

  /** Doorway: side posts, a lintel with a light, and hazard stripes on the floor. */
  addDoorway(x: number, z: number, axis: 'x' | 'z', width: number, accent: number): void {
    const h = this.wallHeight;
    // axis = direction you walk through the door
    const across = axis === 'z' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    for (const side of [-1, 1]) {
      const px = x + across.x * side * (width / 2 + 0.12);
      const pz = z + across.z * side * (width / 2 + 0.12);
      const [w, d] = axis === 'z' ? [0.3, 0.9] : [0.9, 0.3];
      this.box('trim', this.trimMat, w, h, d, px, h / 2, pz);
    }
    const [lw, ld] = axis === 'z' ? [width + 0.6, 0.9] : [0.9, width + 0.6];
    this.box('trim', this.trimMat, lw, 0.7, ld, x, h - 0.35, z);
    const [gw, gd] = axis === 'z' ? [width * 0.7, 0.95] : [0.95, width * 0.7];
    this.box(`glow-${accent}`, this.glowMaterial(accent), gw, 0.08, gd, x, h - 0.72, z);

    // Floor hazard stripe
    const plane = new THREE.PlaneGeometry(width, 0.6);
    const m = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    if (axis === 'x') m.premultiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
    m.premultiply(new THREE.Matrix4().makeTranslation(x, 0.012, z));
    this.addDecor('hazard', this.hazardMat, plane, m);
    plane.dispose();
  }

  /** Corridor: overhead beams and a pipe run along one wall. */
  decorateCorridor(x: number, z: number, axis: 'x' | 'z', length: number, width: number): void {
    const h = this.wallHeight;
    const n = Math.floor(length / 4);
    for (let i = 1; i < n; i++) {
      const t = -length / 2 + i * 4;
      const bx = axis === 'x' ? x + t : x;
      const bz = axis === 'z' ? z + t : z;
      const [w, d] = axis === 'z' ? [width + 0.5, 0.35] : [0.35, width + 0.5];
      this.box('metal', this.metalMat, w, 0.45, d, bx, h - 0.25, bz);
    }
    // Two pipes along the +side wall
    const side = width / 2 - 0.22;
    for (const [yy, r] of [[2.9, 0.09], [3.15, 0.06]] as const) {
      const geo = new THREE.CylinderGeometry(r, r, length - 1, 10);
      const mtx = new THREE.Matrix4();
      if (axis === 'z') {
        mtx.makeRotationX(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(x + side, yy, z));
      } else {
        mtx.makeRotationZ(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(x, yy, z + side));
      }
      this.addDecor('pipe', this.pipeMat, geo, mtx);
      geo.dispose();
    }
    // Pipe brackets
    for (let i = 0; i < n; i++) {
      const t = -length / 2 + 2 + i * 4;
      const bx = axis === 'x' ? x + t : x + side;
      const bz = axis === 'z' ? z + t : z + side;
      const [w, d] = axis === 'z' ? [0.3, 0.1] : [0.1, 0.3];
      this.box('trim', this.trimMat, w, 0.5, d, bx, 3.0, bz);
    }
  }

  /** Solid square pillar (collidable). */
  createPillar(x: number, z: number, size: number = 1, height: number = this.wallHeight): THREE.Mesh[] {
    const h = height;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(size, h, size), this.wallMaterial(size, size, h));
    pillar.position.set(x, h / 2, z);
    this.box('trim', this.trimMat, size + 0.18, 0.4, size + 0.18, x, 0.2, z);
    this.box('trim', this.trimMat, size + 0.22, 0.3, size + 0.22, x, h - 0.15, z);
    return [pillar];
  }

  private stepMat = new THREE.MeshStandardMaterial({ color: 0x5d6378 });
  private railMat = new THREE.MeshStandardMaterial({ color: 0x9aa2bc });
  private liftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: repeated(this.hazardTex, 3, 3) });

  /** Generic solid box (collidable). y is the bottom. */
  createSolid(kind: 'step' | 'rail' | 'wall' | 'floor', w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
    let mat: THREE.Material;
    if (kind === 'step') mat = this.stepMat;
    else if (kind === 'rail') mat = this.railMat;
    else if (kind === 'floor') mat = this.floorMaterial(Math.round(w), Math.round(d));
    else mat = this.wallMaterial(w, d, h);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y + h / 2, z);
    return mesh;
  }

  /** Lift platform slab (collidable, moved by LevelPhysics). */
  createLiftSlab(w: number, thickness: number, d: number, x: number, z: number): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), this.liftMat);
    mesh.position.set(x, thickness / 2, z);
    return mesh;
  }

  /** Lift frame: four glowing guide posts. */
  addLiftFrame(x: number, z: number, w: number, d: number, height: number, accent: number): void {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        this.box('trim', this.trimMat, 0.18, height, 0.18, x + sx * (w / 2 + 0.12), height / 2, z + sz * (d / 2 + 0.12));
        this.box(`glow-${accent}`, this.glowMaterial(accent), 0.06, height * 0.9, 0.06, x + sx * (w / 2 + 0.02), height / 2, z + sz * (d / 2 + 0.02));
      }
    }
  }

  /** Ladder visuals: two rails and rungs. Facing = direction you face while climbing. */
  addLadder(x: number, z: number, height: number, alongX: boolean): void {
    const half = 0.28;
    for (const side of [-1, 1]) {
      const geo = new THREE.CylinderGeometry(0.04, 0.04, height, 8);
      const px = alongX ? x + side * half : x;
      const pz = alongX ? z : z + side * half;
      this.addDecor('ladder', this.railMat, geo, new THREE.Matrix4().makeTranslation(px, height / 2, pz));
      geo.dispose();
    }
    for (let y = 0.3; y < height; y += 0.35) {
      const geo = new THREE.CylinderGeometry(0.03, 0.03, half * 2, 6);
      const m = alongX ? new THREE.Matrix4().makeRotationZ(Math.PI / 2) : new THREE.Matrix4().makeRotationX(Math.PI / 2);
      m.premultiply(new THREE.Matrix4().makeTranslation(x, y, z));
      this.addDecor('ladder', this.railMat, geo, m);
      geo.dispose();
    }
  }

  /** Glowing edge on top of a railing. */
  addRailGlow(w: number, d: number, x: number, y: number, z: number, accent: number): void {
    this.box(`glow-${accent}`, this.glowMaterial(accent), w + 0.02, 0.05, d + 0.02, x, y, z);
  }

  /** Solid crate (collidable). */
  createCrate(x: number, z: number, size: number, rotY: number = 0, y: number = 0): THREE.Mesh {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), this.crateMat);
    crate.position.set(x, y + size / 2, z);
    crate.rotation.y = rotY;
    return crate;
  }

  /** Painted emblem on the floor of the hub. */
  addFloorEmblem(x: number, z: number, accent: number): void {
    const ring = new THREE.RingGeometry(3.2, 3.6, 48);
    const m = new THREE.Matrix4().makeRotationX(-Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(x, 0.01, z));
    const mat = new THREE.MeshStandardMaterial({ color: accent, polygonOffset: true, polygonOffsetFactor: -2 });
    this.addDecor(`emblem-${accent}`, mat, ring, m);
    const inner = new THREE.RingGeometry(1.2, 1.35, 6);
    this.addDecor(`emblem-${accent}`, mat, inner, m);
    ring.dispose();
    inner.dispose();
  }

  /** Merge all decoration into a few meshes. */
  buildDecorMeshes(): THREE.Mesh[] {
    const meshes: THREE.Mesh[] = [];
    for (const [key, { material, geos }] of this.decor) {
      // Drop attributes that not every geometry has, so merging never fails
      for (const g of geos) {
        for (const name of Object.keys(g.attributes)) {
          if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
        }
      }
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = `decor-${key}`;
      mesh.userData.noOutline = true;
      mesh.receiveShadow = true;
      meshes.push(mesh);
    }
    this.decor.clear();
    return meshes;
  }
}

/** Accent colour per room cell (cell = 20m grid). */
export function roomAccent(x: number, z: number): number {
  const cx = Math.round(x / 20);
  const cz = Math.round(z / 20);
  const palette = [0x34e1ff, 0xff5fa2, 0xffb23e, 0x7cff6b, 0xa27bff];
  const idx = Math.abs(cx * 3 + cz * 7) % palette.length;
  return palette[idx];
}
