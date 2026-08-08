import { describe, expect, it } from 'vitest';
import type { FrameSample } from './metrics.js';
import {
  formatBytes,
  fpsFromMs,
  maxOf,
  meanOf,
  median,
  minOf,
  percentile,
  summariseFrames,
} from './metrics.js';

/** Builds a sample with only the fields a given test cares about. */
function sample(
  elapsedS: number,
  frameMs: number,
  overrides: Partial<Omit<FrameSample, 'elapsedS' | 'frameMs'>> = {},
): FrameSample {
  return {
    elapsedS,
    frameMs,
    drawCalls: overrides.drawCalls ?? 100,
    triangles: overrides.triangles ?? 200_000,
    programs: overrides.programs ?? 12,
    heapBytes: overrides.heapBytes === undefined ? null : overrides.heapBytes,
  };
}

describe('empty-sample behaviour', () => {
  it('returns 0 rather than NaN or Infinity, so an unmeasured run reads as unmeasured', () => {
    expect(percentile([], 0.95)).toBe(0);
    expect(median([])).toBe(0);
    expect(meanOf([])).toBe(0);
    // maxOf/minOf seed from ±Infinity internally; leaking that into the report would
    // look like a measurement rather than an absence of one.
    expect(maxOf([])).toBe(0);
    expect(minOf([])).toBe(0);
  });
});

describe('percentile', () => {
  it('does not mutate the caller array', () => {
    const values = [5, 1, 9, 3];
    percentile(values, 0.5);
    percentile(values, 0.95);
    expect(values).toEqual([5, 1, 9, 3]);
  });

  it('returns the min at quantile 0 and the max at quantile 1', () => {
    const values = [5, 1, 9, 3];
    expect(percentile(values, 0)).toBe(1);
    expect(percentile(values, 1)).toBe(9);
  });

  it('clamps quantiles outside [0, 1] to the ends', () => {
    const values = [5, 1, 9, 3];
    expect(percentile(values, -1)).toBe(1);
    expect(percentile(values, 2)).toBe(9);
  });

  it('picks the nearest rank on a known ladder', () => {
    // Ten samples, so the rank is `round(q * 9)`: an existing sample every time, never an
    // interpolated value that no frame actually took.
    const values = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    expect(percentile(values, 0.5)).toBe(60); // round(4.5) = 5
    expect(percentile(values, 0.9)).toBe(90); // round(8.1) = 8
    expect(percentile(values, 0.95)).toBe(100); // round(8.55) = 9
    expect(values).toContain(percentile(values, 0.77));
  });

  it('handles a single sample', () => {
    expect(percentile([42], 0)).toBe(42);
    expect(percentile([42], 0.95)).toBe(42);
    expect(percentile([42], 1)).toBe(42);
  });

  it('sorts numerically, not lexicographically', () => {
    // The default Array#sort would put 100 before 9.
    expect(percentile([9, 100, 20], 1)).toBe(100);
  });
});

describe('median', () => {
  it('takes the nearest rank on an even-length set, not the average of the middle two', () => {
    // [1, 2, 3, 4] averaged would be 2.5. Nearest rank rounds 0.5*(n-1) = 1.5 up to
    // index 2, matching FrameTimer.percentileMs so the overlay and the report agree.
    expect(median([1, 2, 3, 4])).toBe(3);
    expect(median([4, 3, 2, 1])).toBe(3);
  });

  it('takes the middle of an odd-length set', () => {
    expect(median([3, 1, 2])).toBe(2);
  });
});

describe('meanOf / maxOf / minOf', () => {
  it('summarise a known set', () => {
    const values = [2, 4, 6, 8];
    expect(meanOf(values)).toBe(5);
    expect(maxOf(values)).toBe(8);
    expect(minOf(values)).toBe(2);
  });

  it('handles negatives', () => {
    expect(maxOf([-5, -1, -9])).toBe(-1);
    expect(minOf([-5, -1, -9])).toBe(-9);
  });
});

describe('fpsFromMs', () => {
  it('is zero in, zero out', () => {
    expect(fpsFromMs(0)).toBe(0);
    // A negative frame time is nonsense; report nothing rather than a negative fps.
    expect(fpsFromMs(-5)).toBe(0);
  });

  it('converts a 60 Hz frame', () => {
    expect(fpsFromMs(1000 / 60)).toBeCloseTo(60, 9);
    expect(fpsFromMs(1000 / 30)).toBeCloseTo(30, 9);
  });
});

describe('formatBytes', () => {
  it('formats bytes without a fraction and larger units with one', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1023)).toBe('1023 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
  });

  it('climbs to the largest fitting binary unit', () => {
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB');
    expect(formatBytes(1024 * 1024 * 1024)).toBe('1.0 GB');
    // GB is the last unit; a terabyte keeps climbing in value, not in unit.
    expect(formatBytes(1024 ** 4)).toBe('1024.0 GB');
  });

  it('keeps the sign of a negative value, which heap growth can legitimately be', () => {
    expect(formatBytes(-1536)).toBe('-1.5 KB');
    expect(formatBytes(-512)).toBe('-512 B');
  });

  it('honours the digits argument', () => {
    expect(formatBytes(1536, 2)).toBe('1.50 KB');
    expect(formatBytes(1536, 0)).toBe('2 KB');
  });
});

describe('summariseFrames', () => {
  it('survives an empty run', () => {
    const summary = summariseFrames([]);
    expect(summary.frames).toBe(0);
    expect(summary.durationS).toBe(0);
    expect(summary.medianFrameMs).toBe(0);
    expect(summary.meanFrameMs).toBe(0);
    expect(summary.worstFrameMs).toBe(0);
    expect(summary.bestFrameMs).toBe(0);
    expect(summary.medianFps).toBe(0);
    expect(summary.worstFrameFps).toBe(0);
    expect(summary.fractionOver16_7ms).toBe(0);
    expect(summary.heap).toBeNull();
    expect(summary.drawCalls).toEqual({ median: 0, max: 0 });
  });

  it('counts only frames strictly over the 60 Hz deadline', () => {
    // Six fast frames and two slow ones. The frame that lands exactly on 1000/60 met the
    // deadline and must not be counted against the run.
    const samples = [
      sample(0, 10),
      sample(0.01, 12),
      sample(0.03, 1000 / 60),
      sample(0.05, 8),
      sample(0.06, 9),
      sample(0.07, 11),
      sample(0.09, 20),
      sample(0.12, 33),
    ];
    const summary = summariseFrames(samples);

    expect(summary.frames).toBe(8);
    expect(summary.fractionOver16_7ms).toBe(0.25);
    expect(summary.worstFrameMs).toBe(33);
    expect(summary.bestFrameMs).toBe(8);
    expect(summary.worstFrameFps).toBeCloseTo(1000 / 33, 9);
    expect(summary.meanFrameMs).toBeCloseTo((10 + 12 + 1000 / 60 + 8 + 9 + 11 + 20 + 33) / 8, 9);
  });

  it('reports every frame as over budget when every frame is slow', () => {
    const summary = summariseFrames([sample(0, 40), sample(0.04, 50)]);
    expect(summary.fractionOver16_7ms).toBe(1);
  });

  it('summarises the scene counters and the run duration', () => {
    const samples = [
      sample(1, 16, { drawCalls: 90, triangles: 100_000, programs: 10 }),
      sample(2, 16, { drawCalls: 110, triangles: 300_000, programs: 14 }),
      sample(3, 16, { drawCalls: 100, triangles: 200_000, programs: 12 }),
    ];
    const summary = summariseFrames(samples);

    // Duration is last minus first elapsed, not a sum of frame times.
    expect(summary.durationS).toBe(2);
    expect(summary.drawCalls).toEqual({ median: 100, max: 110 });
    expect(summary.triangles).toEqual({ median: 200_000, max: 300_000 });
    expect(summary.programs).toEqual({ median: 12, max: 14 });
  });

  it('reports no heap summary when the browser gave no heap readings', () => {
    const summary = summariseFrames([sample(0, 16), sample(1, 16), sample(2, 16)]);
    expect(summary.heap).toBeNull();
  });

  it('reports no heap summary from a single reading, which cannot show growth', () => {
    const summary = summariseFrames([
      sample(0, 16, { heapBytes: 100_000_000 }),
      sample(1, 16),
      sample(2, 16),
    ]);
    expect(summary.heap).toBeNull();
  });

  it('extrapolates a known linear ramp to bytes per minute', () => {
    // 100 MB to 300 MB over exactly two seconds: 100 MB/s, so 6 GB/min. A leak this size
    // is the thing the ~0 MB/min budget exists to catch.
    const samples = [
      sample(0, 16, { heapBytes: 100_000_000 }),
      sample(0.5, 16, { heapBytes: 150_000_000 }),
      sample(1, 16, { heapBytes: 200_000_000 }),
      sample(1.5, 16, { heapBytes: 250_000_000 }),
      sample(2, 16, { heapBytes: 300_000_000 }),
    ];
    const summary = summariseFrames(samples);

    expect(summary.heap).not.toBeNull();
    expect(summary.heap?.startBytes).toBe(100_000_000);
    expect(summary.heap?.endBytes).toBe(300_000_000);
    expect(summary.heap?.peakBytes).toBe(300_000_000);
    expect(summary.heap?.growthBytesPerMinute).toBeCloseTo(6_000_000_000, 3);
  });

  it('reports zero growth for a run too short to extrapolate honestly', () => {
    const summary = summariseFrames([
      sample(0, 16, { heapBytes: 100_000_000 }),
      sample(0.4, 16, { heapBytes: 180_000_000 }),
    ]);
    expect(summary.heap?.growthBytesPerMinute).toBe(0);
    // The raw endpoints are still reported; only the extrapolation is withheld.
    expect(summary.heap?.endBytes).toBe(180_000_000);
  });

  it('reports the peak heap even when the run ends lower, because GC ran', () => {
    const samples = [
      sample(0, 16, { heapBytes: 100_000_000 }),
      sample(1, 16, { heapBytes: 400_000_000 }),
      sample(2, 16, { heapBytes: 120_000_000 }),
    ];
    const summary = summariseFrames(samples);

    expect(summary.heap?.peakBytes).toBe(400_000_000);
    expect(summary.heap?.growthBytesPerMinute).toBeCloseTo(600_000_000, 3);
  });
});
