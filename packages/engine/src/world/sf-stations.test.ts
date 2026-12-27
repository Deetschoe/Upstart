import { BoxGeometry, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { clearStations } from './sf-stations.js';
import type { Way } from './sf-ways.js';

const block = (alongM: number, acrossM: number): BufferGeometry =>
  new BoxGeometry(alongM, acrossM, 30);
const street = (
  rest: Partial<Way> = {},
  ...points: readonly (readonly [number, number])[]
): Way => ({
  kind: 'avenue',
  oneWay: false,
  lanes: 0,
  level: 0,
  points: points.map(([x, y]) => ({ x, y })),
  ...rest,
});

describe('clearStations', () => {
  it('takes away a block a street runs down the length of, roof and walls', () => {
    const station = block(200, 10);
    expect(clearStations([station], [street({}, [-150, 0], [150, 0])], 1)).toBeGreaterThan(0);
    expect(station.getIndex()!.count).toBe(0);
  });

  it('leaves a building that a street only crosses, or a tunnel or a path goes under', () => {
    for (const way of [
      street({}, [0, -150], [0, 150]),
      street({ level: -1 }, [-150, 0], [150, 0]),
      street({ kind: 'path' }, [-150, 0], [150, 0]),
    ]) {
      const building = block(200, 10);
      expect(clearStations([building], [way], 1)).toBe(0);
      expect(building.getIndex()!.count).toBe(36);
    }
  });
});
