import { BoxGeometry, BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';

import { ceilingsOf, paintCeilings, tintOf } from './underside.js';

const box = (): BoxGeometry => {
  const made = new BoxGeometry(2, 2, 2);
  const count = made.getAttribute('position').count;
  made.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(0.5), 3));
  return made;
};

describe('the paint of an underside', () => {
  it('is another one only on faces that look down', () => {
    const made = box();
    const ceilings = ceilingsOf(made);
    expect(ceilings.size).toBe(4);
    for (const corner of ceilings.keys()) {
      expect(made.getAttribute('normal').getY(corner)).toBe(-1);
    }
  });

  it('comes back to what it was after a night and a change of the look', () => {
    const made = box();
    const colours = made.getAttribute('color');
    const ceilings = ceilingsOf(made);
    const plain = tintOf(false, 0);
    const [day, dusk, night] = [tintOf(true, 0), tintOf(true, 0.4), tintOf(true, 1)];
    let was = plain;
    for (const next of [day, dusk, night, dusk, day, plain]) {
      paintCeilings(colours, 0, ceilings, next, was);
      was = next;
    }
    for (const value of colours.array) expect(value).toBeCloseTo(0.5, 5);
  });

  it('leaves the real look as it is, whatever the time', () => {
    expect(tintOf(false, 1)).toEqual([1, 1, 1]);
  });

  it('is greener by day, when the shade is violet, than at night', () => {
    const green = ([r, g, b]: readonly [number, number, number]): number => g / Math.max(r, b);
    expect(green(tintOf(true, 0))).toBeGreaterThan(1.5);
    expect(green(tintOf(true, 1))).toBeLessThan(1);
  });
});
