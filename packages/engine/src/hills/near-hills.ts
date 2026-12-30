/**
 * What stands on the heights and in the parks of the south, fetched on the way there. Some of it is
 * seen from streets away and stands on ground whose height is written down; the rest is for whoever
 * is there, and waits until the ground round it has come.
 */

import type { Mesh } from 'three';

import { parkBuilder, putUp } from '../park/parts.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import { mast, mastSolids, radioHouse, slopes, station } from './bernal.js';
import { bareSlope, cross, overlook, tankRing, type Slope } from './heights.js';
import {
  BOWLS,
  DAVIDSON,
  GLEN,
  KITE_HILL,
  PORT_EDGE,
  TANK_HILL,
  TWIN_PEAKS,
} from './heights-plan.js';
import { BERNAL, isTrodden, RESERVOIR } from './hills-plan.js';
import { portEdge, wharfFloorAt } from './port-edge.js';
import { fenceRound, roofs, tableSolids } from './reservoir.js';
import { isStreet } from './rock.js';
import { deckAt, skatepark } from './skatepark.js';

interface Spot2 {
  readonly x: number;
  readonly z: number;
}

interface Part {
  readonly name: string;
  readonly note: string;
  readonly x: number;
  readonly z: number;
  readonly seenM: number;
  /** Has to know the ground, which takes a moment to come. */
  readonly waits: boolean;
  build(host: WorldHost, b: PlaceBuilder, solids: Blocker[]): Building<void>;
  /** How far over the ground it has a floor of its own there. */
  floorAt?(x: number, z: number): number | null;
  /** How high it lies where it has a floor and there is no ground at all. */
  levelAt?(x: number, z: number): number | null;
}

const slopeOf = (name: string, note: string, slope: Slope & Spot2, seenM: number): Part => ({
  ...{ name, note, x: slope.x, z: slope.z, seenM, waits: true },
  build: (host, b, solids) =>
    bareSlope(b, slope, host.groundAt, isStreet(host.isRoad), dice(1957), solids), // prettier-ignore
});

const PARTS: readonly Part[] = Object.freeze([
  {
    name: 'hill-roofs',
    note: 'the sun panels on Sunset Reservoir',
    ...{ x: RESERVOIR.x, z: RESERVOIR.z, seenM: 1700, waits: false },
    *build(_, b, solids) {
      yield* roofs(b);
      solids.push(...tableSolids());
    },
  },
  {
    name: 'hill-fence',
    note: 'the fence round Sunset Reservoir',
    ...{ x: RESERVOIR.x, z: RESERVOIR.z, seenM: 420, waits: true },
    build: (host, b, solids) => fenceRound(b, host.groundAt, solids),
  },
  {
    name: 'hill-mast',
    note: 'the mast and the relay station on Bernal Heights',
    ...{ x: BERNAL.x, z: BERNAL.z, seenM: 3200, waits: false },
    *build(_, b, solids) {
      mast(b);
      station(b);
      solids.push(...mastSolids());
      yield;
    },
  },
  {
    name: 'hill-slopes',
    note: 'rock, grass and benches of Bernal Heights',
    ...{ x: BERNAL.x + 60, z: BERNAL.z, seenM: 560, waits: true },
    *build(host, b, solids) {
      const isTar = isStreet(host.isRoad);
      const isTaken = (x: number, z: number): boolean => isTrodden(x, z) || isTar(x, z);
      yield* slopes(b, host.groundAt, isTaken, dice(1906), solids);
    },
  },
  {
    name: 'hill-overlook',
    note: 'the wall and the telescopes at Christmas Tree Point',
    ...{ x: -2440, z: 2660, seenM: 380, waits: true },
    *build(host, b, solids) {
      overlook(b, host.groundAt, solids);
      yield;
    },
  },
  {
    name: 'hill-radio',
    note: 'the radio station and its mast on Twin Peaks',
    ...{ x: -2410, z: 2714, seenM: 2000, waits: false },
    *build(_, b, solids) {
      radioHouse(b, solids);
      yield;
    },
  },
  slopeOf('hill-twins', 'rock and grass of Twin Peaks', TWIN_PEAKS, 460),
  {
    name: 'hill-cross',
    note: 'the cross on Mount Davidson',
    ...{ x: DAVIDSON.x, z: DAVIDSON.z, seenM: 2600, waits: false },
    *build(_, b, solids) {
      cross(b, solids);
      yield;
    },
  },
  {
    ...slopeOf('hill-tank', 'rock and the floor of the tank on Tank Hill', TANK_HILL, 320),
    *build(host, b, solids) {
      tankRing(b, host.groundAt);
      yield* bareSlope(b, TANK_HILL, host.groundAt, isStreet(host.isRoad), dice(1957), solids);
    },
  },
  slopeOf('hill-kite', 'rock and grass of Kite Hill', KITE_HILL, 280),
  slopeOf('hill-glen', 'the rocks of Glen Canyon', GLEN, 620),
  {
    name: 'hill-bowls',
    note: 'the skatepark at Potrero del Sol',
    ...{ x: BOWLS.x, z: BOWLS.z, seenM: 220, waits: true },
    build: (host, b, solids) => skatepark(b, host.groundAt, solids),
    floorAt: deckAt,
  },
  {
    name: 'hill-port',
    note: 'the wharf and the bank of rock where the port by Hunters Point ends',
    ...{ x: PORT_EDGE.x, z: PORT_EDGE.z, seenM: 900, waits: false },
    build: (host, b, solids) => portEdge(b, host.groundAt, dice(1941), solids),
    levelAt: wharfFloorAt,
  },
]);

/** Everything here is above this, so a lower answer is a ground that has not come yet. */
const LOWEST_Y = 1;
const FORGET = 1.2;

interface Up {
  readonly mesh: Mesh;
  readonly solids: readonly Blocker[];
  light(boost: number): void;
}

export interface NearHills {
  /** Where the player is. */
  lookRound(x: number, z: number, isInCity: boolean): void;
  build(untilMs: number): void;
  light(boost: number): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  /** How far over the ground there is a floor that has been put up, or null where there is none. */
  floorAt(x: number, z: number): number | null;
  /** The same as a height, for what stands out over the water. */
  levelAt(x: number, z: number): number | null;
  dispose(): void;
}

export function nearHills(host: WorldHost): NearHills {
  const up = new Map<Part, Up>();
  let job: { readonly part: Part; readonly steps: Building<Up> } | null = null;
  let boosted = 1;

  function* raise(part: Part): Building<Up> {
    const b = parkBuilder();
    const solids: Blocker[] = [];
    yield* part.build(host, b, solids);
    const { mesh, light } = putUp(host, part.name, b.finish(), { x: 0, y: 0, z: 0 });
    return { mesh, solids, light };
  }

  const down = (part: Part, { mesh }: Up): void => {
    host.budget.remove(mesh.name);
    mesh.geometry.dispose();
    up.delete(part);
  };
  const isReady = (part: Part): boolean => {
    if (!part.waits) return true;
    const reachM = part.seenM * 0.6;
    return [-1, 0, 1].every(
      (side) =>
        host.groundAt(part.x + side * reachM, part.z) > LOWEST_Y &&
        host.groundAt(part.x, part.z + side * reachM) > LOWEST_Y,
    );
  };

  const firstOf = (ask: (part: Part) => number | null | undefined): number | null => {
    for (const part of up.keys()) {
      const floor = ask(part) ?? null;
      if (floor !== null) return floor;
    }
    return null;
  };

  return {
    lookRound(x, z, isInCity): void {
      const awayFrom = (part: Part): number =>
        isInCity ? Math.hypot(x - part.x, z - part.z) : Infinity;
      for (const [part, it] of up) if (awayFrom(part) > part.seenM * FORGET) down(part, it);
      if (job !== null) return;
      const part = PARTS.find((one) => !up.has(one) && awayFrom(one) < one.seenM && isReady(one));
      if (part !== undefined) job = { part, steps: raise(part) };
    },
    build(untilMs): void {
      while (job !== null && performance.now() < untilMs) {
        const piece = job.steps.next();
        if (piece.done !== true) continue;
        const { part } = job;
        job = null;
        up.set(part, piece.value);
        host.budget.addMergedStatic(piece.value.mesh.name, piece.value.mesh, part.note);
        piece.value.light(boosted);
      }
    },
    light(boost): void {
      boosted = boost;
      for (const it of up.values()) it.light(boost);
    },
    collectBlockers(x, z, radiusM, out): void {
      for (const { solids } of up.values())
        for (const solid of solids)
          if (
            solid.minX < x + radiusM &&
            solid.maxX > x - radiusM &&
            solid.minZ < z + radiusM &&
            solid.maxZ > z - radiusM
          )
            out.push(solid);
    },
    floorAt: (x, z) => firstOf((part) => part.floorAt?.(x, z)),
    levelAt: (x, z) => firstOf((part) => part.levelAt?.(x, z)),
    dispose(): void {
      job = null;
      for (const [part, it] of up) down(part, it);
    },
  };
}
