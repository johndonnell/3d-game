/**
 * Unit tests for the pure viewmodel animation maths
 */

import { describe, it, expect } from 'vitest';
import {
  reloadFrame,
  RELOAD_PHASES,
  ReloadTimer,
  stepSpring,
  damp,
  SwitchState,
} from '../../../src/weapons/ViewModelAnimation';

describe('reloadFrame', () => {
  it('returns the idle frame outside 0..1', () => {
    for (const t of [-1, 0, 1, 2]) {
      const f = reloadFrame(t);
      expect(f.phase).toBe('idle');
      expect(f.pose + f.mag + f.hand + f.rack + f.seat).toBe(0);
    }
  });

  it('walks through the phases in order', () => {
    expect(reloadFrame(0.2).phase).toBe('mag-out');
    expect(reloadFrame(0.5).phase).toBe('mag-in');
    expect(reloadFrame(0.75).phase).toBe('rack');
    expect(reloadFrame(0.95).phase).toBe('finish');
  });

  it('drops the mag fully out, then seats it again', () => {
    const out = reloadFrame((RELOAD_PHASES.magOut[1] + RELOAD_PHASES.magIn[0]) / 2);
    expect(out.mag).toBeCloseTo(1);
    expect(out.pose).toBeCloseTo(1);
    expect(out.hand).toBeCloseTo(1);
    expect(reloadFrame(RELOAD_PHASES.magIn[1] + 0.01).mag).toBeCloseTo(0);
  });

  it('racks after the mag is seated and returns to rest at the end', () => {
    const r = RELOAD_PHASES.rack;
    expect(reloadFrame(r[0] + (r[1] - r[0]) * 0.55).rack).toBeCloseTo(1);
    const end = reloadFrame(0.999);
    expect(end.pose).toBeLessThan(0.01);
    expect(end.rack).toBeCloseTo(0);
  });

  it('keeps every channel within 0..1', () => {
    for (let t = 0; t <= 1; t += 0.01) {
      const f = reloadFrame(t);
      for (const v of [f.pose, f.mag, f.hand, f.rack, f.seat]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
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
