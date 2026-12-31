/**
 * The places of the south-west, each fetched, built and taken down as the squares of downtown are,
 * and the people of all of them, who are one draw.
 */

import { createFolk, type Folk } from '../park/folk.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { nearSquares, type NearSquares, type Square } from '../squares/near-squares.js';
import { funston } from './funston.js';
import { homes } from './homes.js';
import { merced } from './merced.js';
import { OCEAN_SQUARES } from './ocean.js';
import { WEST_POSTS, WEST_TRAILS } from './people.js';
import { puffer } from './puffer.js';
import { studentCenter } from './state.js';
import { stonestown } from './stonestown.js';
import { sundial } from './sundial.js';
import { DIAL, DOCK, FUNSTON, HOMES, MALL, STATE } from './west-plan.js';
import { YARD_SQUARES } from './yards.js';

export const WEST: readonly Square[] = Object.freeze([
  { name: 'merced-dock', note: 'the dock and boats of Lake Merced', x: -6930, z: DOCK.z, seenM: 420, landY: 1, build: merced },
  { name: 'fort-funston', note: 'the lookout and the wings of Fort Funston', x: FUNSTON.launch[0], z: FUNSTON.launch[1], seenM: 520, landY: 1, build: funston },
  { name: 'sf-state', note: 'the Student Center of SF State and its plaza', x: STATE.at[0], z: STATE.at[1], seenM: 380, landY: 1, build: studentCenter },
  { name: 'stonestown', note: 'the mall of Stonestown and its farmers', x: MALL.gate[0], z: MALL.gate[1], seenM: 420, landY: 1, build: stonestown },
  { name: 'sundial', note: 'the sundial of Ingleside Terraces', x: DIAL.at[0], z: DIAL.at[1], seenM: 260, isOnRoad: true, build: sundial },
  { name: 'zoo', note: 'the gate of the zoo and its little train', x: -7288, z: 4925, seenM: 380, landY: 1, build: puffer },
  { name: 'reservoir-homes', note: 'the building site on the old reservoir', x: HOMES.crane[0], z: HOMES.crane[1], seenM: 480, landY: 1, build: homes },
  ...OCEAN_SQUARES,
  ...YARD_SQUARES,
]); // prettier-ignore

export function nearWest(host: WorldHost, moveTo: Parameters<typeof nearSquares>[1]): NearSquares {
  const near = nearSquares(host, moveTo, WEST);
  const coming = createFolk(host, WEST_POSTS, WEST_TRAILS, () => false, 'west-folk');
  let folk: Folk | null = null;
  return {
    lookRound: near.lookRound,
    build(untilMs): void {
      near.build(untilMs);
      while (folk === null && performance.now() < untilMs) {
        const piece = coming.next();
        if (piece.done !== true) continue;
        folk = piece.value;
        const { mesh } = folk.puppets;
        host.budget.addMergedStatic(mesh.name, mesh, 'the people of the south-west');
      }
    },
    light: near.light,
    collectBlockers(x, y, z, radiusM, out): void {
      near.collectBlockers(x, y, z, radiusM, out);
      folk?.collectBlockers(x, z, radiusM, out);
    },
    collectMovers: (x, z, radiusM, out) => near.collectMovers?.(x, z, radiusM, out),
    get inSeat() {
      return near.inSeat;
    },
    landAt: near.landAt,
    step(now): void {
      near.step(now);
      // Whoever is given a place before its ground is there would stand at the height of the sea.
      if (host.groundAt(now.x, now.z) > 0.3) folk?.step(now);
    },
    offer: near.offer,
    leave: near.leave,
    dispose(): void {
      near.dispose();
      if (folk === null) return;
      host.budget.remove(folk.puppets.mesh.name);
      folk.dispose();
      folk = null;
    },
  };
}
