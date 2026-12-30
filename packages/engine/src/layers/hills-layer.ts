/**
 * Sunset Reservoir, Bernal Heights, Twin Peaks and the other parks of the south. Their land,
 * streets and trees are the outer city's; what has been built on top of them comes with code of
 * its own, fetched on the way.
 */

import type { NearHills } from '../hills/near-hills.js';
import { BOWLS, DAVIDSON, PORT_EDGE, TWIN_PEAKS } from '../hills/heights-plan.js';
import { BERNAL, RESERVOIR } from '../hills/hills-plan.js';
import { lightLevel } from '../render/light-level.js';
import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';

/** What lies between them is never far from one of these. */
const HILLS = [RESERVOIR, BERNAL, TWIN_PEAKS, DAVIDSON, BOWLS, PORT_EDGE] as const;
const FETCH_M = 3300;
const FORGOTTEN_M = 4200;
const BUILD_MS = 1.2;
const CHECK_S = 0.3;

export function createHillsLayer(host: WorldHost): WorldLayer {
  let near: NearHills | null = null;
  let isFetching = false;
  let isDisposed = false;
  let isAsking = false;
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
          ? Math.min(...HILLS.map((it) => Math.hypot(x - it.x, z - it.z)))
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
    landAt(x, z): number | null {
      const level = near?.levelAt(x, z) ?? null;
      if (level !== null) return level;
      const over = isAsking ? null : (near?.floorAt(x, z) ?? null);
      if (over === null) return null;
      // What the lawn is there is asked of the world, which comes round to here again.
      isAsking = true;
      const lawn = host.groundAt(x, z);
      isAsking = false;
      return lawn + over;
    },
    surfaceAt: (x, z) =>
      (near?.floorAt(x, z) ?? near?.levelAt(x, z) ?? null) === null ? null : 'yard',
    dispose(): void {
      isDisposed = true;
      near?.dispose();
      near = null;
    },
  };
}
