/** The places of the south, each fetched, built and taken down as the squares of downtown are. */

import type { WorldHost } from '../runtime/world-layer.js';
import { nearSquares, type NearSquares, type Square } from '../squares/near-squares.js';
import { alleySquares } from './alleys.js';
import { calle } from './calle.js';
import { castroFlag, crossings, isRoadDrawn, theatre } from './castro.js';
import { dolores } from './dolores.js';
import { doggie } from './doggie.js';
import { haight } from './haight.js';
import { goldenHydrant } from './hydrant.js';
import { seward } from './seward.js';
import { CASTRO, DOGGIE, HYDRANT, TILED } from './south-plan.js';
import { tiledSteps } from './tiled-steps.js';

const { front, flag, corner } = CASTRO;

export const SOUTH: readonly Square[] = Object.freeze([
  { name: 'castro-theatre', note: 'the Castro Theatre', ...front, seenM: 620, landY: 1, build: theatre },
  { name: 'castro-flag', note: 'the pole over Harvey Milk Plaza', x: flag[0], z: flag[1], seenM: 1000, landY: 1, build: castroFlag },
  { name: 'castro-crossings', note: 'the crossings of Castro and 18th', x: corner.x, z: corner.z, seenM: 240, landY: 1, isOnRoad: true, isReady: isRoadDrawn, build: crossings },
  { name: 'mission-dolores', note: 'Mission Dolores and its basilica', x: -668, z: 1628, seenM: 560, landY: 1, build: dolores },
  { name: 'tiled-steps', note: 'the tiled steps of 16th Avenue', x: (TILED.foot[0] + TILED.head[0]) / 2, z: (TILED.foot[1] + TILED.head[1]) / 2, seenM: 330, landY: 1, build: tiledSteps },
  { name: 'haight-ashbury', note: 'Haight and Ashbury', x: -2411, z: 974, seenM: 300, landY: 1, build: haight },
  { name: 'calle-24', note: 'the strings over 24th Street', x: 363.6, z: 2941.3, seenM: 300, landY: 1, build: calle },
  { name: 'seward-slides', note: 'the slides of Seward Street and their garden', x: -1825, z: 2348, seenM: 190, landY: 1, build: seward },
  { name: 'golden-hydrant', note: 'the golden hydrant at Dolores Park', x: HYDRANT.x, z: HYDRANT.z, seenM: 130, landY: 1, build: goldenHydrant },
  { name: 'doggie-pole', note: 'the pole of the Doggie of Sloat Boulevard', x: DOGGIE.x, z: DOGGIE.z, seenM: 420, landY: 1, build: doggie },
  ...alleySquares,
]); // prettier-ignore

export const nearSouth = (
  host: WorldHost,
  moveTo: Parameters<typeof nearSquares>[1],
): NearSquares => nearSquares(host, moveTo, SOUTH);
