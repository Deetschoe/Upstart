/**
 * What stands on the two heights in the south, fetched on the way there. Each has a part that is
 * seen from streets away and lies on level ground, and one for whoever is up there, which waits
 * until the ground round it has come.
 */

import { raiseParts, type Raised, type RaisedPart } from '../park/raised.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { mast, mastSolids, slopes, station } from './bernal.js';
import { BERNAL, isTrodden, RESERVOIR } from './hills-plan.js';
import { fenceRound, roofs, tableSolids } from './reservoir.js';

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
    ...{ x: RESERVOIR.x, z: RESERVOIR.z, seenM: 420 },
    land: { overY: 60, withinM: 250 },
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
    ...{ x: BERNAL.x + 60, z: BERNAL.z, seenM: 560 },
    land: { overY: 60, withinM: 336 },
    build: (host, b, solids) => slopes(b, host.groundAt, isTrodden, dice(1906), solids),
  },
]);

export const nearHills = (host: WorldHost): Raised => raiseParts(host, PARTS);
