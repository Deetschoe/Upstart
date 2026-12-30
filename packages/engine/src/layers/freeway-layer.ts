/**
 * The freeways on columns round 6th and Brannan. Their decks are ground from the start for whoever
 * is on them, and the street below stays the ground for everybody else. What is seen of them is
 * fetched as soon as the city is there, because they are its skyline from every hill.
 */

import type { Light } from 'three';

import { levelAsked, reportCarHeight } from '../freeway/aloft.js';
import { laneAt } from '../freeway/lanes.js';
import { BOX, ROADS, askDeck, floorAt, placeOn } from '../freeway/plan.js';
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

/** Where the decks go out over the bay, the way there and the way back. */
const EAST = ROADS.find(({ name }) => name === 'E80');
const WEST = ROADS.find(({ name }) => name === 'W80');
/** The dark comes down this long after it is asked for, and the deck has to last until then. */
const DARK_S = 0.45;
/** The bonnet of a car comes to the end of the deck before its middle does, metres. */
const END_M = 8;
const BACK_AT_M = 30;
const BACK = Object.freeze([
  'Oakland says hi.',
  'You went to Oakland and back. The fog did not notice.',
  'Lovely bridge. Same city.',
]);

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
  /** Where they are about to be put down, while they are still elsewhere. */
  let arrival: { readonly x: number; readonly y: number; readonly z: number } | null = null;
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

  /** Asked for, and not to be asked for again so soon. */
  let acrossS = 0;
  let trips = 0;
  /** Out over the bridge and back again: what lies beyond it is not ours, and it is no wall either. */
  function cross({ player, ride, held, deltaS }: WorldFrame): void {
    acrossS -= deltaS;
    if (arrival !== null && Math.hypot(player.x - arrival.x, player.z - arrival.z) < SAME_M) {
      arrival = null;
      host.note(BACK[trips % BACK.length] ?? '');
      trips += 1;
    }
    if (acrossS > 0 || held || !player.alive || player.flying || player.mode === 'passenger')
      return;
    const { road, s } = floorAt(player.x, player.z, player.y, deck) ?? {};
    if (road === undefined || s === undefined || (road !== EAST && road !== WEST)) return;
    const { hx, hz } = placeOn(road, s);
    const { headingRad, speedMps } = ride ?? player;
    const mps = speedMps * (Math.sin(headingRad) * hx + Math.cos(headingRad) * hz);
    const leftM = road === EAST ? road.longM - s : s;
    const outMps = road === EAST ? mps : -mps;
    if (outMps <= 0.2 || leftM > END_M + outMps * DARK_S || WEST === undefined) return;
    const at = placeOn(WEST, BACK_AT_M);
    const u = laneAt(1, at.lanes);
    const there = { x: at.x - at.hz * u, y: at.y + 0.3, z: at.z + at.hx * u };
    acrossS = 1.5;
    host.whisk?.({ ...there, headingRad: Math.atan2(at.hx, at.hz) }, at.y, () => {
      arrival = there;
    });
  }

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
    if (arrival !== null && Math.hypot(x - arrival.x, z - arrival.z) < SAME_M) return arrival.y;
    const away = Math.hypot(x - last.x, z - last.z);
    return away < SAME_M ? last.y + away * CLIMB : -Infinity;
  }
  const isOut = (x: number, z: number): boolean =>
    x < BOX.minX || x > BOX.maxX || z < BOX.minZ || z > BOX.maxZ;
  const deckAt = (x: number, z: number): number | null =>
    isOut(x, z) ? null : (floorAt(x, z, heightOf(x, z), deck)?.y ?? null);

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
      if (isCity) cross(frame);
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
    landAt: deckAt,
    surfaceAt: (x, z) => (deckAt(x, z) === null ? null : 'freeway'),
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
