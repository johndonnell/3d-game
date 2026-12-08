/**
 * WeaponSounds - Procedurally synthesised combat audio (no sound files).
 *
 * Every sound is rendered once into an AudioBuffer with an OfflineAudioContext
 * (a few variants each), then played back with small random pitch/volume changes.
 * Playback is just a buffer source per shot, which is cheap enough for full-auto fire.
 *
 * Layers per gunshot, the way game audio is usually built:
 *   transient "crack" (bright noise) + body "thump" (pitched-down sine) +
 *   mechanical click + room tail (filtered noise), with soft clipping for weight.
 */

import * as THREE from 'three';

type SoundId =
  | 'pistol' | 'mg' | 'mgLauncher' | 'laser' | 'laserCharged'
  | 'dryFire' | 'magOut' | 'magIn' | 'rack' | 'cellOut' | 'cellIn' | 'equip'
  | 'shell' | 'impactWall' | 'impactRicochet' | 'impactFlesh' | 'impactEnergy'
  | 'explosion' | 'enemySpit' | 'enemyBolt'
  | 'rocketLaunch' | 'rocketHiss' | 'rocketBoom' | 'rocketSlide' | 'rocketLoad' | 'rocketLatch';

/** Length of the crossfade that makes the looping rocket hiss seamless. */
const LOOP_FADE = 0.25;

const SAMPLE_RATE = 44100;
const VARIANTS = 4;
const MAX_VOICES = 32;

// ---------------------------------------------------------------------------
// Synthesis helpers (all run inside an OfflineAudioContext)
// ---------------------------------------------------------------------------
type Ctx = OfflineAudioContext;

function noiseBuffer(ctx: Ctx, seconds: number, seed: number): AudioBuffer {
  const len = Math.max(1, Math.floor(seconds * ctx.sampleRate));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let s = seed * 9301 + 49297;
  for (let i = 0; i < len; i++) {
    s = (s * 9301 + 49297) % 233280;
    d[i] = (s / 233280) * 2 - 1;
  }
  return buf;
}

/** Noise burst through a filter with an exponential envelope. */
function noise(
  ctx: Ctx, out: AudioNode, t: number, dur: number, gain: number,
  type: BiquadFilterType, freq: number, q: number, seed: number, attack = 0.001, freqEnd?: number
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, dur + 0.05, seed);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.05);
}

/** Pitched tone with a frequency sweep and exponential envelope. */
function tone(
  ctx: Ctx, out: AudioNode, t: number, dur: number, gain: number,
  type: OscillatorType, f0: number, f1: number, attack = 0.002
): void {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** Soft clipper for punch. */
function saturator(ctx: Ctx, amount: number): WaveShaperNode {
  const ws = ctx.createWaveShaper();
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  ws.curve = curve;
  return ws;
}

/** Short metallic click (two detuned high partials). */
function click(ctx: Ctx, out: AudioNode, t: number, gain: number, freq: number, seed: number): void {
  noise(ctx, out, t, 0.025, gain, 'bandpass', freq, 6, seed);
  tone(ctx, out, t, 0.04, gain * 0.35, 'square', freq * 0.9, freq * 0.6);
}

type Recipe = (ctx: Ctx, out: AudioNode, v: number, rnd: () => number) => void;

const RECIPES: Record<SoundId, { seconds: number; recipe: Recipe }> = {
  pistol: {
    seconds: 0.9,
    recipe: (ctx, out, v, r) => {
      const sat = saturator(ctx, 2.5);
      sat.connect(out);
      noise(ctx, sat, 0, 0.09, 0.9, 'bandpass', 2600 + r() * 600, 0.8, v + 1);      // crack
      noise(ctx, sat, 0, 0.03, 0.7, 'highpass', 5000, 0.7, v + 2);                  // snap
      tone(ctx, sat, 0, 0.12, 0.8, 'sine', 150 + r() * 20, 45);                      // thump
      click(ctx, out, 0.002, 0.25, 3200, v + 3);                                     // slide
      noise(ctx, out, 0.02, 0.7, 0.12, 'lowpass', 1800, 0.5, v + 4, 0.01, 400);     // room tail
    },
  },
  mg: {
    seconds: 0.6,
    recipe: (ctx, out, v, r) => {
      const sat = saturator(ctx, 3);
      sat.connect(out);
      noise(ctx, sat, 0, 0.07, 0.9, 'bandpass', 1900 + r() * 500, 0.9, v + 11);
      noise(ctx, sat, 0, 0.02, 0.6, 'highpass', 4500, 0.7, v + 12);
      tone(ctx, sat, 0, 0.09, 0.9, 'sine', 120 + r() * 15, 40);
      click(ctx, out, 0.003, 0.18, 2600, v + 13);
      noise(ctx, out, 0.015, 0.45, 0.1, 'lowpass', 1400, 0.5, v + 14, 0.01, 300);
    },
  },
  mgLauncher: {
    seconds: 0.9,
    recipe: (ctx, out, v) => {
      tone(ctx, out, 0, 0.25, 0.9, 'sine', 90, 35, 0.004);                           // thoomp
      noise(ctx, out, 0, 0.18, 0.4, 'lowpass', 900, 0.7, v + 21, 0.003, 200);
      click(ctx, out, 0.0, 0.25, 1800, v + 22);
      noise(ctx, out, 0.05, 0.6, 0.08, 'bandpass', 700, 0.6, v + 23, 0.02);          // whoosh
    },
  },
  laser: {
    seconds: 0.5,
    recipe: (ctx, out, v, r) => {
      const f = 1500 + r() * 300;
      tone(ctx, out, 0, 0.22, 0.35, 'sawtooth', f, 180, 0.003);                       // pew sweep
      tone(ctx, out, 0, 0.18, 0.35, 'square', f * 0.5, 120, 0.003);
      tone(ctx, out, 0, 0.12, 0.4, 'sine', 900, 300);                                 // body
      noise(ctx, out, 0, 0.05, 0.2, 'highpass', 6000, 0.7, v + 31);                   // zap edge
      tone(ctx, out, 0.02, 0.3, 0.06, 'sine', 3200, 2600, 0.02);                      // shimmer
    },
  },
  laserCharged: {
    seconds: 1.2,
    recipe: (ctx, out, v) => {
      tone(ctx, out, 0, 0.5, 0.45, 'sawtooth', 700, 90, 0.004);
      tone(ctx, out, 0, 0.45, 0.4, 'square', 350, 60, 0.004);
      tone(ctx, out, 0, 0.35, 0.6, 'sine', 160, 40, 0.004);                            // sub boom
      noise(ctx, out, 0, 0.5, 0.25, 'bandpass', 3000, 1.5, v + 41, 0.002, 500);        // crackle
      noise(ctx, out, 0.05, 0.9, 0.08, 'lowpass', 2000, 0.6, v + 42, 0.05, 300);       // tail
    },
  },
  dryFire: {
    seconds: 0.15,
    recipe: (ctx, out, v) => click(ctx, out, 0, 0.35, 2200, v + 51),
  },
  magOut: {
    seconds: 0.35,
    recipe: (ctx, out, v) => {
      click(ctx, out, 0, 0.35, 1800, v + 61);
      noise(ctx, out, 0.02, 0.18, 0.12, 'bandpass', 2500, 1.2, v + 62, 0.02);          // slide out
    },
  },
  magIn: {
    seconds: 0.3,
    recipe: (ctx, out, v) => {
      noise(ctx, out, 0, 0.08, 0.1, 'bandpass', 2200, 1.2, v + 71, 0.02);
      click(ctx, out, 0.08, 0.5, 1500, v + 72);                                        // clack
      tone(ctx, out, 0.08, 0.06, 0.25, 'sine', 300, 120);
    },
  },
  rack: {
    seconds: 0.35,
    recipe: (ctx, out, v) => {
      click(ctx, out, 0, 0.4, 2400, v + 81);                                           // pull
      noise(ctx, out, 0.01, 0.08, 0.12, 'bandpass', 3000, 1.5, v + 82, 0.01);
      click(ctx, out, 0.11, 0.5, 1700, v + 83);                                        // release
    },
  },
  cellOut: {
    seconds: 0.5,
    recipe: (ctx, out, v) => {
      tone(ctx, out, 0, 0.3, 0.2, 'sine', 900, 150, 0.01);                              // power down
      noise(ctx, out, 0, 0.12, 0.15, 'highpass', 5000, 0.7, v + 91);                    // hiss
      click(ctx, out, 0.05, 0.3, 1600, v + 92);
    },
  },
  cellIn: {
    seconds: 0.6,
    recipe: (ctx, out, v) => {
      click(ctx, out, 0, 0.4, 1500, v + 101);
      tone(ctx, out, 0.06, 0.4, 0.22, 'sine', 200, 1400, 0.02);                          // power up
      tone(ctx, out, 0.06, 0.4, 0.08, 'square', 400, 2800, 0.02);
    },
  },
  equip: {
    seconds: 0.3,
    recipe: (ctx, out, v) => {
      noise(ctx, out, 0, 0.12, 0.08, 'bandpass', 1200, 0.8, v + 111, 0.03);              // cloth
      click(ctx, out, 0.1, 0.25, 2000, v + 112);
    },
  },
  shell: {
    seconds: 0.5,
    recipe: (ctx, out, v, r) => {
      const f = 4200 + r() * 1500;
      tone(ctx, out, 0, 0.12, 0.06, 'sine', f, f * 0.98);                                 // ping
      tone(ctx, out, 0.13 + r() * 0.05, 0.08, 0.035, 'sine', f * 1.1, f * 1.08);          // bounce
      tone(ctx, out, 0.24 + r() * 0.05, 0.05, 0.02, 'sine', f * 1.2, f * 1.18);
    },
  },
  impactWall: {
    seconds: 0.4,
    recipe: (ctx, out, v) => {
      noise(ctx, out, 0, 0.05, 0.5, 'bandpass', 3500, 1, v + 121);
      noise(ctx, out, 0, 0.25, 0.12, 'lowpass', 1200, 0.6, v + 122, 0.005, 300);         // debris
    },
  },
  impactRicochet: {
    seconds: 0.6,
    recipe: (ctx, out, v, r) => {
      noise(ctx, out, 0, 0.04, 0.4, 'bandpass', 3500, 1, v + 131);
      const f = 2600 + r() * 1200;
      tone(ctx, out, 0.01, 0.45, 0.12, 'sine', f, f * 0.55, 0.01);                       // whine
    },
  },
  impactFlesh: {
    seconds: 0.3,
    recipe: (ctx, out, v) => {
      tone(ctx, out, 0, 0.1, 0.5, 'sine', 180, 70);
      noise(ctx, out, 0, 0.12, 0.3, 'lowpass', 900, 0.8, v + 141, 0.003);
    },
  },
  impactEnergy: {
    seconds: 0.5,
    recipe: (ctx, out, v) => {
      noise(ctx, out, 0, 0.35, 0.25, 'bandpass', 4000, 2, v + 151, 0.002, 1500);          // sizzle
      tone(ctx, out, 0, 0.15, 0.15, 'triangle', 1200, 300);
    },
  },
  explosion: {
    seconds: 2.0,
    recipe: (ctx, out, v) => {
      const sat = saturator(ctx, 2);
      sat.connect(out);
      tone(ctx, sat, 0, 0.6, 1.0, 'sine', 80, 25, 0.005);                                 // boom
      noise(ctx, sat, 0, 0.9, 0.8, 'lowpass', 1500, 0.7, v + 161, 0.003, 120);            // blast
      noise(ctx, out, 0, 0.08, 0.5, 'highpass', 3000, 0.7, v + 162);                      // crack
      noise(ctx, out, 0.1, 1.8, 0.15, 'lowpass', 600, 0.5, v + 163, 0.1, 80);             // rumble tail
    },
  },
  rocketLaunch: {
    seconds: 1.6,
    recipe: (ctx, out, v, r) => {
      const sat = saturator(ctx, 2.2);
      sat.connect(out);
      tone(ctx, sat, 0, 0.32, 1.0, 'sine', 110 + r() * 15, 32, 0.004);                    // thump
      noise(ctx, sat, 0, 0.12, 0.7, 'lowpass', 2200, 0.7, v + 191, 0.002, 300);           // tube pop
      click(ctx, out, 0, 0.35, 1400, v + 192);                                              // latch release
      noise(ctx, out, 0.01, 0.9, 0.45, 'bandpass', 900, 0.9, v + 193, 0.03, 3200);         // ignition whoosh (rising)
      noise(ctx, out, 0.04, 1.4, 0.22, 'highpass', 2500, 0.6, v + 194, 0.08);              // rocket hiss leaving
      noise(ctx, out, 0.05, 1.3, 0.14, 'lowpass', 500, 0.5, v + 195, 0.05, 90);            // backblast rumble
    },
  },
  rocketHiss: {
    seconds: 1.5 + LOOP_FADE,
    recipe: (ctx, out, v) => {
      // Steady motor roar: a constant level the whole buffer, looped with a crossfade
      const g = ctx.createGain();
      g.gain.value = 1;
      g.connect(out);
      for (const [type, f, q, gain] of [['bandpass', 1400, 0.8, 0.5], ['highpass', 4200, 0.6, 0.22], ['lowpass', 320, 0.7, 0.4]] as const) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer(ctx, 1.5 + LOOP_FADE + 0.05, v + 201 + f);
        const fl = ctx.createBiquadFilter();
        fl.type = type;
        fl.frequency.value = f;
        fl.Q.value = q;
        const gg = ctx.createGain();
        gg.gain.value = gain;
        src.connect(fl).connect(gg).connect(g);
        src.start(0);
      }
      // Slow flutter
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 9;
      const lg = ctx.createGain();
      lg.gain.value = 0.18;
      lfo.connect(lg).connect(g.gain);
      lfo.start(0);
    },
  },
  rocketBoom: {
    seconds: 3.2,
    recipe: (ctx, out, v) => {
      const sat = saturator(ctx, 2.6);
      sat.connect(out);
      tone(ctx, sat, 0, 0.9, 1.0, 'sine', 70, 22, 0.004);                                  // sub boom
      tone(ctx, sat, 0, 0.35, 0.6, 'triangle', 150, 40, 0.003);                            // body
      noise(ctx, sat, 0, 1.3, 0.95, 'lowpass', 2400, 0.7, v + 211, 0.002, 110);           // blast
      noise(ctx, out, 0, 0.09, 0.7, 'highpass', 2800, 0.7, v + 212);                       // crack
      noise(ctx, out, 0.05, 0.5, 0.25, 'bandpass', 3200, 1.2, v + 213, 0.01, 900);         // debris sizzle
      for (let i = 0; i < 6; i++) click(ctx, out, 0.25 + i * 0.13 + (v % 7) * 0.006, 0.08, 900 + i * 260, v + 214 + i); // debris patter
      noise(ctx, out, 0.12, 3.0, 0.3, 'lowpass', 520, 0.5, v + 221, 0.15, 60);            // long rumble tail
    },
  },
  rocketSlide: {
    seconds: 0.4,
    recipe: (ctx, out, v) => {
      noise(ctx, out, 0, 0.28, 0.16, 'bandpass', 1500, 1.6, v + 231, 0.04, 900);           // rocket sliding into the tube
      click(ctx, out, 0, 0.2, 1100, v + 232);
    },
  },
  rocketLoad: {
    seconds: 0.5,
    recipe: (ctx, out, v) => {
      tone(ctx, out, 0, 0.12, 0.6, 'sine', 210, 70, 0.002);                                 // heavy clunk
      noise(ctx, out, 0, 0.1, 0.4, 'lowpass', 1400, 0.8, v + 241, 0.002);
      click(ctx, out, 0.01, 0.45, 900, v + 242);
      noise(ctx, out, 0.03, 0.3, 0.06, 'bandpass', 2600, 4, v + 243, 0.01);                 // metal ring
    },
  },
  rocketLatch: {
    seconds: 0.35,
    recipe: (ctx, out, v) => {
      click(ctx, out, 0, 0.45, 2000, v + 251);
      click(ctx, out, 0.07, 0.35, 1500, v + 252);
      tone(ctx, out, 0.12, 0.25, 0.08, 'sine', 1600, 2400, 0.01);                            // ready chirp
    },
  },
  enemySpit: {
    seconds: 0.4,
    recipe: (ctx, out, v) => {
      noise(ctx, out, 0, 0.2, 0.4, 'bandpass', 1600, 2, v + 171, 0.01, 400);              // splurt
      tone(ctx, out, 0, 0.15, 0.2, 'sine', 500, 150, 0.01);
    },
  },
  enemyBolt: {
    seconds: 0.5,
    recipe: (ctx, out, v) => {
      tone(ctx, out, 0, 0.3, 0.25, 'square', 600, 120, 0.004);
      tone(ctx, out, 0, 0.25, 0.2, 'sawtooth', 300, 80, 0.004);
      noise(ctx, out, 0, 0.08, 0.15, 'highpass', 4000, 0.7, v + 181);
    },
  },
};

async function render(id: SoundId, variant: number): Promise<AudioBuffer> {
  const { seconds, recipe } = RECIPES[id];
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  const master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(ctx.destination);
  let s = (variant + 1) * 7919 + id.length * 31;
  const rnd = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  recipe(ctx, master, variant * 1000, rnd);
  return ctx.startRendering();
}

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------
export class WeaponSounds {
  private ctx: AudioContext;
  private out: AudioNode;
  private buffers = new Map<SoundId, AudioBuffer[]>();
  private voices = 0;
  private ready = false;
  private lastPlayed = new Map<string, number>();
  private listenerPos = new THREE.Vector3();

  constructor(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    // Bus limiter: many overlapping shots and blasts never clip
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    limiter.connect(out);
    this.out = limiter;
  }

  /** Render all sounds in the background. Safe to call before the user clicks. */
  async load(): Promise<void> {
    if (typeof OfflineAudioContext === 'undefined') return;
    const ids = Object.keys(RECIPES) as SoundId[];
    await Promise.all(
      ids.map(async (id) => {
        const vs: AudioBuffer[] = [];
        const n = id === 'rocketHiss' ? 1 : VARIANTS;
        for (let v = 0; v < n; v++) {
          const b = await render(id, v);
          vs.push(id === 'rocketHiss' ? this.makeLoop(b) : b);
        }
        this.buffers.set(id, vs);
      })
    );
    this.ready = true;
  }

  /** Fold the tail onto the head (equal-power crossfade) so the buffer loops without a click. */
  private makeLoop(src: AudioBuffer): AudioBuffer {
    const fade = Math.floor(LOOP_FADE * src.sampleRate);
    const len = src.length - fade;
    const out = this.ctx.createBuffer(1, len, src.sampleRate);
    const a = src.getChannelData(0);
    const d = out.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = a[i];
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      d[i] = a[i] * Math.sin(t * Math.PI / 2) + a[len + i] * Math.cos(t * Math.PI / 2);
    }
    return out;
  }

  /** Browsers start audio suspended; call from a user gesture. */
  resume(): void {
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  updateListener(camera: THREE.Camera): void {
    const l = this.ctx.listener;
    const p = camera.position;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const t = this.ctx.currentTime;
    this.listenerPos.copy(p);
    if (l.positionX) {
      l.positionX.setValueAtTime(p.x, t);
      l.positionY.setValueAtTime(p.y, t);
      l.positionZ.setValueAtTime(p.z, t);
      l.forwardX.setValueAtTime(f.x, t);
      l.forwardY.setValueAtTime(f.y, t);
      l.forwardZ.setValueAtTime(f.z, t);
      l.upX.setValueAtTime(u.x, t);
      l.upY.setValueAtTime(u.y, t);
      l.upZ.setValueAtTime(u.z, t);
    } else {
      // Older Safari
      (l as unknown as { setPosition(x: number, y: number, z: number): void }).setPosition(p.x, p.y, p.z);
      (l as unknown as { setOrientation(...a: number[]): void }).setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
    }
  }

  /**
   * Play a sound. With a position it is placed in 3D (panned and quieter with distance).
   * minGapMs stops the same sound stacking up within a few milliseconds.
   */
  play(id: SoundId, opts: { volume?: number; position?: THREE.Vector3; delay?: number; pitch?: number; minGapMs?: number; refDistance?: number; rolloff?: number; lowpass?: number } = {}): void {
    if (!this.ready || this.voices >= MAX_VOICES || this.ctx.state !== 'running') return;
    const variants = this.buffers.get(id);
    if (!variants) return;

    if (opts.minGapMs) {
      const now = performance.now();
      if (now - (this.lastPlayed.get(id) ?? 0) < opts.minGapMs) return;
      this.lastPlayed.set(id, now);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = variants[Math.floor(Math.random() * variants.length)];
    src.playbackRate.value = (opts.pitch ?? 1) * (0.94 + Math.random() * 0.12);
    const g = this.ctx.createGain();
    g.gain.value = (opts.volume ?? 1) * (0.9 + Math.random() * 0.2);

    let node: AudioNode = src.connect(g);
    if (opts.lowpass && opts.lowpass < 18000) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = opts.lowpass;
      lp.Q.value = 0.5;
      node = node.connect(lp);
    }
    if (opts.position) {
      const pan = this.ctx.createPanner();
      pan.panningModel = 'equalpower';
      pan.distanceModel = 'inverse';
      pan.refDistance = opts.refDistance ?? 3;
      pan.maxDistance = 120;
      pan.rolloffFactor = opts.rolloff ?? 1.1;
      pan.positionX.value = opts.position.x;
      pan.positionY.value = opts.position.y;
      pan.positionZ.value = opts.position.z;
      node = node.connect(pan);
    }
    node.connect(this.out);

    this.voices++;
    src.onended = () => {
      this.voices--;
      src.disconnect();
    };
    src.start(this.ctx.currentTime + (opts.delay ?? 0));
  }

  // ---- Game-facing helpers --------------------------------------------------

  shot(weaponId: string | undefined, mode: 'primary' | 'secondary'): void {
    if (weaponId === 'rocket-launcher') {
      this.play('rocketLaunch', { volume: 1.0 });
      return;
    }
    if (weaponId === 'laser-gun') {
      this.play(mode === 'secondary' ? 'laserCharged' : 'laser', { volume: mode === 'secondary' ? 0.9 : 0.6 });
      return;
    }
    if (weaponId === 'machinegun') {
      if (mode === 'secondary') {
        this.play('mgLauncher', { volume: 0.9 });
      } else {
        this.play('mg', { volume: 0.75 });
        this.play('shell', { volume: 1.2, delay: 0.25 + Math.random() * 0.15, minGapMs: 120 });
      }
      return;
    }
    this.play('pistol', { volume: 0.8 });
    this.play('shell', { volume: 1.4, delay: 0.3 + Math.random() * 0.15 });
  }

  dryFire(): void {
    this.play('dryFire', { volume: 1.5, minGapMs: 250 });
  }

  /** Reload sequence timed to the reload length (seconds). */
  reload(weaponId: string | undefined, durationSeconds: number): void {
    const d = durationSeconds;
    if (weaponId === 'rocket-launcher') {
      this.play('rocketSlide', { volume: 1.4, delay: d * 0.5 });
      this.play('rocketLoad', { volume: 1.7, delay: d * 0.72 });
      this.play('rocketLatch', { volume: 1.4, delay: d * 0.84 });
      return;
    }
    if (weaponId === 'laser-gun') {
      this.play('cellOut', { volume: 1.2, delay: d * 0.15 });
      this.play('cellIn', { volume: 1.2, delay: d * 0.6 });
      return;
    }
    this.play('magOut', { volume: 1.6, delay: d * 0.12 });
    this.play('magIn', { volume: 1.3, delay: d * 0.55 });
    this.play('rack', { volume: 1.8, delay: d * 0.8 });
  }

  equip(): void {
    this.play('equip', { volume: 1.2, minGapMs: 80 });
  }

  impact(kind: 'wall' | 'flesh' | 'energy', position: THREE.Vector3): void {
    if (kind === 'energy') this.play('impactEnergy', { volume: 0.5, position, minGapMs: 25 });
    else if (kind === 'flesh') this.play('impactFlesh', { volume: 0.7, position, minGapMs: 25 });
    else this.play(Math.random() < 0.2 ? 'impactRicochet' : 'impactWall', { volume: 0.5, position, minGapMs: 25 });
  }

  explosion(position: THREE.Vector3): void {
    this.play('explosion', { volume: 1.0, position });
  }

  /**
   * Rocket blast: layered boom, quieter and duller with distance (a low-pass that
   * closes as it gets further away) and arriving late at the speed of sound.
   */
  rocketExplosion(position: THREE.Vector3): void {
    const d = position.distanceTo(this.listenerPos);
    const lowpass = Math.max(500, 18000 * Math.exp(-d / 22));
    const delay = Math.min(0.2, d / 343);
    this.play('rocketBoom', { volume: 1.25, position, refDistance: 9, rolloff: 0.85, lowpass, delay });
    if (d < 14) this.play('explosion', { volume: 0.6, position, refDistance: 6, delay }); // extra close-up crack
  }

  /** Looping 3D motor hiss that follows a rocket; stop() fades it out. */
  rocketFlight(position: THREE.Vector3): { update(p: THREE.Vector3): void; stop(): void } | null {
    if (!this.ready || this.voices >= MAX_VOICES || this.ctx.state !== 'running') return null;
    const buf = this.buffers.get('rocketHiss')?.[0];
    if (!buf) return null;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = 0.95 + Math.random() * 0.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.75, ctx.currentTime + 0.08);
    const pan = ctx.createPanner();
    pan.panningModel = 'equalpower';
    pan.distanceModel = 'inverse';
    pan.refDistance = 4;
    pan.maxDistance = 120;
    pan.rolloffFactor = 1.2;
    pan.positionX.value = position.x;
    pan.positionY.value = position.y;
    pan.positionZ.value = position.z;
    src.connect(g).connect(pan).connect(this.out);
    this.voices++;
    let stopped = false;
    src.onended = () => {
      this.voices--;
      src.disconnect();
      pan.disconnect();
    };
    src.start();
    return {
      update: (p) => {
        if (stopped) return;
        const t = ctx.currentTime;
        pan.positionX.setTargetAtTime(p.x, t, 0.02);
        pan.positionY.setTargetAtTime(p.y, t, 0.02);
        pan.positionZ.setTargetAtTime(p.z, t, 0.02);
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        src.stop(t + 0.08);
      },
    };
  }

  enemyShot(color: number, position: THREE.Vector3): void {
    this.play(color === 0x00ff00 ? 'enemySpit' : 'enemyBolt', { volume: 0.6, position, minGapMs: 30 });
  }
}
