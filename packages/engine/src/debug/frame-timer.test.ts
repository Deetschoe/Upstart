import { describe, expect, it } from 'vitest';
import { FrameTimer } from './frame-timer.js';

/** Feeds a timer a run of evenly spaced frames starting at t=0. */
function feed(timer: FrameTimer, deltasMs: readonly number[]): void {
  let now = 0;
  timer.sample(now);
  for (const delta of deltasMs) {
    now += delta;
    timer.sample(now);
  }
}

describe('FrameTimer', () => {
  it('reports nothing before a second frame has arrived', () => {
    const timer = new FrameTimer();
    expect(timer.count).toBe(0);
    expect(timer.medianMs()).toBe(0);
    expect(timer.fps()).toBe(0);

    timer.sample(0);
    // One timestamp is not an interval.
    expect(timer.count).toBe(0);
  });

  it('measures a steady 60 fps', () => {
    const timer = new FrameTimer();
    feed(
      timer,
      Array.from({ length: 60 }, () => 1000 / 60),
    );

    expect(timer.count).toBe(60);
    expect(timer.medianMs()).toBeCloseTo(16.667, 2);
    expect(timer.fps()).toBeCloseTo(60, 1);
  });

  it('separates the median from the tail, which is the whole point', () => {
    const timer = new FrameTimer();
    // Ninety good frames and ten bad ones: an average would hide the stutter the player
    // actually feels, and the p95 is what catches it.
    feed(timer, [...Array.from({ length: 90 }, () => 16), ...Array.from({ length: 10 }, () => 50)]);

    expect(timer.medianMs()).toBe(16);
    expect(timer.percentileMs(0.95)).toBe(50);
  });

  it('discards the multi-second gap left by a backgrounded tab', () => {
    const timer = new FrameTimer();
    timer.sample(0);
    timer.sample(16);
    timer.sample(30_016); // tab was hidden for thirty seconds
    timer.sample(30_032);

    expect(timer.count).toBe(2);
    expect(timer.medianMs()).toBe(16);
  });

  it('keeps only the most recent window', () => {
    const timer = new FrameTimer(10);
    feed(timer, [...Array.from({ length: 20 }, () => 40), ...Array.from({ length: 10 }, () => 8)]);

    expect(timer.count).toBe(10);
    // The 40 ms frames have aged out entirely.
    expect(timer.percentileMs(1)).toBe(8);
  });

  it('resets to the empty state', () => {
    const timer = new FrameTimer();
    feed(timer, [16, 16, 16]);
    expect(timer.count).toBe(3);

    timer.reset();
    expect(timer.count).toBe(0);
    expect(timer.medianMs()).toBe(0);
  });
});
