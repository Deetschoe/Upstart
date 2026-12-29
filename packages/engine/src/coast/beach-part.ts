/** Ocean Beach: the surf, what it sounds like, and what goes on along it. */

import { Color, type Scene } from 'three';

import { lightLevel } from '../render/light-level.js';
import { SKY_INK } from '../render/sky-paint.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { smooth, type CoastPart } from './part.js';
import { createSunPath, oceanFog } from './sun-path.js';
import { createSurf } from './surf.js';

export function* beachPart(host: WorldHost, scene: Scene): Building<CoastPart> {
  const smoke = host.materials.get('tyre-smoke');
  const surf = createSurf(host.materials.get('landmarks'), smoke, (x, z) => host.groundAt(x, z));
  yield;
  const path = createSunPath(smoke);
  const fog = oceanFog(scene);
  const sky = new Color();
  let level = 1;
  let checkS = 0;
  return {
    meshes: [...surf.meshes, path.mesh],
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
    },
    setShown(isShown): void {
      for (const mesh of surf.meshes) mesh.visible = isShown;
      if (!isShown) path.mesh.visible = false;
    },
    leave(): void {
      fog?.lower(0);
    },
  };
}
