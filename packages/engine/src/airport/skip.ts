/**
 * Cutting the long drive short.
 *
 * The freeway is seventeen kilometres, seven to ten minutes at the speed people drive it. The
 * first of them is a view and the rest is a road, so after a while on it the car can be put down
 * at the far end. Rules only: what is offered, when, and where the car comes out.
 */

import type { Shortcut, WorldFrame, WorldPose } from '../runtime/world-layer.js';

import type { NearRoad, RoadPoint, Routes } from './routes.js';
import { DOOR_Z, RING, RING_HALF } from './site.js';

/** Long enough on the road to have seen it, short enough to come before anybody is bored. */
export const OFFER_AFTER_S = 20;
/** Less than this still to drive is a minute, and arriving is the good part of it. */
export const WORTH_IT_M = 2000;
/** Slower is a jam or a stop at the side of the road, not a drive. */
const CRUISING_MPS = 8;
/** The hard shoulder still counts, the field beside it does not. */
const VERGE_M = 1.5;
/** A bump over the edge is forgiven for this long. Longer, and the drive starts again. */
const FORGIVEN_S = 3;
/** Within sixty degrees of the way the road goes. */
const ALONG = 0.5;
/** This far from the end of the freeway the streets of the city begin. */
const CITY_STREETS_M = 260;
const OWN_HALF_WIDTH_M = 1;
const KERB_GAP_M = 0.35;
/** Along the kerb from the doors, nearest first, for when somebody is standing there. */
const KERB_SPOTS_M = Object.freeze([0, 9, -9, 18, -18, 27, -27]);
/** The outside of the shoulder on the way into the city, clear of the lane beside it. */
const SHOULDER_M = 12.5;

type End = 'airport' | 'city';

export interface SkipWatch {
  readonly offer: Shortcut | null;
  update(frame: Pick<WorldFrame, 'deltaS' | 'world' | 'held' | 'ride'>): void;
}

/** The east side of the loop, facing north as the traffic there does, a hand from the kerb. */
function kerbSpots(halfWidthM: number): readonly WorldPose[] {
  const x = RING.maxX + RING_HALF - halfWidthM - KERB_GAP_M;
  return Object.freeze(
    KERB_SPOTS_M.map((along) => Object.freeze({ x, z: DOOR_Z + along, headingRad: Math.PI })),
  );
}

/** On the shoulder just before the first streets, with the skyline ahead. */
function shoulderSpots(points: readonly RoadPoint[]): readonly WorldPose[] {
  const spots: WorldPose[] = [];
  for (const point of points) {
    if (point.s < CITY_STREETS_M || spots.length === KERB_SPOTS_M.length) continue;
    // Right of the way into the city is left of the way the samples run.
    spots.push(
      Object.freeze({
        x: point.x + point.dz * SHOULDER_M,
        z: point.z - point.dx * SHOULDER_M,
        headingRad: Math.atan2(-point.dx, -point.dz),
      }),
    );
  }
  return Object.freeze(spots);
}

export function createSkipWatch(routes: Routes, isBuilt: () => boolean): SkipWatch {
  const { points } = routes.freeway;
  const length = points[points.length - 1]?.s ?? 0;
  const intoCity = shoulderSpots(points);
  let going: End | null = null;
  let drivenS = 0;
  let strayedS = 0;
  let offer: Shortcut | null = null;

  function startAgain(): void {
    going = null;
    drivenS = 0;
    strayedS = 0;
    offer = null;
  }

  /** Which end a car on this stretch is heading for, or `null` when it is not on the freeway. */
  function headingFor(road: NearRoad | null, headingRad: number): End | null {
    if (road === null || road.route.id !== 'freeway') return null;
    if (road.distance > road.half + VERGE_M || road.s < CITY_STREETS_M) return null;
    const at = points[road.index];
    if (at === undefined) return null;
    const along = Math.sin(headingRad) * at.dx + Math.cos(headingRad) * at.dz;
    if (along > ALONG) return 'airport';
    return along < -ALONG ? 'city' : null;
  }

  return {
    get offer() {
      return offer;
    },
    update({ deltaS, world, held, ride }) {
      if (held) return;
      // A bicycle is ridden for the ride, and the shared code that parks things parks cars.
      if (world !== 'city' || ride === null || ride.kind !== 'car') {
        startAgain();
        return;
      }
      const road = routes.near(ride.x, ride.z);
      const end = headingFor(road, ride.headingRad);
      if (road === null || end === null) {
        offer = null;
        strayedS += deltaS;
        if (strayedS > FORGIVEN_S) startAgain();
        return;
      }
      if (end !== going) startAgain();
      going = end;
      strayedS = 0;
      if (ride.speedMps > CRUISING_MPS) drivenS += deltaS;
      const leftM = end === 'airport' ? length - road.s : road.s - CITY_STREETS_M;
      if (drivenS < OFFER_AFTER_S || leftM < WORTH_IT_M) {
        offer = null;
        return;
      }
      // The same one for as long as it stands, so holding the button is about one thing.
      offer ??= Object.freeze({
        to: end,
        spots: end === 'city' ? intoCity : kerbSpots(ride.loan?.halfWidthM ?? OWN_HALF_WIDTH_M),
        isBuilt,
      });
    },
  };
}
