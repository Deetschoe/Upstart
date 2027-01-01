/**
 * The south Mission, in whichever world the player is: Dolores Park, Valencia down to 24th, and
 * the streets between. The city has it where its model ends; the story's Mission has it beside the
 * baked blocks, and ends in fog on the far side of it.
 *
 * `district/` works in the city's metres. This is the one place that moves it over.
 */

import { FogExp2, Mesh, Vector3, type BufferGeometry, type Camera, type Fog } from 'three';

import { fogRoundAt } from '../bay/fog.js';
import { bankAt } from '../district/edge.js';
import { buildSchool, SCHOOL_ORIGIN } from '../district/mission-high.js';
import { createParkGame, type ParkGame } from '../district/park-game.js';
import { buildPark, PARK_ORIGIN } from '../district/park-mesh.js';
import {
  buildTile,
  tileOrigin,
  TILE_COLS,
  TILE_ROWS,
  type TileGeometry,
} from '../district/mesh.js';
import { sharedPlace, type Place } from '../district/place.js';
import { parkSeats } from '../district/park-people.js';
import { onParklet } from '../district/parklets.js';
import { BAKE_SHIFT, REGION, toPlan } from '../district/plan.js';
import { districtRoads } from '../district/roads.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import { forgetOnceSent } from '../render/let-go.js';
import { keepDoorsClean } from '../render/street-art.js';
import { SKY_INK } from '../render/sky-paint.js';
import type { LaidSurface, WorldHost, WorldKind, WorldLayer } from '../runtime/world-layer.js';
import { createCompany, type Company } from '../wharf/sitters.js';
import type { Blocker } from '../world/blockers.js';
import { doorways } from '../world/doorways.js';
import { madeIn, mayMake } from '../world/sf-facing.js';
import { NearList, Onlooker } from '../world/sf-near.js';

const SLICE_MS = 2.5;
const HURRY_MS = 5;
/** Closer than this a part shows its awnings, names, trees and lamps, and its people. */
const DETAIL_M = 260;
const PARK_DETAIL_M = 300;
/** Two small meshes, for whoever is close enough to see a disc in the air. */
const GAME_M = 90;
const SHADOW_M = 90;
const KEEP_M = 2700;
/** Nobody walks past a door in fewer frames than this. */
const DOORS_EVERY = 40;
/** In the bank the air itself is thick: this much more of the fog than on a clear street. */
const BANK_DENSITY = 0.045;

interface Part {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly halfX: number;
  readonly halfZ: number;
  readonly detailM: number;
  build(place: Place): Generator<void, TileGeometry>;
  mesh: Mesh | null;
  whole: BufferGeometry | null;
  /** Draws what can be seen of the whole, and nothing of it to the sun: see {@link SHADOW_M}. */
  list: NearList | null;
  farCount: number;
  all: number;
  away: number;
}

function allParts(): Part[] {
  const parts: Part[] = [];
  const blank = { mesh: null, whole: null, list: null, farCount: 0, all: 0, away: Infinity };
  for (let tile = 0; tile < TILE_COLS * TILE_ROWS; tile += 1) {
    const [x, z] = tileOrigin(tile);
    parts.push({
      name: `district-${String(tile)}`,
      x,
      z,
      halfX: (REGION.maxX - REGION.minX) / TILE_COLS / 2,
      halfZ: (REGION.maxZ - REGION.minZ) / TILE_ROWS / 2,
      detailM: DETAIL_M,
      build: (place) => buildTile(place, tile),
      ...blank,
    });
  }
  const [x, z] = PARK_ORIGIN;
  parts.push({
    name: 'district-park',
    x,
    z,
    halfX: 90,
    halfZ: 170,
    detailM: PARK_DETAIL_M,
    build: buildPark,
    ...blank,
  });
  const [schoolX, schoolZ] = SCHOOL_ORIGIN;
  parts.push({
    name: 'district-school',
    x: schoolX,
    z: schoolZ,
    halfX: 88,
    halfZ: 30,
    detailM: DETAIL_M,
    build: buildSchool,
    ...blank,
  });
  return parts;
}

/** The same solid thing where the baked blocks have it. */
function moved(box: Blocker): Blocker {
  const outline = box.outline?.map(
    (value, n) => value + (n % 2 === 0 ? BAKE_SHIFT.x : BAKE_SHIFT.z),
  );
  return Object.freeze({
    minX: box.minX + BAKE_SHIFT.x,
    maxX: box.maxX + BAKE_SHIFT.x,
    minZ: box.minZ + BAKE_SHIFT.z,
    maxZ: box.maxZ + BAKE_SHIFT.z,
    maxY: box.maxY,
    ...(outline === undefined ? {} : { outline }),
  });
}

const COMPANY = 'district-company';
/** Nobody is made out on the lawn from further off. */
const COMPANY_M = 120;

export function createDistrictLayer(host: WorldHost): WorldLayer {
  const { budget, materials, scene } = host;
  const parts = allParts();
  /** Made when it is first asked about, which is behind the loading screen of either world. */
  const placeIn = (kind: WorldKind): Place => sharedPlace(kind === 'mission');
  const beside = new Map<Blocker, Blocker>();
  const scratch: Blocker[] = [];
  let world: WorldKind | null = null;
  let job: { readonly part: Part; readonly work: Generator<void, TileGeometry> } | null = null;
  let fog: FogExp2 | null = null;
  let clearDensity = 0;
  let frame = 0;

  let game: ParkGame | null = null;
  let company: Company | null = null;
  const ahead = new Vector3();

  /** Nobody throws anything in the dark. */
  function play(part: Part, elapsedS: number, shiftX: number, shiftZ: number): void {
    if (part.build !== buildPark || world === null) return;
    const on = part.mesh !== null && part.away < GAME_M && CITY_UNIFORMS.night.value < 0.5;
    if (on && game === null) {
      game = createParkGame(placeIn(world), materials.get('buildings'), shiftX, shiftZ);
      scene.add(game.group);
    }
    if (game === null) return;
    game.group.visible = on;
    if (on) game.update(elapsedS);
  }

  /** Those who sit about and those who sell them something. They come and go with the lawn. */
  function gather(part: Part, camera: Camera, elapsedS: number, dx: number, dz: number): void {
    if (part.build !== buildPark || part.mesh === null || world === null) return;
    if (company === null) {
      const seats = parkSeats(placeIn(world)).map((one) => ({
        ...one,
        x: one.x + dx,
        z: one.z + dz,
      }));
      company = createCompany(host, COMPANY, 'dolores', seats);
      budget.addMergedStatic(COMPANY, company.mesh, 'whoever sits in Dolores Park');
    }
    company.mesh.visible = part.away < COMPANY_M;
    if (!company.mesh.visible) return;
    camera.getWorldDirection(ahead);
    company.step({ elapsedS, eye: camera.position, ahead });
  }

  function drop(part: Part): void {
    if (part.build === buildPark) {
      if (company !== null) budget.remove(COMPANY);
      company?.dispose();
      company = null;
      game?.dispose();
      game = null;
    }
    if (part.mesh !== null) {
      budget.remove(part.name);
    }
    part.list?.dispose();
    part.whole?.dispose();
    part.mesh = null;
    part.whole = null;
    part.list = null;
    part.all = 0;
  }

  function finish(
    part: Part,
    { shape, farCount }: TileGeometry,
    shiftX: number,
    shiftZ: number,
  ): void {
    const geometry = shape.geometry();
    part.farCount = farCount;
    part.all = geometry.getAttribute('position').count;
    const mesh = new Mesh(geometry, materials.get('buildings'));
    mesh.position.set(part.x + shiftX, 0, part.z + shiftZ);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    geometry.computeBoundingSphere();
    forgetOnceSent(geometry);
    part.whole = geometry;
    part.mesh = budget.addMergedStatic(part.name, mesh, 'a piece of the south Mission');
  }

  /** Leaves out what is behind the camera, and the backs of the houses. */
  function look(camera: Camera): void {
    for (const part of parts) {
      const { mesh, whole } = part;
      if (mesh === null || whole === null || !mesh.visible) continue;
      // The sun sees other sides of a house than the camera does.
      if (mesh.castShadow) {
        mesh.geometry = whole;
        continue;
      }
      if (part.list === null) {
        const nowMs = performance.now();
        if (!mayMake(nowMs)) continue;
        part.list = new NearList(whole, mesh.matrixWorld, [0, part.farCount]);
        madeIn(performance.now() - nowMs);
      }
      part.list.look(camera, part.away < part.detailM ? 2 : 1);
      mesh.geometry = part.list.geometry;
    }
  }
  scene.add(new Onlooker(look));

  /** The bank round the player, on top of the one that is drawn at the edge of the world. */
  function thicken(now: Fog | FogExp2 | null, x: number, y: number, z: number): void {
    if (!(now instanceof FogExp2)) {
      fog = null;
      // The city's own bank is painted by where things are, and only the sky has to be told.
      SKY_INK.haze.value = fogRoundAt(x, y, z);
      return;
    }
    if (now !== fog) {
      fog = now;
      clearDensity = now.density;
    }
    const bank = bankAt(x, z);
    now.density = clearDensity + BANK_DENSITY * bank * bank * bank;
    SKY_INK.haze.value = bank;
  }

  const inMission = (x: number, z: number): readonly [number, number] => [
    x - BAKE_SHIFT.x,
    z - BAKE_SHIFT.z,
  ];

  function laidAt(x: number, z: number): LaidSurface | null {
    if (world === null) return null;
    const place = placeIn(world);
    const [px, pz] = world === 'mission' ? inMission(x, z) : [x, z];
    if (!place.isHere(px, pz)) return null;
    const kind = place.kind(px, pz);
    // Nobody parks in a parklet, nor with the nose in one.
    if (kind === 'road' && onParklet(...toPlan(px, pz), 2.6)) return 'pavement';
    return kind === 'road' ? 'road' : kind === 'park' || kind === 'yard' ? 'yard' : 'pavement';
  }

  function enter(now: WorldKind): void {
    if (now === world) return;
    for (const part of parts) drop(part);
    job = null;
    world = now;
  }

  return {
    id: 'district',
    enter,
    update({ world: now, camera, player, held, elapsedS }): void {
      enter(now);
      if (frame++ % DOORS_EVERY === 0) {
        keepDoorsClean(now === 'city' ? doorways() : [], camera.position.x, camera.position.z);
      }
      const shiftX = now === 'mission' ? BAKE_SHIFT.x : 0;
      const shiftZ = now === 'mission' ? BAKE_SHIFT.z : 0;
      thicken(
        now === 'mission' ? scene.fog : null,
        camera.position.x,
        camera.position.y,
        camera.position.z,
      );
      const seen = scene.fog !== null && 'far' in scene.fog ? scene.fog.far : 1600;
      let next: Part | null = null;
      for (const part of parts) {
        const reach = (x: number, z: number): number =>
          Math.hypot(
            Math.max(0, Math.abs(x - shiftX - part.x) - part.halfX),
            Math.max(0, Math.abs(z - shiftZ - part.z) - part.halfZ),
          );
        const eye = reach(camera.position.x, camera.position.z);
        part.away = Math.min(eye, reach(player.x, player.z));
        play(part, elapsedS, shiftX, shiftZ);
        gather(part, camera, elapsedS, shiftX, shiftZ);
        const { mesh, whole } = part;
        if (mesh === null || whole === null) {
          if (part.away < seen + 300 && (next === null || part.away < next.away)) next = part;
          continue;
        }
        if (part.away > Math.max(KEEP_M, seen + 500)) {
          drop(part);
          continue;
        }
        mesh.visible = eye < seen;
        mesh.castShadow = part.away < SHADOW_M;
        const count = part.away < part.detailM ? part.all : part.farCount;
        if (whole.drawRange.count !== count) whole.setDrawRange(0, count);
      }
      if (job === null && next === null) return;
      const until = performance.now() + (held || (next?.away ?? 1e9) < 500 ? HURRY_MS : SLICE_MS);
      do {
        if (job === null) {
          // The nearest one missing may be the one that was just finished.
          if (next === null || next.mesh !== null) return;
          job = { part: next, work: next.build(placeIn(now)) };
          next = null;
        }
        const step = job.work.next();
        if (step.done === true) {
          finish(job.part, step.value, shiftX, shiftZ);
          job = null;
        }
      } while (performance.now() < until);
    },
    landAt: (x, z) => placeIn('city').heightAt(x, z),
    besideAt: (x, z) => placeIn('mission').heightAt(...inMission(x, z)),
    // The city's only: beside the bake there is no map of the land.
    surfaceAt: (x, z) => (world === 'city' ? laidAt(x, z) : null),
    laidAt,
    collectBlockers(x, z, radiusM, out): void {
      if (world === 'city') {
        placeIn('city').collect(x, z, radiusM, out);
      } else if (world === 'mission') {
        scratch.length = 0;
        placeIn('mission').collect(...inMission(x, z), radiusM, scratch);
        for (const box of scratch) {
          let there = beside.get(box);
          if (there === undefined) beside.set(box, (there = moved(box)));
          out.push(there);
        }
      }
    },
    roads: () => districtRoads(),
    dispose(): void {
      for (const part of parts) drop(part);
      if (fog !== null) fog.density = clearDensity;
      SKY_INK.haze.value = 0;
    },
  };
}
