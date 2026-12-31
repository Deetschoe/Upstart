/** The places of the south, each fetched, built and taken down as the squares of downtown are. */

import type { WorldHost } from '../runtime/world-layer.js';
import { nearSquares, type NearSquares, type Square } from '../squares/near-squares.js';
import { alleySquares } from './alleys.js';
import { castroFlag, crossings, isRoadDrawn, theatre } from './castro.js';
import { dolores } from './dolores.js';
import { CASTRO, TILED } from './south-plan.js';
import { tiledSteps } from './tiled-steps.js';

const { front, flag, corner } = CASTRO;

export const SOUTH: readonly Square[] = Object.freeze([
  { name: 'castro-theatre', note: 'the Castro Theatre', ...front, seenM: 620, landY: 1, build: theatre },
  { name: 'castro-flag', note: 'the pole over Harvey Milk Plaza', x: flag[0], z: flag[1], seenM: 1000, landY: 1, build: castroFlag },
  { name: 'castro-crossings', note: 'the crossings of Castro and 18th', x: corner.x, z: corner.z, seenM: 240, landY: 1, isReady: isRoadDrawn, build: crossings },
  { name: 'mission-dolores', note: 'Mission Dolores and its basilica', x: -668, z: 1628, seenM: 560, landY: 1, build: dolores },
  { name: 'tiled-steps', note: 'the tiled steps of 16th Avenue', x: (TILED.foot[0] + TILED.head[0]) / 2, z: (TILED.foot[1] + TILED.head[1]) / 2, seenM: 330, landY: 1, build: tiledSteps },
  ...alleySquares,
]); // prettier-ignore

export const nearSouth = (
  host: WorldHost,
  moveTo: Parameters<typeof nearSquares>[1],
): NearSquares => nearSquares(host, moveTo, SOUTH);
