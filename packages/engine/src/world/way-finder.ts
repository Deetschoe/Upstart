/**
 * Keeps somebody on the way to a place: finds it, follows it, and finds another one when they
 * have gone off somewhere else.
 *
 * It always has an answer. Until there is a way, where there is none, and in the air, that is a
 * straight line, which is what a person without a map would do.
 */

import type { StreetMap } from '../traffic/streets.js';
import {
  alongWay,
  createStreetGraph,
  pointOn,
  type StreetGraph,
  type Turn,
  type Way,
  type WaySearch,
} from './route.js';

/** Junctions looked at in a frame. Across the whole city that is about half a second. */
const LOOKS = 48;
/** So far off the way for so long, and it is not the way any more. */
const LOST_M = { onFoot: 24, driving: 30 } as const;
const LOST_S = 1;
/** Nobody is given a new way more often than this. */
const AGAIN_S = 2.5;
/** What somebody goes to may walk about this much before the way ends in the wrong place. */
const MOVED_M = 25;
/** Nothing drives this far in a frame: it is another place, and the old way does not lead there. */
const JUMP_M = 20;
/** From here on, straight there: the door is off the street and the street has done its part. */
const NEAR_M = { onFoot: 38, driving: 45 } as const;
/** Between the kerb and the middle of the street nobody is off it. */
const BESIDE_M = 11;
/** On foot a square is walked across, and not round by the streets. */
const ROUND_ABOUT = 2.6;
const SHORT_M = 130;
/** The car points this much the wrong way, as the cosine of 120 degrees. */
const BACKWARDS = -0.5;

export interface Wayfarer {
  readonly x: number;
  readonly z: number;
  /** Which way the car points, for one that would rather not turn round. */
  readonly headingRad: number;
  readonly speedMps: number;
  readonly byCar: boolean;
  readonly isFlying: boolean;
}

export interface Bearing {
  /** Which way to go now, as a unit vector. */
  readonly dx: number;
  readonly dz: number;
  /** How far there is to go, along the way where there is one. */
  readonly leftM: number;
  /** The next corner, and how far it is to there. Nought for turning round where you are. */
  readonly turn: { readonly kind: Turn['kind']; readonly inM: number } | null;
}

export interface WayFinder {
  /** The way being followed, `null` where it is a straight line. */
  readonly way: Way | null;
  /** How far along that somebody is. */
  readonly atM: number;
  update(who: Wayfarer, to: { readonly x: number; readonly z: number }, deltaS: number): Bearing;
  /** Nowhere to go, or in another world. */
  forget(): void;
}

/** One for each city, however many ways are looked for in it: making one takes a while. */
const graphs = new WeakMap<StreetMap, StreetGraph>();
function graphFor(map: StreetMap): StreetGraph {
  let graph = graphs.get(map);
  if (graph === undefined) graphs.set(map, (graph = createStreetGraph(map)));
  return graph;
}

/** `streets` is the map of the world somebody is in now, or `null` until that is known. */
export function createWayFinder(streets: () => StreetMap | null): WayFinder {
  let graphOf: StreetMap | null = null;
  let graph: StreetGraph | null = null;
  let way: Way | null = null;
  let atM = 0;
  let search: WaySearch | null = null;
  let planned: { readonly x: number; readonly z: number; readonly byCar: boolean } | null = null;
  /** How far off the street they were when the way was found, which was no reason to look then. */
  let besideM = 0;
  let offS = 0;
  let sinceS = AGAIN_S;
  let toWas: { readonly x: number; readonly z: number } | null = null;

  function plan(who: Wayfarer, to: { readonly x: number; readonly z: number }): void {
    const map = streets();
    if (map === null) {
      way = null;
      return;
    }
    if (map !== graphOf || graph === null) {
      graphOf = map;
      graph = graphFor(map);
    }
    search = graph.search({
      from: who,
      to,
      byCar: who.byCar,
      headingRad: who.headingRad,
    });
    planned = { x: to.x, z: to.z, byCar: who.byCar };
    sinceS = 0;
    offS = 0;
  }

  function forget(): void {
    way = null;
    search = null;
    planned = null;
    atM = 0;
    offS = 0;
    sinceS = AGAIN_S;
  }

  function straight(who: Wayfarer, to: { readonly x: number; readonly z: number }): Bearing {
    const [dx, dz] = [to.x - who.x, to.z - who.z];
    const leftM = Math.hypot(dx, dz);
    return { dx: dx / (leftM || 1), dz: dz / (leftM || 1), leftM, turn: null };
  }

  return {
    get way(): Way | null {
      return way;
    },
    get atM(): number {
      return atM;
    },
    forget,
    update(who, to, deltaS): Bearing {
      const direct = straight(who, to);
      if (who.isFlying) {
        forget();
        return direct;
      }
      const legs = who.byCar ? 'driving' : 'onFoot';
      sinceS += deltaS;
      const isElsewhere = toWas !== null && Math.hypot(toWas.x - to.x, toWas.z - to.z) > JUMP_M;
      toWas = { x: to.x, z: to.z };
      if (
        planned === null ||
        isElsewhere ||
        (sinceS > AGAIN_S &&
          (planned.byCar !== who.byCar ||
            offS > LOST_S ||
            graphOf !== streets() ||
            Math.hypot(planned.x - to.x, planned.z - to.z) > MOVED_M))
      ) {
        // The old way goes on being shown until there is a new one, unless it leads elsewhere. So
        // the way to a friend in a car follows them, and does not come and go.
        if (isElsewhere) way = null;
        plan(who, to);
      }
      if (search !== null) {
        const found = search.step(LOOKS);
        if (found !== undefined) {
          search = null;
          way = found;
          atM = 0;
          if (way !== null) {
            const start = alongWay(way, who, 0);
            atM = start.atM;
            besideM = start.awayM;
          }
        }
      }
      if (way === null) return direct;

      const on = alongWay(way, who, atM);
      const isLost = on.awayM > Math.max(LOST_M[legs], besideM + 12);
      offS = isLost ? offS + deltaS : 0;
      if (!isLost) {
        ({ atM } = on);
        besideM = Math.min(besideM, on.awayM);
      }
      const end = pointOn(way, way.lengthM);
      const now = pointOn(way, atM);
      const gapM = end === null ? 0 : Math.hypot(end.x - to.x, end.z - to.z);
      const leftM = Math.max(direct.leftM, way.lengthM - atM + gapM);
      const isRoundAbout =
        !who.byCar && direct.leftM < SHORT_M && leftM > direct.leftM * ROUND_ABOUT;
      // A little before the corner the way starts to swing round, which is when to look there.
      const lookM = who.byCar ? 12 + who.speedMps * 0.9 : 9;
      const ahead = pointOn(way, atM + lookM);
      if (
        now === null ||
        ahead === null ||
        direct.leftM < NEAR_M[legs] ||
        way.lengthM - atM < lookM ||
        isRoundAbout
      ) {
        return direct;
      }
      // Along the street and not to the middle of it: a pavement is on the way too.
      const pull = Math.min(1, Math.max(0, (on.awayM - BESIDE_M) / BESIDE_M));
      const dx = ahead.x - now.x + (now.x - who.x) * pull;
      const dz = ahead.z - now.z + (now.z - who.z) * pull;
      const long = Math.hypot(dx, dz) || 1;
      const [unitX, unitZ] = [dx / long, dz / long];
      const facing = unitX * Math.sin(who.headingRad) + unitZ * Math.cos(who.headingRad);
      const next = way.turns.find((turn) => turn.atM > atM + 2);
      const corner = next === undefined ? null : { kind: next.kind, inM: next.atM - atM };
      return {
        dx: unitX,
        dz: unitZ,
        leftM,
        // The corner after that is no use to somebody driving away from it.
        turn: who.byCar && facing < BACKWARDS ? { kind: 'turnBack', inM: 0 } : corner,
      };
    },
  };
}
