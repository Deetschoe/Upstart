/** The cargo line beside Cargo Way, and a train on it that waits for its papers. */

import { DARK_WOOD, IRON, paint } from '../park/parts.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { outlined } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { container, write } from './boxes.js';
import { along, lengthOf, RAILS, TRAIN } from './port-plan.js';
import { wheel, type GroundAt } from './yard.js';

const BED = [paint(0x8b857a), paint(0x7d776c)] as const;
const STEEL = paint(0x9c9a94);
const LIVERY = paint(0x2f5a46);
const STRIPE = paint(0xd9a63a);
const GLASS = paint(0x2f4650);
const LAMP = paint(0xffe9b8);
const GREY = paint(0x7f8585);

const STEP_M = 5;
const GAUGE = 0.75;
const BED_M = 0.14;

/** Engine: a long narrow hood with a cab behind its nose, towards +z. */
function engine(b: PlaceBuilder): void {
  b.box(0, 0.95, 0, 2.7, 0.35, 14.6, IRON);
  b.box(0, 1.3, -2.2, 1.9, 2.3, 9.6, LIVERY);
  b.box(0, 3.6, -2.4, 1.3, 0.3, 6, GREY);
  b.box(0, 1.3, 4, 2.7, 2.9, 2.6, LIVERY);
  b.box(0, 1.3, 6.2, 1.9, 1.4, 1.9, LIVERY);
  b.box(0, 1.75, -2.2, 1.96, 0.3, 9.62, STRIPE);
  b.box(0, 1.75, 6.2, 1.96, 0.3, 1.92, STRIPE);
  b.box(0, 3, 4, 2.76, 0.75, 1.5, GLASS);
  b.box(0, 3, 4, 2, 0.75, 2.66, GLASS);
  b.shining(() => { b.box(0, 3.95, 5.32, 0.6, 0.22, 0.1, LAMP); }); // prettier-ignore
  for (const s of [1, -1] as const)
    for (const z of [-5.6, -3.6, 3.6, 5.6]) wheel(b, s * GAUGE, 0.5, z, 0.48, 0.2, s);
}

/** A flat wagon with a box on it, or an open one for scrap. */
function wagon(b: PlaceBuilder, n: number): void {
  for (const s of [1, -1] as const)
    for (const z of [-5.2, 5.2]) wheel(b, s * GAUGE, 0.45, z, 0.43, 0.2, s);
  if (n % 4 === 3) {
    b.box(0, 0.9, 0, 2.7, 1.9, 13.4, GREY, STRIPE);
    for (let z = -6; z <= 6; z += 2) b.box(0, 1, z, 2.86, 1.7, 0.16, IRON);
    return;
  }
  b.box(0, 0.8, 0, 2.6, 0.3, 14, IRON);
  b.at(0, 1.1, 0, Math.PI / 2, () => {
    container(b, 0, 0, 0, n * 3 + 1);
    if (n !== 4) return;
    for (const turn of [0, Math.PI])
      b.at(0, 0, 0, turn, () => { write(b, 'THIS WAY UP, WE THINK', 1.1, 1.26, 0.42); }); // prettier-ignore
  });
}

export function* cargoRail(b: PlaceBuilder, groundAt: GroundAt, solids: Blocker[]): Building<void> {
  const long = lengthOf(RAILS);
  /** A point beside the middle of the track, over the ground there. */
  const beside = (metres: number, side: number, up: number): Point => {
    const { x, z, yawRad } = along(RAILS, metres);
    const y = Math.max(...[-1.4, 0, 1.4].map((off) => groundAt(x + Math.cos(yawRad) * off, z - Math.sin(yawRad) * off))); // prettier-ignore
    return [x + Math.cos(yawRad) * side, y + up, z - Math.sin(yawRad) * side];
  };
  const steps = Math.floor(long / STEP_M);
  for (let n = 0; n < steps; n += 1) {
    const [from, to] = [n * STEP_M, (n + 1) * STEP_M];
    const strip = (a: number, c: number, upA: number, upC: number, wears = BED[n % 2]!): void => {
      b.quad(beside(from, a, upA), beside(from, c, upC), beside(to, c, upC), beside(to, a, upA), wears); // prettier-ignore
    };
    strip(1.5, -1.5, BED_M, BED_M);
    strip(2.3, 1.5, -0.25, BED_M);
    strip(-1.5, -2.3, BED_M, -0.25);
    for (const rail of [-GAUGE, GAUGE]) {
      strip(rail + 0.05, rail - 0.05, BED_M + 0.16, BED_M + 0.16, STEEL);
      strip(rail + 0.05, rail + 0.05, BED_M, BED_M + 0.16, IRON);
      strip(rail - 0.05, rail - 0.05, BED_M + 0.16, BED_M, IRON);
    }
    for (let k = 0; k < STEP_M; k += 1) {
      const [x, y, z] = beside(from + k, 0, BED_M - 0.08);
      b.at(x, y, z, along(RAILS, from + k).yawRad, () => { b.box(0, 0, 0, 2.5, 0.12, 0.28, DARK_WOOD); }); // prettier-ignore
    }
    if (n % 12 === 11) yield;
  }
  for (let n = 0; n <= TRAIN.cars; n += 1) {
    const at = TRAIN.fromM + n * TRAIN.carM;
    const [x, y, z] = beside(at, 0, BED_M + 0.16);
    const { yawRad } = along(RAILS, at);
    b.at(x, y, z, yawRad, () => {
      if (n === TRAIN.cars) engine(b);
      else wagon(b, n);
    });
    const [s, c] = [Math.sin(yawRad), Math.cos(yawRad)];
    const corner = (across: number, on: number): readonly [number, number] => [
      x + c * across + s * on,
      z - s * across + c * on,
    ];
    solids.push(outlined([corner(-1.4, 7.7), corner(1.4, 7.7), corner(1.4, -7.7), corner(-1.4, -7.7)], y + 4)); // prettier-ignore
    if (n % 3 === 2) yield;
  }
}
