import { describe, expect, it } from 'vitest';

import { reflected, type Ball, type Shade } from './steel.js';

const eye = { x: 0, y: 1.6, z: 10 };
const bright = ([r, g, b]: Shade): number => r + g + b;
const seen = (facing: readonly [number, number, number], balls: readonly Ball[] = []): Shade => {
  const out: Shade = [0, 0, 0];
  reflected(out, eye, [0, 1.6, 0], facing, balls, -1, false, 1);
  return out;
};

describe('polished steel', () => {
  it('has the sky in what leans back and the pavement in what leans over', () => {
    const s = Math.SQRT1_2;
    const [sky, street] = [seen([0, s, s]), seen([0, -s, s])];
    expect(bright(sky)).toBeGreaterThan(bright(street));
    expect(sky[2]).toBeGreaterThan(sky[0]);
    expect(street[0]).toBeGreaterThan(street[2]);
  });

  it('has the ball in it that stands in front of it', () => {
    const other = { x: 0, y: 1.6, z: 5, r: 1.8 };
    expect(seen([0, 0, 1], [other])).not.toEqual(seen([0, 0, 1]));
    // One behind it is not to be seen.
    expect(seen([0, 0, 1], [{ ...other, z: -5 }])).toEqual(seen([0, 0, 1]));
  });
});
