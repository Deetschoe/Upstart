import { BoxGeometry, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';

import type { LandShape } from './sf-land-use.js';
import type { Survey } from './sf-land.js';
import { settleParkHouses } from './sf-park-houses.js';

const EACH = 30;
/** A house as the model has them, up being `z`, on ground at 0 and with no floor to it. */
const house = (x: number, y: number, wide: number, deep: number, tall: number): BufferGeometry => {
  const box = new BoxGeometry(wide, deep, tall).translate(x, y, tall / 2);
  return box.setIndex(Array.from(box.getIndex()?.array ?? []).slice(0, EACH));
};
const topOf = (geometry: BufferGeometry): number => {
  geometry.computeBoundingBox();
  const { array } = geometry.getIndex() ?? { array: [] };
  const position = geometry.getAttribute('position');
  return Math.max(...Array.from(array, (corner) => position.getZ(corner)));
};
const flat: Survey = {
  minX: -100,
  minY: -100,
  stepX: 100,
  stepY: 100,
  cols: 3,
  rows: 3,
  heights: new Float64Array(9),
};
const lawn = (kind: LandShape['kind']): LandShape => ({
  kind,
  detail: 0,
  rings: [[{ x: -50, y: -50 }, { x: 50, y: -50 }, { x: 50, y: 50 }, { x: -50, y: 50 }]],
}); // prettier-ignore

describe('settleParkHouses', () => {
  it('cuts a kiosk of twenty metres on a lawn down to one floor', () => {
    const kiosk = house(0, 0, 10, 8, 20);
    expect(settleParkHouses([kiosk], flat, [lawn('grass')], 1)).toEqual({ gone: 0, lowered: 1 });
    expect(topOf(kiosk)).toBeCloseTo(3.4);
  });

  it('leaves houses of another height, big ones, rows, and all that is not on a lawn', () => {
    const [low, hall] = [house(0, 0, 10, 8, 6), house(0, 0, 30, 20, 20)];
    const row = mergeGeometries([house(0, 0, 8, 15, 20), house(8, 0, 8, 15, 20.5)]);
    const street = house(80, 0, 10, 8, 20);
    for (const geometry of [low, hall, row, street]) {
      const before = topOf(geometry);
      settleParkHouses([geometry], flat, [lawn('grass')], 1);
      expect(topOf(geometry)).toBeCloseTo(before);
    }
  });

  it('takes away what is known to be gone and gives another its real height', () => {
    const both = mergeGeometries([house(0, 0, 10, 8, 20), house(30, 0, 10, 8, 14)]);
    const known = [
      { x: 1, y: 1, highM: 0 },
      { x: 31, y: 1, highM: 8 },
    ];
    expect(settleParkHouses([both], flat, [], 1, known)).toEqual({ gone: 1, lowered: 1 });
    expect(both.getIndex()?.count).toBe(EACH);
    expect(topOf(both)).toBeCloseTo(8);
  });
});
