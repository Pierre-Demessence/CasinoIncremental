import { describe, expect, it } from 'vitest';

import {
  lampShadowsAt,
  pixelRatioFor,
  QualityMonitor,
  SETTLE_MS,
  WARMUP_MS,
  WINDOW_MS,
} from '@/table/quality';

const SLOW = 40;
const FAST = 16;

interface Step { atMs: number; level: number }

/** Feeds frames of one duration for a span of time; returns each step with the time it happened at. */
function run(monitor: QualityMonitor, clock: { ms: number }, spanMs: number, frameMs: number, options: { dpr?: number; moving?: boolean } = {}): Step[] {
  const steps: Step[] = [];
  const end = clock.ms + spanMs;
  while (clock.ms < end) {
    clock.ms += frameMs;
    const level = monitor.frame(frameMs, options.moving ?? false, options.dpr ?? 2);
    if (level !== null)
      steps.push({ atMs: clock.ms, level });
  }
  return steps;
}

describe('levels', () => {
  it('pixel ratio is the screen\'s at level 0, 1 at levels 1 and 2, 0.75 at level 3', () => {
    expect([0, 1, 2, 3].map(l => pixelRatioFor(l as 0 | 1 | 2 | 3, 2))).toEqual([2, 1, 1, 0.75]);
    expect(pixelRatioFor(1, 0.5)).toBe(0.5);
  });

  it('lamps lose their shadows from level 2', () => {
    expect([0, 1, 2, 3].map(l => lampShadowsAt(l as 0 | 1 | 2 | 3))).toEqual([true, true, false, false]);
  });
});

describe('qualityMonitor', () => {
  it('stays at level 0 on a fast machine', () => {
    const monitor = new QualityMonitor();
    expect(run(monitor, { ms: 0 }, 30_000, FAST)).toEqual([]);
    expect(monitor.level).toBe(0);
  });

  it('steps down once the first 3 s and one 2 s window have passed', () => {
    const monitor = new QualityMonitor();
    const steps = run(monitor, { ms: 0 }, 10_000, SLOW);
    expect(steps[0]?.level).toBe(1);
    expect(steps[0]?.atMs ?? 0).toBeGreaterThanOrEqual(WARMUP_MS + WINDOW_MS);
    expect(steps[0]?.atMs ?? 0).toBeLessThan(WARMUP_MS + WINDOW_MS + 100);
  });

  it('steps one level at a time, at least 2 s apart, and stops at level 3', () => {
    const monitor = new QualityMonitor();
    const steps = run(monitor, { ms: 0 }, 60_000, SLOW);
    expect(steps.map(s => s.level)).toEqual([1, 2, 3]);
    for (let i = 1; i < steps.length; i++)
      expect(steps[i]!.atMs - steps[i - 1]!.atMs).toBeGreaterThanOrEqual(SETTLE_MS + WINDOW_MS - SLOW);
  });

  it('skips level 1 when the pixel ratio is already 1', () => {
    const monitor = new QualityMonitor();
    const steps = run(monitor, { ms: 0 }, 60_000, SLOW, { dpr: 1 });
    expect(steps.map(s => s.level)).toEqual([2, 3]);
  });

  it('stops where a further level would change nothing', () => {
    const monitor = new QualityMonitor();
    const steps = run(monitor, { ms: 0 }, 60_000, SLOW, { dpr: 0.75 });
    expect(steps.map(s => s.level)).toEqual([2]);
  });

  it('judges the average, not single frames: 50 fps passes, 40 fps steps down', () => {
    const fifty = new QualityMonitor();
    expect(run(fifty, { ms: 0 }, 20_000, 20)).toEqual([]);
    const forty = new QualityMonitor();
    expect(run(forty, { ms: 0 }, 20_000, 25).length).toBeGreaterThan(0);
  });

  it('ignores the first 3 s', () => {
    const monitor = new QualityMonitor();
    expect(run(monitor, { ms: 0 }, WARMUP_MS, SLOW)).toEqual([]);
  });

  it('ignores frames over 100 ms', () => {
    const monitor = new QualityMonitor();
    const clock = { ms: 0 };
    run(monitor, clock, WARMUP_MS + 100, FAST);
    const steps: Step[] = [];
    for (let i = 0; i < 100; i++) {
      clock.ms += 400;
      const level = monitor.frame(400, false, 2);
      if (level !== null)
        steps.push({ atMs: clock.ms, level });
    }
    expect(steps).toEqual([]);
    expect(run(monitor, clock, 10_000, FAST)).toEqual([]);
  });

  it('fast frames with occasional 150 ms hitches never step down', () => {
    const monitor = new QualityMonitor();
    const clock = { ms: 0 };
    const steps: Step[] = [];
    for (let i = 0; i < 3000; i++) {
      const dt = i % 20 === 19 ? 150 : FAST;
      clock.ms += dt;
      const level = monitor.frame(dt, false, 2);
      if (level !== null)
        steps.push({ atMs: clock.ms, level });
    }
    expect(steps).toEqual([]);
  });

  it('a huge first frame does not skip the 3 s warm-up', () => {
    const monitor = new QualityMonitor();
    expect(monitor.frame(5000, false, 2)).toBeNull();
    const clock = { ms: 0 };
    expect(run(monitor, clock, WARMUP_MS + WINDOW_MS - SLOW, SLOW)).toEqual([]);
    const steps = run(monitor, clock, 1000, SLOW);
    expect(steps[0]?.level).toBe(1);
  });

  it('a slow window does not count the 2 s after a step', () => {
    const monitor = new QualityMonitor();
    const clock = { ms: 0 };
    const first = run(monitor, clock, 10_000, SLOW)[0];
    expect(first?.level).toBe(1);
    // Slow frames right after the step are not judged: the next step needs 2 s of settling plus a full window.
    const second = run(monitor, clock, 10_000, SLOW)[0];
    expect((second?.atMs ?? 0) - (first?.atMs ?? 0)).toBeGreaterThanOrEqual(SETTLE_MS + WINDOW_MS - 100);
  });

  it('ignores the 2 s after a camera move', () => {
    const monitor = new QualityMonitor();
    const clock = { ms: 0 };
    run(monitor, clock, WARMUP_MS + 500, FAST);
    run(monitor, clock, 2000, SLOW, { moving: true });
    const moveEnd = clock.ms;
    const steps = run(monitor, clock, 10_000, SLOW);
    expect(steps[0]?.atMs ?? 0).toBeGreaterThanOrEqual(moveEnd + SETTLE_MS + WINDOW_MS);
  });

  it('never steps back up', () => {
    const monitor = new QualityMonitor();
    const clock = { ms: 0 };
    run(monitor, clock, 10_000, SLOW);
    const level = monitor.level;
    expect(level).toBeGreaterThan(0);
    run(monitor, clock, 30_000, FAST);
    expect(monitor.level).toBe(level);
  });

  it('a pinned level starts there and never steps', () => {
    const monitor = new QualityMonitor(1);
    expect(monitor.level).toBe(1);
    expect(run(monitor, { ms: 0 }, 60_000, SLOW)).toEqual([]);
    expect(monitor.level).toBe(1);
  });
});
