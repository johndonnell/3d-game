/**
 * WeaponModel - poses and animates the first-person weapon.
 *
 * The gun lives in ViewModelRenderer's own scene (camera space). Everything is
 * dt-driven: recoil springs, slide/bolt cycle, trigger, hammer, dust cover,
 * muzzle flash + light, shell casings, reload timeline, lower/raise on switch,
 * look sway, walk bob, breathing and a sprint pose.
 */

import * as THREE from 'three';
import { PistolModel } from './models/PistolModel';
import { MachineGunModel } from './models/MachineGunModel';
import { LaserGunModel } from './models/LaserGunModel';
import { GunRig, restPos, restRot } from './models/GunRig';
import { ViewModelRenderer } from './ViewModelRenderer';
import { createVMMaterial } from './models/ViewModelMaterials';
import { getMuzzleFlashTexture, getGlowTexture } from './models/WeaponTextures';
import {
  ReloadTimer, SwitchState, Spring, stepSpring, damp, reloadFrame, clamp01, easeOut, easeInOut,
} from './ViewModelAnimation';

interface Shell {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  life: number;
}

const rigCache = new Map<string, GunRig>();

function buildRig(id: string): GunRig {
  const hit = rigCache.get(id);
  if (hit) return hit;
  const rig = id === 'pistol' ? PistolModel.build() : id === 'machinegun' ? MachineGunModel.build() : LaserGunModel.build();
  rigCache.set(id, rig);
  return rig;
}

const tmpV = new THREE.Vector3();
const tmpE = new THREE.Euler(0, 0, 0, 'YXZ');

export class WeaponModel {
  private vm = new ViewModelRenderer();
  private rig: GunRig;
  private currentWeaponId: string;

  // Shared animation state
  private back: Spring = { x: 0, v: 0 };
  private climb: Spring = { x: 0, v: 0 };
  private roll: Spring = { x: 0, v: 0 };
  private cycleT = 1; // 0..1 through a slide/bolt cycle; 1 = at rest
  private triggerPull = 0;
  private dustOpen = 0;
  private flash = 0;
  private heat = 0;
  private time = 0;
  private bobPhase = 0;
  private bobAmount = 0;
  private sway = new THREE.Vector2();
  private sprintTarget = 0;
  private sprint = 0;
  private lastCameraQuat = new THREE.Quaternion();
  private lastCameraPos: THREE.Vector3 | null = null;
  private lastTime = 0;
  private reloadTimer = new ReloadTimer();
  private switcher = new SwitchState();

  private flashSprite: THREE.Sprite;
  private flashCore: THREE.Sprite;
  private muzzleLight: THREE.PointLight;
  private shells: Shell[] = [];
  private shellGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.018, 8);
  private shellMat = createVMMaterial({ color: 0xe6b44c, spec: 0.7, shine: 40, rim: 0.25 });

  constructor(weaponId: string = 'laser-gun') {
    this.currentWeaponId = weaponId;
    this.flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getMuzzleFlashTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0,
    }));
    this.flashCore = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getGlowTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0,
    }));
    this.flashSprite.renderOrder = 10;
    this.flashCore.renderOrder = 11;
    this.muzzleLight = new THREE.PointLight(0xffd9a0, 0, 0.8, 2);
    this.rig = this.attach(weaponId);
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
      mesh.visible = false;
      this.vm.scene.add(mesh);
      this.shells.push({ mesh, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0 });
    }
  }

  private attach(id: string): GunRig {
    const rig = buildRig(id);
    this.vm.scene.add(rig.root);
    rig.muzzle.add(this.flashSprite, this.flashCore, this.muzzleLight);
    const c = rig.flash.color;
    (this.flashSprite.material as THREE.SpriteMaterial).color.setRGB(c.r * 2.2, c.g * 2.2, c.b * 2.2);
    (this.flashCore.material as THREE.SpriteMaterial).color.setRGB(c.r * 2.5, c.g * 2.5, c.b * 2.5);
    this.flashSprite.visible = !rig.flash.laser;
    this.muzzleLight.color.copy(c);
    // Reset per-gun part state
    this.cycleT = 1;
    this.triggerPull = 0;
    this.dustOpen = 0;
    for (const o of [rig.cycler, rig.rack, rig.trigger, rig.hammer, rig.dustCover, rig.mag, rig.leftHand]) {
      if (!o) continue;
      o.position.copy(restPos(o));
      o.rotation.copy(restRot(o));
    }
    return rig;
  }

  /** Scene, camera and composer pass for RenderSystem.setViewModel(). */
  getScene(): THREE.Scene { return this.vm.scene; }
  getCamera(): THREE.PerspectiveCamera { return this.vm.camera; }
  getRenderer(): ViewModelRenderer { return this.vm; }
  getModel(): THREE.Group { return this.rig.root; }
  getCurrentWeaponId(): string { return this.currentWeaponId; }

  /** Call when the weapon fires. strength ~1 for single shots, ~0.5 for automatic fire. */
  kick(strength: number = 1): void {
    const r = this.rig.recoil;
    const w = 16; // spring natural frequency (sqrt of stiffness 260)
    this.back.v += r.back * strength * w * 1.6;
    this.climb.v += r.climb * strength * w * 1.4;
    this.roll.v += r.roll * strength * w * (Math.random() - 0.3) * 2;
    this.cycleT = 0;
    this.triggerPull = 1;
    this.dustOpen = 1;
    this.flash = 1;
    this.heat = Math.min(1, this.heat + 0.5 * strength);
    this.flashSprite.material.rotation = Math.random() * Math.PI * 2;
    const s = this.rig.flash.scale * (0.85 + Math.random() * 0.35) * (strength > 1 ? 1.3 : 1);
    this.flashSprite.scale.set(s, s, 1);
    this.flashCore.scale.set(s * 0.6, s * 0.6, 1);
  }

  /** Start the reload animation. duration in seconds. Returns false if one is running or a switch is in progress. */
  reload(duration: number = 1.5): boolean {
    if (this.switcher.switching) return false;
    return this.reloadTimer.start(duration);
  }

  isReloading(): boolean {
    return this.reloadTimer.active;
  }

  isSwitching(): boolean {
    return this.switcher.switching;
  }

  setSprinting(sprinting: boolean): void {
    this.sprintTarget = sprinting ? 1 : 0;
  }

  /** Lower the current gun, swap, raise the new one. The scene argument is kept for API compatibility. */
  switchWeapon(weaponId: string, _scene?: THREE.Scene): void {
    if (this.switcher.request(weaponId, this.currentWeaponId)) this.reloadTimer.cancel();
  }

  /** World-space spawn point for projectiles: the on-screen muzzle, re-projected into the world camera. */
  getMuzzleWorldPosition(worldCamera: THREE.PerspectiveCamera, out = new THREE.Vector3()): THREE.Vector3 {
    this.rig.root.updateMatrixWorld(true);
    const p = this.rig.muzzle.getWorldPosition(tmpV);
    const dist = Math.max(1.2, p.length() * 2);
    p.project(this.vm.camera);
    out.set(p.x, p.y, 0.5).unproject(worldCamera).sub(worldCamera.position).normalize();
    return out.multiplyScalar(dist).add(worldCamera.position);
  }

  getBarrelTipOffset(): number {
    switch (this.currentWeaponId) {
      case 'pistol': return PistolModel.getBarrelTipOffset();
      case 'machinegun': return MachineGunModel.getBarrelTipOffset();
      default: return LaserGunModel.getBarrelTipOffset();
    }
  }

  updatePosition(cameraPosition: THREE.Vector3, cameraQuaternion: THREE.Quaternion): void {
    const now = performance.now() / 1000;
    const dt = this.lastTime ? Math.min(0.05, Math.max(0, now - this.lastTime)) : 0.016;
    this.lastTime = now;
    this.update(dt, cameraPosition, cameraQuaternion);
  }

  /** Advance all animation by dt seconds. */
  update(dt: number, cameraPosition: THREE.Vector3, cameraQuaternion: THREE.Quaternion): void {
    this.time += dt;

    // Weapon switch: swap the rig once the old one is fully lowered
    const swapTo = this.switcher.update(dt);
    if (swapTo) {
      this.vm.scene.remove(this.rig.root);
      this.currentWeaponId = swapTo;
      this.rig = this.attach(swapTo);
    }
    const rig = this.rig;

    // Movement bob from camera speed
    let speed = 0;
    if (this.lastCameraPos && dt > 0) {
      speed = Math.min(12, Math.hypot(cameraPosition.x - this.lastCameraPos.x, cameraPosition.z - this.lastCameraPos.z) / dt);
    }
    this.lastCameraPos = (this.lastCameraPos ?? new THREE.Vector3()).copy(cameraPosition);
    this.bobAmount += (Math.min(1, speed / 6) - this.bobAmount) * damp(8, dt);
    this.bobPhase += dt * (5 + speed * 0.9);

    // Look sway: gun lags behind camera rotation
    const delta = this.lastCameraQuat.clone().invert().multiply(cameraQuaternion);
    const e = tmpE.setFromQuaternion(delta, 'YXZ');
    this.lastCameraQuat.copy(cameraQuaternion);
    const k = damp(10, dt);
    this.sway.x = THREE.MathUtils.clamp(this.sway.x + (-e.y * 2.2 - this.sway.x) * k, -0.08, 0.08);
    this.sway.y = THREE.MathUtils.clamp(this.sway.y + (-e.x * 2.2 - this.sway.y) * k, -0.08, 0.08);

    // Springs, one-shot decays
    stepSpring(this.back, 0, 260, 22, dt);
    stepSpring(this.climb, 0, 200, 18, dt);
    stepSpring(this.roll, 0, 200, 18, dt);
    this.flash = Math.max(0, this.flash - dt * 22);
    this.heat = Math.max(0, this.heat - dt * 1.5);
    this.triggerPull = Math.max(0, this.triggerPull - dt * 9);
    this.sprint += (this.sprintTarget * (this.reloadTimer.active ? 0 : 1) - this.sprint) * damp(7, dt);
    if (this.cycleT < 1) {
      const prev = this.cycleT;
      this.cycleT = Math.min(1, this.cycleT + dt / rig.cycleTime);
      if (prev < 0.35 && this.cycleT >= 0.35 && rig.eject) this.spawnShell();
    }

    // Reload timeline
    this.reloadTimer.update(dt);
    const rf = reloadFrame(this.reloadTimer.t);

    // ---- Moving parts ----
    const c = this.cycleT;
    const cycle = c >= 1 ? 0 : c < 0.35 ? easeOut(c / 0.35) : 1 - easeInOut((c - 0.35) / 0.65);
    if (rig.cycler) {
      const rackOffset = rig.rack === rig.cycler ? rf.rack * rig.rackTravel : 0;
      rig.cycler.position.z = restPos(rig.cycler).z + Math.max(cycle * rig.cycleTravel, rackOffset);
    }
    if (rig.rack && rig.rack !== rig.cycler) {
      rig.rack.position.z = restPos(rig.rack).z + rf.rack * rig.rackTravel;
    }
    if (rig.trigger) rig.trigger.rotation.x = restRot(rig.trigger).x - 0.35 * this.triggerPull;
    if (rig.hammer) {
      const fallen = c >= 1 ? 0 : 1 - clamp01(c / 0.3);
      rig.hammer.rotation.x = restRot(rig.hammer).x - 0.9 * fallen;
    }
    if (rig.dustCover) {
      if (rf.rack > 0) this.dustOpen = 1;
      rig.dustCover.rotation.z = restRot(rig.dustCover).z - 1.75 * easeOut(this.dustOpen);
    }
    const magRest = restPos(rig.mag);
    const magRot = restRot(rig.mag);
    rig.mag.position.copy(magRest).addScaledVector(rig.magOut, rf.mag);
    rig.mag.rotation.set(
      magRot.x + rig.magOutRot.x * rf.mag, magRot.y + rig.magOutRot.y * rf.mag, magRot.z + rig.magOutRot.z * rf.mag
    );
    const handRest = restPos(rig.leftHand);
    rig.leftHand.position.copy(handRest).lerp(tmpV.copy(rig.mag.position).sub(magRest).add(handRest).add(rig.leftHandOnMag), rf.hand * (rig.handReach ?? 1));
    rig.tick?.(dt, { fireHeat: this.heat, reload: rf.mag, time: this.time });

    // Muzzle flash + light
    (this.flashSprite.material as THREE.SpriteMaterial).opacity = this.flash;
    (this.flashCore.material as THREE.SpriteMaterial).opacity = this.flash;
    this.muzzleLight.intensity = this.flash * rig.flash.light * 0.06;

    this.updateShells(dt);

    // ---- Pose in camera space ----
    const equip = this.switcher.equip;
    const lower = 1 - easeOut(equip);
    const pose = rf.pose;
    const bx = Math.cos(this.bobPhase * 0.5) * 0.007 * this.bobAmount * (1 + this.sprint);
    const by = Math.abs(Math.sin(this.bobPhase * 0.5)) * 0.008 * this.bobAmount * (1 + this.sprint);
    const breathe = Math.sin(this.time * 1.6);

    rig.root.position.set(
      rig.hipPos.x + rig.reloadPos.x * pose + bx + this.sway.x * 0.06 - 0.02 * this.sprint + 0.03 * lower,
      rig.hipPos.y + rig.reloadPos.y * pose + by + breathe * 0.0012 + this.sway.y * 0.06 - 0.03 * this.sprint - 0.16 * lower + rf.seat * 0.006,
      rig.hipPos.z + rig.reloadPos.z * pose + this.back.x + 0.02 * this.sprint
    );
    tmpE.set(
      rig.hipRot.x + rig.reloadRot.x * pose + this.climb.x + this.sway.y + breathe * 0.004 - 0.3 * this.sprint - 0.7 * lower + rf.seat * 0.06,
      rig.hipRot.y + rig.reloadRot.y * pose + this.sway.x + 0.55 * this.sprint,
      rig.hipRot.z + rig.reloadRot.z * pose + this.roll.x - this.sway.x * 0.5 + bx * 2 + 0.35 * this.sprint + 0.25 * lower,
      'YXZ'
    );
    rig.root.quaternion.setFromEuler(tmpE);
  }

  private spawnShell(): void {
    const s = this.shells.find((x) => x.life <= 0);
    if (!s || !this.rig.eject) return;
    this.rig.root.updateMatrixWorld(true);
    this.rig.eject.getWorldPosition(s.mesh.position);
    s.vel.set(0.9 + Math.random() * 0.4, 0.9 + Math.random() * 0.4, 0.15 + Math.random() * 0.2);
    s.spin.set(Math.random() * 30, Math.random() * 10, 15 + Math.random() * 20);
    s.mesh.rotation.set(0, 0, Math.PI / 2);
    s.life = 0.55;
    s.mesh.visible = true;
  }

  private updateShells(dt: number): void {
    for (const s of this.shells) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) { s.mesh.visible = false; continue; }
      s.vel.y -= 7 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.spin.x * dt;
      s.mesh.rotation.y += s.spin.y * dt;
      s.mesh.rotation.z += s.spin.z * dt;
    }
  }

  dispose(): void {
    for (const s of this.shells) s.mesh.visible = false;
  }
}
