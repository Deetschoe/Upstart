import { describe, expect, it, vi } from 'vitest';
import type { Street } from '../traffic/streets.js';
import { FLAG_CM, ROAD_FLAG } from '../world/sf-roads.js';
import { askFreeways, createFreeways, isOffTheRound, markFreeways } from './freeways.js';
import { FOOT_Z } from './ground.js';

const street = (x: number, widthM: number, isHighway: boolean, fromZ = 5000): Street =>
  ({
    points: [fromZ, fromZ + 200].map((z) => ({ x, y: 0, z })),
    widthM,
    ...(isHighway && { lanes: { each: 3, widthM: widthM / 3, speedMps: 20, isHighway } }),
  }) as unknown as Street;

vi.mock('../traffic/street-maps.js', () => ({
  loadStreetMap: () =>
    Promise.resolve({ streets: [street(0, 10.6, true), street(30, 10.6, false)] }),
}));

const FREEWAYS = createFreeways([
  street(0, 10.6, true),
  street(30, 10.6, false),
  street(60, 10.6, true, 1000),
]);

/** One corner of a street: where it lies, how far off its middle, and how wide that street is. */
const marked = (kind: 5 | 9, x: number, across: number, half: number, flags: number): number => {
  const facade = new Uint16Array([100 * (100 + across), 0, 0, half * 100 + flags * FLAG_CM]);
  markFreeways(FREEWAYS, [kind, 0, 0, 0], facade, () => [x, 5100]);
  return Math.floor((facade[3] ?? 0) / FLAG_CM);
};

describe('the freeways of the city', () => {
  it('are known by the map of the lanes, and only on the ground', () => {
    const isNear = (x: number, z: number): boolean => FREEWAYS.some(x, z, (awayM) => awayM < 6);
    expect(isNear(5, 5100)).toBe(true);
    expect(isNear(30, 5100)).toBe(false);
    expect(isNear(60, 1100)).toBe(false);
  });

  it('are marked, tar and edge, with everything else left as it was', () => {
    const { divided, startLeft, kerbside, freeway, freewaySide } = ROAD_FLAG;
    expect(marked(5, 7.6, 7.6, 7.6, divided + startLeft)).toBe(divided + startLeft + freeway);
    expect(marked(9, -11, -11, 7.6, kerbside)).toBe(kerbside + freewaySide);
  });

  it('do not take along what crosses them or runs beside', () => {
    expect(marked(5, 7.6, 3, 7.6, ROAD_FLAG.divided)).toBe(ROAD_FLAG.divided);
    expect(marked(5, 5, 5, 5, ROAD_FLAG.divided)).toBe(ROAD_FLAG.divided);
    expect(marked(5, 7.6, 7.6, 7.6, 0)).toBe(0);
    expect(marked(5, 30, 0, 7.6, ROAD_FLAG.divided)).toBe(ROAD_FLAG.divided);
  });

  it('have no bins put out beside them, nor has the land south of the city', async () => {
    expect(isOffTheRound(0, FOOT_Z + 1)).toBe(true);
    await askFreeways();
    expect(isOffTheRound(0, 5100)).toBe(true);
    expect(isOffTheRound(9, 5100)).toBe(true);
    expect(isOffTheRound(30, 5100)).toBe(false);
  });
});
