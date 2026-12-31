/** The places of the south east, put up and taken down like the squares of downtown, and their people. */

import { createFolk, type Folk } from '../park/folk.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { nearSquares, type NearSquares, type Square } from '../squares/near-squares.js';
import { EXCELSIOR } from './east-plan.js';
import { excelsior } from './excelsior.js';
import { POSTS, TRAILS } from './people.js';

export const EAST: readonly Square[] = Object.freeze([
  { name: 'excelsior-row', note: 'the shops, bulbs and boxing hall of Mission Street in the Excelsior', x: EXCELSIOR.at[0], z: EXCELSIOR.at[1], seenM: 420, landY: 1, build: excelsior },
]); // prettier-ignore

export function nearEast(host: WorldHost, moveTo: Parameters<typeof nearSquares>[1]): NearSquares {
  const squares = nearSquares(host, moveTo, EAST);
  let raising: Building<Folk> | null = createFolk(host, POSTS, TRAILS, ({ night }) => !night);
  let folk: Folk | null = null;
  return {
    ...squares,
    get inSeat() {
      return squares.inSeat;
    },
    build(untilMs) {
      while (raising !== null && performance.now() < untilMs) {
        const piece = raising.next();
        if (piece.done !== true) continue;
        raising = null;
        folk = piece.value;
        folk.puppets.mesh.name = 'east-folk';
        host.budget.addMergedStatic('east-folk', folk.puppets.mesh, 'the people of the south east');
      }
      squares.build(untilMs);
    },
    step(now) {
      folk?.step(now);
      squares.step(now);
    },
    collectBlockers(x, y, z, radiusM, out) {
      squares.collectBlockers(x, y, z, radiusM, out);
      folk?.collectBlockers(x, z, radiusM, out);
    },
    dispose() {
      squares.dispose();
      raising = null;
      if (folk === null) return;
      host.budget.remove('east-folk');
      folk.dispose();
      folk = null;
    },
  };
}
