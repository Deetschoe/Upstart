/** The peninsula south of the model, the freeway down it, and San Francisco International. */

import { createGround } from '../airport/ground.js';
import { KERB_BLOCKERS, YARD_BLOCKERS } from '../airport/hall-plan.js';
import { GRID_X0, LAND_MAX_X, LAND_MAX_Z } from '../airport/land.js';
import { createPeninsula } from '../airport/peninsula.js';
import { DOOR_Z, FRONT_X } from '../airport/site.js';
import { createSkipWatch } from '../airport/skip.js';
import { createTerminalView } from '../airport/terminal-view.js';
import { STREET_DX, STREET_DZ, STREET_X0, STREET_Z0 } from '../airport/town.js';
import { createVisit } from '../airport/visit.js';
import { FOOT_Z } from '../outer/ground.js';
import type { WorldHost, WorldKind, WorldLayer, WorldPose } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

/** On the pavement, facing the doors, with room for the car between the road and the bollards. */
const ARRIVAL: WorldPose = Object.freeze({
  x: FRONT_X - 12.5,
  z: DOOR_Z,
  headingRad: Math.PI / 2,
});
const GATES = Object.freeze(['check', 'arch', 'exit'] as const);

export function createAirportLayer(host: WorldHost): WorldLayer {
  const ground = createGround();
  const peninsula = createPeninsula(ground, host.budget, host.materials);
  const terminal = createTerminalView(host.budget, host.materials, host.mixer);
  const visit = createVisit(host);
  const { lines } = ground.routes;
  const skip = createSkipWatch(ground.routes, () => !peninsula.state.hurry);
  let world: WorldKind = 'mission';

  function collect(
    list: readonly Blocker[],
    x: number,
    z: number,
    r: number,
    out: Blocker[],
  ): void {
    for (const box of list) {
      if (box.minX - r < x && box.maxX + r > x && box.minZ - r < z && box.maxZ + r > z) {
        out.push(box);
      }
    }
  }

  return {
    id: 'airport',
    update(frame): void {
      world = frame.world;
      const { x, z } = frame.player;
      peninsula.update(world, x, z, frame.camera, host.scene);
      visit.update(frame);
      skip.update(frame);
      for (const id of GATES) terminal.setGate(id, visit.isShut(id));
      terminal.update(frame.deltaS, world === 'city', x, z);
    },
    prompt: () => visit.prompt(),
    interact: () => visit.interact(),
    useItem: (kind) => visit.useItem(kind),
    landAt: (x, z) => ground.heightAt(x, z),
    surfaceAt: (x, z) => ground.surfaceAt(x, z),
    collectBlockers(x, z, radiusM, out): void {
      if (world !== 'city' || z < FOOT_Z - 60) return;
      const { town, fences } = ground;
      const toI = Math.floor((x + radiusM - STREET_X0) / STREET_DX);
      const toK = Math.floor((z + radiusM - STREET_Z0) / STREET_DZ);
      for (let i = Math.floor((x - radiusM - STREET_X0) / STREET_DX); i <= toI; i += 1) {
        for (let k = Math.floor((z - radiusM - STREET_Z0) / STREET_DZ); k <= toK; k += 1) {
          for (const { box } of town.lots(i, k)) {
            if (
              box.minX - radiusM < x &&
              box.maxX + radiusM > x &&
              box.minZ - radiusM < z &&
              box.maxZ + radiusM > z
            ) {
              out.push(box);
            }
          }
        }
      }
      fences.collect(x, z, radiusM, out);
      if (Math.hypot(x - FRONT_X, z - DOOR_Z) > 420) return;
      collect(visit.solid, x, z, radiusM, out);
      collect(KERB_BLOCKERS, x, z, radiusM, out);
      collect(YARD_BLOCKERS, x, z, radiusM, out);
    },
    get room() {
      return visit.room;
    },
    get busy() {
      return visit.busy;
    },
    roads: () => lines,
    landBounds: Object.freeze({ minX: GRID_X0, maxX: LAND_MAX_X, minZ: FOOT_Z, maxZ: LAND_MAX_Z }),
    get shortcut() {
      return skip.offer;
    },
    arrival: (to) => (to === 'airport' ? ARRIVAL : null),
    vacate(): void {
      visit.vacate();
    },
    dispose(): void {
      visit.dispose();
      terminal.dispose();
      peninsula.dispose();
    },
  };
}
