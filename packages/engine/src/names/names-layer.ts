/**
 * Always knowing which street one is on: the post in the corner of the picture and the signs on
 * the corners of the city.
 */

import { BAKE_SHIFT } from '../district/plan.js';
import { isAloft, isOnLoop, isUnderDeck } from '../freeway/aloft.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';

import { createCornerPost } from './corner-post.js';
import { createCornerSigns } from './corner-signs.js';
import { loadStreetBook, setCurrentStreet } from './load.js';
import type { StreetBook } from './street-book.js';
import { createStreetSense, type StreetSense } from './street-sense.js';

/** Any higher and it is the city one sees, not a street. */
const HIGHEST_M = 110;
/** It comes back after a panel has been put away, not in between two of them. */
const BACK_AFTER_S = 0.35;
const RETRY_S = 15;
/** Slower than this the way one looks says more than the way one goes. */
const GOING_MPS = 2;

export function createNamesLayer(host: WorldHost): WorldLayer {
  const post = createCornerPost(host.container);
  let book: StreetBook | null = null;
  let sense: StreetSense | null = null;
  let isAsked = false;
  let isGone = false;
  let retryS = 0;
  let clearS = 0;
  let world: WorldFrame['world'] | null = null;
  const signs = createCornerSigns(host, () => book);
  const input = {
    x: 0,
    z: 0,
    lookX: 0,
    lookZ: 1,
    speedMps: 0,
    riding: false,
    level: null as 'up' | 'under' | null,
    deltaS: 0,
  };

  function load(): void {
    isAsked = true;
    loadStreetBook().then(
      (loaded) => {
        if (isGone) return;
        book = loaded;
        sense = createStreetSense(loaded);
      },
      (error: unknown) => {
        // The game is all there without it. Asked again in a while.
        console.warn('[upstart] No street names:', error);
        isAsked = false;
        retryS = RETRY_S;
      },
    );
  }

  function isWanted(frame: WorldFrame): boolean {
    const { player } = frame;
    if (frame.held || frame.detached || !player.alive) return false;
    if (host.room?.() != null || host.isCovered?.() === true) return false;
    return !player.flying || player.y - host.streetAt(player.x, player.z) < HIGHEST_M;
  }

  return {
    id: 'names',
    update(frame): void {
      retryS -= frame.deltaS;
      if (!isAsked && retryS <= 0) load();
      signs.update(frame);
      if (sense === null) return;
      if (frame.world !== world) {
        ({ world } = frame);
        sense.reset();
      }
      const wanted = isWanted(frame);
      clearS = wanted ? clearS + frame.deltaS : 0;
      const { player, ride } = frame;
      const from = ride ?? player;
      const shift = world === 'mission' ? BAKE_SHIFT : null;
      input.x = from.x - (shift?.x ?? 0);
      input.z = from.z - (shift?.z ?? 0);
      input.speedMps = Math.abs(from.speedMps);
      input.riding = ride !== null || player.mode === 'passenger';
      input.level = null;
      if (world !== 'mission') {
        if (isAloft(from.x, player.y, from.z) || isOnLoop(from.x, from.z)) input.level = 'up';
        else if (isUnderDeck(from.x, from.z)) input.level = 'under';
      }
      if (input.speedMps > GOING_MPS) {
        input.lookX = Math.sin(from.headingRad);
        input.lookZ = Math.cos(from.headingRad);
      } else if (!frame.lookBack) {
        input.lookX = frame.forwardX;
        input.lookZ = frame.forwardZ;
      }
      input.deltaS = frame.deltaS;
      if (host.room?.() != null) return void post.show(NOTHING, false, false);
      const says = sense.update(input);
      setCurrentStreet(says.street?.name ?? null);
      post.show(says, clearS > BACK_AFTER_S, host.lessMotion?.() === true);
    },
    collectBlockers(x, z, radiusM, out): void {
      signs.collectBlockers(x, z, radiusM, out);
    },
    standIns: () => [signs.standIn()],
    dispose(): void {
      isGone = true;
      setCurrentStreet(null);
      signs.dispose();
      post.dispose();
    },
  };
}

const NOTHING = Object.freeze({ street: null, cross: null, place: null });
