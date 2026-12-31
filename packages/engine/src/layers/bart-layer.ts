/** The subway. All there is of it until somebody comes near a station is where the stations are. */

import { cardKey } from '../bart/card-key.js';
import type { NearBart } from '../bart/near-bart.js';
import { STATIONS } from '../bart/stations.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';

const FETCH_M = 520;
const CHECK_S = 0.5;
/** Nobody lets go of the city while they are down there, and it is asked for again after this. */
const AGAIN_S = 4;

export function createBartLayer(host: WorldHost): WorldLayer {
  let near: NearBart | null = null;
  let isFetching = false;
  let isDisposed = false;
  let checkS = 0;

  function fetchNear(): void {
    isFetching = true;
    void import('../bart/near-bart.js')
      .then(({ createNearBart }) => {
        isFetching = false;
        if (!isDisposed) near = createNearBart(host);
      })
      .catch((error: unknown) => {
        isFetching = false;
        checkS = AGAIN_S;
        console.warn('[upstart] BART is not running:', error);
      });
  }
  function lookRound({ world, player }: WorldFrame): void {
    if (world !== 'city' || isFetching) return;
    if (STATIONS.some(({ x, z }) => Math.hypot(x - player.x, z - player.z) < FETCH_M)) fetchNear();
  }

  return {
    id: 'bart',
    update(frame): void {
      if (near !== null) {
        near.step(frame);
        return;
      }
      checkS -= frame.deltaS;
      if (checkS > 0) return;
      checkS = CHECK_S;
      lookRound(frame);
    },
    prompt: () => near?.prompt() ?? null,
    interact: () => near?.interact() ?? false,
    get room() {
      return near?.room ?? null;
    },
    get busy() {
      return near?.busy ?? false;
    },
    get isSittingDown() {
      return near?.isSitting ?? false;
    },
    landAt: (x, z) => near?.landAt(x, z) ?? null,
    collectBlockers(x, z, radiusM, out): void {
      near?.collectBlockers(x, z, radiusM, out);
    },
    collectMovers(x, z, radiusM, out): void {
      near?.collectMovers(x, z, radiusM, out);
    },
    vacate(): void {
      near?.vacate();
    },
    startOver(story): void {
      try {
        window.localStorage.removeItem(cardKey(story));
      } catch {
        // Turned off by the browser, and then there is no card in it.
      }
      near?.forgetCard();
    },
    dispose(): void {
      isDisposed = true;
      near?.dispose();
    },
  };
}
