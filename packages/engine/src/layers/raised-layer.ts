/**
 * Something built on open land far from anywhere: its land, streets and trees are the city's, and
 * what stands on them comes with code of its own, fetched on the way there and forgotten again.
 */

import type { Raised } from '../park/raised.js';
import { lightLevel } from '../render/light-level.js';
import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';

const FORGOTTEN = 1.27;
const BUILD_MS = 1.2;
const CHECK_S = 0.3;

export interface RaisedPlaces {
  readonly id: string;
  readonly at: readonly { readonly x: number; readonly z: number }[];
  /** It is fetched from this far off, so further than any part of it is seen. */
  readonly fetchM: number;
  fetch(host: WorldHost): Promise<Raised>;
}

export function createRaisedLayer(host: WorldHost, places: RaisedPlaces): WorldLayer {
  let near: Raised | null = null;
  let isFetching = false;
  let isDisposed = false;
  let isAsking = false;
  let checkS = 0;

  function fetchNear(): void {
    isFetching = true;
    void places
      .fetch(host)
      .then((raised) => {
        isFetching = false;
        if (isDisposed) raised.dispose();
        else near = raised;
      })
      .catch((error: unknown) => {
        // The land is there without it, and it is asked for again.
        isFetching = false;
        console.warn(`[upstart] the ${places.id} could not be fetched:`, error);
      });
  }

  return {
    id: places.id,
    update({ deltaS, player: { x, z }, world }): void {
      checkS -= deltaS;
      if (checkS <= 0) {
        checkS = CHECK_S;
        const isInCity = world === 'city';
        const away = isInCity
          ? Math.min(...places.at.map((it) => Math.hypot(x - it.x, z - it.z)))
          : Infinity;
        if (away < places.fetchM && near === null && !isFetching) fetchNear();
        if (near !== null && away > places.fetchM * FORGOTTEN) {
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
