/**
 * Unit tests for the pure viewmodel animation maths
 */

import { describe, it, expect } from 'vitest';
import {
  reloadFrame,
  RELOAD_PHASES,
  RACK_PEAK,
  ReloadTimer,
  stepSpring,
  damp,
  SwitchState,
} from '../../../src/weapons/ViewModelAnimation';

describe('reloadFrame', () => {
  const P = RELOAD_PHASES;
  const mid = (s: readonly [number, number]) => (s[0] + s[1]) / 2;
  const peakT = P.rack[0] + (P.rack[1] - P.rack[0]) * RACK_PEAK;

  it('returns the idle frame outside 0..1', () => {
    for (const t of [-1, 0, 1, 2]) {
      const f = reloadFrame(t);
      expect(f.phase).toBe('idle');
      expect(f.pose + f.magSlide + f.magAway + f.empty + f.seat + f.rack + f.handRack + f.boltHeld + f.snap).toBe(0);
      expect(f.hand).toEqual({ from: 'grip', to: 'grip', blend: 0 });
      expect(f.close).toBe(1);
    }
  });

  it('walks through the phases in order', () => {
    const seen: string[] = [];
    for (let t = 0.001; t < 1; t += 0.001) {
      const p = reloadFrame(t).phase;
      if (seen[seen.length - 1] !== p) seen.push(p);
    }
    expect(seen).toEqual(['reach', 'out', 'swap', 'in', 'seat', 'rack', 'return']);
  });

  it('moves the support hand grip -> mag -> rack -> grip', () => {
    const anchors: string[] = [];
    for (let t = 0.001; t < 1; t += 0.001) {
      const { from, to } = reloadFrame(t).hand;
      const key = `${from}>${to}`;
      if (anchors[anchors.length - 1] !== key) anchors.push(key);
    }
    expect(anchors).toEqual(['grip>mag', 'mag>rack', 'rack>grip']);
    // The hand arrives at each anchor before it has to act there.
    expect(reloadFrame(P.grab[1]).hand.blend).toBeCloseTo(1);
    expect(reloadFrame(P.rackGrab[1]).hand.blend).toBeCloseTo(1);
    expect(reloadFrame(0.995).hand).toMatchObject({ to: 'grip' });
    expect(reloadFrame(0.995).hand.blend).toBeCloseTo(1, 1);
  });

  it('opens and closes the support fingers at each hand-off', () => {
    expect(reloadFrame(0.01).close).toBeCloseTo(1); // still on the grip
    expect(reloadFrame(P.release[1] + 0.01).close).toBeCloseTo(0); // let go of the grip
    expect(reloadFrame(P.grab[1] + 0.01).close).toBeCloseTo(1); // holding the mag
    expect(reloadFrame(mid([P.out[0], P.seat[1]] as const)).close).toBeCloseTo(1); // carried through the swap
    expect(reloadFrame(P.letGo[1] + 0.005).close).toBeCloseTo(0); // off the mag
    expect(reloadFrame(P.rackGrab[1] + 0.005).close).toBeCloseTo(1); // on the rack part
    expect(reloadFrame(P.rackLetGo[1] + 0.01).close).toBeCloseTo(0); // off the rack part
    expect(reloadFrame(0.999).close).toBeCloseTo(1, 1); // back on the grip
  });

  it('pulls the mag out, swaps it, then seats it with a push', () => {
    expect(reloadFrame(P.grab[0]).magSlide).toBe(0);
    expect(reloadFrame(P.out[1]).magSlide).toBeCloseTo(1);
    expect(reloadFrame(P.out[1]).magAway).toBe(0);
    expect(reloadFrame(mid([P.away[1], P.back[0]] as const)).magAway).toBeCloseTo(1);
    expect(reloadFrame(P.back[1]).magAway).toBeCloseTo(0);
    expect(reloadFrame(P.back[1]).magSlide).toBeCloseTo(1);
    expect(reloadFrame(P.in[1]).magSlide).toBeCloseTo(0);
    expect(reloadFrame(mid(P.out)).empty).toBeGreaterThan(0);
    expect(reloadFrame(mid(P.away)).empty).toBe(1);
    expect(reloadFrame(P.seat[1]).empty).toBe(0);
    expect(reloadFrame(mid(P.seat)).seat).toBeCloseTo(1);
    expect(reloadFrame(P.in[0]).seat).toBe(0);
  });

  it('holds the bolt until the rack, then snaps it home', () => {
    expect(reloadFrame(0.1).boltHeld).toBe(1);
    expect(reloadFrame(P.seat[1]).boltHeld).toBe(1);
    expect(reloadFrame(peakT - 0.001).rack).toBeGreaterThan(0.95);
    expect(reloadFrame(peakT + 0.001).boltHeld).toBe(0);
    expect(reloadFrame(peakT + 0.03).snap).toBeCloseTo(1);
    expect(reloadFrame(P.seat[1]).snap).toBe(0);
    // The hand stays back while the part snaps home without it.
    expect(reloadFrame(P.rack[1] - 0.002).handRack).toBe(1);
    expect(reloadFrame(P.rack[1] - 0.002).rack).toBeLessThan(0.2);
  });

  it('returns to rest at the end', () => {
    const end = reloadFrame(0.999);
    expect(end.pose).toBeLessThan(0.01);
    expect(end.rack).toBe(0);
    expect(end.magSlide + end.magAway + end.empty).toBe(0);
  });

  it('keeps every channel within range', () => {
    for (let t = 0; t <= 1; t += 0.005) {
      const f = reloadFrame(t);
      for (const v of [f.pose, f.magSlide, f.magAway, f.empty, f.seat, f.rack, f.handRack, f.boltHeld, f.snap, f.close]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
      // Anticipation / overshoot stay small.
      expect(f.hand.blend).toBeGreaterThan(-0.15);
      expect(f.hand.blend).toBeLessThan(1.15);
    }
  });
});

describe('ReloadTimer', () => {
  it('runs for its duration and reports finish once', () => {
    const timer = new ReloadTimer();
    expect(timer.start(1.5)).toBe(true);
    let finished = 0;
    let frames = 0;
    while (timer.active && frames < 1000) {
      if (timer.update(1 / 60)) finished++;
      frames++;
    }
    expect(finished).toBe(1);
    expect(frames).toBeGreaterThanOrEqual(89);
    expect(frames).toBeLessThanOrEqual(91);
    expect(timer.t).toBe(0);
  });

  it('refuses to restart while running and rejects zero duration', () => {
    const timer = new ReloadTimer();
    expect(timer.start(0)).toBe(false);
    expect(timer.start(1)).toBe(true);
    timer.update(0.5);
    expect(timer.start(1)).toBe(false);
    expect(timer.t).toBeCloseTo(0.5);
  });

  it('cancel stops without finishing', () => {
    const timer = new ReloadTimer();
    timer.start(1);
    timer.update(0.3);
    timer.cancel();
    expect(timer.active).toBe(false);
    expect(timer.update(1)).toBe(false);
  });
});

describe('stepSpring', () => {
  const run = (fps: number) => {
    const s = { x: 0, v: 0 };
    const frames = Math.round(0.5 * fps);
    for (let i = 0; i < frames; i++) stepSpring(s, 1, 300, 22, 1 / fps);
    return s.x;
  };

  it('converges to the target', () => {
    const s = { x: 0, v: 0 };
    for (let i = 0; i < 120; i++) stepSpring(s, 1, 300, 22, 1 / 60);
    expect(s.x).toBeCloseTo(1, 3);
  });

  it('gives the same result at 30, 60 and 144 fps', () => {
    const at60 = run(60);
    expect(run(30)).toBeCloseTo(at60, 3);
    expect(run(144)).toBeCloseTo(at60, 3);
  });

  it('stays stable on a long frame', () => {
    const s = { x: 0, v: 0 };
    stepSpring(s, 1, 300, 22, 5);
    expect(Number.isFinite(s.x)).toBe(true);
    expect(Math.abs(s.x)).toBeLessThan(2);
  });
});

describe('damp', () => {
  it('is frame-rate independent', () => {
    const one = damp(10, 0.1);
    const two = 1 - (1 - damp(10, 0.05)) ** 2;
    expect(two).toBeCloseTo(one, 10);
    expect(damp(10, 0)).toBe(0);
  });
});

describe('SwitchState', () => {
  const settle = (s: SwitchState) => {
    for (let i = 0; i < 100; i++) s.update(1 / 60);
  };

  it('lowers, hands back the new id once, then raises', () => {
    const s = new SwitchState(0.16, 0.3);
    settle(s);
    expect(s.equip).toBe(1);
    expect(s.switching).toBe(false);
    expect(s.request('machinegun', 'pistol')).toBe(true);
    const ids: string[] = [];
    for (let i = 0; i < 60; i++) {
      const id = s.update(1 / 60);
      if (id) ids.push(id);
    }
    expect(ids).toEqual(['machinegun']);
    expect(s.equip).toBe(1);
    expect(s.switching).toBe(false);
  });

  it('ignores a request for the gun in hand', () => {
    const s = new SwitchState();
    settle(s);
    expect(s.request('pistol', 'pistol')).toBe(false);
  });

  it('cancels when the current gun is requested while lowering', () => {
    const s = new SwitchState();
    settle(s);
    s.request('laser-gun', 'pistol');
    s.update(0.05);
    expect(s.request('pistol', 'pistol')).toBe(true);
    for (let i = 0; i < 60; i++) expect(s.update(1 / 60)).toBeNull();
    expect(s.equip).toBe(1);
  });

  it('retargets mid-lower to the latest request', () => {
    const s = new SwitchState();
    settle(s);
    s.request('machinegun', 'pistol');
    s.update(0.05);
    expect(s.request('laser-gun', 'pistol')).toBe(true);
    let got: string | null = null;
    for (let i = 0; i < 60 && !got; i++) got = s.update(1 / 60);
    expect(got).toBe('laser-gun');
  });
});
