import { Color } from 'three';
import { describe, expect, it } from 'vitest';

import { Shape } from './shape.js';

const RED = new Color(1, 0, 0);
const box = (): Shape => new Shape().box([0, 0, 0], [1, 1, 1], RED, 0.5);
const numbersOf = (shape: Shape): number[][] =>
  Object.values(shape.build(true).attributes).map(({ array }) => [...array]);

describe('a shape that has been built', () => {
  it('is built the same a second time', () => {
    const shape = box();
    expect(shape.triangles).toBe(12);
    const first = numbersOf(shape);
    expect(numbersOf(shape)).toEqual(first);
    expect(shape.triangles).toBe(12);
  });

  it('can still be added to, and be added to another', () => {
    const late = box();
    late.build();
    late.add(box(), [2, 0, 0]);
    expect(numbersOf(late)).toEqual(numbersOf(box().add(box(), [2, 0, 0])));
    const built = box();
    built.build();
    expect(numbersOf(new Shape().add(built, [0, 3, 0]))).toEqual(
      numbersOf(new Shape().add(box(), [0, 3, 0])),
    );
  });
});
