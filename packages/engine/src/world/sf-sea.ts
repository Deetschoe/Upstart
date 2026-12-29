/**
 * The Bay and the ocean round the San Francisco model, which came with neither.
 *
 * The export's land ends in a dead flat sheet where the water should be, and beyond the sheet the
 * grid goes on answering with the last height it had. Walked on, the first is a lawn as far as
 * Treasure Island and the second is thin air level with the cliff behind you. Both are sea here:
 * waist deep, so that the way out is to walk back, as it already is south of the city. A low shore
 * has stones along its foot, just under the water, for whoever fell in off the quay and swam there.
 */

import type { SfRoadTest } from './sf-arrival.js';
import type { SfHeightfield } from './sf-heightfield.js';

/** The height of the sheet, engine metres. No street and no lot is as level or lies just here. */
export const SF_SHEET_Y = -0.027;
/** The grid is stored in steps. */
const SHEET_SLACK_M = 0.05;
/** The feet of somebody standing in the sheet, and in the lower water round the model. */
export const SF_SEA_FLOOR_Y = -0.7;
const OPEN_SEA_FLOOR_Y = -1;
/** The feet of somebody on the stones along a low shore, and the highest land they lie against. */
const STONES_Y = -0.1;
const LOW_SHORE_Y = 0.8;

/**
 * The Bay Bridge lies on the water in the export, as a strip a car wide and no higher than a kerb. The
 * coarser tiles, for seeing from far off, lift their roads up to 3 m clear of the ground.
 * The one that is seen stands over it (`bay/far-places.ts`), so what lies there is water: its line
 * out from the shore, how far either side of it, and nothing taller than the strip.
 */
export const SF_SUNK_BRIDGE = Object.freeze({
  minX: 2885,
  x: 2751,
  z: -1104,
  /** Straight across the line. */
  acrossX: 0.763,
  acrossZ: 0.646,
  halfM: 60,
  topM: 3.4,
});

export function isSunkBridge(x: number, z: number): boolean {
  const { minX, halfM, acrossX, acrossZ } = SF_SUNK_BRIDGE;
  const off = (x - SF_SUNK_BRIDGE.x) * acrossX + (z - SF_SUNK_BRIDGE.z) * acrossZ;
  return x > minX && Math.abs(off) < halfM;
}

/**
 * The same city, with somewhere to get wet.
 *
 * @param lakeDepthAt How deep the water of a lake is, metres. It lies on a hill and is painted on it,
 *   so the heights know nothing of it. Nought where there is none.
 */
export function withSfSea(
  field: SfHeightfield,
  isRoad: SfRoadTest,
  lakeDepthAt: (x: number, z: number) => number = () => 0,
): SfHeightfield {
  const maxX = field.minX + field.cols * field.cellM;
  const maxZ = field.minZ + field.rows * field.cellM;
  const isOutside = (x: number, z: number): boolean =>
    x < field.minX || x >= maxX || z < field.minZ || z >= maxZ;
  const isSheet = (x: number, z: number): boolean =>
    isSunkBridge(x, z)
      ? field.heightAt(x, z) < SF_SUNK_BRIDGE.topM
      : Math.abs(field.heightAt(x, z) - SF_SHEET_Y) < SHEET_SLACK_M && !isRoad(x, z);
  const isLowShore = (x: number, z: number): boolean =>
    !isOutside(x, z) && !isSheet(x, z) && field.heightAt(x, z) < LOW_SHORE_Y;
  const hasStones = (x: number, z: number): boolean =>
    isLowShore(x - field.cellM, z) ||
    isLowShore(x + field.cellM, z) ||
    isLowShore(x, z - field.cellM) ||
    isLowShore(x, z + field.cellM);
  return {
    ...field,
    isSea: (x, z) => isOutside(x, z) || isSheet(x, z) || lakeDepthAt(x, z) > 0,
    heightAt(x, z): number {
      if (isOutside(x, z)) return OPEN_SEA_FLOOR_Y;
      if (!isSheet(x, z)) return field.heightAt(x, z) - lakeDepthAt(x, z);
      return hasStones(x, z) ? STONES_Y : SF_SEA_FLOOR_Y;
    },
  };
}
