/** What the places of `south/` want out of the way in the squares round the model. */

import { ALLEYS, CASTRO, DOGGIE, TILED } from '../../south/south-plan.js';
import { NOTHING, type Corners, type OuterArea } from './area.js';

type Spot = readonly [x: number, z: number];

/** A strip along a line, `halfM` to either side of it and `moreM` longer at both ends. */
function strip(from: Spot, to: Spot, halfM: number, moreM: number): Corners {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [ux, uz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  const at = (end: Spot, along: number, off: number): Spot => [
    end[0] + ux * along - uz * off,
    end[1] + uz * along + ux * off,
  ];
  return [at(from, -moreM, -halfM), at(to, moreM, -halfM), at(to, moreM, halfM), at(from, -moreM, halfM)]; // prettier-ignore
}

/** The hillside the tiled steps go up: planted, and nobody's yard to be fenced. */
const SLOPE = strip(TILED.foot, TILED.head, 5, 2);

/** The survey takes the alleys of murals for back yards. */
const PAVED = ALLEYS.map(({ from, to }) => strip(from, to, 5.2, -6));

/** The foyer of the theatre is open to the pavement, and no tree stands before its sign. */
const PAVEMENT = strip([-1399, 1864], [-1401, 1894], 7, 0);

/** Nothing stands before the big dog's nose. */
const BED = strip([DOGGIE.x - 6, DOGGIE.z], [DOGGIE.x + 9, DOGGIE.z], 3.5, 0);

export const QUARTERS: OuterArea = Object.freeze<OuterArea>({
  ...NOTHING,
  // The Castro Theatre is built by `south/castro.ts`.
  houses: [CASTRO.outline],
  furniture: [SLOPE, PAVEMENT, CASTRO.outline, BED, ...PAVED],
  ground: [
    { within: SLOPE, kind: 'grass' },
    { within: CASTRO.outline, kind: 'paving', over: 'all' },
    ...PAVED.map((within) => ({ within, kind: 'paving' as const, over: 'growth' as const })),
  ],
});
