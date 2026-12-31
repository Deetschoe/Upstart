/**
 * Where somebody still asks for everything about the city's corners long after they were first
 * drawn: a hole is cut into a street, or a building is drawn once more for a pond. The squares
 * there keep in memory what the others let go of on a phone (`render/let-go.ts`).
 */

import type { Box3 } from 'three';

import { STATIONS } from '../bart/stations.js';
import { endsOf, LAID } from '../crossing/plan.js';
import { PALACE_PLAN } from './landmarks/palace-plan.js';

interface Spot {
  readonly x: number;
  readonly z: number;
  readonly roundM: number;
}

/** From the middle of a station to its last step in the street, or round the hall of the palace. */
const ROUND_M = 90;

function spots(): Spot[] {
  const cuts = [LAID.from, LAID.to].map(endsOf);
  const [xs, zs] = [cuts.flatMap(([x, , other]) => [x, other]), cuts.flatMap(([, z, , other]) => [z, other])]; // prettier-ignore
  const [x, z] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  return [
    ...STATIONS.map((station) => ({ x: station.x, z: station.z, roundM: ROUND_M })),
    { x: PALACE_PLAN.x, z: PALACE_PLAN.z, roundM: ROUND_M },
    // The road bends within these ends by no more than it is wide.
    { x, z, roundM: Math.max(...xs.map((at) => at - x), ...zs.map((at) => at - z)) + ROUND_M },
  ];
}

let known: readonly Spot[] | null = null;

/** @param box In the world. */
export function isAskedFor({ min, max }: Box3): boolean {
  known ??= spots();
  return known.some(
    ({ x, z, roundM }) =>
      x > min.x - roundM && x < max.x + roundM && z > min.z - roundM && z < max.z + roundM,
  );
}
