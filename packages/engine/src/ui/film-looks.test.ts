import { describe, expect, it } from 'vitest';

import { develop, FILM_LOOKS } from './film-looks.js';

const developed = (name: string, ...rgb: readonly number[]): number[] => {
  const pixels = new Uint8ClampedArray([...rgb, 255]);
  const film = FILM_LOOKS.find((look) => look.name === name);
  if (film === undefined) throw new Error(`No film called ${name}.`);
  develop(pixels, film);
  return [...pixels];
};

describe('film looks', () => {
  it('leaves a clear picture alone, and never touches how solid one is', () => {
    expect(developed('Clear', 12, 90, 200)).toEqual([12, 90, 200, 255]);
    for (const { name } of FILM_LOOKS) expect(developed(name, 40, 80, 120)[3]).toBe(255);
  });

  it('has no colour left in ink', () => {
    const [red, green, blue] = developed('Ink', 210, 90, 60);
    expect(red).toBe(green);
    expect(green).toBe(blue);
  });

  it('warms grey in the golden one', () => {
    const [red = 0, , blue = 0] = developed('Golden', 128, 128, 128);
    expect(red).toBeGreaterThan(blue + 15);
  });

  it('works the steps out in the order CSS does', () => {
    // Contrast first moves away from the middle, brightness then scales what came of it.
    const [red] = developed('Faded', 200, 200, 200);
    expect(red).toBeCloseTo((200 * 0.82 + 127.5 * 0.18) * 1.14, 0);
  });
});
