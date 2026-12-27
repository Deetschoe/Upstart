/**
 * How big each building of the Stonemill block is: width, height and depth in metres.
 *
 * These buildings are redrawn from their size alone (see `facade-models.ts`), and fetching
 * twenty-six models to measure them was 0.8 MB of the 8 MB the first drive may cost. A building
 * that is not in the table is still fetched and measured. `facade-sizes.test.ts` checks the
 * table against the models themselves.
 */

import { Box3, Vector3 } from 'three';

const FACADE_SIZES: Readonly<Record<string, readonly [number, number, number]>> = Object.freeze({
  mdl_fac260359369: [26.9, 12.1, 29.4],
  mdl_fac260359365: [11.8, 8.4, 19.8],
  mdl_fac260359378: [23.9, 12.5, 29.7],
  mdl_fac260359377: [12.9, 11.7, 25.7],
  mdl_fac260361502: [21, 6, 22],
  mdl_fac260361504: [22, 6.2, 28.5],
  mdl_fac260361491: [11, 12.3, 27.4],
  mdl_fac260359391: [8.5, 10, 11.6],
  mdl_fac260359395: [11.3, 6.3, 23.2],
  mdl_fac260361501: [10.9, 12.2, 26.1],
  mdl_fac260361509: [12.6, 11.4, 24.3],
  mdl_fac260359372: [14.1, 6.3, 14.2],
  mdl_fac260361497: [9.4, 11.1, 23.6],
  mdl_fac260359373: [12.2, 11, 22.7],
  mdl_fac260361512: [13.5, 8.3, 28.6],
  mdl_fac260361499: [22.1, 6.8, 28.5],
  mdl_fac260359363: [9.6, 8.6, 19.9],
  mdl_fac260359387: [10.3, 8.8, 23.7],
  mdl_fac260361507: [12.7, 19.6, 27.7],
  mdl_fac260359389: [32.8, 12.3, 38.3],
  mdl_fac260359376: [9.9, 11.5, 22],
  mdl_fac260361488: [12.7, 11.2, 25],
  mdl_fac260361496: [23.2, 11.8, 31],
  mdl_fac260359371: [10.3, 7.9, 22.4],
  mdl_fac260359361: [35.2, 5.8, 12],
  mdl_fac260359393: [28, 9.8, 25.8],
});

/** Stands on the ground, centred on its street wall, with everything else behind that wall. */
export function facadeBox(modelId: string): Box3 | null {
  const size = FACADE_SIZES[modelId];
  if (size === undefined) return null;
  const [width, height, depth] = size;
  return new Box3(new Vector3(-width / 2, 0, -depth), new Vector3(width / 2, height, 0));
}
