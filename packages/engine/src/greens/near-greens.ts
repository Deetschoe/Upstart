/** What stands on the lawns of the parks in the north and the west, each only while it can be seen. */

import { raiseParts, type Raised, type RaisedPart } from '../park/raised.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { crag, cragSlopes } from './crag.js';
import { CORONA, GROVE, PARAPET, POST } from './greens-plan.js';
import { bandstand, terraces } from './grove.js';
import { parapet } from './parapet.js';
import { chairs, pershing } from './post.js';

const PARTS: readonly RaisedPart[] = Object.freeze([
  {
    name: 'corona-crag',
    note: 'the rock on Corona Heights',
    ...{ x: CORONA.x, z: CORONA.z, seenM: 1500 },
    land: { overY: 100, withinM: 14 },
    build: (host, b, solids) => crag(b, host.groundAt, dice(1941), solids),
  },
  {
    name: 'corona-slopes',
    note: 'loose rock and fences round it',
    ...{ x: CORONA.x + 40, z: CORONA.z, seenM: 380 },
    land: { overY: 60, withinM: 150 },
    build: (host, b, solids) => cragSlopes(b, host.groundAt, dice(1928), solids),
  },
  {
    name: 'pershing-square',
    note: 'the flag and the guns of the Presidio',
    ...{ x: POST.pole[0], z: POST.pole[1], seenM: 900 },
    land: { overY: 5, withinM: 12 },
    *build(host, b, solids) {
      pershing(b, host.groundAt, solids);
      yield;
    },
  },
  {
    name: 'parade-chairs',
    note: 'red chairs on the parade ground',
    ...{ x: POST.chairs[0]![0], z: POST.chairs[0]![1], seenM: 260 },
    land: { overY: 5, withinM: 60 },
    build: (host, b, solids) => chairs(b, host.groundAt, dice(1776), solids),
  },
  {
    name: 'sutro-parapet',
    note: 'the battlements of Sutro Heights',
    ...{ x: PARAPET.x, z: PARAPET.z, seenM: 480 },
    land: { overY: 40, withinM: 20 },
    build: (host, b, solids) => parapet(b, host.groundAt, dice(1885), solids),
  },
  {
    name: 'grove-stage',
    note: 'the stage of Stern Grove',
    ...{ x: GROVE.stage.x, z: GROVE.stage.z, seenM: 520 },
    build: (_, b, solids) => bandstand(b, dice(1938), solids),
  },
  {
    name: 'grove-terraces',
    note: 'the stone banks of its meadow',
    ...{ x: GROVE.x, z: GROVE.z, seenM: 320 },
    land: { overY: 20, withinM: 30 },
    build: (host, b, solids) => terraces(b, host.groundAt, dice(2005), solids),
  },
]);

export const nearGreens = (host: WorldHost): Raised => raiseParts(host, PARTS);
