/** The peninsula south of the model, the freeway down it, and San Francisco International. */

import { flightByCode } from '../airport/flights.js';
import { createGround } from '../airport/ground.js';
import { SOLID, YARD_BLOCKERS } from '../airport/hall-plan.js';
import { GRID_X0, LAND_MAX_X, LAND_MAX_Z } from '../airport/land.js';
import { parkSolids } from '../airport/parkland.js';
import { createLoudspeaker } from '../airport/loudspeaker.js';
import { createOutings } from '../airport/outings.js';
import { createPeninsula } from '../airport/peninsula.js';
import { DOOR_Z, FRONT_X } from '../airport/site.js';
import { createSkipWatch } from '../airport/skip.js';
import { createTerminalView } from '../airport/terminal-view.js';
import { awayFrom, findGate, terminalOf } from '../airport/terminals.js';
import { STREET_DX, STREET_DZ, STREET_X0, STREET_Z0 } from '../airport/town.js';
import { createTrain } from '../airport/train.js';
import { createVisit, KERB } from '../airport/visit.js';
import { FOOT_Z } from '../outer/ground.js';
import type { WorldHost, WorldKind, WorldLayer } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

/** From the middle of the front to the far end of the longest pier, and round the garage. */
const AIRPORT_M = 640;
/** So far out through the front doors something of the voice from the ceiling is still heard. */
const HEARD_M = 14;

export function createAirportLayer(host: WorldHost): WorldLayer {
  const ground = createGround();
  const peninsula = createPeninsula(ground, host.budget, host.materials);
  const train = createTrain();
  const terminal = createTerminalView(host, train);
  const visit = createVisit(host);
  const outings = createOutings(host, train);
  const voice = createLoudspeaker(host);
  const { lines } = ground.routes;
  const skip = createSkipWatch(ground.routes, () => !peninsula.state.hurry);
  const inParks = parkSolids(ground.land.groundAt);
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
      terminal.update(frame, visit.view);
      const { held, skyMs } = visit.view;
      const id = visit.view.terminal ?? 't2';
      const isInside = visit.room !== null;
      // After the train has moved, for whoever sits in it.
      outings.update(frame, {
        terminal: id,
        isInside,
        isBusy: visit.busy || visit.prompt() !== null,
        from:
          held === null ? null : (findGate(flightByCode(held)?.gate ?? '')?.terminal.id ?? null),
      });
      const hall = terminalOf(id);
      const away = isInside ? 0 : awayFrom(hall, x, z);
      const isHeard = world === 'city' && !frame.held && outings.height === null && !outings.inSeat;
      voice.update(hall, skyMs, frame.deltaS, isHeard ? Math.max(0, 1 - away / HEARD_M) : 0, held);
    },
    prompt: () => visit.prompt() ?? outings.prompt(),
    interact: () => visit.interact() || outings.interact(),
    useItem: (kind) => visit.useItem(kind),
    landAt: (x, z) => ground.heightAt(x, z),
    surfaceAt: (x, z) => ground.surfaceAt(x, z),
    collectBlockers(x, z, radiusM, out): void {
      if (world === 'city') outings.collectBlockers(x, z, radiusM, out);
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
      collect(inParks, x, z, radiusM, out);
      if (Math.hypot(x - FRONT_X, z - DOOR_Z) > AIRPORT_M) return;
      collect(visit.solid, x, z, radiusM, out);
      if (visit.room === null) terminal.collectBlockers(x, z, radiusM, out);
      for (const { terminal: each, blockers } of SOLID) {
        if (each.id !== visit.view.terminal) collect(blockers, x, z, radiusM, out);
      }
      collect(YARD_BLOCKERS, x, z, radiusM, out);
    },
    get room() {
      return visit.room ?? outings.room;
    },
    get inSeat() {
      return outings.inSeat;
    },
    get busy() {
      return visit.busy;
    },
    get compass() {
      return visit.marks;
    },
    roads: () => lines,
    landBounds: Object.freeze({ minX: GRID_X0, maxX: LAND_MAX_X, minZ: FOOT_Z, maxZ: LAND_MAX_Z }),
    get shortcut() {
      return skip.offer;
    },
    arrival: (to) => (to === 'airport' ? KERB : null),
    vacate(): void {
      outings.vacate();
      visit.vacate();
    },
    startOver(story): void {
      if (story === 'career') visit.startOver();
    },
    dispose(): void {
      voice.dispose();
      outings.dispose();
      visit.dispose();
      terminal.dispose();
      peninsula.dispose();
    },
  };
}
