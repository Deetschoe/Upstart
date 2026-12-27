import { describe, expect, it } from 'vitest';

import { FLIGHTS } from './hall-mesh.js';
import { lineWidth, strokeText } from './lettering.js';
import { BILLBOARDS, GANTRIES } from './signs.js';

function strokes(text: string): number {
  let count = 0;
  strokeText(text, 0.8, () => {
    count += 1;
  });
  return count;
}

describe('lettering', () => {
  it('has a letter for everything that is written anywhere', () => {
    const written = [
      ...GANTRIES.flatMap(({ lines }) => lines),
      ...BILLBOARDS.flatMap(({ lines }) => lines),
      ...FLIGHTS.flatMap(({ code, to, status }) => [code, to, status]),
      'SAN FRANCISCO INTERNATIONAL',
      'SOUTH SAN FRANCISCO THE INDUSTRIAL CITY',
    ].join('');
    const blank = [...new Set(written)].filter((letter) => letter !== ' ' && strokes(letter) === 0);
    expect(blank).toEqual([]);
  });

  it('stays inside its own width, give or take the weight of the pen', () => {
    const text = 'KARL AIR';
    let least = Infinity;
    let most = -Infinity;
    strokeText(text, 0.8, (corners) => {
      for (const [u] of corners) {
        least = Math.min(least, u);
        most = Math.max(most, u);
      }
    });
    expect(least).toBeGreaterThan(-0.2);
    expect(most).toBeLessThan(lineWidth(text) + 0.2);
  });
});
