/**
 * The freeway cut at 18th Street with the bridge over it, for whoever is near it. Fetched and put
 * up on the way there (`layers/crossing-layer.ts`), a little every frame.
 *
 * The city's own ground is one skin over road and slope, and lies here as the survey left it. This
 * waits until all of it hangs there, reads off how high its edges are, lays the road, the wall and
 * the banks in between, and takes the old skin out in the same frame as the new one is shown.
 */

import { Mesh, type BufferGeometry } from 'three';

import type { Mixer } from '../audio/mixer.js';
import { Steel, type Point, type SteelWork } from '../bridge/steel.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import { reportCutting } from '../freeway/us-101.js';
import type { StagedPerson, WorldHost } from '../runtime/world-layer.js';
import type { Step } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import { putBack, streetFurniture, takeAway } from '../world/street-standing.js';
import { freewayCars } from './cars.js';
import { deck } from './deck.js';
import type { InWay } from './flow.js';
import { layCutting } from './ground.js';
import {
  FOOT_S,
  LAID,
  ROAD,
  STATIONS,
  WAY_LONG_M,
  awayFromWay,
  endsOf,
  floorAt,
  isLaid,
  locate,
  onWay,
  placeAt,
  type Floor,
  type OnRoad,
} from './plan.js';
import { createRiders, type OnWay } from './riders.js';
import { freeway } from './road.js';
import { crossingSolids, solidsNear } from './solids.js';
import { createSquares } from './squares.js';

/** The buffers count from here, or a float would not do for the bars of a railing. */
const ORIGIN: Point = Object.freeze([1180, 30, 1860]);
/** How much of a frame goes into opening the squares, once the rest is there. */
const OPEN_MS = 1.6;
const LOOK_S = 0.25;
/** The light is mixed again when it has changed by this much, and one buffer a frame. */
const LIGHT_STEP = 0.04;
/** Farther than this nobody can tell a wire. */
const WIRES_M = 110;
const BODY_M = 0.42;
/** So far before a car left on the bridge people turn round. */
const TURN_M = 1.4;
/** Whoever has just been run into is left in peace for so long. */
const PEACE_S = 1.6;
/** Where the road is not laid anew its height is kept for these places across it. */
const ACROSS = Object.freeze([-14, -4, 4, 14]);
const HEARD_M = 150;
/** Said instead of nothing when there is no more to do in this frame. */
export const LATER = 'later';

export interface NearCrossing {
  /** Works on the ground until it can be shown. Then it is, until `hide`. */
  show(deltaS: number): void;
  hide(): void;
  readonly isShown: boolean;
  step(now: Readonly<Step>, isFlying: boolean, car: { readonly x: number; readonly z: number } | null): void; // prettier-ignore
  groundAt(x: number, z: number): number | null;
  collectBlockers(x: number, z: number, radiusM: number, y: number, out: Blocker[]): void;
  collectMovers(x: number, z: number, radiusM: number, y: number, out: Blocker[]): void;
  leave(): void;
  dispose(): void;
}

const smooth = (from: number, to: number, at: number): number => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** The road one hears before one sees it, from the nearest place on it. */
function createHum(mixer: Mixer): { step(x: number, z: number, upM: number): void; stop(): void } {
  const near: OnRoad = { s: 0, u: 0 };
  let loop: ReturnType<Mixer['cueLoop']> | null = null;
  const stop = (): void => {
    loop?.stop();
    loop = null;
  };
  return {
    step(x, z, upM): void {
      const at = locate(x, z, near);
      if (at === null || Math.abs(at.u) > HEARD_M || upM > HEARD_M) {
        stop();
        return;
      }
      const [hx, hz] = placeAt(at.s, Math.min(ROAD.east, Math.max(ROAD.west, at.u)));
      loop ??= mixer.cueLoop('ambTraffic', { at: { x: hx, z: hz }, strength: 1.5, fadeInS: 1 });
      loop.setAt(hx, hz);
    },
    stop,
  };
}

/** People who walk to and fro over the bridge, and one who looks at the city. */
function createWalkers(groundAt: (x: number, z: number) => number): {
  readonly people: readonly StagedPerson[];
  step(deltaS: number, car: OnWay | null): void;
} {
  // prettier-ignore
  const walkers = [
    { id: 'biohacker' as const, s: 70, way: 1, mps: 1.35, restS: 0 },
    { id: 'dogWalker' as const, s: 104, way: -1, mps: 1.15, restS: 0 },
    { id: 'plantDealer' as const, s: 30, way: 1, mps: 1.25, restS: 0 },
  ].map((one) => ({ ...one, y: 0, pose: { x: 0, z: 0, headingRad: 0 } }));
  const place = (one: (typeof walkers)[number]): void => {
    // On the right, like everybody, and round the outside of the turn.
    const at = onWay(one.s, one.way * 0.95);
    one.y = at.y;
    one.pose.x = at.x;
    one.pose.z = at.z;
    one.pose.headingRad = at.headingRad + (one.way < 0 ? Math.PI : 0);
  };
  walkers.forEach(place);
  // Between the benches, not on the bridge: a car has no room to pass anybody.
  const looker = onWay(122.2, -3);
  return {
    people: [
      ...walkers.map((one): StagedPerson => ({
        id: one.id,
        at: { ...one.pose },
        lead: one.pose,
        get y() {
          return one.y;
        },
      })),
      {
        id: 'fogWatcher',
        at: { x: looker.x, z: looker.z, headingRad: looker.headingRad + Math.PI / 2 },
        y: groundAt(looker.x, looker.z),
        says: ['Eight lanes, and all of them late.', 'On a clear day you see right downtown from here.'], // prettier-ignore
      },
    ],
    step(deltaS, car): void {
      for (const one of walkers) {
        one.restS -= deltaS;
        if (one.restS > 0) continue;
        one.s += one.way * one.mps * deltaS;
        if (one.s > WAY_LONG_M - 2.5 || one.s < FOOT_S + 1.5) {
          one.s = Math.min(WAY_LONG_M - 2.5, Math.max(FOOT_S + 1.5, one.s));
          one.way = -one.way;
          one.restS = 3;
        }
        const gap = car === null ? -1 : (car.s - one.s) * one.way;
        if (gap > 0 && gap < (car?.halfLongM ?? 0) + TURN_M) {
          // There is no way round a car up here, and nobody pushes one along.
          one.way = -one.way;
          one.restS = 1;
        }
        place(one);
      }
    },
  };
}

export function* nearCrossing(host: WorldHost): Generator<unknown, NearCrossing, void> {
  const { budget, materials, mixer } = host;
  const paint = materials.get('landmarks');
  const holes = Array.from({ length: LAID.to - LAID.from }, (_, n) => {
    const [a, b] = [endsOf(LAID.from + n), endsOf(LAID.from + n + 1)];
    return [a[0], a[1], a[2], a[3], b[2], b[3], b[0], b[1]];
  });
  const squares = createSquares(host.scene, holes);
  squares.look();
  let lookedMs = performance.now();
  while (!squares.isThere) {
    yield LATER;
    if (performance.now() - lookedMs < LOOK_S * 1000) continue;
    squares.look();
    lookedMs = performance.now();
  }

  /** The city's ground as it is drawn, which is what this has to meet. */
  const oldGround = (x: number, z: number): number => {
    const streetY = host.streetAt(x, z);
    return host.pavementAt?.(x, z, streetY) ?? streetY;
  };
  // The first question sorts the triangles of a square. Not all of that in one frame.
  for (const i of [LAID.from, 56, LAID.to]) {
    oldGround(...placeAt(i, 0));
    yield;
  }
  const cutting = layCutting(oldGround);
  yield;
  const below = (x: number, z: number): number => cutting.heightAt(x, z) ?? oldGround(x, z);

  const works: SteelWork[] = [];
  const meshes: Mesh[] = [];
  const put = (name: string, work: SteelWork): Mesh => {
    const mesh = new Mesh(work.geometry, paint);
    mesh.name = name;
    mesh.position.set(...ORIGIN);
    mesh.updateMatrixWorld();
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.visible = false;
    works.push(work);
    meshes.push(mesh);
    return mesh;
  };
  const ground = new Steel(ORIGIN);
  yield* freeway(ground, cutting);
  const road = put('crossing-road', ground.build());
  yield;
  const steel = new Steel(ORIGIN);
  const thin = new Steel(ORIGIN);
  yield* deck(steel, thin, below);
  const bridge = put('crossing-bridge', steel.build());
  bridge.castShadow = true;
  yield;
  const wires = put('crossing-wires', thin.build());
  yield;
  const solids = crossingSolids(cutting, below);
  yield;

  // Beyond what is laid the cars drive on the city's road, as high as it is drawn.
  const beyond = new Float32Array(STATIONS.length * ACROSS.length);
  STATIONS.forEach((_, i) => {
    ACROSS.forEach((u, n) => {
      beyond[i * ACROSS.length + n] = host.streetAt(...placeAt(i, u));
    });
  });
  yield;
  const spot: OnRoad = { s: 0, u: 0 };
  const roadAt = (s: number, u: number): number => {
    if (s >= LAID.from && s <= LAID.to) {
      spot.s = s;
      spot.u = u;
      return cutting.heightOn(spot);
    }
    const i = Math.min(STATIONS.length - 2, Math.max(0, Math.floor(s)));
    let n = 0;
    while (n < ACROSS.length - 2 && u > (ACROSS[n + 1] ?? 0)) n += 1;
    const [from, to] = [ACROSS[n] ?? 0, ACROSS[n + 1] ?? 1];
    const across = Math.min(1, Math.max(0, (u - from) / (to - from)));
    const on = (k: number): number => {
      const [a = 0, b = 0] = [beyond[k * ACROSS.length + n], beyond[k * ACROSS.length + n + 1]];
      return a + (b - a) * across;
    };
    return on(i) + (on(i + 1) - on(i)) * (s - i);
  };
  /** Its streets hang there only when somebody is near, so a few are asked again every frame. */
  let asked = 0;
  function askRoad(x: number, z: number): void {
    for (let n = 0; n < 4; n += 1) {
      asked = (asked + 1) % beyond.length;
      const i = Math.floor(asked / ACROSS.length);
      const [px, pz] = placeAt(i, ACROSS[asked % ACROSS.length] ?? 0);
      if (Math.hypot(px - x, pz - z) > 420) continue;
      const y = host.wheelAt?.(px, pz) ?? host.streetAt(px, pz);
      if (Math.abs(y - host.streetAt(px, pz)) < 2.5) beyond[asked] = y;
    }
  }

  const cars = yield* freewayCars(materials.get('car-body'), materials.get('car-glass'), roadAt);
  yield;
  const riders = createRiders(paint, ORIGIN, (x, z) => host.streetAt(x, z));
  const walkers = createWalkers(below);
  const hum = createHum(mixer);
  const [body, glass] = cars.meshes;

  budget.addMergedStatic(road.name, road, 'the freeway cut at 18th Street');
  budget.addMergedStatic(bridge.name, bridge, 'the walking bridge over it');
  budget.addMergedStatic(wires.name, wires, 'the wires of its fence');
  budget.addMergedStatic(riders.mesh.name, riders.mesh, 'cyclists on the bridge');
  budget.addBatched(body.name, body, cars.cost, 'cars on the freeway');
  budget.addBatched(
    glass.name,
    glass,
    { triangles: 400, instances: 230 },
    'their windows and shades',
  );
  const all = [...meshes, riders.mesh, body, glass];
  for (const mesh of all) mesh.visible = false;

  let isShown = false;
  let isStaged = false;
  let lookS = 0;
  let peaceS = 0;
  let litBy = -1;
  let toLight = 0;
  const gone: number[] = [];
  const mine: OnRoad = { s: 0, u: 0 };
  const floor: Floor = { y: 0, s: 0, off: 0 };
  const inWay: InWay[] = [];
  const onBridge: OnWay[] = [];

  /** Trees and lamps of the city that stood where the ground is another now. */
  function clear(): void {
    const furniture = streetFurniture();
    if (furniture === null || gone.length > 0) return;
    const { x, z } = furniture;
    for (let i = 0; i < x.length; i += 1) {
      const [px = 0, pz = 0] = [x[i], z[i]];
      if (Math.abs(px - 1180) > 160 || pz < 1600 || pz > 2160) continue;
      const at = locate(px, pz, mine);
      if ((at === null || !isLaid(at)) && awayFromWay(px, pz) > 2.4) continue;
      takeAway(i);
      gone.push(i);
    }
  }

  function light(boost: number): void {
    const glow = boost * smooth(0.15, 0.7, CITY_UNIFORMS.night.value);
    if (Math.abs(glow - litBy) > LIGHT_STEP) {
      litBy = glow;
      toLight = works.length;
    }
    if (toLight === 0) return;
    toLight -= 1;
    works[toLight]?.light(litBy);
  }

  const heightAt = (x: number, z: number): number | null =>
    isShown ? cutting.heightAt(x, z) : null;

  return {
    get isShown() {
      return isShown;
    },
    show(deltaS): void {
      lookS -= deltaS;
      if (lookS <= 0) {
        lookS = LOOK_S;
        squares.look();
        if (isShown) clear();
      }
      squares.work(performance.now() + OPEN_MS);
      if (isShown ? squares.isThere : !squares.isOpen) return;
      if (isShown) {
        this.hide();
        return;
      }
      isShown = true;
      for (const mesh of all) mesh.visible = true;
      reportCutting(cars.side);
      clear();
    },
    hide(): void {
      this.leave();
      squares.close();
      if (!isShown) return;
      isShown = false;
      reportCutting(null);
      for (const mesh of all) mesh.visible = false;
      for (const index of gone.splice(0)) putBack(index);
    },
    step(now, isFlying, car): void {
      if (!isShown) return;
      const { deltaS, x, y, z } = now;
      light(now.boost);
      wires.visible = awayFromWay(now.camera.position.x, now.camera.position.z) < WIRES_M;
      askRoad(x, z);

      inWay.length = 0;
      const at = locate(x, z, mine);
      const roadY = at === null ? 0 : roadAt(at.s, at.u);
      const isOnRoad = at !== null && !isFlying && Math.abs(y - roadY) < 3;
      if (at !== null && isOnRoad && now.onFoot) {
        inWay.push({ s: at.s, u: at.u, halfLongM: 0.4, halfWideM: 0.4 });
      }
      if (car !== null) {
        const its = locate(car.x, car.z, mine);
        if (its !== null && Math.abs(its.u) < 26 && awayFromWay(car.x, car.z) > 2) {
          inWay.push({ s: its.s, u: its.u, halfLongM: 2.4, halfWideM: 1 });
        }
      }
      cars.step(deltaS, now.camera.position, inWay, true);
      peaceS -= deltaS;
      if (isOnRoad && now.onFoot && peaceS <= 0) {
        const hit = cars.hitting(x, y, z, BODY_M);
        if (hit !== null) {
          peaceS = PEACE_S;
          host.hurt(Math.round(Math.min(38, Math.max(4, hit.mps * 1.6))));
          mixer.play('impact1', { gain: 0.6 });
        }
      }

      onBridge.length = 0;
      const its = car === null ? null : floorAt(car.x, car.z, y, floor);
      const left = its === null ? null : { s: its.s, off: its.off, halfLongM: 2.3, halfWideM: 1 };
      if (left !== null) onBridge.push(left);
      const on = isFlying ? null : floorAt(x, z, y, floor);
      if (on !== null) onBridge.push({ s: on.s, off: on.off, halfLongM: 0.4, halfWideM: 0.4 });
      riders.step(deltaS, x, z, onBridge);
      walkers.step(deltaS, left);
      const isNear = awayFromWay(x, z) < 140;
      if (isNear !== isStaged) {
        isStaged = isNear;
        host.stage('crossing', isNear ? walkers.people : []);
      }
      hum.step(x, z, y - 33);
    },
    groundAt: heightAt,
    collectBlockers(x, z, radiusM, y, out): void {
      if (isShown) solidsNear(solids, x, z, radiusM, y, out);
    },
    collectMovers(x, z, radiusM, y, out): void {
      if (isShown) cars.collectMovers(x, z, radiusM, y, out);
    },
    leave(): void {
      hum.stop();
      if (isStaged) host.stage('crossing', []);
      isStaged = false;
    },
    dispose(): void {
      this.hide();
      for (const mesh of all) {
        budget.remove(mesh.name);
        (mesh.geometry as BufferGeometry).dispose();
      }
      body.dispose();
      glass.dispose();
    },
  };
}
