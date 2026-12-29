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
import { createDuneGrass } from './dune-grass.js';
import { buildFireRings, createFires } from './fires.js';
import { smooth, type CoastPart } from './part.js';
import { createSunPath, oceanFog } from './sun-path.js';
import { createSurf } from './surf.js';
import { createTroupe } from './troupe.js';

const ORIGIN = Object.freeze([-8120, 0, 1400] as const);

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
  yield;
  const life = beachLife(host);
  const troupe = createTroupe(host, 'coast-people', life.cast, 71);
  yield;
  const fires = createFires(host, smoke);
  const grass = createDuneGrass(paint, groundAt);
  const path = createSunPath(smoke);
  const fog = oceanFog(scene);
  const sky = new Color();
  const steady = [...surf.meshes, front, troupe.mesh, grass.mesh];
  let level = 1;
  let checkS = 0;
  return {
    meshes: [...steady, fires.mesh, path.mesh],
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
      path.step(now.elapsedS, now.camera, level);
      troupe.step(now);
      grass.step(now.z);
      fires.step(now, level);
    },
    offer: (now) => fires.offer(now) ?? life.offer(now),
    setShown(isShown): void {
      for (const mesh of steady) mesh.visible = isShown;
      if (!isShown) path.mesh.visible = fires.mesh.visible = false;
    },
    leave(): void {
      fires.leave();
      fog?.lower(0);
    },
  };
}
