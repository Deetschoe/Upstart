/**
 * The squares of downtown, North Beach and the waterfront. Their ground, paths and trees are the
 * city's own; the statues, fountains and playgrounds come with code of their own, fetched on the
 * way there.
 */

import { lightLevel } from '../render/light-level.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { Spot, Step } from '../sights/scene.js';
import type { NearSquares } from '../squares/near-squares.js';

/** Round all of them together: they lie within two kilometres of here. */
const MIDDLE = Object.freeze({ x: 1080, z: -1100 });
const FETCH_M = 3950;
const FORGOTTEN_M = 4500;
const BUILD_MS = 1.2;
const CHECK_S = 0.3;

export function createSquaresLayer(host: WorldHost): WorldLayer {
  let near: NearSquares | null = null;
  let isFetching = false;
  let isDisposed = false;
  let checkS = 0;
  let now: Step | null = null;
  let offer: Spot | null = null;
  /** Where he is, and on which floor. */
  const who = { x: 0, y: 0, z: 0 };

  function moveTo(x: number, z: number, headingRad: number, y: number): void {
    // The floor is asked for by the place alone, so what he stands on has to be known first.
    Object.assign(who, { x, y, z });
    host.movePlayer({ x, z, headingRad }, y);
  }

  function rewrite({ player, held, deltaS, elapsedS, camera }: WorldFrame): Step {
    const next: Step = {
      deltaS: held ? 0 : Math.min(deltaS, 0.1),
      elapsedS,
      held,
      x: player.x,
      y: player.y,
      z: player.z,
      headingRad: player.headingRad,
      speedMps: player.speedMps,
      onFoot: player.mode === 'onFoot' && player.alive && !player.flying,
      night: CITY_UNIFORMS.night.value > 0.5,
      boost: 1,
      skyMs: host.skyMs?.() ?? 0,
      camera,
      steerX: 0,
      steerZ: 0,
    };
    now = now === null ? next : Object.assign(now, next);
    return now;
  }

  function fetchNear(): void {
    isFetching = true;
    void import('../squares/near-squares.js')
      .then(({ nearSquares }) => {
        isFetching = false;
        if (!isDisposed) near = nearSquares(host, moveTo);
      })
      .catch((error: unknown) => {
        // The squares are there without it, and it is asked for again.
        isFetching = false;
        console.warn('[upstart] the squares could not be fetched:', error);
      });
  }

  return {
    id: 'squares',
    update(frame): void {
      const { deltaS, player, world } = frame;
      const { x, z } = player;
      Object.assign(who, { x, y: player.y, z });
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
      offer = null;
      if (near === null || world !== 'city') return;
      const step = rewrite(frame);
      near.step(step);
      offer = near.offer(step);
    },
    prompt: () => offer?.prompt ?? null,
    interact(): boolean {
      if (offer === null) return false;
      const { run } = offer;
      offer = null;
      run();
      return true;
    },
    landAt: (x, z) => near?.landAt(x, z, who) ?? null,
    surfaceAt: (x, z) => (near?.landAt(x, z, who) == null ? null : 'pavement'),
    get inSeat(): boolean {
      return near?.inSeat ?? false;
    },
    vacate(): void {
      near?.leave();
      offer = null;
    },
    collectBlockers(x, z, radiusM, out): void {
      near?.collectBlockers(x, who.y, z, radiusM, out);
    },
    dispose(): void {
      isDisposed = true;
      near?.dispose();
      near = null;
    },
  };
}
