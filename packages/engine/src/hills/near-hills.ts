/**
 * What stands on the heights and in the parks of the south, fetched on the way there. Some of it is
 * seen from streets away and stands on ground whose height is written down; the rest is for whoever
 * is there, and waits until the ground round it has come.
 */

import { raiseParts, type Raised, type RaisedPart } from '../park/raised.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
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

/** For what has to know the ground: all of it round here above the Bay, as far as most of it reaches. */
const landFor = (seenM: number): Pick<RaisedPart, 'land'> => ({
  land: { overY: 1, withinM: seenM * 0.6, isRound: true },
});

const slopeOf = (name: string, note: string, slope: Slope & Spot2, seenM: number): RaisedPart => ({
  ...{ name, note, x: slope.x, z: slope.z, seenM, ...landFor(seenM) },
  build: (host, b, solids) =>
    bareSlope(b, slope, host.groundAt, isStreet(host.isRoad), dice(1957), solids), // prettier-ignore
});

const PARTS: readonly RaisedPart[] = Object.freeze([
  {
    name: 'hill-roofs',
    note: 'the sun panels on Sunset Reservoir',
    ...{ x: RESERVOIR.x, z: RESERVOIR.z, seenM: 1700 },
    *build(_, b, solids) {
      yield* roofs(b);
      solids.push(...tableSolids());
    },
  },
  {
    name: 'hill-fence',
    note: 'the fence round Sunset Reservoir',
    ...{ x: RESERVOIR.x, z: RESERVOIR.z, seenM: 420, ...landFor(420) },
    build: (host, b, solids) => fenceRound(b, host.groundAt, solids),
  },
  {
    name: 'hill-mast',
    note: 'the mast and the relay station on Bernal Heights',
    ...{ x: BERNAL.x, z: BERNAL.z, seenM: 3200 },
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
    ...{ x: BERNAL.x + 60, z: BERNAL.z, seenM: 560, ...landFor(560) },
    *build(host, b, solids) {
      const isTar = isStreet(host.isRoad);
      const isTaken = (x: number, z: number): boolean => isTrodden(x, z) || isTar(x, z);
      yield* slopes(b, host.groundAt, isTaken, dice(1906), solids);
    },
  },
  {
    name: 'hill-overlook',
    note: 'the wall and the telescopes at Christmas Tree Point',
    ...{ x: -2440, z: 2660, seenM: 380, ...landFor(380) },
    *build(host, b, solids) {
      overlook(b, host.groundAt, solids);
      yield;
    },
  },
  {
    name: 'hill-radio',
    note: 'the radio station and its mast on Twin Peaks',
    ...{ x: -2410, z: 2714, seenM: 2000 },
    *build(_, b, solids) {
      radioHouse(b, solids);
      yield;
    },
  },
  slopeOf('hill-twins', 'rock and grass of Twin Peaks', TWIN_PEAKS, 460),
  {
    name: 'hill-cross',
    note: 'the cross on Mount Davidson',
    ...{ x: DAVIDSON.x, z: DAVIDSON.z, seenM: 2600 },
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
    ...{ x: BOWLS.x, z: BOWLS.z, seenM: 220, ...landFor(220) },
    build: (host, b, solids) => skatepark(b, host.groundAt, solids),
    floorAt: deckAt,
  },
  {
    name: 'hill-port',
    note: 'the wharf and the bank of rock where the port by Hunters Point ends',
    ...{ x: PORT_EDGE.x, z: PORT_EDGE.z, seenM: 900 },
    build: (host, b, solids) => portEdge(b, host.groundAt, dice(1941), solids),
    levelAt: wharfFloorAt,
  },
]);

export const nearHills = (host: WorldHost): Raised => raiseParts(host, PARTS);
