/** What the places of `south/` want out of the way in the squares round the model. */

import { ALLEYS, CASTRO, TILED } from '../../south/south-plan.js';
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
const PAVED = ALLEYS.map(({ from, to }) => strip(from, to, 3.4, -6));

export const QUARTERS: OuterArea = Object.freeze<OuterArea>({
  ...NOTHING,
  // The Castro Theatre is built by `south/castro.ts`.
  houses: [CASTRO.outline],
  furniture: [SLOPE, ...PAVED],
  ground: [
    { within: SLOPE, kind: 'grass' },
    ...PAVED.map((within) => ({ within, kind: 'paving' as const, over: 'growth' as const })),
  ],
});
