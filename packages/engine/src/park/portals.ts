/**
 * The Portals of the Past by Lloyd Lake: the marble porch of a house on Nob Hill, which was all
 * that the fire of 1906 left of it. Six columns, a beam over them, and nothing behind.
 */

import type { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { ball, layOut } from '../sights/shapes.js';
import type { Post } from './folk.js';
import { outOf, PORTALS } from './park-plan.js';
import { parkBuilder, ease, paint, putUp, type ParkPlace, type ParkSite } from './parts.js';
import { shrub } from './plants.js';

const MARBLE = paint(0xf1eee6);
const VEINED = paint(0xd9d8d4);
const SHADED = paint(0xc4c1b8);
const BRICK = paint(0xb0714c);
/** Half of its width, how deep it is, and how high its floor and its columns are. */
const PORCH = Object.freeze({ half: 3.5, deep: 2.9, floor: 0.62, column: 4.1 });
const STEPS = 3;

function column(b: PlaceBuilder, x: number, y: number, z: number, isGrey: boolean): void {
  const wears = isGrey ? VEINED : MARBLE;
  b.box(x, y, z, 0.62, 0.16, 0.62, MARBLE);
  b.tin(x, y + 0.16, z, 0.3, 0.25, 0.14, MARBLE, { sides: 10 });
  b.tin(x, y + 0.3, z, 0.235, 0.195, PORCH.column - 0.62, wears, { sides: 10, top: null });
  // The scrolls of its head, one at each side.
  const top = y + PORCH.column - 0.32;
  b.box(x, top, z, 0.44, 0.14, 0.46, MARBLE);
  for (const s of [1, -1]) ball(b, x + s * 0.26, top + 0.02, z, [0.13, 0.13, 0.25], MARBLE, 7, 4);
  b.box(x, top + 0.14, z, 0.6, 0.1, 0.56, MARBLE);
}

function* build(host: WorldHost): Building<ParkPlace> {
  const at = PORTALS;
  const laid = layOut(at, at.yawRad);
  const b = parkBuilder();
  const { half, deep, floor, column: high } = PORCH;
  // The floor and its steps go down into the bank as far as the bank falls away.
  b.box(0, -1.4, 0, half * 2, floor + 1.4, deep, MARBLE);
  for (let i = 1; i < STEPS; i += 1)
    b.box(0, -1.4, deep / 2 + i * 0.36 - 0.02, half * 2 - 0.5, 1.4 + floor * (1 - i / STEPS), 0.72, i % 2 === 0 ? MARBLE : VEINED); // prettier-ignore
  for (const s of [1, -1]) {
    for (const [x, z, isGrey] of [
      [2.95, 1.08, false],
      [1.55, 1.08, true],
      [2.95, -0.1, true],
    ] as const)
      column(b, s * x, floor, z, isGrey);
    // The stub of the wall of the house, marble on the porch and brick where it was broken off.
    b.box(s * (half - 0.2), floor, -1.02, 0.4, high, 0.86, MARBLE);
    b.box(s * (half + 0.06), floor - 1, -1.02, 0.14, high + 1.55, 0.84, BRICK);
    for (let i = 0; i < 6; i += 1) b.box(s * (half - 0.42), floor + i * 0.68, -1.02, 0.03, 0.03, 0.84, SHADED); // prettier-ignore
  }
  b.box(0, floor, -1.32, half * 2 - 0.8, 0.95, 0.2, MARBLE);
  yield;
  const y = floor + high;
  b.box(0, y, 0, half * 2 + 0.1, 0.42, deep - 0.05, MARBLE);
  b.box(0, y + 0.42, 0, half * 2 - 0.02, 0.34, deep - 0.2, VEINED);
  for (let i = 0; i < 24; i += 1) b.box(-half + 0.14 + i * 0.292, y + 0.76, deep / 2 + 0.02, 0.15, 0.13, 0.2, MARBLE); // prettier-ignore
  b.box(0, y + 0.88, 0.03, half * 2 + 0.6, 0.2, deep + 0.5, MARBLE);
  b.box(0, y + 1.08, 0, half * 2 + 0.2, 0.12, deep + 0.1, SHADED);
  let n = 0;
  const roll = (): number => {
    n = (n * 5 + 3) % 16;
    return n / 16;
  };
  const ground = (x: number, z: number): number => host.groundAt(...laid.out(x, z)) - at.y;
  // Two dark shrubs that are kept as tall as a man, and rushes at the water.
  for (const s of [1, -1]) {
    const x = s * (half + 1.1);
    ball(b, x, ground(x, 1) + 1.35, 1, [0.62, 1.6, 0.62], paint(0x35502f), 8, 6);
  }
  for (let i = 0; i < 7; i += 1) {
    const x = 1.4 + i * 1.15;
    shrub(b, x, ground(x, 4.2), 4.2 + roll() * 0.6, 0.75, 7, roll, paint(0x8d9a55));
  }
  const body = putUp(host, 'portals', b.finish(), at);
  body.mesh.rotation.y = at.yawRad;
  let glow = 1;
  return {
    meshes: [body.mesh],
    surface: 'pavement',
    solids: [
      ...[1, -1].flatMap(
        (s) =>
        [
          [2.95, 1.08],
          [1.55, 1.08],
          [2.95, -0.1],
        ].map(([x, z]) => laid.solid(s * x! - 0.25, z! - 0.25, s * x! + 0.25, z! + 0.25, floor + high)), // prettier-ignore
      ),
      laid.solid(-half, -1.5, half, -1.15, floor + 1),
      ...[1, -1].map((s) => laid.solid(Math.min(s * 3.1, s * 3.65), -1.5, Math.max(s * 3.1, s * 3.65), -0.55, floor + high)), // prettier-ignore
    ],
    landAt(x, z): number | null {
      const [lx, lz] = laid.into(x, z);
      if (Math.abs(lx) > half || lz < -deep / 2) return null;
      if (lz < deep / 2) return at.y + floor;
      const step = Math.ceil((lz - deep / 2) / 0.36);
      return step < STEPS ? at.y + floor * (1 - step / STEPS) : null;
    },
    step(now): void {
      glow = ease(glow, now.night ? Math.min(1.9, now.boost) : 1.12, 2, now.deltaS);
      body.light(glow);
    },
  };
}

export const PORTALS_SITE: ParkSite = Object.freeze({
  name: 'portals',
  x: PORTALS.x,
  z: PORTALS.z,
  seenM: 230,
  build,
});
const [SEAT_X, SEAT_Z] = outOf(PORTALS, -6, 4);
export const PORTALS_POSTS: readonly Post[] = Object.freeze([
  { x: SEAT_X, z: SEAT_Z, yaw: PORTALS.yawRad + 2.4, doing: 'stand', when: 'day' },
]);
