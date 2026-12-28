import { describe, expect, it } from 'vitest';

import { squeezedOnto } from './phone-motion.js';

const rect = (left: number, top: number, width: number, height: number): DOMRectReadOnly =>
  ({ left, top, width, height }) as DOMRectReadOnly;

describe('how the screens of the phone come and go', () => {
  it('lies exactly on the icon it comes out of', () => {
    const [box, tile] = [rect(100, 40, 320, 600), rect(120, 200, 64, 60)];
    const [, x, y, wide, high] = (
      /translate\((.+)px,(.+)px\) scale\((.+),(.+)\)/.exec(squeezedOnto(box, tile)) ?? []
    ).map(Number);
    // The middle moves by the first two, and the sides close in on it by the others.
    const middleX = 100 + 160 + (x ?? NaN);
    const middleY = 40 + 300 + (y ?? NaN);
    expect(middleX - (320 * (wide ?? NaN)) / 2).toBeCloseTo(120, 1);
    expect(middleX + (320 * (wide ?? NaN)) / 2).toBeCloseTo(184, 1);
    expect(middleY - (600 * (high ?? NaN)) / 2).toBeCloseTo(200, 1);
    expect(middleY + (600 * (high ?? NaN)) / 2).toBeCloseTo(260, 1);
  });

  it('does not divide by a box that is not there yet', () => {
    expect(squeezedOnto(rect(0, 0, 0, 0), rect(0, 0, 10, 10))).not.toMatch(/NaN|Infinity/);
  });
});
