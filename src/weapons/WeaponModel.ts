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
import { RocketLauncherModel } from './models/RocketLauncherModel';
import { GunRig, restPos, restRot } from './models/GunRig';
import { ViewModelRenderer } from './ViewModelRenderer';
import { createVMMaterial } from './models/ViewModelMaterials';
import { getMuzzleFlashTexture, getGlowTexture } from './models/WeaponTextures';
import {
  ReloadTimer, SwitchState, Spring, stepSpring, damp, reloadFrame, clamp01, easeOut, easeInOut, ReloadFrame, HandAnchor,
} from './ViewModelAnimation';
import { HandPose, OPEN_POSE, THUMB_F, lerpPose, newPose, poseIdx } from './models/Hands';
import type { Hold } from './models/GripSolver';

/** Shoulders in viewmodel camera space (off-screen, behind and below the camera). */
const SHOULDER_R = new THREE.Vector3(0.2, -0.5, 0.2);
const SHOULDER_L = new THREE.Vector3(-0.22, -0.5, 0.14);
/** Gun-space bulge added to the support hand's path between anchors (down, left, toward the camera). */
const HAND_ARC = new THREE.Vector3(-0.012, -0.022, 0.014);
const ONE = new THREE.Vector3(1, 1, 1);
const tmpM = new THREE.Matrix4();
const tmpM2 = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpE2 = new THREE.Euler();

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
  const rig = id === 'pistol' ? PistolModel.build() : id === 'machinegun' ? MachineGunModel.build()
    : id === 'rocket-launcher' ? RocketLauncherModel.build() : LaserGunModel.build();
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
  private rPose: HandPose = newPose();
  private lPose: HandPose = newPose();
  private holdA = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  private holdB = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  private loaded = true;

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
    for (const o of [rig.cycler, rig.rack, rig.trigger, rig.hammer, rig.dustCover, rig.mag]) {
      if (!o) continue;
      o.position.copy(restPos(o));
      o.rotation.copy(restRot(o));
    }
    return rig;
  }

  /**
   * Build every gun and draw each once while the title screen is up, so the
   * first weapon switch does not stall on mesh building or shader compiles.
   */
  prewarm(ids: readonly string[], drawFrame: () => void): void {
    const original = this.currentWeaponId;
    for (const id of ids) {
      if (id === original) continue;
      this.vm.scene.remove(this.rig.root);
      this.rig = this.attach(id);
      // show the muzzle flash and a shell so their shaders compile too
      this.flash = 1;
      this.shells[0].mesh.visible = true;
      drawFrame();
    }
    this.vm.scene.remove(this.rig.root);
    this.rig = this.attach(original);
    this.flash = 0;
    this.shells[0].mesh.visible = false;
    drawFrame();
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

  /** Stop a running reload animation (the gun is being reset for a new run). */
  cancelReload(): void {
    this.reloadTimer.cancel();
  }

  isReloading(): boolean {
    return this.reloadTimer.active;
  }

  /** Whether the gun in hand has a round chambered (hides the rocket in an empty tube). */
  setLoaded(loaded: boolean): void {
    this.loaded = loaded;
  }

  /** World-camera kick (rad/s) for the gun in hand, 0 when it has none. */
  getCameraKick(): number {
    return this.rig.cameraKick ?? 0;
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
      case 'rocket-launcher': return RocketLauncherModel.getBarrelTipOffset();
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
    const rf = reloadFrame(this.reloadTimer.t, rig.reloadPhases);
    if (rig.loadFromPouch && rig.reloadPhases && this.reloadTimer.active) {
      // Hand-loaded round: a fresh one waits at the pouch until it is carried up
      const P = rig.reloadPhases;
      const tt = this.reloadTimer.t;
      if (tt < P.back[0]) { rf.magAway = 1; rf.magSlide = 1; }
      else if (tt < P.in[0]) rf.magSlide = 1;
    }
    if (rig.loadFromPouch && rig.reloadPhases) {
      rig.mag.visible = this.reloadTimer.active ? this.reloadTimer.t >= rig.reloadPhases.grab[0] : this.loaded;
    }

    // ---- Moving parts ----
    const c = this.cycleT;
    const cycle = c >= 1 ? 0 : c < 0.35 ? easeOut(c / 0.35) : 1 - easeInOut((c - 0.35) / 0.65);
    const rackK = rig.rackHeld ? rf.handRack : rf.rack;
    if (rig.cycler) {
      const rackOffset = rig.rack === rig.cycler ? rf.rack * rig.rackAxis.z : 0;
      const held = rig.boltLock ? rf.boltHeld * rig.cycleTravel : 0;
      rig.cycler.position.z = restPos(rig.cycler).z + Math.max(cycle * rig.cycleTravel, rackOffset, held);
    }
    if (rig.rack && rig.rack !== rig.cycler && rig.rack !== rig.mag) {
      const rr = restRot(rig.rack);
      rig.rack.position.copy(restPos(rig.rack)).addScaledVector(rig.rackAxis, rackK);
      rig.rack.rotation.set(rr.x + rig.rackRot.x * rackK, rr.y + rig.rackRot.y * rackK, rr.z + rig.rackRot.z * rackK);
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
    const twist = rig.rack === rig.mag ? rackK : 0;
    rig.mag.position.copy(magRest).addScaledVector(rig.magOut, rf.magSlide).addScaledVector(rig.magStow, rf.magAway);
    rig.mag.rotation.set(
      magRot.x + rig.magOutRot.x * rf.magSlide + rig.magStowRot.x * rf.magAway + rig.rackRot.x * twist,
      magRot.y + rig.magOutRot.y * rf.magSlide + rig.magStowRot.y * rf.magAway + rig.rackRot.y * twist,
      magRot.z + rig.magOutRot.z * rf.magSlide + rig.magStowRot.z * rf.magAway + rig.rackRot.z * twist
    );
    rig.mag.updateMatrix();
    this.poseHands(rig, rf);
    rig.tick?.(dt, { fireHeat: this.heat, reload: rf.empty, time: this.time });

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
      rig.hipPos.z + rig.reloadPos.z * pose + this.back.x + 0.02 * this.sprint + rf.handRack * pose * 0.006 - rf.snap * 0.004
    );
    tmpE.set(
      rig.hipRot.x + rig.reloadRot.x * pose + this.climb.x + this.sway.y + breathe * 0.004 - 0.3 * this.sprint - 0.7 * lower + rf.seat * 0.06 + rf.snap * 0.035,
      rig.hipRot.y + rig.reloadRot.y * pose + this.sway.x + 0.55 * this.sprint,
      rig.hipRot.z + rig.reloadRot.z * pose + this.roll.x - this.sway.x * 0.5 + bx * 2 + 0.35 * this.sprint + 0.25 * lower,
      'YXZ'
    );
    rig.root.quaternion.setFromEuler(tmpE);

    // Forearms aim at fixed shoulders, so gun motion (recoil, sway, reload) bends the wrists
    rig.root.updateMatrixWorld(true);
    rig.rightHand.aimForearm(SHOULDER_R);
    rig.leftHand.aimForearm(SHOULDER_L);
  }

  /** Trigger finger, support-hand target along the reload track, finger closure and idle micro-motion. */
  private poseHands(rig: GunRig, rf: ReloadFrame): void {
    const t = this.time;
    // Trigger hand: wrapped grip, index follows the trigger; fingers breathe a little (only ever relaxing off the grip)
    lerpPose(this.rPose, rig.rightGrip.pose, rig.rightPull, easeOut(this.triggerPull));
    for (let f = 0; f < 4; f++) {
      const relax = (0.5 + 0.5 * Math.sin(t * 1.1 + f * 1.7)) * (f === 0 ? 0.05 * (1 - this.triggerPull) : 0.012);
      this.rPose[poseIdx(f, 1)] -= relax;
      this.rPose[poseIdx(f, 2)] -= relax * 0.6;
    }
    this.rPose[poseIdx(THUMB_F, 2)] -= (0.5 + 0.5 * Math.sin(t * 0.7)) * 0.04;
    rig.rightHand.setPose(this.rPose);

    // Support hand: blend between the two anchors of the current reload step
    const b = rf.hand.blend;
    const from = this.anchorHold(rig, rf.hand.from, rf.handRack, this.holdA);
    const to = this.anchorHold(rig, rf.hand.to, rf.handRack, this.holdB);
    const hand = rig.leftHand.root;
    hand.position.copy(this.holdA.pos).lerp(this.holdB.pos, b);
    if (rf.hand.from !== rf.hand.to) {
      // Travel on a slight arc out of the gun's way
      hand.position.addScaledVector(HAND_ARC, Math.sin(Math.PI * clamp01(b)));
    }
    hand.quaternion.copy(this.holdA.quat).slerp(this.holdB.quat, clamp01(b));
    const part = b < 0.5 ? from : to;
    lerpPose(this.lPose, OPEN_POSE, part, rf.close);
    const idle = rf.phase === 'idle' ? 1 : 0;
    for (let f = 0; f < 4; f++) {
      const relax = (0.5 + 0.5 * Math.sin(t * 0.9 + f * 2.3)) * 0.015 * idle;
      this.lPose[poseIdx(f, 1)] -= relax;
      this.lPose[poseIdx(f, 2)] -= relax;
    }
    rig.leftHand.setPose(this.lPose);
  }

  /** The support hand's gun-space placement for an anchor; returns that hold's finger pose. */
  private anchorHold(rig: GunRig, a: HandAnchor, handRack: number, out: { pos: THREE.Vector3; quat: THREE.Quaternion }): HandPose {
    let hold: Hold;
    if (a === 'grip' || (a === 'rack' && !rig.rack)) {
      out.pos.copy(rig.leftGrip.pos);
      out.quat.copy(rig.leftGrip.quat);
      return rig.leftGrip.pose;
    }
    if (a === 'mag') {
      hold = rig.leftOnMag;
      tmpM.copy(rig.mag.matrix);
    } else {
      hold = rig.leftOnRack;
      const o = rig.rack!;
      const rr = restRot(o);
      tmpE2.set(rr.x + rig.rackRot.x * handRack, rr.y + rig.rackRot.y * handRack, rr.z + rig.rackRot.z * handRack);
      tmpM.compose(tmpV.copy(restPos(o)).addScaledVector(rig.rackAxis, handRack), tmpQ.setFromEuler(tmpE2), ONE);
    }
    tmpM2.compose(hold.pos, hold.quat, ONE);
    tmpM.multiply(tmpM2).decompose(out.pos, out.quat, tmpS);
    return hold.pose;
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
