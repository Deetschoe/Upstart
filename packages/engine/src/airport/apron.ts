/** The work on the stands: trucks, bags and the crew, near whoever is there to watch. */

import type { Mesh } from 'three';

import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

import { createFigures, type Bearing, type FigureLooks, type Figures } from './figures.js';
import { AIRPORT_Y } from './land.js';
import { wayOf, type Turn } from './movements.js';
import { createRigs, type Rigs } from './rigs.js';
import { APRON_LIFT, DOOR_Z, FRONT_X } from './site.js';
import { workAt, type RampJob, type RigKind, type Work } from './turnaround.js';

const WORK_SEEN_M = 260;
const CREW_SEEN_M = 150;
const TARMAC = AIRPORT_Y + APRON_LIFT;

const WAISTCOAT = 0xd6e23c;
const CREW: readonly FigureLooks[] = [
  [0x8c5a3c, 0x2c3542, 0x1d1a18], [0xe3b48f, 0x35485c, 0x5a3b22], [0xc68a5e, 0x2c3542, 0x24201d],
  [0x5e3a26, 0x3c4450, 0x1d1a18], [0xf0c8a6, 0x2c3542, 0xb98a4a], [0xa8714a, 0x35485c, 0x2a2320],
  [0xd9a27a, 0x3c4450, 0x8d8d88], [0x744a30, 0x2c3542, 0x1d1a18],
].map(([skin = 0, legs = 0, hair = 0]) => ({
  wears: { skin, legs, hair, top: WAISTCOAT, pack: WAISTCOAT },
  isRamp: true,
  place: 'ramp' as const,
})); // prettier-ignore

const BEARING: Readonly<Record<RampJob, Bearing>> = {
  marshal: 'wave', throw: 'lift', stack: 'lift', hose: 'hold', walk: 'free',
}; // prettier-ignore

/** Half as wide and half as long as each stands, and how high. */
const BULK: Partial<Record<RigKind, readonly [number, number, number]>> = {
  tug: [1.3, 2.5, 1.7], loader: [0.8, 2.9, 1.4], tractor: [0.7, 1.4, 2],
  cart: [0.75, 1.2, 2], caterer: [1.2, 3.9, 3.2], bowser: [1.2, 4.1, 2.6],
}; // prettier-ignore

export interface Apron {
  readonly meshes: readonly Mesh[];
  update(turns: readonly Turn[], x: number, z: number, elapsedS: number, isSeen: boolean): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

export function createApron(host: WorldHost): Apron {
  const rigs: Rigs = createRigs(host.budget, host.materials);
  const at = { x: FRONT_X, y: TARMAC, z: DOOR_Z };
  const crew: Figures = createFigures(host, 'airport-ramp-crew', at, CREW, 311);
  host.budget.addMergedStatic(crew.mesh.name, crew.mesh, 'the crew on the apron');
  const meshes = Object.freeze([...rigs.meshes, crew.mesh]);
  let work: readonly Work[] = [];

  return {
    meshes,
    update(turns, x, z, elapsedS, isSeen) {
      if (!isSeen) {
        for (const mesh of meshes) mesh.visible = false;
        work = [];
        return;
      }
      const near = turns
        .map((turn) => {
          const { stand } = wayOf(turn.service.gate);
          return { turn, away: Math.hypot(stand.x - x, stand.z - z) };
        })
        .filter(({ away }) => away < WORK_SEEN_M)
        .sort((p, q) => p.away - q.away);
      work = near.map(({ turn }) => workAt(turn));
      rigs.update(work);
      crew.clear();
      let n = 0;
      near.forEach(({ away }, k) => {
        if (away > CREW_SEEN_M) return;
        for (const hand of work[k]?.hands ?? []) {
          if (n >= crew.count) return;
          crew.put(n, { x: hand.x, y: TARMAC, z: hand.z, yaw: hand.headingRad, walkedM: null, bearing: BEARING[hand.job] }, elapsedS);
          n += 1;
        }
      });
      crew.show();
    },
    collectBlockers(x, z, radiusM, out) {
      for (const { rigs: standing } of work) {
        for (const rig of standing) {
          const bulk = BULK[rig.kind];
          if (bulk === undefined) continue;
          const [half, long, high] = bulk;
          const [s, c] = [Math.abs(Math.sin(rig.headingRad)), Math.abs(Math.cos(rig.headingRad))];
          const [w, d] = [half * c + long * s, half * s + long * c];
          if (Math.abs(rig.x - x) > radiusM + w || Math.abs(rig.z - z) > radiusM + d) continue;
          out.push({ minX: rig.x - w, maxX: rig.x + w, minZ: rig.z - d, maxZ: rig.z + d, maxY: TARMAC + high });
        }
      }
    },
    dispose() {
      rigs.dispose();
      host.budget.remove(crew.mesh.name);
      crew.mesh.geometry.dispose();
    },
  };
} // prettier-ignore
