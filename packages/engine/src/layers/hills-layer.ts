/**
 * Sunset Reservoir and Bernal Heights. Their land, streets and trees are the outer city's; what
 * has been built on top of them comes with code of its own, fetched on the way.
 */

import type { NearHills } from '../hills/near-hills.js';
import { BERNAL, RESERVOIR } from '../hills/hills-plan.js';
import { lightLevel } from '../render/light-level.js';
import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';

const FETCH_M = 3300;
const FORGOTTEN_M = 4200;
const BUILD_MS = 1.2;
const CHECK_S = 0.3;

export function createHillsLayer(host: WorldHost): WorldLayer {
  let near: NearHills | null = null;
  let isFetching = false;
  let isDisposed = false;
  let checkS = 0;

  function fetchNear(): void {
    isFetching = true;
    void import('../hills/near-hills.js')
      .then(({ nearHills }) => {
        isFetching = false;
        if (!isDisposed) near = nearHills(host);
      })
      .catch((error: unknown) => {
        // The hills are there without it, and it is asked for again.
        isFetching = false;
        console.warn('[upstart] the hills could not be fetched:', error);
      });
  }

  return {
    id: 'hills',
    update({ deltaS, player: { x, z }, world }): void {
      checkS -= deltaS;
      if (checkS <= 0) {
        checkS = CHECK_S;
        const isInCity = world === 'city';
        const away = isInCity
          ? Math.min(...[RESERVOIR, BERNAL].map((it) => Math.hypot(x - it.x, z - it.z)))
          : Infinity;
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
