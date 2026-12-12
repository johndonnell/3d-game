/**
 * Sample levels
 *
 * Level 1 "Facility Complex": nine large rooms on a 3x3 grid, joined by
 * corridors of different lengths and widths. Rooms are filled with cover.
 * The hub has a second floor (two mezzanines and a bridge) reached by stairs,
 * a lift and a ladder. The east and west rooms each have a lookout tower.
 */

import * as THREE from 'three';
import { Level } from './Level';
import { EnemyType, PowerupType } from '../types';
import { LevelArt } from './LevelArt';
import { applyToonStyle } from '../rendering/ToonStyle';
import { batchStaticLevel } from './StaticBatcher';

type Axis = 'x' | 'z';
type Side = 'n' | 's' | 'e' | 'w';

interface Room {
  id: string;
  cx: number;
  cz: number;
  w: number; // size along x
  d: number; // size along z
  accent: number;
}

interface Corridor {
  a: string;
  b: string;
  width: number;
  offset: number; // lateral shift from the room centre line
}

interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const ROOM_HEIGHT = 10;
const CORRIDOR_HEIGHT = 5;
const WALL_T = 0.5;
const UPPER = 5.5; // hub second-floor height
const SLAB_T = 0.4;

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function overlaps(a: Rect, b: Rect, gap: number = 0): boolean {
  return a.minX - gap < b.maxX && a.maxX + gap > b.minX && a.minZ - gap < b.maxZ && a.maxZ + gap > b.minZ;
}

function rectAround(x: number, z: number, w: number, d: number): Rect {
  return { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 };
}

export function createLevel1(): Level {
  const level = new Level('level1', 'Facility Complex', {
    type: 'eliminate_all',
    target: 100,
    current: 0,
  });
  const art = new LevelArt(CORRIDOR_HEIGHT);
  const rng = makeRng(2024);

  // ------------------------------------------------------------------
  // Layout
  // ------------------------------------------------------------------
  const COL = { w: -62, c: 0, e: 64 };
  const ROW = { n: -62, c: 0, s: 58 };
  const rooms: Room[] = [
    { id: 'hub', cx: COL.c, cz: ROW.c, w: 36, d: 36, accent: 0x34e1ff },
    { id: 'n', cx: COL.c, cz: ROW.n, w: 32, d: 28, accent: 0xff5fa2 },
    { id: 's', cx: COL.c, cz: ROW.s, w: 30, d: 30, accent: 0xffb23e },
    { id: 'e', cx: COL.e, cz: ROW.c, w: 30, d: 34, accent: 0x7cff6b },
    { id: 'w', cx: COL.w, cz: ROW.c, w: 34, d: 30, accent: 0xa27bff },
    { id: 'ne', cx: COL.e, cz: ROW.n, w: 28, d: 28, accent: 0xffb23e },
    { id: 'nw', cx: COL.w, cz: ROW.n, w: 30, d: 26, accent: 0x7cff6b },
    { id: 'se', cx: COL.e, cz: ROW.s, w: 28, d: 30, accent: 0xff5fa2 },
    { id: 'sw', cx: COL.w, cz: ROW.s, w: 26, d: 28, accent: 0x34e1ff },
  ];
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const corridors: Corridor[] = [
    { a: 'hub', b: 'n', width: 6, offset: 0 },
    { a: 'hub', b: 's', width: 4, offset: 0 },
    { a: 'hub', b: 'e', width: 8, offset: 6 },
    { a: 'hub', b: 'w', width: 5, offset: 0 },
    { a: 'n', b: 'ne', width: 4, offset: -6 },
    { a: 'n', b: 'nw', width: 6, offset: 0 },
    { a: 's', b: 'se', width: 5, offset: 0 },
    { a: 's', b: 'sw', width: 4, offset: 5 },
    { a: 'e', b: 'se', width: 4, offset: 0 },
    { a: 'w', b: 'nw', width: 6, offset: 8 },
  ];

  // Gaps in each room side: lateral [from, to] in world coords along that side
  const gaps = new Map<string, Array<[number, number]>>();
  const addGap = (roomId: string, side: Side, from: number, to: number) => {
    const key = `${roomId}:${side}`;
    if (!gaps.has(key)) gaps.set(key, []);
    gaps.get(key)!.push([from, to]);
  };

  // Areas where cover must not be placed (doorway approaches, stairs, lifts...)
  const reserved: Rect[] = [];
  const obstacles: Rect[] = [];

  const addFloor = (x: number, z: number, w: number, d: number) => {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), art.floorMaterial(w, d));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(x, 0, z);
    floor.receiveShadow = true;
    level.addGeometry(floor);
  };

  const addWall = (x: number, z: number, w: number, d: number, h: number, accent: number, y0: number = 0) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), art.wallMaterial(w, d, h));
    wall.position.set(x, y0 + h / 2, z);
    level.addGeometry(wall);
    if (y0 === 0) art.decorateWall(x, z, w, d, accent, h);
  };

  // ---- Corridors ----
  for (const c of corridors) {
    const A = roomById.get(c.a)!;
    const B = roomById.get(c.b)!;
    const axis: Axis = A.cz === B.cz ? 'x' : 'z';
    let start: number;
    let end: number;
    let lateral: number;
    if (axis === 'x') {
      const [L, R] = A.cx < B.cx ? [A, B] : [B, A];
      start = L.cx + L.w / 2;
      end = R.cx - R.w / 2;
      lateral = A.cz + c.offset;
      addGap(L.id, 'e', lateral - c.width / 2, lateral + c.width / 2);
      addGap(R.id, 'w', lateral - c.width / 2, lateral + c.width / 2);
    } else {
      const [T, Bt] = A.cz < B.cz ? [A, B] : [B, A];
      start = T.cz + T.d / 2;
      end = Bt.cz - Bt.d / 2;
      lateral = A.cx + c.offset;
      addGap(T.id, 's', lateral - c.width / 2, lateral + c.width / 2);
      addGap(Bt.id, 'n', lateral - c.width / 2, lateral + c.width / 2);
    }
    const length = end - start;
    const mid = (start + end) / 2;
    const cx = axis === 'x' ? mid : lateral;
    const cz = axis === 'z' ? mid : lateral;
    const accent = A.accent;

    if (axis === 'x') {
      addFloor(cx, cz, length, c.width);
      addWall(cx, cz - c.width / 2, length, WALL_T, CORRIDOR_HEIGHT, accent);
      addWall(cx, cz + c.width / 2, length, WALL_T, CORRIDOR_HEIGHT, accent);
    } else {
      addFloor(cx, cz, c.width, length);
      addWall(cx - c.width / 2, cz, WALL_T, length, CORRIDOR_HEIGHT, accent);
      addWall(cx + c.width / 2, cz, WALL_T, length, CORRIDOR_HEIGHT, accent);
    }
    art.decorateCorridor(cx, cz, axis, length, c.width);
    const first = (axis === 'x' ? A.cx < B.cx : A.cz < B.cz) ? A : B;
    const second = first === A ? B : A;
    const ends: Array<[number, Room]> = [[start, first], [end, second]];
    for (const [pos, room] of ends) {
      const dx = axis === 'x' ? pos : lateral;
      const dz = axis === 'z' ? pos : lateral;
      art.addDoorway(dx, dz, axis, c.width, room.accent);
      // Keep a lane clear of cover inside the room
      const lane = 5;
      reserved.push(
        axis === 'x'
          ? rectAround(dx, dz, lane * 2, c.width + 2)
          : rectAround(dx, dz, c.width + 2, lane * 2)
      );
    }
  }

  // ---- Rooms: floor + walls with doorway gaps and lintels ----
  for (const r of rooms) {
    addFloor(r.cx, r.cz, r.w, r.d);
    const sides: Array<[Side, number, number, number, Axis]> = [
      // side, fixed coord, from, to, wall runs along
      ['n', r.cz - r.d / 2, r.cx - r.w / 2, r.cx + r.w / 2, 'x'],
      ['s', r.cz + r.d / 2, r.cx - r.w / 2, r.cx + r.w / 2, 'x'],
      ['w', r.cx - r.w / 2, r.cz - r.d / 2, r.cz + r.d / 2, 'z'],
      ['e', r.cx + r.w / 2, r.cz - r.d / 2, r.cz + r.d / 2, 'z'],
    ];
    for (const [side, fixed, from, to, along] of sides) {
      const sideGaps = (gaps.get(`${r.id}:${side}`) ?? []).sort((a, b) => a[0] - b[0]);
      let cursor = from - WALL_T / 2;
      const segEnd = to + WALL_T / 2;
      const segments: Array<[number, number]> = [];
      for (const [g0, g1] of sideGaps) {
        segments.push([cursor, g0]);
        cursor = g1;
        // Lintel above the doorway, up to the room ceiling height
        const gl = g1 - g0;
        const gm = (g0 + g1) / 2;
        if (along === 'x') addWall(gm, fixed, gl, WALL_T, ROOM_HEIGHT - CORRIDOR_HEIGHT, r.accent, CORRIDOR_HEIGHT);
        else addWall(fixed, gm, WALL_T, gl, ROOM_HEIGHT - CORRIDOR_HEIGHT, r.accent, CORRIDOR_HEIGHT);
      }
      segments.push([cursor, segEnd]);
      for (const [s0, s1] of segments) {
        const len = s1 - s0;
        if (len < 0.05) continue;
        const m = (s0 + s1) / 2;
        if (along === 'x') addWall(m, fixed, len, WALL_T, ROOM_HEIGHT, r.accent);
        else addWall(fixed, m, WALL_T, len, ROOM_HEIGHT, r.accent);
      }
    }

    // Corner pillars
    const inset = 0.9;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = r.cx + sx * (r.w / 2 - inset);
        const pz = r.cz + sz * (r.d / 2 - inset);
        for (const m of art.createPillar(px, pz, 1.2, ROOM_HEIGHT)) level.addGeometry(m);
        obstacles.push(rectAround(px, pz, 1.2, 1.2));
      }
    }

    // Coloured fill light; rooms with a tower get it off-centre so the deck is not blown out
    const hasTower = r.id === 'e' || r.id === 'w';
    const light = new THREE.PointLight(r.accent, 16, 32, 1.4);
    light.position.set(r.cx + (hasTower ? r.w / 3 * (r.id === 'e' ? 1 : -1) : 0), ROOM_HEIGHT - 0.5, r.cz);
    level.geometry.add(light);
  }

  // ------------------------------------------------------------------
  // Second floor in the hub
  // ------------------------------------------------------------------
  const hub = roomById.get('hub')!;
  const solid = (kind: 'step' | 'rail' | 'wall' | 'floor', w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = art.createSolid(kind, w, h, d, x, y, z);
    level.addGeometry(m);
    return m;
  };
  const RAIL_H = 1.1;
  const RAIL_T = 0.2;
  const rail = (w: number, d: number, x: number, z: number, y: number, accent: number) => {
    solid('rail', w, RAIL_H, d, x, y, z);
    art.addRailGlow(w, d, x, y + RAIL_H, z, accent);
  };
  /** Railing along x at z, from x0 to x1, skipping gaps. */
  const railX = (z: number, x0: number, x1: number, y: number, skip: Array<[number, number]>, accent: number) => {
    let c = x0;
    for (const [g0, g1] of [...skip].sort((a, b) => a[0] - b[0])) {
      if (g0 - c > 0.3) rail(g0 - c, RAIL_T, (c + g0) / 2, z, y, accent);
      c = g1;
    }
    if (x1 - c > 0.3) rail(x1 - c, RAIL_T, (c + x1) / 2, z, y, accent);
  };

  /** Straight flight of solid steps rising toward (toX, toZ) along +dir. */
  const stairs = (x: number, z: number, axis: Axis, dir: 1 | -1, width: number, topHeight: number) => {
    const rise = 0.25;
    const run = 0.35;
    const n = Math.round(topHeight / rise);
    // (x, z) is the edge where the top step meets the upper floor
    for (let i = 0; i < n; i++) {
      const top = rise * (i + 1);
      const distFromEdge = (n - 1 - i) * run + run / 2; // centre of step i from the top edge
      const sx = axis === 'x' ? x - dir * distFromEdge : x;
      const sz = axis === 'z' ? z - dir * distFromEdge : z;
      if (axis === 'x') solid('step', run, top, width, sx, 0, sz);
      else solid('step', width, top, run, sx, 0, sz);
    }
    const len = n * run;
    const cx = axis === 'x' ? x - dir * len / 2 : x;
    const cz = axis === 'z' ? z - dir * len / 2 : z;
    const area = axis === 'x' ? rectAround(cx, cz, len + 3, width + 1) : rectAround(cx, cz, width + 1, len + 3);
    reserved.push(area);
    obstacles.push(area);
  };

  {
    const { cx, cz, w, d, accent } = hub;
    const x0 = cx - w / 2 + WALL_T / 2;
    const x1 = cx + w / 2 - WALL_T / 2;
    const mezzDepth = 8;
    const northEdge = cz - d / 2 + mezzDepth; // z = -10
    const southEdge = cz + d / 2 - mezzDepth; // z = +10

    // Mezzanine slabs (walkable tops at UPPER)
    solid('floor', x1 - x0, SLAB_T, mezzDepth, cx, UPPER - SLAB_T, cz - d / 2 + mezzDepth / 2);
    solid('floor', x1 - x0, SLAB_T, mezzDepth, cx, UPPER - SLAB_T, cz + d / 2 - mezzDepth / 2);
    // Bridge across the middle
    const bridgeW = 4;
    solid('floor', bridgeW, SLAB_T, southEdge - northEdge, cx, UPPER - SLAB_T, cz);
    rail(RAIL_T, southEdge - northEdge, cx - bridgeW / 2 + RAIL_T / 2, cz, UPPER, accent);
    rail(RAIL_T, southEdge - northEdge, cx + bridgeW / 2 - RAIL_T / 2, cz, UPPER, accent);

    // Support columns under the mezzanine edges
    for (const px of [-12, -6, 6]) {
      for (const pz of [northEdge - 0.4, southEdge + 0.4]) {
        if (pz > 0 && px === -12) continue;
        solid('wall', 0.6, UPPER - SLAB_T, 0.6, cx + px, 0, cz + pz);
        obstacles.push(rectAround(cx + px, cz + pz, 0.6, 0.6));
      }
    }

    // Stairs up to the north mezzanine (west side), rising toward -z
    const stairX = cx - 14;
    stairs(stairX, northEdge, 'z', -1, 4, UPPER);

    // Lift up to the north mezzanine (east side)
    const liftX = cx + 12.5;
    const liftZ = northEdge + 1.6;
    const liftSize = 3;
    const liftSlab = art.createLiftSlab(liftSize, 0.3, liftSize, liftX, liftZ);
    liftSlab.userData.dynamic = true;
    level.addGeometry(liftSlab);
    level.lifts.push({ mesh: liftSlab, bottomTop: 0.3, topTop: UPPER, thickness: 0.3, speed: 2.2, pause: 2.5 });
    art.addLiftFrame(liftX, liftZ, liftSize, liftSize, UPPER + 1.5, accent);
    reserved.push(rectAround(liftX, liftZ, liftSize + 3, liftSize + 3));
    obstacles.push(rectAround(liftX, liftZ, liftSize + 1, liftSize + 1));

    // Ladder up to the south mezzanine (east side)
    const ladderX = cx + 12;
    art.addLadder(ladderX, southEdge - 0.1, UPPER + 1, true);
    level.ladders.push(new THREE.Box3(
      new THREE.Vector3(ladderX - 0.6, 0, southEdge - 1.0),
      new THREE.Vector3(ladderX + 0.6, UPPER + 0.4, southEdge - 0.25)
    ));
    reserved.push(rectAround(ladderX, southEdge - 2, 3, 4));

    // Mezzanine railings with openings for stairs, bridge, lift and ladder
    railX(northEdge - RAIL_T / 2, x0, x1, UPPER,
      [[stairX - 2, stairX + 2], [cx - bridgeW / 2, cx + bridgeW / 2], [liftX - liftSize / 2, liftX + liftSize / 2]], accent);
    railX(southEdge + RAIL_T / 2, x0, x1, UPPER,
      [[cx - bridgeW / 2, cx + bridgeW / 2], [ladderX - 0.8, ladderX + 0.8]], accent);

    // Cover up on the mezzanines
    solid('wall', 3, 1.2, 0.5, cx - 8, UPPER, cz - d / 2 + 4);
    solid('wall', 3, 1.2, 0.5, cx + 6, UPPER, cz + d / 2 - 4);

    // Keep the middle (player spawn) open and the emblem visible
    reserved.push(rectAround(cx, cz, 8, 8));
    art.addFloorEmblem(cx, cz, accent);
  }

  // ------------------------------------------------------------------
  // Lookout towers in the east (ladder) and west (stairs) rooms
  // ------------------------------------------------------------------
  const tower = (room: Room, access: 'ladder' | 'stairs') => {
    const size = 7;
    const top = 4.5;
    const { cx, cz, accent } = room;
    solid('floor', size, SLAB_T, size, cx, top - SLAB_T, cz);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        solid('wall', 0.7, top - SLAB_T, 0.7, cx + sx * (size / 2 - 0.35), 0, cz + sz * (size / 2 - 0.35));
      }
    }
    const e = size / 2 - RAIL_T / 2;
    // Low walls on the deck as cover; the access side has a gap
    rail(size, RAIL_T, cx, cz - e, top, accent);
    rail(size, RAIL_T, cx, cz + e, top, accent);
    if (access === 'ladder') {
      rail(RAIL_T, size, cx + e, cz, top, accent);
      rail(RAIL_T, 2.5, cx - e, cz - 2.25, top, accent);
      rail(RAIL_T, 2.5, cx - e, cz + 2.25, top, accent);
      const lx = cx - size / 2 - 0.1;
      art.addLadder(lx, cz, top + 1, false);
      level.ladders.push(new THREE.Box3(
        new THREE.Vector3(lx - 1.0, 0, cz - 0.6),
        new THREE.Vector3(lx - 0.25, top + 0.4, cz + 0.6)
      ));
      reserved.push(rectAround(lx - 2, cz, 4, 3));
    } else {
      rail(RAIL_T, size, cx - e, cz, top, accent);
      rail(RAIL_T, 2.0, cx + e, cz - 2.5, top, accent);
      rail(RAIL_T, 2.0, cx + e, cz + 2.5, top, accent);
      stairs(cx + size / 2, cz, 'x', -1, 3, top);
    }
    obstacles.push(rectAround(cx, cz, size + 1, size + 1));
    reserved.push(rectAround(cx, cz, size + 1, size + 1));
  };
  tower(roomById.get('e')!, 'ladder');
  tower(roomById.get('w')!, 'stairs');

  // ------------------------------------------------------------------
  // Tactical cover in every room
  // ------------------------------------------------------------------
  type CoverKind = 'crate' | 'stack' | 'low' | 'tall' | 'L' | 'pillar';
  const kinds: CoverKind[] = ['crate', 'stack', 'low', 'low', 'tall', 'L', 'pillar', 'crate'];

  const placeCover = (r: Room, count: number) => {
    const margin = 2.2;
    let placed = 0;
    for (let attempt = 0; attempt < count * 40 && placed < count; attempt++) {
      const kind = kinds[Math.floor(rng() * kinds.length)];
      const rot = rng() < 0.5; // rotate 90 degrees
      const x = r.cx - r.w / 2 + margin + rng() * (r.w - margin * 2);
      const z = r.cz - r.d / 2 + margin + rng() * (r.d - margin * 2);
      let fw = 1.4;
      let fd = 1.4;
      if (kind === 'low') [fw, fd] = rot ? [0.5, 4] : [4, 0.5];
      if (kind === 'tall') [fw, fd] = rot ? [0.6, 5] : [5, 0.6];
      if (kind === 'L') [fw, fd] = [4, 4];
      if (kind === 'stack') [fw, fd] = [2.6, 1.4];
      const area = rectAround(x, z, fw, fd);
      if (reserved.some((q) => overlaps(q, area))) continue;
      if (obstacles.some((q) => overlaps(q, area, 2.0))) continue;
      obstacles.push(area);
      placed++;

      switch (kind) {
        case 'crate':
          level.addGeometry(art.createCrate(x, z, 1.3, rng() * 0.6));
          break;
        case 'stack':
          level.addGeometry(art.createCrate(x - 0.65, z, 1.3, 0));
          level.addGeometry(art.createCrate(x + 0.7, z, 1.1, 0.3));
          level.addGeometry(art.createCrate(x - 0.6, z, 1.0, 0.5, 1.3));
          break;
        case 'low':
          solid('wall', fw, 1.3, fd, x, 0, z); // crouch behind to hide
          break;
        case 'tall':
          solid('wall', fw, 3.2, fd, x, 0, z);
          break;
        case 'L':
          solid('wall', 4, 1.3, 0.5, x, 0, z - 1.75);
          solid('wall', 0.5, 1.3, 3.5, x - 1.75, 0, z + 0.25);
          break;
        case 'pillar':
          for (const m of art.createPillar(x, z, 1.4, ROOM_HEIGHT)) level.addGeometry(m);
          break;
      }
    }
  };
  for (const r of rooms) {
    const area = r.w * r.d;
    placeCover(r, Math.round(area / 70));
  }

  // ------------------------------------------------------------------
  // Spawns
  // ------------------------------------------------------------------
  level.spawnPoints.push({
    position: new THREE.Vector3(hub.cx, 1, hub.cz),
    rotation: new THREE.Euler(0, 0, 0),
    type: 'player',
  });

  const isFree = (x: number, z: number, clear: number) => {
    const p = rectAround(x, z, clear * 2, clear * 2);
    return !obstacles.some((q) => overlaps(q, p));
  };
  const freeSpot = (r: Room, clear: number = 1.2): THREE.Vector3 => {
    for (let i = 0; i < 400; i++) {
      const x = r.cx - r.w / 2 + 2 + rng() * (r.w - 4);
      const z = r.cz - r.d / 2 + 2 + rng() * (r.d - 4);
      if (isFree(x, z, clear)) {
        obstacles.push(rectAround(x, z, 1.4, 1.4)); // keep enemies apart
        return new THREE.Vector3(x, 1, z);
      }
    }
    return new THREE.Vector3(r.cx, 1, r.cz + r.d / 4);
  };
  const enemy = (type: EnemyType, pos: THREE.Vector3) =>
    level.enemies.push({ type, position: pos, rotation: new THREE.Euler(0, 0, 0), patrolPoints: [] });

  // 100 enemies in total: 28 bugs, 32 lizard gunmen, 40 naga gunners
  const plan: Record<string, { heavy: number; soldier: number; grunt: number }> = {
    // heavy = lizard gunmen (4 -> 32), soldier = naga gunners (5 -> 40), grunt = bugs (56 -> 28)
    // The hub (player spawn) keeps one bug and no gunners, so the start is not a firing squad
    hub: { heavy: 0, soldier: 0, grunt: 1 },
    n: { heavy: 4, soldier: 5, grunt: 4 },
    ne: { heavy: 4, soldier: 5, grunt: 4 },
    nw: { heavy: 4, soldier: 5, grunt: 3 },
    e: { heavy: 4, soldier: 5, grunt: 4 },
    w: { heavy: 4, soldier: 5, grunt: 3 },
    s: { heavy: 4, soldier: 5, grunt: 3 },
    se: { heavy: 4, soldier: 5, grunt: 3 },
    sw: { heavy: 4, soldier: 5, grunt: 3 },
  };
  for (const r of rooms) {
    const p = plan[r.id];
    // Keep the hub's opening enemies away from the player spawn
    if (r.id === 'hub') {
      obstacles.push(rectAround(r.cx, r.cz, 10, 10));
    }
    for (let i = 0; i < p.heavy; i++) enemy(EnemyType.HEAVY, freeSpot(r, 1.8));
    for (let i = 0; i < p.soldier; i++) enemy(EnemyType.SOLDIER, freeSpot(r, 1.5));
    for (let i = 0; i < p.grunt; i++) enemy(EnemyType.GRUNT, freeSpot(r, 1.2));
  }

  // Powerups: beside cover in the four side rooms, and on top of both towers
  for (const id of ['n', 's']) {
    const pos = freeSpot(roomById.get(id)!, 1);
    level.powerups.push({ type: id === 'n' ? PowerupType.HEALTH : PowerupType.HEALTH, position: pos, respawnTime: null });
  }
  for (const id of ['e', 'w']) {
    const pos = freeSpot(roomById.get(id)!, 1);
    level.powerups.push({ type: PowerupType.AMMO, position: pos, respawnTime: null });
  }

  for (const mesh of art.buildDecorMeshes()) level.geometry.add(mesh);

  // Merge static meshes into a few draw calls (originals stay as invisible colliders)
  batchStaticLevel(level.geometry);

  // Anime look for the whole level (toon shading + ink outlines on solid shapes)
  applyToonStyle(level.geometry);

  return level;
}
