/** The places of the south east, put up and taken down like the squares of downtown, and their people. */

import { createFolk, type Folk } from '../park/folk.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { nearSquares, type NearSquares, type Square } from '../squares/near-squares.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { barn, college, yard } from './balboa.js';
import { point, stadium } from './candlestick.js';
import { cowPalace } from './cowpalace.js';
import { AMPH, BARN, BEACH, COLLEGE, COW, EXCELSIOR, GREENWAY, LAKE, LIBRARY, STADIUM, TOWER, YARD } from './east-plan.js'; // prettier-ignore
import { greenway, library } from './valley.js';
import { excelsior } from './excelsior.js';
import { amphitheater, lake, tanks, tower } from './mclaren.js';
import { POSTS } from './people.js';

const row = (name: string, note: string, [x, z]: Spot2, seenM: number, build: Square['build']): Square => ({ name, note, x, z, seenM, landY: 1, build }); // prettier-ignore

export const EAST: readonly Square[] = Object.freeze([
  row('excelsior-row', 'the shops and boxing hall of the Excelsior', EXCELSIOR.at, 420, excelsior),
  row('mclaren-tower', 'the blue water tower of McLaren Park', TOWER.at, 1300, tower),
  row('mclaren-tanks', 'the two green tanks of McLaren Park', [5, 6764], 700, tanks),
  row('mclaren-amphitheater', 'the Jerry Garcia Amphitheater', AMPH.stage, 420, amphitheater),
  row('mclaren-lake', 'the benches and ducks of McNab Lake', LAKE.at, 220, lake),
  row('balboa-yard', 'the streetcar yard of Balboa Park', YARD.at, 420, yard),
  row('balboa-barn', 'the Geneva car barn', BARN.turret, 420, barn),
  row('balboa-college', 'Science Hall of City College', COLLEGE.at, 700, college),
  row('valley-greenway', 'the gardens of the Visitacion Valley Greenway', GREENWAY.at, 300, greenway),
  row('valley-library', 'the library on Leland Avenue', LIBRARY.middle, 380, library),
  row('candlestick-ground', 'what is left of the stadium at Candlestick', STADIUM.at, 620, stadium),
  row('candlestick-beach', 'the tables of Jackrabbit Beach', BEACH.at, 520, point),
  row('cow-palace', 'the Cow Palace', COW.front, 900, cowPalace),
]); // prettier-ignore

export function nearEast(host: WorldHost, moveTo: Parameters<typeof nearSquares>[1]): NearSquares {
  const squares = nearSquares(host, moveTo, EAST);
  let raising: Building<Folk> | null = createFolk(host, POSTS, [], ({ night }) => !night);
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
