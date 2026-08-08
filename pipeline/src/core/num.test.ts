import { describe, expect, it } from 'vitest';
import { clamp, fnv1a32, lerp, mean, median, quantiseMm, roundTo, sum, toFloat32 } from './num.js';

describe('roundTo', () => {
  it('rounds to the requested decimals', () => {
    expect(roundTo(1.23456, 3)).toBe(1.235);
    expect(roundTo(1.23444, 3)).toBe(1.234);
    expect(roundTo(-1.23456, 2)).toBe(-1.23);
  });

  it('never returns negative zero', () => {
    // JSON.stringify(-0) is "0", but a Float32Array stores a different bit pattern, so a
    // stray -0 makes the geometry digest depend on which path a number took.
    expect(Object.is(roundTo(-0.0001, 3), 0)).toBe(true);
    expect(Object.is(roundTo(-0, 3), 0)).toBe(true);
  });
});

describe('quantiseMm', () => {
  it('snaps to a millimetre', () => {
    expect(quantiseMm(1.0000000000000002)).toBe(1);
    expect(quantiseMm(12.34567)).toBe(12.346);
  });
});

describe('toFloat32', () => {
  it('returns the value a Float32Array would store', () => {
    const buffer = new Float32Array(1);
    for (const value of [0.1, 123.456, -98765.4321, 1 / 3]) {
      buffer[0] = value;
      expect(toFloat32(value)).toBe(buffer[0]);
    }
  });

  it('collapses negative zero', () => {
    expect(Object.is(toFloat32(-0), 0)).toBe(true);
  });
});

describe('clamp and lerp', () => {
  it('clamps to the closed interval', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it('interpolates without clamping', () => {
    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(lerp(10, 20, 2)).toBe(30);
  });
});

describe('fnv1a32', () => {
  it('matches the published FNV-1a 32-bit test vectors', () => {
    // From the FNV reference implementation's test suite. Getting these right is what
    // proves the shift-based prime multiply did not lose the low bits.
    expect(fnv1a32('')).toBe(0x811c9dc5);
    expect(fnv1a32('a')).toBe(0xe40c292c);
    expect(fnv1a32('foobar')).toBe(0xbf9cf968);
  });

  it('is stable and unsigned', () => {
    const id = 'datasf:building/SF16-000123';
    expect(fnv1a32(id)).toBe(fnv1a32(id));
    expect(fnv1a32(id)).toBeGreaterThanOrEqual(0);
    expect(fnv1a32(id)).toBeLessThan(2 ** 32);
  });

  it('separates ids that differ only in their tail', () => {
    // Facade colour comes off this hash, so neighbouring ids must not collide visibly.
    const colours = new Set<number>();
    for (let index = 0; index < 512; index += 1) {
      colours.add(fnv1a32(`datasf:building/SF16-${String(index).padStart(6, '0')}`) % 8);
    }
    expect(colours.size).toBe(8);
  });
});

describe('sum, mean and median', () => {
  it('sums left to right', () => {
    expect(sum([])).toBe(0);
    expect(sum([1, 2, 3.5])).toBe(6.5);
  });

  it('averages, tolerating the empty case', () => {
    expect(mean([])).toBe(0);
    expect(mean([2, 4, 9])).toBe(5);
  });

  it('takes the lower median of an even-length list', () => {
    // Never the mean of the middle two: that invents a height no building actually has.
    expect(median([])).toBe(0);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2);
    expect(median([2, 1])).toBe(1);
  });

  it('does not mutate its input', () => {
    const values = [3, 1, 2];
    median(values);
    expect(values).toEqual([3, 1, 2]);
  });
});
