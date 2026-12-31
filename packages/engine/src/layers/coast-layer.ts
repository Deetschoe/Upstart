/**
 * The ocean coast: the Sutro Baths, the Cliff House, Ocean Beach and Lands End. From farther off it
 * is one draw, and from the rest of the city nothing at all. All that is made for somebody who is
 * there comes with code of its own, fetched on the way (`coast/near-coast.ts`).
 */

import { Mesh } from 'three';

import { farCoast } from '../coast/far-coast.js';
import type { NearCoast } from '../coast/near-coast.js';
import { coastStandIns } from '../coast/stand-ins.js';
import { shoreAt } from '../coast/coast-plan.js';
import { FOOT_Z } from '../outer/ground.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import { lightLevel } from '../render/light-level.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { Spot, Step } from '../sights/scene.js';

/** From the water's edge. */
const FETCH_M = 1900;
const FORGOTTEN_M = 3200;
/** The far one is seen from the Golden Gate Bridge, and from nowhere farther in. */
const FAR_M = 4200;
const NORTH_Z = -1500;
const BUILD_MS = 1.6;
const CHECK_S = 0.25;

export function createCoastLayer(host: WorldHost): WorldLayer {
  const { scene, budget } = host;
  const far = new Mesh(farCoast().geometry(false), host.materials.get('far-land'));
  far.name = 'coast-far';
  far.visible = false;
  budget.addMergedStatic(far.name, far, 'the end of the city from farther off');

  let near: NearCoast | null = null;
  let isFetching = false;
  let isDisposed = false;
  let checkS = 0;
  let now: Step | null = null;
  let offer: Spot | null = null;
  let feetY = 0;
  let isAsking = false;

  const awayFrom = (x: number, z: number): number => {
    const along = Math.min(FOOT_Z, Math.max(NORTH_Z, z));
    return Math.hypot(x - shoreAt(along), z - along);
  };

  function fetchNear(): void {
    isFetching = true;
    void import('../coast/near-coast.js')
      .then(({ nearCoast }) => {
        isFetching = false;
        if (!isDisposed) near = nearCoast(host);
      })
      .catch((error: unknown) => {
        // The far one is still there to look at, and it is asked for again on the way.
        isFetching = false;
        console.warn('[upstart] the coast could not be fetched:', error);
      });
  }

  function lookRound(frame: WorldFrame): void {
    const { x, z } = frame.player;
    const isInCity = frame.world === 'city';
    const away = isInCity ? awayFrom(x, z) : Infinity;
    if (away < FETCH_M && near === null && !isFetching) fetchNear();
    if (near !== null && away > FORGOTTEN_M) {
      near.dispose();
      near = null;
    }
    const hasPoint = near?.lookRound(x, z, isInCity) ?? false;
    far.visible = !hasPoint && away < FAR_M;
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
      boost: now?.boost ?? 1,
      skyMs: host.skyMs?.() ?? 0,
      camera,
      steerX: 0,
      steerZ: 0,
    };
    now = now === null ? next : Object.assign(now, next);
    return now;
  }

  return {
    id: 'coast',
    standIns: () => coastStandIns(host.materials),
    update(frame): void {
      feetY = frame.player.y;
      const step = rewrite(frame);
      checkS -= frame.deltaS;
      if (checkS <= 0) {
        checkS = CHECK_S;
        lookRound(frame);
        step.boost = Math.min(6, Math.max(1, 0.95 / Math.max(0.05, lightLevel(scene))));
      }
      if (near === null) return;
      near.build(performance.now() + BUILD_MS);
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
    landAt(x, z): number | null {
      // Its floors ask what the hill is there, and that question comes round to here again.
      if (near === null || isAsking) return null;
      isAsking = true;
      const floor = near.floorAt(x, z, feetY);
      isAsking = false;
      return floor;
    },
    surfaceAt: (x, z) => near?.surfaceAt(x, z) ?? null,
    collectBlockers(x, z, radiusM, out): void {
      near?.collectBlockers(x, z, radiusM, out);
    },
    collectMovers(x, z, radiusM, out): void {
      near?.collectMovers(x, z, radiusM, out);
    },
    get room() {
      return near?.room ?? null;
    },
    get inSeat() {
      return near?.inSeat ?? false;
    },
    get isSittingDown() {
      return near?.isSittingDown ?? false;
    },
    vacate(): void {
      near?.leave();
      offer = null;
    },
    dispose(): void {
      isDisposed = true;
      near?.dispose();
      near = null;
      budget.remove(far.name);
      far.geometry.dispose();
    },
  };
}
