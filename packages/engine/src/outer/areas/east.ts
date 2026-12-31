/** The south east: the Excelsior, McLaren Park, Balboa Park, Visitacion Valley and Candlestick. */
import { NOTHING, type OuterArea } from './area.js';

export const EAST: OuterArea = Object.freeze<OuterArea>({
  ...NOTHING,
  // Four houses of Mission Street.
  houses: [
    [
      [-1521.3, 6295.3],
      [-1552.5, 6347.2],
      [-1529.3, 6361.1],
      [-1498.2, 6309.2],
    ],
  ],
});
