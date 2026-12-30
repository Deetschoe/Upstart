/**
 * The squares of downtown, North Beach and the waterfront. Their ground, paths and trees are the
 * city's own; the statues, fountains and playgrounds come with code of their own, fetched on the
 * way there.
 */

import { lightLevel } from '../render/light-level.js';
import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { NearSquares } from '../squares/near-squares.js';

/** Round all of them together: they lie within two kilometres of here. */
const MIDDLE = Object.freeze({ x: 1080, z: -1100 });
const FETCH_M = 2900;
const FORGOTTEN_M = 3600;
const BUILD_MS = 1.2;
const CHECK_S = 0.3;

export function createSquaresLayer(host: WorldHost): WorldLayer {
  let near: NearSquares | null = null;
  let isFetching = false;
  let isDisposed = false;
  let checkS = 0;

  function fetchNear(): void {
    isFetching = true;
    void import('../squares/near-squares.js')
      .then(({ nearSquares }) => {
        isFetching = false;
        if (!isDisposed) near = nearSquares(host);
      })
      .catch((error: unknown) => {
        // The squares are there without it, and it is asked for again.
        isFetching = false;
        console.warn('[upstart] the squares could not be fetched:', error);
      });
  }

  return {
    id: 'squares',
    update({ deltaS, player: { x, z }, world }): void {
      checkS -= deltaS;
      if (checkS <= 0) {
        checkS = CHECK_S;
        const isInCity = world === 'city';
        const away = isInCity ? Math.hypot(x - MIDDLE.x, z - MIDDLE.z) : Infinity;
        if (away < FETCH_M && near === null && !isFetching) fetchNear();
        if (near !== null && away > FORGOTTEN_M) {
          near.dispose();
          near = null;
        }
        near?.lookRound(x, z, isInCity);
        near?.light(Math.min(6, Math.max(1, 0.95 / Math.max(0.05, lightLevel(host.scene)))));
      }
      near?.build(performance.now() + BUILD_MS);
    },
    collectBlockers(x, z, radiusM, out): void {
      near?.collectBlockers(x, z, radiusM, out);
    },
    dispose(): void {
      isDisposed = true;
      near?.dispose();
      near = null;
    },
  };
}
