/**
 * The kerb of Terminal 2: three cars come up from the level below, let somebody out, take somebody
 * along and go down again. Nobody at an airport ever sees where they come from.
 */

import type { Mesh } from 'three';

import type { WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

import { createFigures, type Bearing, type FigureLooks, type Figures } from './figures.js';
import { drawCab, drawRobotaxi, drawShuttle } from './pickup-mesh.js';
import { Shape } from './shape.js';
import { DOOR_Z, FLOOR_Y, FRONT_X, LANE } from './site.js';

/** Where each of the three stops, the first in front. */
export const BAYS: readonly number[] = Object.freeze([9, 18.5, 29]);
const ROUND_S = 88;
const MPS = 8;
/** Half of what it takes and gives per second, each second. */
const EASE = 1;
const EASE_S = MPS / (2 * EASE);
const EASE_M = EASE * EASE_S ** 2;
/** Half as wide and half as long. */
const BULK = [[0.95, 2.4, 1.9], [0.95, 2.4, 1.6], [1.12, 3.6, 2.9]] as const; // prettier-ignore

const WALK_MPS = 1.3;
const DOOR_M = LANE.a + 1.35;
type Point = readonly [a: number, b: number];
/** Round the end of the bollards, to where nobody looks. */
const AWAY: readonly Point[] = [[-9.4, 24], [-4.6, 31], [-4, 33.4]]; // prettier-ignore

export interface OnFoot {
  readonly a: number;
  readonly b: number;
  /** In the plan: 0 along `b`, a quarter turn is into the building. */
  readonly heading: number;
  readonly walkedM: number | null;
}
export interface Pickup {
  /** Along the front, `null` while it is below. */
  readonly car: { readonly b: number; readonly mps: number } | null;
  /** Who gets in, and who got out. */
  readonly rider: OnFoot | null;
  readonly guest: OnFoot | null;
}

function along(path: readonly Point[], walkedM: number): OnFoot | null {
  let left = walkedM;
  for (let n = 0; n + 1 < path.length; n += 1) {
    const [p, q] = [path[n], path[n + 1]];
    if (p === undefined || q === undefined) break;
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (left <= long) {
      const t = long === 0 ? 0 : left / long;
      return {
        a: p[0] + (q[0] - p[0]) * t,
        b: p[1] + (q[1] - p[1]) * t,
        heading: Math.atan2(q[0] - p[0], q[1] - p[1]),
        walkedM,
      };
    }
    left -= long;
  }
  return null;
}
const lengthOf = (path: readonly Point[]): number =>
  path.reduce((sum, [a, b], n) => {
    const last = path[n - 1];
    return last === undefined ? 0 : sum + Math.hypot(a - last[0], b - last[1]);
  }, 0);

/** What is going on at bay `n`, so many seconds into the round. */
export function pickupAt(n: number, seconds: number): Pickup {
  const s = ((seconds % ROUND_S) + ROUND_S) % ROUND_S;
  const bay = BAYS[n] ?? 0;
  const [stopS, goS] = [20 + n * 2, 46 + n * 2.5];
  let car: Pickup['car'];
  if (s < stopS) {
    const left = stopS - s;
    const far = left < EASE_S ? EASE * left ** 2 : EASE_M + (left - EASE_S) * MPS;
    car = { b: bay + far, mps: Math.min(MPS, 2 * EASE * left) };
  } else if (s < goS) car = { b: bay, mps: 0 };
  else {
    const gone = s - goS;
    const far = gone < EASE_S ? EASE * gone ** 2 : EASE_M + (gone - EASE_S) * MPS;
    car = { b: bay - far, mps: Math.min(MPS, 2 * EASE * gone) };
  }
  if (car.b > LANE.from + LANE.mouthM / 2 || car.b < LANE.to - LANE.mouthM / 2) car = null;

  // The next one is there long before the car is, as one is.
  const spot: Point = [-9.7, bay + 1.6];
  const way = [...AWAY].reverse().concat([spot]);
  const comesS = ROUND_S - lengthOf(way) / WALK_MPS - 1 - n * 3;
  const boardS = stopS + 7;
  let rider: OnFoot | null = null;
  if (s >= comesS) rider = along(way, (s - comesS) * WALK_MPS);
  if (s < boardS || (s > comesS && rider === null)) {
    // Looks up the lane, and at the time.
    rider = { a: spot[0], b: spot[1], heading: car === null || car.mps > 0 ? -0.6 : -Math.PI / 2, walkedM: null };
  } else if (s < comesS) rider = along([spot, [DOOR_M, bay + 0.4]], (s - boardS) * WALK_MPS);

  const outS = stopS + 1.5;
  const guest = s < outS ? null : along([[DOOR_M, bay - 0.6], [-9.2, bay - 0.6], ...AWAY], (s - outS) * WALK_MPS);
  return { car, rider, guest };
} // prettier-ignore

const LOOKS: readonly FigureLooks[] = [
  [0xe3b48f, 0x33506b, 0x2b3038, 0x5a3b22, 0xb8452f], [0x744a30, 0xd9a13a, 0x3c4450, 0x1d1a18, 0x2b3a4a],
  [0xc68a5e, 0xf0ede6, 0x50463c, 0x24201d, 0x2f7a78], [0xf0c8a6, 0x4d6b52, 0x2c3542, 0xb98a4a, 0x59606a],
  [0xa8714a, 0x7a2f2f, 0x35404c, 0x2a2320, 0xd9a13a], [0xd9a27a, 0x9fb4c0, 0x2c3542, 0x8d8d88, 0x6a4a7a],
].map(([skin = 0, top = 0, legs = 0, hair = 0, trolley = 0]) => ({
  wears: { skin, top, legs, hair, pack: trolley }, trolley,
})); // prettier-ignore

export interface Pickups {
  update(deltaS: number, elapsedS: number, x: number, z: number, isSeen: boolean): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

/** This near in front of a car and it waits, politely and for ever. */
const POLITE_M = 5;

export function createPickups(
  host: WorldHost,
  still: (id: string, shape: Shape, note: string) => Mesh,
  people: typeof createFigures = createFigures,
): Pickups {
  const { budget } = host;
  let clockS = 0;
  let built: { readonly cars: readonly Mesh[]; readonly folk: Figures } | null = null;
  let solid: Blocker[] = [];

  function build(): NonNullable<typeof built> {
    const cars = [drawRobotaxi, drawCab, drawShuttle].map((draw, n) => {
      const shape = new Shape(0, 0, 0);
      draw(shape);
      const mesh = still(`airport-pickup-${String(n)}`, shape, 'a car at the kerb of Terminal 2');
      mesh.castShadow = true;
      mesh.rotation.y = Math.PI;
      return mesh;
    });
    const folk = people(host, 'airport-kerb-folk', { x: FRONT_X, y: FLOOR_Y, z: DOOR_Z }, LOOKS, 53);
    budget.addMergedStatic(folk.mesh.name, folk.mesh, 'who comes and goes at the kerb');
    return { cars, folk };
  } // prettier-ignore

  return {
    update(deltaS, elapsedS, x, z, isSeen) {
      solid = [];
      if (!isSeen) {
        if (built !== null) for (const mesh of [...built.cars, built.folk.mesh]) mesh.visible = false;
        return;
      }
      built ??= build();
      const { cars, folk } = built;
      const [a, b] = [x - FRONT_X, z - DOOR_Z];
      const isInLane = Math.abs(a - LANE.a) < LANE.half + 0.5;
      const now = BAYS.map((_, n) => pickupAt(n, clockS));
      const isBlocked = now.some(({ car }, n) => {
        if (car === null || !isInLane) return false;
        const ahead = car.b - (BULK[n]?.[1] ?? 0) - b;
        // Whoever stands in front of one that is about to go is in its way too.
        return ahead > -0.5 && ahead < POLITE_M + (car.mps > 0 ? car.mps ** 2 / 8 : 0) && (car.mps > 0 || clockS % ROUND_S > 40);
      });
      if (!isBlocked) clockS += deltaS;
      folk.clear();
      now.forEach(({ car, rider, guest }, n) => {
        const mesh = cars[n];
        if (mesh !== undefined) {
          mesh.visible = car !== null;
          if (car !== null) {
            mesh.position.set(FRONT_X + LANE.a, FLOOR_Y + 0.03, DOOR_Z + car.b);
            mesh.updateMatrix();
            mesh.updateMatrixWorld(true);
          }
        }
        const bulk = BULK[n];
        if (car !== null && bulk !== undefined) {
          const [cx, cz] = [FRONT_X + LANE.a, DOOR_Z + car.b];
          solid.push({ minX: cx - bulk[0], maxX: cx + bulk[0], minZ: cz - bulk[1], maxZ: cz + bulk[1], maxY: FLOOR_Y + bulk[2] });
        }
        [rider, guest].forEach((one, k) => {
          if (one === null) return;
          const bearing: Bearing = one.walkedM === null ? 'free' : 'pull';
          folk.put(n * 2 + k, {
            x: FRONT_X + one.a, y: FLOOR_Y, z: DOOR_Z + one.b, yaw: one.heading, walkedM: one.walkedM, bearing, mps: WALK_MPS,
          }, elapsedS);
        });
      });
      folk.show();
    },
    collectBlockers(x, z, r, out) {
      for (const one of solid) {
        if (one.minX - r < x && one.maxX + r > x && one.minZ - r < z && one.maxZ + r > z) out.push(one);
      }
    },
    dispose() {
      solid = [];
      if (built === null) return;
      for (const mesh of [...built.cars, built.folk.mesh]) {
        budget.remove(mesh.name);
        mesh.geometry.dispose();
      }
      built = null;
    },
  };
} // prettier-ignore
