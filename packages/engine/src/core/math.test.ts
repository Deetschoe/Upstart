import { describe, expect, it } from 'vitest';
import {
  approachAlpha,
  clamp,
  damp,
  inverseLerpClamped,
  lerp,
  moveToward,
  signum,
  wrapAngle,
} from './math.js';

describe('clamp', () => {
  it('constrains a value to the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it('leaves the bounds themselves untouched', () => {
    expect(clamp(0, 0, 10)).toBe(0);
    expect(clamp(10, 0, 10)).toBe(10);
  });

  it('resolves an inverted range to the outer bound rather than returning NaN', () => {
    // `Math.min(Math.max(v, min), max)` applies the upper bound last, so `max` wins when
    // the caller passes the bounds the wrong way round. Pinned so a refactor of the
    // one-liner cannot silently change it.
    expect(clamp(5, 10, 0)).toBe(0);
  });
});

describe('lerp', () => {
  it('interpolates the endpoints exactly', () => {
    expect(lerp(2, 6, 0)).toBe(2);
    expect(lerp(2, 6, 1)).toBe(6);
    expect(lerp(2, 6, 0.5)).toBe(4);
  });

  it('extrapolates, because t is deliberately not clamped', () => {
    expect(lerp(0, 10, 2)).toBe(20);
    expect(lerp(0, 10, -1)).toBe(-10);
  });
});

describe('inverseLerpClamped', () => {
  it('maps the range onto [0, 1] and clamps outside it', () => {
    expect(inverseLerpClamped(10, 20, 15)).toBe(0.5);
    expect(inverseLerpClamped(10, 20, 5)).toBe(0);
    expect(inverseLerpClamped(10, 20, 25)).toBe(1);
  });

  it('returns 0 for a zero-width range instead of dividing by zero', () => {
    expect(inverseLerpClamped(7, 7, 7)).toBe(0);
    expect(inverseLerpClamped(7, 7, 100)).toBe(0);
    expect(inverseLerpClamped(7, 7, -100)).toBe(0);
  });

  it('handles a descending range', () => {
    expect(inverseLerpClamped(20, 10, 15)).toBe(0.5);
    expect(inverseLerpClamped(20, 10, 25)).toBe(0);
  });
});

describe('signum', () => {
  it('never returns -0, which is the reason it exists', () => {
    // `Math.sign(-0)` is `-0`; `-0 === 0` is true but `Object.is` and downstream
    // `signum(next) !== signum(current)` comparisons are not fooled the same way.
    expect(signum(-0)).toBe(0);
    expect(Object.is(signum(-0), -0)).toBe(false);
    expect(signum(0)).toBe(0);
  });

  it('reports direction', () => {
    expect(signum(3.5)).toBe(1);
    expect(signum(-3.5)).toBe(-1);
    expect(signum(Number.MIN_VALUE)).toBe(1);
  });
});

describe('moveToward', () => {
  it('lands exactly on the target once it is within reach, from either direction', () => {
    expect(moveToward(0, 1, 2)).toBe(1);
    expect(moveToward(0, -1, 2)).toBe(-1);
    // Exactly at the step size still snaps rather than leaving a float residue.
    expect(moveToward(0, 1, 1)).toBe(1);
  });

  it('never overshoots when stepped repeatedly from either side', () => {
    for (const start of [-5, 5]) {
      let current = start;
      const target = 0.7;
      for (let step = 0; step < 100; step += 1) {
        const next = moveToward(current, target, 0.3);
        // Overshoot would flip the sign of the remaining gap.
        expect(Math.sign(target - next) * Math.sign(target - current)).toBeGreaterThanOrEqual(0);
        current = next;
      }
      expect(current).toBe(target);
    }
  });

  it('does not move at all with a zero step unless already there', () => {
    expect(moveToward(3, 9, 0)).toBe(3);
    expect(moveToward(9, 9, 0)).toBe(9);
  });
});

describe('approachAlpha', () => {
  it('snaps when tau is zero or negative', () => {
    expect(approachAlpha(1 / 60, 0)).toBe(1);
    expect(approachAlpha(1 / 60, -1)).toBe(1);
  });

  it('closes nothing over a zero step and everything over an infinite one', () => {
    expect(approachAlpha(0, 0.2)).toBe(0);
    expect(approachAlpha(Number.POSITIVE_INFINITY, 0.2)).toBe(1);
  });

  it('is frame-rate independent: two half-steps equal one whole step', () => {
    // This is the entire reason the helper exists instead of a fixed `lerp(a, b, 0.1)`,
    // so it is asserted directly rather than inferred from feel.
    const tauS = 0.25;
    for (const deltaS of [1 / 30, 1 / 60, 1 / 120, 0.5]) {
      const oneStep = damp(0, 1, tauS, deltaS);
      const half = damp(0, 1, tauS, deltaS / 2);
      const twoSteps = damp(half, 1, tauS, deltaS / 2);
      expect(Math.abs(twoSteps - oneStep)).toBeLessThan(1e-12);
    }
  });
});

describe('damp', () => {
  it('approaches the target without ever passing it', () => {
    let current = 0;
    // 400 steps at tau 0.3 leaves a gap around 2e-9 — small enough to assert convergence,
    // large enough that each remaining increment is still far above a double's ULP at 10.
    for (let step = 0; step < 400; step += 1) {
      const next = damp(current, 10, 0.3, 1 / 60);
      expect(next).toBeGreaterThan(current);
      expect(next).toBeLessThanOrEqual(10);
      current = next;
    }
    expect(current).toBeCloseTo(10, 6);
  });

  it('snaps to the target at tau zero', () => {
    expect(damp(0, 42, 0, 1 / 60)).toBe(42);
  });
});

describe('wrapAngle', () => {
  it('folds odd multiples of PI onto +PI', () => {
    expect(wrapAngle(3 * Math.PI)).toBe(Math.PI);
    expect(wrapAngle(-3 * Math.PI)).toBe(Math.PI);
    // -PI belongs to the closed end of (-PI, PI], so it moves.
    expect(wrapAngle(-Math.PI)).toBe(Math.PI);
    expect(wrapAngle(Math.PI)).toBe(Math.PI);
  });

  it('leaves angles already inside (-PI, PI] alone', () => {
    for (const radians of [0, 0.5, -0.5, 3, -3, 1e-9]) {
      expect(wrapAngle(radians)).toBe(radians);
    }
  });

  it('wraps a heading that has accumulated over many revolutions', () => {
    const twoPi = Math.PI * 2;
    expect(wrapAngle(0.4 + twoPi * 1000)).toBeCloseTo(0.4, 9);
    expect(wrapAngle(-0.4 - twoPi * 1000)).toBeCloseTo(-0.4, 9);
  });

  it('always lands inside the half-open interval', () => {
    for (let k = -20; k <= 20; k += 1) {
      const wrapped = wrapAngle(k * 1.7);
      expect(wrapped).toBeGreaterThan(-Math.PI);
      expect(wrapped).toBeLessThanOrEqual(Math.PI);
    }
  });
});
