/**
 * The edge of a street as a line rather than as a staircase.
 *
 * What is road and what is not is known a square at a time, and a street of this city runs through
 * those squares at an angle. Between the middles of four of them the edge goes where half of the
 * weight is, which puts a straight line back where a straight line was.
 */

import type { SfRoadTest } from '../world/sf-arrival.js';
import type { SfHeightfield } from '../world/sf-heightfield.js';

export function straightRoads(
  { minX, minZ, cellM }: Pick<SfHeightfield, 'minX' | 'minZ' | 'cellM'>,
  isRoad: SfRoadTest,
): SfRoadTest {
  return (x, z) => {
    const col = (x - minX) / cellM - 0.5;
    const row = (z - minZ) / cellM - 0.5;
    const acrossM = col - Math.floor(col);
    const downM = row - Math.floor(row);
    const west = minX + (Math.floor(col) + 0.5) * cellM;
    const north = minZ + (Math.floor(row) + 0.5) * cellM;
    const at = (dx: number, dz: number): number =>
      isRoad(west + dx * cellM, north + dz * cellM) ? 1 : 0;
    const top = at(0, 0) * (1 - acrossM) + at(1, 0) * acrossM;
    const bottom = at(0, 1) * (1 - acrossM) + at(1, 1) * acrossM;
    return top * (1 - downM) + bottom * downM >= 0.5;
  };
}
