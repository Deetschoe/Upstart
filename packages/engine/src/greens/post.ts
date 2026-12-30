/** The Main Post of the Presidio: its flag, two old guns, and red chairs that anybody may move. */

import { flagColour } from '../civic/flags.js';
import { DARK_STONE, IRON, paint, PALE_STONE, STONE, WHITE } from '../park/parts.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, solid, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { POST } from './greens-plan.js';
import type { GroundAt } from './lines.js';

const BRONZE = paint(0x5f7d6c);
const DARK_BRONZE = paint(0x45604f);
const GOLD = paint(0xd9a63a);
const RED = paint(0xc8322b);
const DARK_RED = paint(0x9d2622);
const FOLDS = 5;
const BANDS = 6;

/** A gun lies along local z: the ends of each stretch of it, and how thick it is there. */
// prettier-ignore
const BARREL = [
  [-1.4, 0.1], [-1.36, 0.27], [-1.24, 0.29], [-1.22, 0.25], [-0.36, 0.23], [-0.34, 0.27], [-0.24, 0.27],
  [-0.22, 0.2], [0.66, 0.18], [0.68, 0.21], [0.76, 0.21], [0.78, 0.165], [1.6, 0.145], [1.68, 0.2], [1.8, 0.19], [1.8, 0.09],
] as const;

function barrel(b: PlaceBuilder): void {
  const at = (n: number, k: number): Point => {
    const [z, r] = BARREL[n]!;
    const turn = (k / 8) * Math.PI * 2;
    return [Math.cos(turn) * r, 0.92 + z * 0.04 + Math.sin(turn) * r, z];
  };
  for (let n = 0; n + 1 < BARREL.length; n += 1) {
    const wears = BARREL[n]![1] > 0.24 ? DARK_BRONZE : BRONZE;
    for (let k = 0; k < 8; k += 1)
      b.quad(at(n, k), at(n, k + 1), at(n + 1, k + 1), at(n + 1, k), wears);
  }
  const [mouth, r] = BARREL.at(-1)!;
  b.box(0, 0.92 + mouth * 0.04 - r, mouth - 0.05, r * 1.5, r * 1.9, 0.04, IRON);
  ball(b, 0, 0.865, -1.5, [0.11, 0.11, 0.13], DARK_BRONZE, 6, 4);
  strut(b, [-0.42, 0.9, 0.05], [0.42, 0.9, 0.05], 0.15, DARK_BRONZE);
}

export function pershing(b: PlaceBuilder, groundAt: GroundAt, solids: Blocker[]): void {
  const [x, z] = POST.pole;
  const y = groundAt(x, z);
  const high = y + POST.poleHighM;
  b.tin(x, y - 0.3, z, 1.5, 1.5, 0.65, STONE, { sides: 12 });
  b.tin(x, y + 0.35, z, 0.95, 0.95, 0.3, PALE_STONE, { sides: 12 });
  b.tin(x, y + 0.65, z, 0.2, 0.09, POST.poleHighM - 0.65, WHITE, { sides: 8, top: null });
  ball(b, x, high + 0.12, z, [0.2, 0.2, 0.2], GOLD, 8, 5);
  solids.push(solid({ x, y, z }, 0, 0, 2.8, 2.8, 0.6));
  // Out to the east on the wind off the sea, and sagging.
  const cloth = (fold: number, band: number): Point => {
    const out = fold / FOLDS;
    return [
      x + 0.1 + out * 4.3,
      high - 0.3 - (band / BANDS) * 2.6 - out * out * 0.7 + Math.sin(fold * 1.9) * 0.08,
      z + out * 0.9 + Math.sin(fold * 1.7 + band * 0.25) * 0.3 * out,
    ];
  };
  for (let fold = 0; fold < FOLDS; fold += 1) {
    for (let band = 0; band < BANDS; band += 1) {
      const wears = { hex: flagColour('us', fold, band) };
      const [p, q, r, s] = [cloth(fold, band + 1), cloth(fold + 1, band + 1), cloth(fold + 1, band), cloth(fold, band)]; // prettier-ignore
      b.quad(p, q, r, s, wears);
      b.quad(q, p, s, r, wears);
    }
  }
  for (const [cx, cz, yaw] of POST.cannons) {
    const foot = groundAt(cx, cz);
    b.at(cx, foot, cz, yaw, () => {
      b.box(0, -0.4, 0, 1.3, 0.7, 2.5, STONE);
      b.box(0, 0.3, 0, 1.12, 0.1, 2.3, PALE_STONE);
      for (const at of [-0.6, 0.55]) b.box(0, 0.4, at, 0.62, 0.34, 0.3, DARK_STONE);
      barrel(b);
    });
    solids.push(solid({ x: cx, y: foot, z: cz }, 0, 0, 2.2, 2.2, 1.1));
  }
}

/** A board of some thickness between two edges, `half` to either side of the middle. */
function board(b: PlaceBuilder, from: Point, to: Point, half: number): void {
  const [ax, ay, az] = from;
  const [bx, by, bz] = to;
  const long = Math.hypot(by - ay, bz - az);
  const [ny, nz] = [(Math.abs(bz - az) / long) * 0.05, (Math.abs(by - ay) / long) * 0.05];
  const p = (x: number, y: number, z: number, side: number): Point => [x + side * half, y, z];
  b.quad(p(ax, ay, az, -1), p(ax, ay, az, 1), p(bx, by, bz, 1), p(bx, by, bz, -1), RED);
  b.quad(p(ax, ay - ny, az - nz, 1), p(ax, ay - ny, az - nz, -1), p(bx, by - ny, bz - nz, -1), p(bx, by - ny, bz - nz, 1), DARK_RED); // prettier-ignore
}

/** One low chair that leans back, its front to +z. */
function chair(b: PlaceBuilder): void {
  for (const at of [-0.27, 0, 0.27]) {
    board(b, [at, 0.4, 0.5], [at, 0.27, -0.2], 0.12);
    board(b, [at, 0.27, -0.2], [at, 1.02, -0.52], 0.12);
  }
  for (const side of [-0.44, 0.44]) {
    b.box(side, 0.56, 0.06, 0.16, 0.05, 0.95, RED);
    b.box(side, 0, 0.42, 0.08, 0.56, 0.1, RED);
    strut(b, [side, 0.3, -0.1], [side, 0, -0.55], 0.09, DARK_RED);
    strut(b, [side, 0.56, -0.35], [side, 0.24, -0.3], 0.08, DARK_RED, 3);
  }
}

export function* chairs(
  b: PlaceBuilder,
  groundAt: GroundAt,
  roll: () => number,
  solids: Blocker[],
): Building<void> {
  for (const [cx, cz, count] of POST.chairs) {
    const first = roll() * Math.PI * 2;
    for (let n = 0; n < count; n += 1) {
      const turn = first + n * (0.95 + roll() * 0.35);
      const [x, z] = [cx + Math.sin(turn) * 1.7, cz + Math.cos(turn) * 1.7];
      const y = groundAt(x, z);
      b.at(x, y, z, turn + Math.PI + (roll() - 0.5) * 0.4, () => {
        chair(b);
      });
      solids.push(solid({ x, y, z }, 0, 0, 0.9, 0.9, 0.55));
    }
    yield;
  }
}
