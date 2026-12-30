/**
 * The walking bridge over the freeway at 18th Street, and the freeway below it. Its floor is ground
 * from the start, so that whoever is put down up there stays there. The rest is fetched and put up
 * when somebody is near, and gone again when they are far.
 */

import type { Light } from 'three';

import { SITE, WAY_BOX, awayFrom, floorAt, isLaid, locate, type Floor, type OnRoad } from '../crossing/plan.js'; // prettier-ignore
import type { NearCrossing } from '../crossing/near-crossing.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { Step } from '../sights/scene.js';

const FETCH_M = 640;
const SHOWN_M = 500;
const HIDDEN_M = 560;
const FORGOTTEN_M = 950;
/** Of every frame, for putting it up. */
const BUILD_MS = 1.6;
const CHECK_S = 0.25;
/** Within this of the player it counts how high they are: on the bridge, or under it. */
const SAME_M = 40;
/** Nothing of it is farther than this from its middle, along the road. */
const LONG_M = 300;
const WIDE_M = 120;

export function createCrossingLayer(host: WorldHost): WorldLayer {
  const { scene } = host;
  let near: NearCrossing | null = null;
  let job: Generator<unknown, NearCrossing, void> | null = null;
  let isFetching = false;
  let isDisposed = false;
  let isWanted = false;
  let checkS = 0;
  let now: Step | null = null;
  /** Where the player was in the last frame, unknown before the first. */
  const last = { x: 0, y: Infinity, z: 0 };
  const floor: Floor = { y: 0, s: 0, off: 0 };
  const onRoad: OnRoad = { s: 0, u: 0 };

  function fetchNear(): void {
    isFetching = true;
    void import('../crossing/near-crossing.js')
      .then(({ nearCrossing }) => {
        isFetching = false;
        if (isDisposed) return;
        job = nearCrossing(host);
      })
      .catch((error: unknown) => {
        // The city has its own road there meanwhile, and it is asked for again.
        isFetching = false;
        console.warn('[upstart] the bridge at 18th Street could not be fetched:', error);
      });
  }

  function build(): void {
    if (job === null) return;
    const until = performance.now() + BUILD_MS;
    do {
      const piece = job.next();
      if (piece.done !== true) {
        // It waits for the city's own ground, which comes when it comes.
        if (piece.value === 'later') return;
        continue;
      }
      job = null;
      near = piece.value;
      return;
    } while (performance.now() < until);
  }

  function lookRound(frame: WorldFrame): void {
    const { x, z } = frame.player;
    const away = frame.world === 'city' ? awayFrom(x, z) : Infinity;
    if (away < FETCH_M && near === null && job === null && !isFetching) fetchNear();
    if (away > FORGOTTEN_M) {
      job = null;
      near?.dispose();
      near = null;
    }
    isWanted = away < (isWanted ? HIDDEN_M : SHOWN_M);
    if (!isWanted) near?.hide();
  }

  const levelOf = (name: string): number => {
    const light = scene.getObjectByName(name) as Light | undefined;
    if (light === undefined) return 0;
    return (light.intensity * (light.color.r + light.color.g + light.color.b)) / (3 * Math.PI);
  };
  const boostNow = (): number =>
    Math.min(
      6,
      Math.max(
        1,
        0.95 /
          Math.max(0.05, levelOf('sky-fill') + levelOf('street-light') + levelOf('sun') * 0.35),
      ),
    );

  function rewrite(frame: WorldFrame): Step {
    const { player } = frame;
    const next: Step = {
      deltaS: frame.held ? 0 : Math.min(frame.deltaS, 0.1),
      elapsedS: frame.elapsedS,
      held: frame.held,
      x: player.x,
      y: player.y,
      z: player.z,
      headingRad: player.headingRad,
      speedMps: player.speedMps,
      onFoot: player.mode === 'onFoot' && player.alive && !player.flying,
      night: false,
      boost: now?.boost ?? 1,
      skyMs: 0,
      camera: frame.camera,
      steerX: 0,
      steerZ: 0,
    };
    now = now === null ? next : Object.assign(now, next);
    return now;
  }

  /** The height of somebody at a place: the player's near them, and on top anywhere else. */
  const heightOf = (x: number, z: number): number =>
    Math.hypot(x - last.x, z - last.z) < SAME_M ? last.y : Infinity;
  const isOut = (x: number, z: number): boolean =>
    Math.abs(z - SITE.z) > LONG_M || Math.abs(x - SITE.x) > WIDE_M;
  const wayAt = (x: number, z: number): Floor | null =>
    x < WAY_BOX.minX || x > WAY_BOX.maxX ? null : floorAt(x, z, heightOf(x, z), floor);

  return {
    id: 'crossing',
    update(frame): void {
      const { player } = frame;
      last.x = player.x;
      last.y = player.y;
      last.z = player.z;
      const step = rewrite(frame);
      checkS -= frame.deltaS;
      if (checkS <= 0) {
        checkS = CHECK_S;
        lookRound(frame);
        step.boost = boostNow();
      }
      build();
      if (near === null || !isWanted) return;
      near.show(frame.deltaS);
      near.step(step, player.flying, frame.car);
    },
    landAt(x, z): number | null {
      if (isOut(x, z)) return null;
      return wayAt(x, z)?.y ?? near?.groundAt(x, z) ?? null;
    },
    surfaceAt(x, z) {
      if (isOut(x, z)) return null;
      if (wayAt(x, z) !== null) return 'pavement';
      const at = locate(x, z, onRoad);
      if (at === null || !isLaid(at)) return null;
      return at.u > -19.2 && at.u < 18.5 ? 'freeway' : 'yard';
    },
    collectBlockers(x, z, radiusM, out): void {
      if (!isOut(x, z)) near?.collectBlockers(x, z, radiusM, heightOf(x, z), out);
    },
    collectMovers(x, z, radiusM, out): void {
      near?.collectMovers(x, z, radiusM, heightOf(x, z), out);
    },
    vacate(): void {
      near?.leave();
    },
    dispose(): void {
      isDisposed = true;
      job = null;
      near?.dispose();
      near = null;
    },
  };
}
