/** The places of the south east, put up and taken down like the squares of downtown, and their people. */

import { createFolk, type Folk } from '../park/folk.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { nearSquares, type NearSquares, type Square } from '../squares/near-squares.js';
import { barn, college, yard } from './balboa.js';
import { point, stadium } from './candlestick.js';
import { cowPalace } from './cowpalace.js';
import { AMPH, BARN, BEACH, COLLEGE, COW, EXCELSIOR, GREENWAY, LAKE, LIBRARY, STADIUM, TOWER, YARD } from './east-plan.js'; // prettier-ignore
import { greenway, library } from './valley.js';
import { excelsior } from './excelsior.js';
import { amphitheater, lake, tanks, tower } from './mclaren.js';
import { POSTS, TRAILS } from './people.js';

export const EAST: readonly Square[] = Object.freeze([
  { name: 'excelsior-row', note: 'the shops, bulbs and boxing hall of Mission Street in the Excelsior', x: EXCELSIOR.at[0], z: EXCELSIOR.at[1], seenM: 420, landY: 1, build: excelsior },
  { name: 'mclaren-tower', note: 'the blue water tower of McLaren Park', x: TOWER.at[0], z: TOWER.at[1], seenM: 1300, landY: 1, build: tower },
  { name: 'mclaren-tanks', note: 'the two green tanks of McLaren Park', x: 5, z: 6764, seenM: 700, landY: 1, build: tanks },
  { name: 'mclaren-amphitheater', note: 'the stage and the benches of the Jerry Garcia Amphitheater', x: AMPH.stage[0], z: AMPH.stage[1], seenM: 420, landY: 1, build: amphitheater },
  { name: 'mclaren-lake', note: 'the benches and ducks of McNab Lake', x: LAKE.at[0], z: LAKE.at[1], seenM: 220, landY: 1, build: lake },
  { name: 'balboa-yard', note: 'the streetcars of the yard by Balboa Park station', x: YARD.at[0], z: YARD.at[1], seenM: 420, landY: 1, build: yard },
  { name: 'balboa-barn', note: 'the Geneva car barn', x: BARN.turret[0], z: BARN.turret[1], seenM: 420, landY: 1, build: barn },
  { name: 'balboa-college', note: 'Science Hall of City College and the king in front of it', x: COLLEGE.at[0], z: COLLEGE.at[1], seenM: 700, landY: 1, build: college },
  { name: 'valley-greenway', note: 'the gardens of the Visitacion Valley Greenway', x: GREENWAY.at[0], z: GREENWAY.at[1], seenM: 300, landY: 1, build: greenway },
  { name: 'valley-library', note: 'the library on Leland Avenue', x: LIBRARY.middle[0], z: LIBRARY.middle[1], seenM: 380, landY: 1, build: library },
  { name: 'candlestick-ground', note: 'what is left of the stadium at Candlestick', x: STADIUM.at[0], z: STADIUM.at[1], seenM: 620, landY: 1, build: stadium },
  { name: 'candlestick-beach', note: 'the kites, sails and tables of Jackrabbit Beach', x: BEACH.at[0], z: BEACH.at[1], seenM: 520, landY: 1, build: point },
  { name: 'cow-palace', note: 'the Cow Palace with its ribs, its bills and its bull', x: COW.front[0], z: COW.front[1], seenM: 900, landY: 1, build: cowPalace },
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
