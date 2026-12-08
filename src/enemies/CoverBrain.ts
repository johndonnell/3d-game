/**
 * CoverBrain - tactical behaviour for the gun enemies (lizard pistol, naga SMG).
 *
 *   seek --> move --> cover <--> peek (shoot)
 *     ^                 |  every few peeks, or if flanked / too close
 *     +-----------------+
 *   no cover found -> skirmish (strafe at range and shoot), retry seek later
 *
 * It also fills `input`, which the creature rig uses to pick its pose
 * (cover / peek / aim / move) and `facingYaw` for which way the body points.
 */

import * as THREE from 'three';
import { findLevel, hasLineOfSight, isPointBlocked } from '../levels/ColliderCache';
import {
  CoverPoint, getCoverPoints, chooseCover, claim, release, isHidden, canShootFrom,
  STAND_CHEST, CROUCH_CHEST,
} from './CoverTactics';
import { separation, Vec2 } from './GruntTactics';

export type CreatureState = 'idle' | 'move' | 'cover' | 'peek' | 'aim' | 'hit' | 'death';
export interface CreatureInput {
  state: CreatureState;
  speed: number;
  moveAngle: number;
  aimPitch: number;
  peekSide: number;
}

export interface GunSpec {
  /** seconds between shots inside a burst (or between single shots) */
  shotGap: number;
  /** shots per trigger pull (1 = semi-auto) */
  burst: number;
  /** pause after a burst */
  burstGap: number;
  /** cone half-angle in degrees */
  spreadDeg: number;
  damage: number;
  projectileSpeed: number;
  color: number;
  /** fire (inaccurately) while running between covers */
  fireOnMove: boolean;
}

export interface BrainShot {
  origin: THREE.Vector3;
  direction: THREE.Vector3;
  speed: number;
  damage: number;
  color: number;
}

type Mode = 'seek' | 'move' | 'cover' | 'peek' | 'skirmish';

const _to = new THREE.Vector3();
const _tmp = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _sep: Vec2 = { x: 0, z: 0 };
const _self: Vec2 = { x: 0, z: 0 };
const sepScratch: Vec2[] = [];
const UP = new THREE.Vector3(0, 1, 0);
const _probe = new THREE.Vector3();
const AVOID_ANGLES = [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, Math.PI * 0.75, -Math.PI * 0.75];

export class CoverBrain {
  readonly input: CreatureInput = { state: 'idle', speed: 0, moveAngle: 0, aimPitch: 0, peekSide: 0 };
  facingYaw = 0;
  mode: Mode = 'seek';
  cover: CoverPoint | null = null;
  /** world-space muzzle, set by the engine once the model exists */
  muzzle: THREE.Object3D | null = null;

  private modeTime = 0;
  private modeDur = 0;
  private peeks = 0;
  private nextShotAt = 0;
  private burstLeft = 0;
  private clock = Math.random() * 5;
  private lastHealth = -1;
  private vel = new THREE.Vector3();
  private skirmishDir = Math.random() < 0.5 ? -1 : 1;
  private stuck = 0;
  private avoidSide = Math.random() < 0.5 ? -1 : 1;
  private readonly preferredRange: number;

  constructor(
    private readonly position: THREE.Vector3,
    private readonly gun: GunSpec,
    private readonly moveSpeed: number,
    attackRange: number,
    private readonly owner: unknown,
  ) {
    this.preferredRange = attackRange * (0.45 + Math.random() * 0.25);
    this.nextShotAt = 0.8 + Math.random() * 1.5;
  }

  /** Free the reserved cover spot (on death / reset). */
  dispose(): void {
    release(this.cover, this.owner);
    this.cover = null;
  }

  private setMode(m: Mode, dur = 0): void {
    this.mode = m;
    this.modeTime = 0;
    this.modeDur = dur;
  }

  /**
   * One tick. Returns the shots fired this frame (0..1; bursts spread over frames).
   */
  update(dt: number, scene: THREE.Object3D | null, playerPos: THREE.Vector3, playerChest: THREE.Vector3,
    health: number, neighbors: readonly { position: THREE.Vector3 }[]): BrainShot | null {
    this.clock += dt;
    this.modeTime += dt;
    const level = scene ? findLevel(scene) : null;
    const pos = this.position;
    _eye.set(playerPos.x, playerPos.y + 0.7, playerPos.z);
    const toPlayerX = playerPos.x - pos.x, toPlayerZ = playerPos.z - pos.z;
    const dist = Math.sqrt(toPlayerX * toPlayerX + toPlayerZ * toPlayerZ);

    // Took damage: duck back into cover straight away (or move if we have none)
    const hurt = this.lastHealth >= 0 && health < this.lastHealth;
    this.lastHealth = health;
    if (hurt && this.mode === 'peek') this.setMode('cover', 0.8 + Math.random() * 0.8);

    let target: THREE.Vector3 | null = null;
    let wantFire = false;

    switch (this.mode) {
      case 'seek': {
        release(this.cover, this.owner);
        const pts = level ? getCoverPoints(level) : [];
        const c = level ? chooseCover(level, pts, {
          self: pos, playerEye: _eye, playerChest, preferredRange: this.preferredRange,
          maxTravel: 16, owner: this.owner, exclude: this.cover,
        }) : null;
        this.cover = c;
        if (c) { claim(c, this.owner); this.setMode('move'); }
        else this.setMode('skirmish', 1.5 + Math.random() * 1.5);
        break;
      }
      case 'move': {
        const c = this.cover!;
        target = c.hide;
        wantFire = this.gun.fireOnMove && dist < this.preferredRange * 1.4;
        const dx = c.hide.x - pos.x, dz = c.hide.z - pos.z;
        if (dx * dx + dz * dz < 0.35 * 0.35) this.setMode('cover', 0.6 + Math.random() * 1.2);
        else if (this.modeTime > 6) this.setMode('seek'); // could not get there
        break;
      }
      case 'cover': {
        const c = this.cover!;
        target = c.hide;
        if (this.modeTime > this.modeDur) {
          if (level && !canShootFrom(level, c, playerChest)) { this.setMode('seek'); break; }
          this.setMode('peek', 1.1 + Math.random() * 1.2);
          this.burstLeft = 0;
          this.nextShotAt = this.clock + 0.3; // raise the gun before the first shot
        } else if (level && this.modeTime > 0.3 && (!isHidden(level, c, _eye) || dist < 4)) {
          // flanked or rushed: relocate
          this.setMode('seek');
        }
        break;
      }
      case 'peek': {
        const c = this.cover!;
        target = c.peek;
        wantFire = true;
        if (this.modeTime > this.modeDur) {
          this.peeks++;
          const relocate = this.peeks >= 2 + Math.floor(Math.random() * 3)
            || dist < 5 || Math.abs(dist - this.preferredRange) > this.preferredRange * 0.8;
          if (relocate) { this.peeks = 0; this.setMode('seek'); }
          else this.setMode('cover', 0.9 + Math.random() * 1.6);
        }
        break;
      }
      case 'skirmish': {
        // No cover: keep range and side-step while shooting
        wantFire = true;
        const fx = dist > 1e-3 ? toPlayerX / dist : 0, fz = dist > 1e-3 ? toPlayerZ / dist : 1;
        const radial = Math.max(-1, Math.min(1, (dist - this.preferredRange) / 4));
        _tmp.set(pos.x + (fx * radial - fz * this.skirmishDir * 0.8) * 2,
          pos.y, pos.z + (fz * radial + fx * this.skirmishDir * 0.8) * 2);
        target = _tmp;
        if (Math.random() < dt * 0.4) this.skirmishDir *= -1;
        if (this.modeTime > this.modeDur) this.setMode('seek');
        break;
      }
    }

    const moving = this.steer(dt, target, level, neighbors);

    // --- facing: aim at player when shooting / in cover, else face travel
    const aimYaw = Math.atan2(toPlayerX, toPlayerZ);
    let wantYaw = aimYaw;
    if (this.mode === 'move' && moving && !wantFire) wantYaw = Math.atan2(this.vel.x, this.vel.z);
    if (this.mode === 'cover' && this.cover) wantYaw = Math.atan2(-this.cover.normal.x, -this.cover.normal.z);
    let dy = wantYaw - this.facingYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.facingYaw += dy * Math.min(1, dt * 8);

    // --- animation input
    const speed = Math.sqrt(this.vel.x * this.vel.x + this.vel.z * this.vel.z);
    const inp = this.input;
    inp.speed = speed;
    inp.moveAngle = speed > 0.05 ? Math.atan2(this.vel.x, this.vel.z) - this.facingYaw : 0;
    inp.moveAngle = Math.atan2(Math.sin(inp.moveAngle), Math.cos(inp.moveAngle));
    const atSpot = speed < 0.6;
    if (this.mode === 'cover' && atSpot) { inp.state = 'cover'; inp.peekSide = 0; }
    else if (this.mode === 'peek' && atSpot) {
      inp.state = this.cover && this.cover.low ? 'aim' : 'peek';
      inp.peekSide = this.cover ? this.cover.peekSide : 0;
    } else if (speed > 0.3) inp.state = 'move';
    else inp.state = wantFire ? 'aim' : 'idle';
    inp.aimPitch = Math.atan2(playerChest.y - (pos.y + 0.35), Math.max(0.5, dist));

    // --- shooting
    if (!wantFire || dist > 40) return null;
    if (this.mode === 'peek' && !atSpot) return null; // still stepping out
    return this.tryFire(level, playerChest, dist, moving);
  }

  private tryFire(level: THREE.Object3D | null, playerChest: THREE.Vector3, dist: number, moving: boolean): BrainShot | null {
    if (this.clock < this.nextShotAt) return null;
    if (this.muzzle) this.muzzle.getWorldPosition(_origin);
    else _origin.set(this.position.x, this.position.y + 0.4, this.position.z);
    if (level && !hasLineOfSight(level, _origin, playerChest)) {
      // also try from body height (muzzle may be a frame behind)
      _tmp.set(this.position.x, this.position.y + (STAND_CHEST - 1) , this.position.z);
      if (!hasLineOfSight(level, _tmp, playerChest)) return null;
    }

    const g = this.gun;
    if (this.burstLeft <= 0) this.burstLeft = g.burst;
    this.burstLeft--;
    this.nextShotAt = this.clock + (this.burstLeft > 0 ? g.shotGap : g.burstGap * (0.8 + Math.random() * 0.5));

    // Spread: wider when moving, tighter at short range
    const spread = THREE.MathUtils.degToRad(g.spreadDeg * (moving ? 2.2 : 1) * (dist < 8 ? 0.8 : 1));
    _aim.subVectors(playerChest, _origin).normalize();
    _tmp.crossVectors(_aim, UP).normalize();
    _aim.applyAxisAngle(UP, (Math.random() * 2 - 1) * spread);
    _aim.applyAxisAngle(_tmp, (Math.random() * 2 - 1) * spread * 0.6).normalize();
    return {
      origin: _origin.clone(),
      direction: _aim.clone(),
      speed: g.projectileSpeed,
      damage: g.damage,
      color: g.color,
    };
  }

  /** Walk toward target with wall sliding and spacing. Returns true if moving. */
  private steer(dt: number, target: THREE.Vector3 | null, level: THREE.Object3D | null,
    neighbors: readonly { position: THREE.Vector3 }[]): boolean {
    const pos = this.position;
    let dx = 0, dz = 0;
    if (target) {
      dx = target.x - pos.x; dz = target.z - pos.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      // slow into the spot
      const s = Math.min(1, d / 1.2);
      if (d > 0.05) { dx = (dx / d) * s; dz = (dz / d) * s; } else { dx = 0; dz = 0; }
    }
    let n = 0;
    for (const o of neighbors) {
      const p = o.position;
      if (p === pos) continue;
      if (Math.abs(p.x - pos.x) < 2.5 && Math.abs(p.z - pos.z) < 2.5) {
        const slot = sepScratch[n] ?? (sepScratch[n] = { x: 0, z: 0 });
        slot.x = p.x; slot.z = p.z; n++;
      }
    }
    sepScratch.length = n;
    _self.x = pos.x; _self.z = pos.z;
    separation(_self, sepScratch, 0, _sep);
    dx += _sep.x * 0.8; dz += _sep.z * 0.8;

    // Feel ahead: if the straight line runs into a crate or wall, turn to the
    // first open direction (keeping the same side) so they walk around it
    if (level && (dx !== 0 || dz !== 0)) {
      const len = Math.sqrt(dx * dx + dz * dz);
      const ux = dx / len, uz = dz / len;
      _probe.set(pos.x + ux * 0.7, pos.y, pos.z + uz * 0.7);
      if (isPointBlocked(level, _probe, 0.45)) {
        for (const deg of AVOID_ANGLES) {
          const a = deg * this.avoidSide;
          const c = Math.cos(a), sn = Math.sin(a);
          const rx = ux * c - uz * sn, rz = ux * sn + uz * c;
          _probe.set(pos.x + rx * 0.7, pos.y, pos.z + rz * 0.7);
          if (!isPointBlocked(level, _probe, 0.45)) { dx = rx * len; dz = rz * len; break; }
        }
      } else if (Math.random() < dt * 0.5) {
        this.avoidSide = Math.random() < 0.5 ? -1 : 1;
      }
    }

    const speed = this.mode === 'peek' ? this.moveSpeed * 0.7 : this.moveSpeed;
    _to.set(dx * speed, 0, dz * speed);
    this.vel.lerp(_to, Math.min(1, dt * 7));

    const sx = this.vel.x * dt, sz = this.vel.z * dt;
    const bx = pos.x, bz = pos.z;
    if (level) {
      _tmp.copy(pos); _tmp.x += sx;
      if (!isPointBlocked(level, _tmp, 0.45)) pos.x = _tmp.x; else this.vel.x *= -0.2;
      _tmp.copy(pos); _tmp.z += sz;
      if (!isPointBlocked(level, _tmp, 0.45)) pos.z = _tmp.z; else this.vel.z *= -0.2;
    } else { pos.x += sx; pos.z += sz; }

    const want = Math.sqrt(sx * sx + sz * sz);
    const got = Math.hypot(pos.x - bx, pos.z - bz);
    if (want > speed * dt * 0.4 && got < want * 0.25) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    if (this.stuck > 1.2) { this.stuck = 0; this.setMode('seek'); }
    return got > dt * 0.2;
  }
}

export { CROUCH_CHEST };
