/** What stands on the quay of Pier 80 and is seen from half the city: its cranes and a ship. */

import { DARK_WOOD, IRON, paint } from '../park/parts.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, strut, type Laid } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { boxBlock, container, write } from './boxes.js';
import { CRANES, QUAY_Y, SHIP } from './port-plan.js';

const STEEL = paint(0xd8dcd6);
const DARK_STEEL = paint(0x9fa8a6);
const HOUSE = paint(0xc8512f);
const GLASS = paint(0x2f4650);
const RED_LAMP = paint(0xff5a3c);
const LAMP = paint(0xffe9b8);
const HULL = paint(0x24435a);
const HULL_LOW = paint(0x8a3328);
const DECK = paint(0x7c6a58);
const SHIP_WHITE = paint(0xe9e6dc);

const HIGH_M = 32;
const LEG = 9;
const OUT_M = 40;

/** One crane over its rails, the water towards +z. */
function crane(b: PlaceBuilder, isUp: boolean): void {
  const legs = [-LEG, LEG];
  for (const x of legs) {
    for (const z of legs) {
      strut(b, [x, 1, z], [x, HIGH_M, z], 1.3, STEEL);
      b.box(x, 0, z, 1.6, 1.3, 5, IRON);
    }
    strut(b, [x, 13, -LEG], [x, 13, LEG], 1.1, STEEL);
    strut(b, [x, 13, -LEG], [x, HIGH_M, LEG], 0.6, DARK_STEEL);
    strut(b, [x, HIGH_M, -LEG], [x, HIGH_M, LEG], 1.1, STEEL);
    // The mast over the front legs, which carries the boom.
    strut(b, [x, HIGH_M, LEG], [x * 0.35, HIGH_M + 16, LEG - 2], 0.9, STEEL);
    strut(b, [x * 0.35, HIGH_M + 16, LEG - 2], [x * 0.6, HIGH_M, -LEG], 0.5, DARK_STEEL);
  }
  for (const [y, z] of [[13, -LEG], [13, LEG], [HIGH_M, -LEG], [HIGH_M, LEG]] as const)
    strut(b, [-LEG, y, z], [LEG, y, z], 1.1, STEEL); // prettier-ignore
  strut(b, [-3.2, HIGH_M + 16, LEG - 2], [3.2, HIGH_M + 16, LEG - 2], 0.9, STEEL);
  const rise = isUp ? 1.32 : 0;
  const boom = (x: number, out: number, up = 0): Point => [
    x,
    HIGH_M + 1 + Math.sin(rise) * out + Math.cos(rise) * up,
    LEG + 1 + Math.cos(rise) * out - Math.sin(rise) * up,
  ];
  for (const x of [-2.4, 2.4]) {
    strut(b, [x, HIGH_M + 1, -26], [x, HIGH_M + 1, LEG + 1], 1.2, STEEL);
    strut(b, boom(x, 0), boom(x, OUT_M), 1.1, STEEL);
    for (const out of [15, OUT_M - 3])
      strut(b, [x * 1.2, HIGH_M + 16, LEG - 2], boom(x, out), 0.25, DARK_STEEL, 3);
    strut(b, [x * 1.2, HIGH_M + 16, LEG - 2], [x, HIGH_M + 1, -24], 0.25, DARK_STEEL, 3);
  }
  for (let out = 2; out <= OUT_M; out += 7.6) strut(b, boom(-2.4, out), boom(2.4, out), 0.5, DARK_STEEL, 3); // prettier-ignore
  b.box(0, HIGH_M + 1.4, -17, 6.4, 4.4, 9, HOUSE);
  b.shining(() => {
    for (const at of [[-3, HIGH_M + 16.8, LEG - 2], boom(0, OUT_M + 0.8)] as const)
      ball(b, at[0], at[1], at[2], [0.4, 0.4, 0.4], RED_LAMP, 5, 3);
    for (const x of legs) b.box(x, 12, 0, 0.7, 0.35, 1.8, LAMP);
  });
  if (isUp) return;
  // The driver's glass box, and a container on its way.
  const z = 24;
  b.box(0, HIGH_M - 2.6, z - 5, 2.6, 2.4, 2.8, STEEL, GLASS);
  for (const [x, dz] of [[-2, -0.8], [2, -0.8], [-2, 0.8], [2, 0.8]] as const)
    strut(b, [x, 21.4, z + dz], [x * 0.7, HIGH_M + 0.6, z + dz], 0.12, IRON, 3); // prettier-ignore
  b.box(0, 21, z, 11.8, 0.45, 2.2, HOUSE);
  container(b, 0, 18.3, z, 2);
}

/** Half as wide as the ship so far from its middle, as a share: full, then fine at the bow. */
const FORM = [[-1, 0.78], [-0.9, 0.95], [-0.6, 1], [0.55, 1], [0.78, 0.8], [0.92, 0.42], [1, 0.02]] as const; // prettier-ignore
const DECK_Y = 7;
const sheer = (t: number): number => DECK_Y + Math.max(0, t - 0.55) * 6;

function* ship(b: PlaceBuilder, yard: Laid, roll: () => number, solids: Blocker[]): Building<void> {
  const [half, wide] = [SHIP.longM / 2, SHIP.wideM / 2];
  const { x: cx, z: cz } = SHIP;
  const at = (n: number, side: number, y: number, slim = 1): Point => {
    const [t, w] = FORM[n]!;
    return [cx + t * half * (y < 2 && t > 0.7 ? 0.97 : 1), y, cz + side * w * wide * slim];
  };
  for (let n = 1; n < FORM.length; n += 1) {
    const [p, q] = [n - 1, n];
    const [py, qy] = [sheer(FORM[p]![0]), sheer(FORM[q]![0])];
    for (const s of [1, -1]) {
      const [a, c] = s === 1 ? [p, q] : [q, p];
      const [ay, cy] = s === 1 ? [py, qy] : [qy, py];
      b.quad(at(a, s, -2, 0.9), at(c, s, -2, 0.9), at(c, s, 1.6), at(a, s, 1.6), HULL_LOW);
      b.quad(at(a, s, 1.6), at(c, s, 1.6), at(c, s, cy), at(a, s, ay), HULL);
    }
    b.quad(at(p, 1, py - 0.9), at(q, 1, qy - 0.9), at(q, -1, qy - 0.9), at(p, -1, py - 0.9), DECK);
    const [x0, x1] = [cx + FORM[p]![0] * half, cx + FORM[q]![0] * half];
    const w = Math.max(FORM[p]![1], FORM[q]![1]) * wide;
    solids.push(yard.solid(x0, cz - w, x1, cz + w, qy));
  }
  b.quad(at(0, -1, -2, 0.9), at(0, 1, -2, 0.9), at(0, 1, DECK_Y), at(0, -1, DECK_Y), HULL);
  yield;
  for (const x of [-34, 32]) {
    boxBlock(b, yard, [cx + x, cz, DECK_Y, DECK_Y], roll, [], 4);
    yield;
  }
  // The house at the stern, where it can see over the boxes.
  const x = cx - half + 13;
  b.box(x, DECK_Y - 1, cz, 11, 15, 19, SHIP_WHITE);
  for (const y of [3, 6, 9]) b.box(x, DECK_Y + y, cz, 11.1, 0.9, 16, GLASS);
  b.box(x + 1, DECK_Y + 14, cz, 7, 3, 25, SHIP_WHITE);
  b.box(x + 1.1, DECK_Y + 15, cz, 7, 1.2, 24.4, GLASS);
  b.box(x - 7.5, DECK_Y - 1, cz, 4, 15, 6, HULL);
  b.shining(() => {
    for (const z of [-6, 0, 6]) b.box(x + 5.6, DECK_Y + 11.6, cz + z, 0.3, 0.5, 1.2, LAMP);
  });
  // Its name is on the side the quay reads.
  b.at(cx + half * 0.42, 0, cz - wide, Math.PI, () => { write(b, 'EVER LATE', 3.6, 0.06, 2); }); // prettier-ignore
  b.at(cx - half * 0.3, 0, cz + wide, 0, () => { write(b, 'EVER LATE', 3.4, 0.06, 2.4); }); // prettier-ignore
}

/** Drawn on the axes of the yard. */
export function* quay(b: PlaceBuilder, yard: Laid, roll: () => number, solids: Blocker[]): Building<void> {
  for (const [x, z, isUp] of CRANES) {
    b.at(x, QUAY_Y - 0.1, z, 0, () => { crane(b, isUp); });
    for (const dx of [-LEG, LEG])
      for (const dz of [-LEG, LEG])
        solids.push(yard.solid(x + dx - 0.9, z + dz - 2.6, x + dx + 0.9, z + dz + 2.6, HIGH_M));
    yield;
  }
  for (const z of [-LEG, LEG]) b.box(16, QUAY_Y - 0.1, z - 14, 260, 0.16, 0.2, IRON);
  // Something for the ship to rub along and to be tied to.
  for (let x = -110; x <= 150; x += 20) {
    b.box(x, -1.5, 1.2, 0.8, 2.5, 0.8, DARK_WOOD);
    b.tin(x + 8, QUAY_Y, -1.6, 0.3, 0.42, 0.7, IRON, { sides: 6 });
    solids.push(yard.solid(x + 7.6, -2, x + 8.4, -1.2, QUAY_Y + 0.7));
  }
  yield* ship(b, yard, roll, solids);
} // prettier-ignore
