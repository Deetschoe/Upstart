/**
 * The freeways on columns round 6th and Brannan, and over the Bay Bridge to the island. Their decks
 * are ground from the start for whoever is on them, and the street below stays the ground for
 * everybody else. What is seen of them is fetched as soon as the city is there, because they are its
 * skyline from every hill.
 */

import type { Light } from 'three';

import { levelAsked, reportCarHeight } from '../freeway/aloft.js';
import { BOX, askDeck, floorAt } from '../freeway/plan.js';
import { islandAt } from '../freeway/island.js';
import { lookoutAt } from '../freeway/lookout.js';
import { freewaySolids } from '../freeway/solids.js';
import type { NearFreeway, Now } from '../freeway/near-freeway.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';

/** Of every frame, for putting them up. */
const BUILD_MS = 1.4;
const CHECK_S = 0.25;
/** Within this of the player it counts how high they are. Anywhere else the street is the ground. */
const SAME_M = 45;
/** A ramp ahead of a fast car has climbed by this for each metre. */
const CLIMB = 0.075;

export function createFreewayLayer(host: WorldHost): WorldLayer {
  const { scene } = host;
  let near: NearFreeway | null = null;
  let job: Generator<void, NearFreeway, void> | null = null;
  let isFetching = false;
  let isDisposed = false;
  let checkS = 0;
  let boost = 1;
  let isShown = true;
  const last = { x: 0, y: -Infinity, z: 0 };
  /** Their car has no height of its own while they are away from it. */
  const car = { x: 0, y: 0, z: 0, headingRad: 0 };
  const deck = askDeck();

  function fetchNear(): void {
    isFetching = true;
    void import('../freeway/near-freeway.js')
      .then(({ nearFreeway }) => {
        isFetching = false;
        if (!isDisposed) job = nearFreeway(host);
      })
      .catch((error: unknown) => {
        isFetching = false;
        checkS = 5;
        console.warn('[upstart] the freeways could not be fetched:', error);
      });
  }

  const levelOf = (name: string): number => {
    const light = scene.getObjectByName(name) as Light | undefined;
    if (light === undefined) return 0;
    return (light.intensity * (light.color.r + light.color.g + light.color.b)) / (3 * Math.PI);
  };
  /** A lamp on paint has to come up against how dark the scene itself is. */
  const boostNow = (): number =>
    Math.min(
      6,
      Math.max(
        1,
        0.95 /
          Math.max(0.05, levelOf('sky-fill') + levelOf('street-light') + levelOf('sun') * 0.35),
      ),
    );

  function nowOf(frame: WorldFrame): Now {
    const { player, ride, camera } = frame;
    if (frame.car !== null) {
      const { x, z, headingRad } = frame.car;
      if (Math.hypot(x - player.x, z - player.z) < 3) car.y = player.y;
      else if (Math.hypot(x - car.x, z - car.z) > 12) car.y = -Infinity;
      Object.assign(car, { x, z, headingRad });
    }
    reportCarHeight(frame.car === null ? null : car.y);
    const [, , , , , , , , fx = 0, , fz = 1] = camera.matrixWorld.elements;
    const flat = Math.hypot(fx, fz) || 1;
    return {
      deltaS: frame.held ? 0 : Math.min(frame.deltaS, 0.1),
      x: player.x,
      y: player.y,
      z: player.z,
      headingRad: (ride ?? player).headingRad,
      speedMps: (ride ?? player).speedMps,
      onFoot: player.mode === 'onFoot' && player.alive,
      isFlying: player.flying,
      boost,
      eye: camera.position,
      forwardX: -fx / flat,
      forwardZ: -fz / flat,
      car: frame.car === null ? null : car,
    };
  }

  /** Feet that may stand at a place: the player's near them, and those of the street elsewhere. */
  function heightOf(x: number, z: number): number {
    const level = levelAsked();
    if (level !== null) return level;
    const away = Math.hypot(x - last.x, z - last.z);
    return away < SAME_M ? last.y + away * CLIMB : -Infinity;
  }
  const isOut = (x: number, z: number): boolean =>
    x < BOX.minX || x > BOX.maxX || z < BOX.minZ || z > BOX.maxZ;
  const deckAt = (x: number, z: number): number | null => {
    if (isOut(x, z)) return null;
    // Nobody is under a road that lies on the island.
    const y = Math.max(heightOf(x, z), lookoutAt(x, z) ?? islandAt(x, z) ?? -Infinity);
    return floorAt(x, z, y, deck)?.y ?? null;
  };

  return {
    id: 'freeway',
    update(frame): void {
      const { player } = frame;
      last.x = player.x;
      last.y = player.y;
      last.z = player.z;
      const isCity = frame.world === 'city';
      checkS -= frame.deltaS;
      if (checkS <= 0) {
        checkS = CHECK_S;
        if (isCity && near === null && job === null && !isFetching) fetchNear();
        boost = boostNow();
      }
      const until = performance.now() + BUILD_MS;
      if (job !== null && isCity) {
        do {
          const piece = job.next();
          if (piece.done !== true) continue;
          job = null;
          near = piece.value;
        } while (job !== null && performance.now() < until);
        return;
      }
      if (near === null) return;
      if (isShown !== isCity) {
        isShown = isCity;
        near.setVisible(isCity);
      }
      if (isCity) near.step(nowOf(frame), until);
    },
    landAt: (x, z) => deckAt(x, z) ?? islandAt(x, z),
    surfaceAt(x, z) {
      if (deckAt(x, z) !== null) return 'freeway';
      return islandAt(x, z) === null ? null : 'yard';
    },
    collectBlockers(x, z, radiusM, out): void {
      if (isOut(x, z)) return;
      const y = heightOf(x, z);
      freewaySolids(x, z, radiusM, y === -Infinity ? 0 : y, out);
    },
    collectMovers(x, z, radiusM, out): void {
      near?.collectMovers(x, z, radiusM, heightOf(x, z), out);
    },
    dispose(): void {
      isDisposed = true;
      job = null;
      near?.dispose();
      near = null;
    },
  };
}
