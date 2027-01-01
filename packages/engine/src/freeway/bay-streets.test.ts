import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { LANES } from '../traffic/lanes-on-disk.js';
import { decodeStreets, type Street } from '../traffic/streets.js';
import { overTheBay } from './bay-streets.js';
import { BAY, isDeck, withoutDecks } from './plan.js';

const farthest = Math.max(...BAY.loop.stations.map(({ x }) => x)) - 1;
const goesThere = ({ points }: Street): boolean =>
  points.some(({ x, z }) => x > farthest && z < -3000);
const WHOLE = new URL('../../../../content/sf/outer/lanes.txt', import.meta.url);

describe.each([
  ['the model', LANES],
  ['the whole city', readFileSync(WHOLE, 'utf8')],
])('the streets of %s', (_name, lanes) => {
  const map = overTheBay(decodeStreets(lanes));
  const over = map.streets.filter(goesThere);

  it('go out over the lower deck, round the island and home over the upper one', () => {
    expect(over.length).toBe(1);
    const points = over[0]?.points ?? [];
    const first = points.findIndex(({ x, z }) => x > 2760 && z < -1100);
    const last =
      points.length - 1 - [...points].reverse().findIndex(({ x, z }) => x > 2760 && z < -1100);
    for (let i = first; i < last; i += 1) {
      const [a, b] = [points[i], points[i + 1]];
      if (a === undefined || b === undefined) continue;
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(20);
      expect(Math.abs(b.y - a.y)).toBeLessThan(1);
    }
    expect(points[first + 40]?.y).toBeLessThan((points[last - 40]?.y ?? 0) - 7);
  });

  it('are a deck out there, and none of the traffic of the town is sent over it', () => {
    expect(over.every(isDeck)).toBe(true);
    expect(withoutDecks(map).streets.some(goesThere)).toBe(false);
  });
});
