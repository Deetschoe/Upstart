/**
 * The bars of the railings, for the stretch somebody is on: one bay of fifteen metres, put down
 * some twenty times round the player. Farther off the rails themselves are all there is to see of
 * them, and those are part of the bridge (`./deck.ts`).
 */

import { Color, DynamicDrawUsage, InstancedMesh, Matrix4, type Material } from 'three';

import { DECK, ROPE_M, SPAN, WALK_S, on } from './bridge-plan.js';
import { PAINT } from './paint.js';
import { Steel, type Point } from './steel.js';

/** So far each way. */
const REACH_M = 74;
const TOWER_M = 10.6;

interface Bay {
  readonly from: number;
  readonly to: number;
}

/** Every bay there could be: the stretches between the towers, cut into equal ones. */
function bays(): readonly Bay[] {
  return [
    [WALK_S.from, SPAN.south - TOWER_M],
    [SPAN.south + TOWER_M, SPAN.north - TOWER_M],
    [SPAN.north + TOWER_M, WALK_S.to],
  ].flatMap(([from = 0, to = 0]) => {
    const count = Math.round((to - from) / ROPE_M);
    const long = (to - from) / count;
    return Array.from({ length: count }, (_, n) => ({
      from: from + n * long,
      to: from + (n + 1) * long,
    }));
  });
}

/** Along +z, with the east side on -x, as somebody sees it who turns to look north. */
function oneBay(): Steel {
  const steel = new Steel();
  const at = (off: number, up: number, m: number): Point => [-off, up, m];
  const flat = (
    off: number,
    y0: number,
    y1: number,
    m: number,
    wide: number,
    hex: number,
  ): void => {
    // A flat bar has two faces that matter: one to the walk and one to the water.
    for (const face of [-1, 1]) {
      const [a, b] = face > 0 ? [m + wide, m - wide] : [m - wide, m + wide];
      const o = off + face * 0.018;
      steel.quad(at(o, y0, b), at(o, y0, a), at(o, y1, a), at(o, y1, b), hex);
    }
  };
  const post = (off: number, y0: number, y1: number, m: number, half: number): void => {
    steel.bar(at(off, y0, m), at(off, y1, m), half * 2, PAINT.orange, 4);
  };
  for (const side of [-1, 1]) {
    const railing = side * DECK.railing;
    const c = DECK.curb;
    const bars = side > 0 ? 42 : 20;
    for (let n = 0; n < bars; n += 1) {
      flat(railing, c + 0.2, c + 1.16, ((n + 0.5) / bars) * ROPE_M, 0.032, n % 2 === 0 ? PAINT.orange : PAINT.orangeDeep); // prettier-ignore
    }
    for (let n = 0; n < 4; n += 1) {
      const m = (n / 4) * ROPE_M;
      post(railing, c, c + 1.32, m, 0.085);
      steel.quad(at(railing - 0.13, c + 1.34, m - 0.13), at(railing - 0.13, c + 1.34, m + 0.13), at(railing + 0.13, c + 1.34, m + 0.13), at(railing + 0.13, c + 1.34, m - 0.13), PAINT.orangePale); // prettier-ignore
    }
    const guard = side * (DECK.road + 0.28);
    for (let n = 0; n < 5; n += 1) post(guard, 0.3, 1.4, (n / 5) * ROPE_M, 0.07);
    for (const up of [0.62, 0.96]) {
      steel.bar(at(guard, up, 0), at(guard, up, ROPE_M), 0.09, PAINT.orange);
    }
  }
  // Yellow tubes stand between those who go one way and those who go the other.
  for (let n = 0; n < 2; n += 1) {
    const m = (n + 0.5) * (ROPE_M / 2);
    steel.bar(at(0, 0, m), at(0, 0.95, m), 0.12, PAINT.yellow, 5);
  }
  return steel;
}

export interface Rails {
  readonly mesh: InstancedMesh;
  step(s: number): void;
}

export function createRails(material: Material): Rails {
  const all = bays();
  const { geometry } = oneBay().build();
  const capacity = Math.ceil((REACH_M * 2) / ROPE_M) + 3;
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.name = 'bridge-rails';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const white = new Color(1, 1, 1);
  for (let n = 0; n < capacity; n += 1) mesh.setColorAt(n, white);
  const matrix = new Matrix4();
  let first = -1;
  return {
    mesh,
    step(s): void {
      const start = all.findIndex((bay) => bay.to > s - REACH_M);
      if (start === first) return;
      first = start;
      let count = 0;
      for (let n = Math.max(0, start); start >= 0 && n < all.length && count < capacity; n += 1) {
        const bay = all[n];
        if (bay === undefined || bay.from > s + REACH_M + ROPE_M) break;
        const [ax, ay, az] = on(bay.from, 0);
        const [bx, by, bz] = on(bay.to, 0);
        const [dx, dy, dz] = [(bx - ax) / ROPE_M, (by - ay) / ROPE_M, (bz - az) / ROPE_M];
        const long = Math.hypot(dx, dz);
        matrix.set(dz / long, 0, dx, ax, 0, 1, dy, ay, -dx / long, 0, dz, az, 0, 0, 0, 1);
        mesh.setMatrixAt(count, matrix);
        count += 1;
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
