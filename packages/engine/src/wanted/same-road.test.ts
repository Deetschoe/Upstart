import { describe, expect, it } from 'vitest';

import { createLaneGraph, type Lane } from '../traffic/lanes.js';
import type { Junction, Street } from '../traffic/streets.js';
import { lanesOfTheRoad } from './same-road.js';

/** Two decks side by side, one each way, in stretches of 60 m. */
const COUNT = 10;
const junctions: Junction[] = [];
const streets: Street[] = [];
for (const [x, way] of [
  [0, 1],
  [14, -1],
] as const) {
  // prettier-ignore
  const first = junctions.length;
  for (let i = 0; i <= COUNT; i += 1) {
    junctions.push({ x, z: 60 * (way === 1 ? i : COUNT - i) });
    if (i === 0) continue;
    const [from, to] = [first + i - 1, first + i];
    const points = [from, to].map((at) => ({ x, y: 16, z: junctions[at]!.z }));
    streets.push({ from, to, widthM: 8, speedMps: 25, oneWay: true, points } as Street);
  }
}
const graph = createLaneGraph({ junctions, streets }, { openAt: () => true, isPart: true });

describe('lanesOfTheRoad', () => {
  const lanes: Lane[] = [];
  const middles = (): number[] => lanes.map(({ zs }) => ((zs[0] ?? 0) + (zs.at(-1) ?? 0)) / 2);

  it('starts the police behind somebody on a freeway, on the same deck', () => {
    lanesOfTheRoad(graph, { x: 0, y: 16, z: 330 }, 95, 165, lanes);
    expect(lanes.length).toBeGreaterThan(2);
    expect(lanes.every(({ xs }) => Math.abs(xs[0] ?? 99) < 4)).toBe(true);
    expect(Math.max(...middles())).toBeLessThan(360);
    lanesOfTheRoad(graph, { x: 14, y: 16, z: 330 }, 95, 165, lanes);
    expect(lanes.every(({ xs }) => Math.abs((xs[0] ?? 99) - 14) < 4)).toBe(true);
    expect(Math.min(...middles())).toBeGreaterThan(300);
  });

  it('has them wait ahead where the road has only begun, and does without where there is none', () => {
    lanesOfTheRoad(graph, { x: 0, y: 16, z: 30 }, 95, 165, lanes);
    expect(Math.max(...middles())).toBeGreaterThan(100);
    lanesOfTheRoad(graph, { x: 0, y: 2, z: 330 }, 95, 165, lanes);
    expect(lanes).toEqual([]);
  });
});
