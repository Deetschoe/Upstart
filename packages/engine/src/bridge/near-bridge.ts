/**
 * The bridge for whoever is on it or close to it. Its code, the heights of its hills and all of its
 * steel are fetched and put up on the way there (`layers/bridge-layer.ts`), a little every frame,
 * and it takes the place of the painted one of `./far-bridge.ts` in one go when it is all there.
 */

import { Mesh, type Material } from 'three';

import { minutesOfDay } from '../career/day-dial.js';
import { FAR_CITY } from '../bay/far-shape.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { StagedPerson, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import type { Building, Spot, Step } from '../sights/scene.js';
import { createTelescope } from '../sights/telescope.js';
import {
  GLASSES,
  SPAN,
  floorY,
  headingAt,
  nearestS,
  on,
  placeAt,
  type OnBridge,
} from './bridge-plan.js';
import { cityView } from './city-view.js';
import { createBridgeSounds } from './bridge-sounds.js';
import { deck } from './deck.js';
import { createDistantCars } from './distant-cars.js';
import { nearLines } from './far-bridge.js';
import { createMovers, shipX, type MoversNow } from './movers.js';
import { createRails } from './rails.js';
import { FORT_ROOF_Y, isOnFort, shoreSolids } from './shore-solids.js';
import { northHeight, site } from './site.js';
import { southHeight, southHill } from './south-hill.js';
import { stretchOf } from './stretch.js';
import { Steel, type Point, type SteelWork } from './steel.js';
import { towers } from './towers.js';
import { createWisps, wispsAt } from './wisps.js';

/** The buffers count from here, or a float would not do for the bars of a railing. */
const ORIGIN: Point = Object.freeze([-5225, 0, -4550]);
const GLASS_REACH_M = 1.3;
/** Whoever sets off walking has seen enough. */
const WALKS_OFF_MPS = 0.7;
/** The light is mixed again when it has changed by this much, and one buffer a frame. */
const LIGHT_STEP = 0.04;
/** Lamp posts and lane lines are thinner than a pixel from here on. */
export const TRIM_M = 316;
const RUNNER_MPS = 2.9;
/** Staged people are only there within seventy-five metres. */
const RUNNER_M = 68;

export interface NearBridge {
  /** `at` is where on the bridge the player is, `null` beside and under it. */
  step(now: Readonly<Step>, at: Readonly<OnBridge> | null, wheelsMps: number): void;
  offer(now: Readonly<Step>, at: Readonly<OnBridge> | null): Spot | null;
  readonly inSeat: boolean;
  /** The headland in the north, and the hill in the south while it is this one's. */
  groundAt(x: number, z: number): number | null;
  readonly solids: readonly Blocker[];
  /** Somebody else has laid the ground in the south. */
  dropHill(): void;
  setShown(isShown: boolean): void;
  leave(): void;
  dispose(): void;
}

const smooth = (from: number, to: number, at: number): number => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function* nearBridge(host: WorldHost, wantsHill: boolean): Building<NearBridge> {
  const { budget, materials, mixer } = host;
  const paint = materials.get('landmarks');
  const works: SteelWork[] = [];
  const meshes: Mesh[] = [];
  const put = (name: string, work: SteelWork, material: Material = paint): Mesh => {
    const mesh = new Mesh(work.geometry, material);
    mesh.name = name;
    mesh.position.set(...ORIGIN);
    mesh.updateMatrixWorld();
    mesh.matrixAutoUpdate = false;
    // He has a shadow up here too.
    mesh.receiveShadow = true;
    mesh.visible = false;
    works.push(work);
    meshes.push(mesh);
    return mesh;
  };
  const groundAt = (x: number, z: number): number =>
    (wantsHill ? southHeight(x, z) : null) ?? Math.max(0, host.groundAt(x, z));

  const steel = new Steel(ORIGIN);
  const small = new Steel(ORIGIN);
  yield* deck(steel, small, groundAt);
  yield* towers(steel);
  const bridge = put('bridge-steel', steel.build());
  yield;
  const trim = put('bridge-trim', small.build());
  const stretch = stretchOf(trim.geometry, ORIGIN[2], TRIM_M);
  yield;
  const ends = new Steel(ORIGIN);
  yield* site(ends, groundAt);
  const shores = put('bridge-shores', ends.build());
  yield;
  let hill: Mesh | null = null;
  if (wantsHill) {
    const earth = new Steel(ORIGIN);
    yield* southHill(earth);
    hill = put('bridge-hill', earth.build());
    yield;
  }
  const lines = new Mesh(nearLines().geometry(false), materials.get('far-land'));
  lines.name = 'bridge-lines';
  lines.frustumCulled = false;
  lines.visible = false;
  yield;
  const across = yield* cityView((x, z) => host.groundAt(x, z));
  const city = new Mesh(across.geometry(false, FAR_CITY), materials.get('far-land'));
  city.name = 'bridge-city';
  city.frustumCulled = false;
  yield;
  const rails = createRails(paint);
  yield;
  const cars = createDistantCars(paint);
  const movers = createMovers(paint, ORIGIN);
  yield;
  const wisps = createWisps(materials.get('tyre-smoke'));
  const sounds = createBridgeSounds(mixer);
  const telescope = createTelescope(host);
  const solids = shoreSolids();

  budget.addMergedStatic(bridge.name, bridge, 'the Golden Gate Bridge');
  budget.addMergedStatic(trim.name, trim, 'lamp posts, lane lines and beams close by');
  budget.addMergedStatic(shores.name, shores, 'the headland, the fort and the toll plaza');
  if (hill !== null) budget.addMergedStatic(hill.name, hill, 'the hill under the toll plaza');
  budget.addMergedStatic(lines.name, lines, 'ropes and lamps');
  budget.addMergedStatic(city.name, city, 'the city across the water');
  budget.addInstanced(rails.mesh.name, rails.mesh, 'the bars of the railings');
  budget.addInstanced(cars.mesh.name, cars.mesh, 'cars on the far part of the bridge');
  budget.addMergedStatic(movers.mesh.name, movers.mesh, 'birds, bicycles and ships');
  budget.addMergedStatic(wisps.mesh.name, wisps.mesh, 'fog between the cables');
  const moving = [lines, city, rails.mesh, cars.mesh, movers.mesh];
  for (const mesh of moving) mesh.visible = false;

  let isShown = false;
  let litBy = -1;
  let toLight = 0;
  const runner = { ...placeOf(0, 11.4), headingRad: headingAt(0) };
  let runnerS = 0;
  let runnerWay = -1;
  const [photoX, photoZ] = placeAt(-7.6, 17.6);
  const people: readonly StagedPerson[] = Object.freeze([
    {
      id: 'weddingPhotographer' as const,
      at: { x: photoX, z: photoZ, headingRad: headingAt(0) - 1.1 },
      y: floorY(-7.6, 'pavement'),
      says: ['Wait for the light. Then wait for the fog.', 'From here you get both cables in.'],
    },
    { id: 'funemployed' as const, at: { ...runner }, lead: runner },
  ]);
  let isStaged = false;
  const birds = { elapsedS: 0, deltaS: 0, s: 0, off: 0, x: 0, y: 0, z: 0 } satisfies MoversNow;

  function placeOf(s: number, off: number): { x: number; z: number } {
    const [x, z] = placeAt(s, off);
    return { x, z };
  }

  function run(deltaS: number, s: number): void {
    runnerS += runnerWay * RUNNER_MPS * deltaS;
    if (Math.abs(runnerS - s) > RUNNER_M) {
      // Out of sight on one side is the next one coming from the other.
      runnerWay = runnerS > s ? 1 : -1;
      runnerS = s + runnerWay * (RUNNER_M - 1);
      runnerWay = -runnerWay;
    }
    runnerS = Math.min(SPAN.northEnd, Math.max(-600, runnerS));
    const fromTower = Math.min(Math.abs(runnerS - SPAN.south), Math.abs(runnerS - SPAN.north));
    const off = 11.2 + 7.1 * (1 - smooth(7.5, 13.5, fromTower));
    Object.assign(runner, placeOf(runnerS, off));
    runner.headingRad = headingAt(runnerS) + (runnerWay < 0 ? Math.PI : 0);
  }

  /** Its lamps come on with those of the city. A grey noon is dark too, but not for them. */
  function light(boost: number): void {
    const glow = boost * smooth(0.15, 0.7, CITY_UNIFORMS.night.value);
    if (Math.abs(glow - litBy) > LIGHT_STEP) {
      litBy = glow;
      toLight = works.length + 1;
      cars.light(glow);
    }
    if (toLight === 0) return;
    toLight -= 1;
    works[toLight]?.light(litBy);
  }

  return {
    step(now, at, wheelsMps): void {
      if (!isShown) return;
      const s = at?.s ?? 0;
      light(now.boost);
      const near = Math.min(SPAN.northEnd, Math.max(SPAN.southEnd, at?.s ?? nearestS(now.z)));
      rails.step(near);
      stretch.step(near);
      cars.step(
        now.deltaS,
        near,
        at === null ? Math.hypot(now.x - on(near, 0)[0], now.y - on(near, 0)[1]) : 0,
      );
      birds.elapsedS += now.deltaS;
      birds.deltaS = now.deltaS;
      birds.s = near;
      birds.off = at?.off ?? 99;
      birds.x = now.x;
      birds.y = now.y;
      birds.z = now.z;
      movers.step(birds);
      const fog = wispsAt(minutesOfDay(now.skyMs));
      wisps.step(birds.elapsedS, fog, near, now.camera);
      sounds.step(
        now,
        at === null ? null : s,
        wheelsMps,
        fog,
        Math.abs(shipX(birds.elapsedS) + 5228),
      );
      if (at !== null) run(now.deltaS, s);
      if (isStaged !== (at !== null)) {
        isStaged = at !== null;
        host.stage('bridge', isStaged ? people : []);
      }
      if (telescope.isOn && (!now.onFoot || now.speedMps > WALKS_OFF_MPS)) telescope.stop();
      telescope.step(now);
    },
    offer(now, at): Spot | null {
      if (telescope.isOn) return { prompt: 'to step back', run: telescope.stop };
      if (at === null || !now.onFoot) return null;
      const glass = GLASSES.find(
        (one) => Math.hypot(one.s - at.s, one.off - at.off) < GLASS_REACH_M,
      );
      if (glass === undefined) return null;
      return {
        prompt: 'to look through it',
        run: () => {
          const [x, y, z] = on(glass.s, glass.off, 1.75);
          const heading = Math.atan2(glass.aimX - x, glass.aimZ - z);
          const down = ((y - glass.aimY) / Math.hypot(glass.aimX - x, glass.aimZ - z)) * 100;
          telescope.start(
            x + Math.sin(heading) * 0.6,
            y,
            z + Math.cos(heading) * 0.6,
            heading,
            down,
          );
        },
      };
    },
    get inSeat() {
      return telescope.isOn;
    },
    groundAt(x, z): number | null {
      if (z < -5000) return northHeight(x, z);
      if (z < -3440 && z > -3560 && isOnFort(x, z)) return FORT_ROOF_Y;
      return hill === null ? null : southHeight(x, z);
    },
    solids,
    dropHill(): void {
      if (hill === null) return;
      budget.remove(hill.name);
      hill.geometry.dispose();
      meshes.splice(meshes.indexOf(hill), 1);
      hill = null;
    },
    setShown(want): void {
      if (isShown === want) return;
      isShown = want;
      for (const mesh of [...meshes, ...moving]) mesh.visible = want;
      if (want) return;
      wisps.mesh.visible = false;
      this.leave();
    },
    leave(): void {
      telescope.stop();
      sounds.stop();
      if (isStaged) host.stage('bridge', []);
      isStaged = false;
    },
    dispose(): void {
      this.leave();
      for (const mesh of [...meshes, ...moving, wisps.mesh]) {
        budget.remove(mesh.name);
        mesh.geometry.dispose();
      }
      rails.mesh.dispose();
      cars.mesh.dispose();
    },
  };
}
