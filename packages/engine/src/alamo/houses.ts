/** Which plot gets which house, and its three copies: near by, down the street, and far off. */

import type { Entry } from './entry.js';
import type { Kit } from './kit.js';
import {
  buildCornerLady,
  buildLady,
  CORNER_LADY,
  cornerEntry,
  LADIES,
  LADY_GABLE_M,
  ladyEntry,
} from './ladies.js';
import { buildMansion, buildTurrets, mansionEntry, turretsEntry } from './mansion.js';
import type { Plot } from './plots.js';
import { buildFar, buildHouse, gableOf, houseEntry, schemeOf } from './styles.js';

export type Copy = 'near' | 'middle' | 'far';
export const COPIES: readonly Copy[] = Object.freeze(['near', 'middle', 'far']);

/** What a copy leaves out is less than this across, metres. */
const LEAST_M: Readonly<Record<Copy, number>> = Object.freeze({ near: 0, middle: 0.3, far: 1.1 });

/** The way in, which the walls of `stoops.ts` need to know as well. */
export function entryOf(plot: Plot): Entry {
  if (plot.id === 'steiner-1057') return mansionEntry(plot);
  if (plot.id === 'golden-gate-1415') return turretsEntry(plot);
  if (plot.id === 'steiner-722') return cornerEntry(plot);
  return LADIES[plot.id] === undefined ? houseEntry(plot) : ladyEntry(plot);
}

export function buildCopy(plot: Plot, copy: Copy): Kit {
  const least = LEAST_M[copy];
  if (plot.id === 'steiner-1057') return buildMansion(plot, least);
  if (plot.id === 'golden-gate-1415') return buildTurrets(plot, least);
  const lady = LADIES[plot.id];
  if (copy === 'far') {
    if (lady !== undefined) return buildFar(plot, lady, LADY_GABLE_M);
    if (plot.id === 'steiner-722') return buildFar(plot, CORNER_LADY, 2.9);
    return buildFar(plot, schemeOf(plot), gableOf(plot));
  }
  if (lady !== undefined) return buildLady(plot, lady, least);
  if (plot.id === 'steiner-722') return buildCornerLady(plot, least);
  return buildHouse(plot, least);
}
