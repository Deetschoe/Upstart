import { BoxGeometry, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';

import { clearHouses, tidyHouses } from './sf-tidy.js';

const EACH = 30;
/** A house as the model has them, up being `z`, on ground at 0 and with no floor to it. */
const house = (x: number, y: number, wide: number, deep: number, tall: number): BufferGeometry => {
  const box = new BoxGeometry(wide, deep, tall).translate(x, y, tall / 2);
  return box.setIndex(Array.from(box.getIndex()?.array ?? []).slice(0, EACH));
};
const town = (...houses: BufferGeometry[]): BufferGeometry => mergeGeometries(houses);

describe('tidyHouses', () => {
  it('takes away a part that stands inside its own house, and keeps the house', () => {
    const block = town(house(0, 0, 30, 20, 25), house(-5, 0, 20, 20, 18));
    expect(tidyHouses([block], 1)).toEqual({ hidden: 1, needles: 0, roofless: 0 });
    expect(block.getIndex()?.count).toBe(EACH);
    block.computeBoundingBox();
    const { array } = block.getIndex() ?? { array: [] };
    const tops = Array.from(array, (corner) => block.getAttribute('position').getZ(corner));
    expect(Math.max(...tops)).toBe(25);
  });

  it('takes the walls away too where the model keeps them apart from the roofs', () => {
    const both = town(house(0, 0, 30, 20, 25), house(-5, 0, 20, 20, 18));
    const corners = Array.from(both.getIndex()?.array ?? []);
    const isRoof = (at: number): boolean => at % EACH >= EACH - 6;
    const walls = both.clone().setIndex(corners.filter((_, at) => !isRoof(at)));
    const roofs = both.clone().setIndex(corners.filter((_, at) => isRoof(at)));
    expect(tidyHouses([roofs, walls], 1).hidden).toBe(1);
    expect(roofs.getIndex()?.count).toBe(6);
    expect(walls.getIndex()?.count).toBe(EACH - 6);
  });

  it('takes away the walls of a house whose roof was cut off with the edge of the model', () => {
    const cut = house(60, 0, 10, 10, 12);
    cut.setIndex(Array.from(cut.getIndex()?.array ?? []).slice(0, 12));
    const block = town(house(0, 0, 10, 10, 12), cut);
    expect(tidyHouses([block], 1)).toEqual({ hidden: 0, needles: 0, roofless: 2 });
    expect(block.getIndex()?.count).toBe(EACH);
  });

  it('leaves a tower that stands on a hall, and one that stands alone', () => {
    expect(tidyHouses([town(house(0, 0, 30, 30, 200))], 1)).toEqual({
      hidden: 0,
      needles: 0,
      roofless: 0,
    });
    const tower = town(house(0, 0, 40, 40, 10), house(0, 0, 10, 10, 60));
    expect(tidyHouses([tower], 1)).toEqual({ hidden: 0, needles: 0, roofless: 0 });
  });

  it('takes away a needle on a lawn, and leaves a narrow house in a row, and a shed', () => {
    const needle = town(house(0, 0, 3, 5, 20), house(40, 0, 10, 12, 12));
    expect(tidyHouses([needle], 1)).toEqual({ hidden: 0, needles: 1, roofless: 0 });
    expect(needle.getIndex()?.count).toBe(EACH);
    const row = town(house(0, 0, 4, 15, 20), house(7, 0, 10, 15, 12));
    expect(tidyHouses([row], 1).needles).toBe(0);
    const shed = town(house(0, 0, 1.5, 2, 3));
    expect(tidyHouses([shed], 1).needles).toBe(0);
  });
});

describe('clearHouses', () => {
  it('makes room for what is new, and leaves a house that only touches it', () => {
    const block = town(house(0, 0, 20, 20, 12), house(40, 0, 20, 20, 9), house(100, 0, 20, 20, 7));
    // All of the first one, a tenth of the second, nothing of the third.
    const isGone = (x: number): boolean => x < 32;
    expect(clearHouses([block], 1, isGone, 0.3)).toBe(1);
    expect(block.getIndex()?.count).toBe(EACH * 2);
    expect(clearHouses([block], 1, () => false, 0.3)).toBe(0);
  });
});
