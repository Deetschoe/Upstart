/** The Great Meadow above Fort Mason: the stairs up to it, its palms, and the figure that looks out. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, lathe, outlined, solid, strut, type Origin } from '../sights/shapes.js';
import { bench, slat, WHITE } from '../wharf/decking.js';
import type { Blocker } from '../world/blockers.js';
import { CONCRETE, cypress, onRun, palm, pole, STONE } from './kit.js';
import { ART } from './north-art.js';
import { PALMS, STATUE } from './shore-plan.js';

/** From the tar of the port to the path along the top, in metres of the city. */
export const STAIR_RUN: readonly Point[] = Object.freeze([
  [-996, 3.7, -3066],
  [-983.5, 7.9, -3060],
  [-980.5, 8, -3060.6],
  [-969, 12.4, -3066.4],
  [-966.5, 12.5, -3065.6],
  [-950.5, 18.9, -3051.4],
  [-946, 20, -3047],
] as const);
export const STAIR_HALF = 1.7;

/** Two benches that look out at the bridge, and where the wind has bent some trees. */
const BENCHES = Object.freeze([
  [-968, -3018, -2.2],
  [-958, -3027, -2.2],
] as const);
const TREES = Object.freeze([
  [-941, -3064, 13],
  [-925, -3080, 15],
  [-918, -3110, 14],
  [-930, -3135, 15],
  [-1003, -3016, 11],
  [-912, -3150, 13],
] as const);

function stairs(b: PlaceBuilder): void {
  for (let i = 0; i + 1 < STAIR_RUN.length; i += 1) {
    const [p, q] = [STAIR_RUN[i], STAIR_RUN[i + 1]];
    if (p === undefined || q === undefined) continue;
    const long = Math.hypot(q[0] - p[0], q[2] - p[2]);
    const rise = q[1] - p[1];
    const steps = Math.max(1, Math.round(rise / 0.17));
    b.at(p[0], p[1], p[2], Math.atan2(q[0] - p[0], q[2] - p[2]), () => {
      const h = STAIR_HALF;
      // Under it is ground everywhere, so what shows of the block is its two sides.
      for (const s of [-1, 1]) {
        const four: readonly [Point, Point, Point, Point] = [
          [s * h, -3.4, 0],
          [s * h, rise - 3.4, long],
          [s * h, rise + 0.24, long],
          [s * h, 0.24, 0],
        ];
        if (s > 0) b.quad(four[1], four[0], four[3], four[2], CONCRETE);
        else b.quad(four[0], four[1], four[2], four[3], CONCRETE);
        slat(b, [s * (h - 0.05), 1.05, 0], [s * (h - 0.05), rise + 1.05, long], 0.07, WHITE);
        for (let k = 0; k <= 4; k += 1) {
          const t = k / 4;
          strut(b, [s * (h - 0.05), rise * t, long * t], [s * (h - 0.05), rise * t + 1.05, long * t], 0.05, WHITE, 3); // prettier-ignore
        }
      }
      if (rise < 0.4) {
        b.quad([-h, 0, long + 1], [h, 0, long + 1], [h, 0, -0.6], [-h, 0, -0.6], CONCRETE);
        return;
      }
      for (let k = 0; k < steps; k += 1) {
        const [z0, z1] = [(k / steps) * long, ((k + 1) / steps) * long];
        const [y0, y1] = [(k / steps) * rise, ((k + 1) / steps) * rise];
        // The risers look back down the stairs.
        b.quad([h, y0, z0], [-h, y0, z0], [-h, y1, z0], [h, y1, z0], STONE);
        b.quad([-h, y1, z1], [h, y1, z1], [h, y1, z0], [-h, y1, z0], CONCRETE);
      }
    });
  }
}

/** Somebody tall in a hood and a long smooth robe, hands together, with a bright panel before. */
function figure(b: PlaceBuilder, y: number): void {
  const stone: Paint = { hex: 0xb9b2a4 };
  b.at(STATUE.x, y, STATUE.z, STATUE.yawRad, () => {
    lathe(b, 0, -0.6, 0, [[3.4, 0], [3.4, 0.95], [2.6, 0.95], [2.6, 1.35], [0, 1.35]], CONCRETE, 16); // prettier-ignore
    // One robe from the ground to the tip of the hood, without a neck to it.
    lathe(b, 0, 0.72, 0, [[1.05, 0], [0.86, 1.1], [0.92, 2.3], [1.04, 3], [0.92, 3.5], [0.62, 3.95], [0.57, 4.3], [0.62, 4.75], [0.5, 5.2], [0.24, 5.5], [0, 5.62]], stone, 14); // prettier-ignore
    ball(b, 0, 5.24, 0.36, [0.36, 0.5, 0.3], { hex: 0x857d70 }, 8, 6);
    ball(b, 0, 5.2, 0.46, [0.25, 0.37, 0.24], { hex: 0xcfc6b4 }, 8, 6);
    for (const s of [-1, 1]) strut(b, [s * 0.95, 3.7, 0.1], [s * 0.12, 2.9, 0.95], 0.42, stone);
    b.box(0, 0.7, 1.08, 1.1, 1.7, 0.12, stone, { uv: ART.mosaic });
  });
}

/** `groundAt` is asked where the lawn is, and what to believe while it is still on its way. */
export function raiseMeadow(b: PlaceBuilder, ground: (x: number, z: number) => number): void {
  stairs(b);
  figure(b, ground(STATUE.x, STATUE.z));
  PALMS.forEach(([x, z], i) => {
    palm(b, x, ground(x, z), z, 6.4 + ((i * 7) % 4) * 0.7);
  });
  for (const [x, z, yaw] of BENCHES)
    b.at(0, ground(x, z), 0, 0, () => {
      bench(b, x, z, yaw);
    });
  for (const [x, z, high] of TREES) cypress(b, x, ground(x, z), z, high);
  pole(b, MEADOW_POLE.x, ground(MEADOW_POLE.x, MEADOW_POLE.z), MEADOW_POLE.z, 13);
}
export const MEADOW_POLE = Object.freeze({ x: -944, z: -2960 });

export const stairFloor = (x: number, z: number): number | null =>
  onRun(STAIR_RUN, STAIR_HALF, x, z);

const NOUGHT: Origin = Object.freeze({ x: 0, y: 0, z: 0 });
export function meadowSolids(ground: (x: number, z: number) => number): readonly Blocker[] {
  const sides = STAIR_RUN.slice(1).flatMap((q, i): readonly Blocker[] => {
    const p = STAIR_RUN[i] ?? q;
    const long = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1;
    const [nx, nz] = [(q[2] - p[2]) / long, -(q[0] - p[0]) / long];
    if (long < 3.5) return [];
    return [-1, 1].map((s) => {
      const [a, c] = [s * STAIR_HALF, s * (STAIR_HALF + 0.2)];
      return outlined(
        [
          [p[0] + nx * a, p[2] + nz * a],
          [q[0] + nx * a, q[2] + nz * a],
          [q[0] + nx * c, q[2] + nz * c],
          [p[0] + nx * c, p[2] + nz * c],
        ],
        Math.max(p[1], q[1]) + 1,
      );
    });
  });
  return [
    ...sides,
    solid(NOUGHT, STATUE.x, STATUE.z, 4.4, 4.4, ground(STATUE.x, STATUE.z) + 6),
    ...PALMS.map(([x, z]) => solid(NOUGHT, x, z, 0.9, 0.9, ground(x, z) + 9)),
    ...TREES.map(([x, z]) => solid(NOUGHT, x, z, 0.9, 0.9, ground(x, z) + 9)),
  ];
}
