/** Ocean Beach: the surf, the sea wall, the park behind the dunes, and who is out there. */

import { Color, Mesh, type Scene } from 'three';

import { Steel } from '../bridge/steel.js';
import { lightLevel } from '../render/light-level.js';
import { SKY_INK } from '../render/sky-paint.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import { beachFront } from './beach-front.js';
import { beachLife } from './beach-life.js';
import { createBreakers } from './breakers.js';
import { createCoastSounds } from './coast-sounds.js';
import { createDuneGrass } from './dune-grass.js';
import { buildFireRings, createFires } from './fires.js';
import { isInTunnel } from './headland.js';
import { slicesOf } from './slices.js';
import { smooth, type CoastPart } from './part.js';
import { createEveningSky } from './evening-sky.js';
import { shoreAt } from './coast-plan.js';
import { createSunPath, oceanFog } from './sun-path.js';
import { createSurf } from './surf.js';
import { createTroupe } from './troupe.js';

/** From farther south nobody makes out the rocks under the Cliff House. */
const BREAK_Z = 900;
/** North of the first the grass is only a colour, and of the second a shadow is only a dot. */
const GRASS_Z = 400;
const SHADOWS_Z = 90;
const SAND_Z = 140;
/** Behind the headland of the Cliff House nobody sees who is on the beach. */
const PEOPLE_Z = -40;
const ORIGIN = Object.freeze([-8120, 0, 1400] as const);
/** The front in pieces of a few hundred metres. A piece further off than the reach is not drawn. */
export const FRONT_CUTS: readonly number[] = Object.freeze([
  250, 750, 1200, 1660, 2100, 2560, 3000, 3440, 3880, 4320, 4760,
]);
export const FRONT_REACH_M = 330;

export function* beachPart(host: WorldHost, scene: Scene): Building<CoastPart> {
  const smoke = host.materials.get('tyre-smoke');
  const paint = host.materials.get('landmarks');
  const groundAt = (x: number, z: number): number => host.groundAt(x, z);
  const surf = createSurf(paint, smoke, groundAt);
  yield;
  const steel = new Steel(ORIGIN);
  const solids: Blocker[] = yield* beachFront(steel, groundAt);
  solids.push(...buildFireRings(steel, groundAt));
  yield;
  const front = new Mesh(steel.build().geometry, paint);
  front.name = 'coast-front';
  front.position.set(...ORIGIN);
  front.updateMatrixWorld();
  front.matrixAutoUpdate = false;
  front.castShadow = true;
  front.receiveShadow = true;
  const pieces = slicesOf(front, 'z', FRONT_CUTS, FRONT_REACH_M);
  yield;
  const life = beachLife(host);
  const troupe = createTroupe(host, 'coast-people', life.cast, 71);
  yield;
  const fires = createFires(host, smoke);
  const breakers = createBreakers(smoke);
  const sounds = createCoastSounds(host.mixer, isInTunnel);
  const grass = createDuneGrass(paint, groundAt);
  const path = createSunPath(smoke, groundAt);
  const evening = createEveningSky(smoke);
  const fog = oceanFog(scene);
  const sky = new Color();
  const steady = [...surf.meshes, breakers.mesh, troupe.mesh, grass.mesh];
  let level = 1;
  let checkS = 0;
  let isUp = false;
  return {
    meshes: [...steady, ...pieces.meshes, fires.mesh, path.mesh, evening.mesh],
    solids,
    get isSittingDown() {
      return fires.isSitting;
    },
    step(now): void {
      checkS -= now.deltaS;
      if (checkS <= 0) {
        checkS = 0.3;
        level = lightLevel(scene);
        fog?.lower(smooth(0.35, 0.12, now.sunUp));
      }
      sky.copy(SKY_INK.horizon.value);
      surf.step(now.elapsedS, now.x, now.camera.position.z, sky, level);
      if (now.z < BREAK_Z) breakers.step(now);
      breakers.mesh.visible = now.z < BREAK_Z;
      sounds.step(now);
      const inland = now.x - shoreAt(now.z);
      const isOnSand = now.onFoot && inland > -1 && inland < 60 && now.z > SAND_Z;
      path.step(now.elapsedS, now.camera, level, isOnSand ? now : null);
      evening.step(now.camera);
      troupe.mesh.visible = now.z > PEOPLE_Z;
      troupe.mesh.castShadow = now.z > SHADOWS_Z;
      if (troupe.mesh.visible) troupe.step(now);
      else troupe.rest();
      grass.mesh.visible = now.z > GRASS_Z;
      if (grass.mesh.visible) grass.step(now.z);
      pieces.near(now.z, isUp);
      fires.step(now, level);
    },
    offer: (now) => fires.offer(now) ?? life.offer(now),
    setShown(isShown): void {
      isUp = isShown;
      for (const mesh of steady) mesh.visible = isShown;
      if (isShown) return;
      pieces.near(0, false);
      evening.leave();
      path.mesh.visible = fires.mesh.visible = false;
    },
    leave(): void {
      sounds.stop();
      fires.leave();
      evening.leave();
      fog?.lower(0);
    },
  };
}
