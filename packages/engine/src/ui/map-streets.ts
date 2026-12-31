/**
 * The edge of a street as a line rather than as a staircase.
 *
 * What is road and what is not is known a square at a time, and a street of this city runs through
 * those squares at an angle. Between the middles of four of them the edge goes where half of the
 * weight is, which puts a straight line back where a straight line was.
 */

import type { SfRoadTest } from '../world/sf-arrival.js';
import type { SfHeightfield } from '../world/sf-heightfield.js';
import type { MapBounds } from './map-view.js';

/** What is kept of a square: that it is known, beside whether it is road. */
const KNOWN = 2;

/** @param kept Where no street is ever added to what was there at first, so once asked is enough. */
export function straightRoads(
  { minX, minZ, cellM }: Pick<SfHeightfield, 'minX' | 'minZ' | 'cellM'>,
  isRoad: SfRoadTest,
  kept: MapBounds | null = null,
): SfRoadTest {
  const west = kept === null ? 0 : Math.ceil((kept.minX - minX) / cellM);
  const north = kept === null ? 0 : Math.ceil((kept.minZ - minZ) / cellM);
  const cols = kept === null ? 0 : Math.floor((kept.maxX - minX) / cellM) - west;
  const rows = kept === null ? 0 : Math.floor((kept.maxZ - minZ) / cellM) - north;
  // A picture asks after every square dozens of times, for the edge and the pavement beside it.
  const squares = new Uint8Array(cols * rows);
  const ask = (col: number, row: number): number =>
    isRoad(minX + (col + 0.5) * cellM, minZ + (row + 0.5) * cellM) ? 1 : 0;
  const at = (col: number, row: number): number => {
    const [c, r] = [col - west, row - north];
    if (c < 0 || r < 0 || c >= cols || r >= rows) return ask(col, row);
    const known = squares[r * cols + c] ?? 0;
    if (known !== 0) return known & 1;
    const is = ask(col, row);
    squares[r * cols + c] = KNOWN | is;
    return is;
  };
  return (x, z) => {
    const u = (x - minX) / cellM - 0.5;
    const v = (z - minZ) / cellM - 0.5;
    const col = Math.floor(u);
    const row = Math.floor(v);
    const nw = at(col, row);
    const ne = at(col + 1, row);
    const sw = at(col, row + 1);
    const se = at(col + 1, row + 1);
    const sum = nw + ne + sw + se;
    if (sum === 0 || sum === 4) return sum === 4;
    const top = nw * (1 - u + col) + ne * (u - col);
    const bottom = sw * (1 - u + col) + se * (u - col);
    return top * (1 - v + row) + bottom * (v - row) >= 0.5;
  };
}
