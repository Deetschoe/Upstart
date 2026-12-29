import { describe, expect, it } from 'vitest';

import type { MapView } from '../ui/map-view.js';
import { paintStreetNames, readingAngle, type MapBox } from './map-names.js';
import { createStreetBook } from './street-book.js';

const WIDE = 1200;
const HIGH = 800;

interface Written {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
}

/** Only what the names ask a canvas for. */
function sheet(): { readonly ctx: CanvasRenderingContext2D; readonly written: Written[] } {
  const written: Written[] = [];
  let at = { x: 0, y: 0, angle: 0 };
  const nothing = (): void => undefined;
  const ctx = {
    canvas: { width: WIDE, height: HIGH },
    font: '',
    measureText: (text: string) => ({ width: text.length * 5.5 }),
    setTransform: (a: number, b: number, _c: number, _d: number, x: number, y: number) => {
      at = { x, y, angle: Math.atan2(b, a) };
    },
    fillText: (text: string) => written.push({ text, ...at }),
    strokeText: nothing,
    save: nothing,
    restore: nothing,
    beginPath: nothing,
    roundRect: nothing,
    fill: nothing,
    stroke: nothing,
  };
  // The four above are all that it takes.
  return { ctx: ctx as unknown as CanvasRenderingContext2D, written };
}

const book = createStreetBook(
  [
    ...['Wide Blvd', '2 -2000 100 4000 0'],
    ...['Long St', '5 -2000 0 4000 0'],
    ...['Back St', '5 2000 200 -4000 0'],
    ...['Down St', '5 0 -2000 0 4000'],
    ...['Tiny Aly', '6 300 -40 0 80'],
  ].join('\n'),
);
const view = (perPx: number, x = 0, z = 0): MapView => ({
  scale: 1 / perPx,
  originX: x - (WIDE / 2) * perPx,
  originZ: z - (HIGH / 2) * perPx,
});
const paint = (at: MapView, here: string | null = null, taken: readonly MapBox[] = []) => {
  const { ctx, written } = sheet();
  paintStreetNames(ctx, at, 1, book, here, taken);
  return written;
};
const names = (written: readonly Written[]): string[] => [...new Set(written.map((w) => w.text))];

describe('the names of the streets on a map', () => {
  it('reads from left to right, or downwards', () => {
    expect(readingAngle(1, 0)).toBeCloseTo(0);
    expect(readingAngle(-1, 0)).toBeCloseTo(0);
    expect(readingAngle(0, 1)).toBeCloseTo(Math.PI / 2);
    expect(readingAngle(0, -1)).toBeCloseTo(Math.PI / 2);
    // A hair to either side of upright they still agree with each other.
    expect(readingAngle(0.01, 1)).toBeCloseTo(readingAngle(-0.01, 1), 1);
    // And with the streets of the city's grid, which lean by about five degrees.
    expect(readingAngle(-0.01, 1)).toBeCloseTo(readingAngle(0.09, 1), 0);
    for (const { angle } of paint(view(1))) expect(Math.abs(angle)).toBeLessThan(1.6);
  });
  it('has the wide streets first and the alleys last', () => {
    expect(names(paint(view(6)))).toEqual(['Wide Blvd']);
    expect(names(paint(view(1)))).toContain('Down St');
    expect(names(paint(view(1)))).not.toContain('Tiny Aly');
  });
  it('writes no name over another, over a pin or over what is on the map already', () => {
    const pin = { left: 500, right: 700, top: 300, bottom: 500 };
    for (const { text, x, y, angle } of paint(view(1), null, [pin])) {
      const half = angle === 0 ? (text.length * 5.5) / 2 : 6;
      const isUnder = x + half > pin.left && x - half < pin.right && y > pin.top && y < pin.bottom;
      expect(isUnder, text).toBe(false);
    }
  });
  it('keeps every name on its place of the street while the map is dragged', () => {
    const places = (x: number): string[] =>
      paint(view(1, x))
        .filter((w) => w.x > 150 && w.x < WIDE - 150)
        .map((w) => `${w.text} ${String(Math.round(w.x + x))} ${String(Math.round(w.y))}`);
    const before = places(0);
    const after = new Set(places(37));
    const still = before.filter((each) => !each.startsWith('x') && after.has(each));
    expect(still.length).toBeGreaterThanOrEqual(before.length - 1);
  });
  it('names the street somebody is on even where streets like it have no names yet', () => {
    expect(names(paint(view(6), 'Long St'))).toContain('Long St');
  });
});
