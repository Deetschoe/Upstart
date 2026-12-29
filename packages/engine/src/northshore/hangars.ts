/**
 * The big sheds of the old airfield: a high nave with a lower aisle on either side, white tin and
 * red roofs. The one by the bridge has its doors open.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { ball, layOut, strut } from '../sights/shapes.js';
import { DARK, IRON, lay, patch, WARM, WHITE } from '../wharf/decking.js';
import type { Spot2 } from '../wharf/wharf-plan.js';
import type { Blocker } from '../world/blockers.js';
import { board, bays, drain, painted, stringLights } from './kit.js';
import { ART, SCREENS } from './north-art.js';
import { HANGAR_Y, HANGARS, type HangarPlan } from './shore-plan.js';

const SKIN: Paint = painted(ART.tin, 0xeee8d8);
const INSIDE: Paint = painted(ART.tin, 0xd9cfb8);
const ROOF: Paint = painted(ART.tin, 0xc2513a);
/** Lifted above white, because nothing but the floor lights it and it would hang there dark. */
const UNDER: Paint = Object.freeze({ ...painted(ART.tin, 0xe6f6bc), glow: 1.45 });
const TRIM: Paint = Object.freeze({ hex: 0x51635c });
const FLOOR: Paint = Object.freeze({ hex: 0xd5cab4 });
/** The same under its own lamps: far over white, for the night that falls on it is dark and blue. */
const FLOOR_LIT: Paint = Object.freeze({ hex: 0xffc478, glow: 3.4 });
const INSIDE_LIT: Paint = Object.freeze({ ...painted(ART.tin, 0xf2f0a8), glow: 1.5 });

/** Heights and half widths of the cut through one of them. */
export function cutOf({ wide, high }: HangarPlan) {
  const half = wide / 2;
  const nave = half * 0.56;
  return {
    half,
    nave,
    eaves: high * 0.62,
    aisle: high * 0.92,
    clere: high * 1.12,
    ridge: high * 1.12 + nave * 0.46,
    door: high * 0.8,
  };
}

/** Two slopes, one on either side, from `out` in to `into`; seen from above or from below. */
function slopes(
  b: PlaceBuilder,
  half: number,
  out: number,
  into: number,
  low: number,
  up: number,
  tileM: number,
  paint: Paint,
  isUnder = false,
): void {
  for (const yaw of [Math.PI / 2, -Math.PI / 2])
    b.at(0, 0, 0, yaw, () => {
      if (isUnder) {
        b.quad([-half, up, into], [half, up, into], [half, low, out], [-half, low, out], paint);
        return;
      }
      const ring: Spot2[] = [[-half, out], [half, out], [half, into], [-half, into]]; // prettier-ignore
      drain(lay(b, ring, tileM, paint, (_, z) => low + ((up - low) * (out - z)) / (out - into)));
    });
}

/** The end of a shed as its cut has it, with or without a hole for the doors. */
function gable(b: PlaceBuilder, plan: HangarPlan, paint: Paint, isInside: boolean): void {
  const { half, nave, eaves, aisle, clere, ridge, door } = cutOf(plan);
  const TILE = 4;
  const wall = (corners: readonly [Point, Point, Point, Point], w: number, h: number): void => {
    patch(b, corners, w / TILE, h / TILE, paint);
  };
  wall([[-half, 0, 0], [-nave, 0, 0], [-nave, aisle, 0], [-half, eaves, 0]], half - nave, eaves); // prettier-ignore
  wall(
    [
      [nave, 0, 0],
      [half, 0, 0],
      [half, eaves, 0],
      [nave, aisle, 0],
    ],
    half - nave,
    eaves,
  );
  const from = isInside ? 0 : door;
  wall([[-nave, from, 0], [nave, from, 0], [nave, clere, 0], [-nave, clere, 0]], nave * 2, clere - from); // prettier-ignore
  b.triangle([-nave, clere, 0], [nave, clere, 0], [0, ridge, 0], paint);
}

export function hangar(
  b: PlaceBuilder,
  plan: HangarPlan,
  y: number,
  isOpen: boolean,
  night: boolean,
): void {
  // prettier-ignore
  const { half, nave, eaves, aisle, clere, ridge, door } = cutOf(plan);
  const long = plan.deep / 2;
  const glass = [painted(ART.sash), painted(ART.sashLit)] as const;
  b.at(plan.x, y, plan.z, plan.yawRad, () => {
    for (const [yaw, isFront] of [
      [0, true],
      [Math.PI, false],
    ] as const)
      // prettier-ignore
      b.at(0, 0, 0, yaw, () => {
        b.at(0, 0, long, 0, () => {
          gable(b, plan, SKIN, !isFront);
          const aside = (half + nave) / 2;
          for (const s of [-1, 1])
            bays(b, eaves * 0.3, 0.05, [s * aside - (half - nave) * 0.36, s * aside + (half - nave) * 0.36], eaves * 0.5, 4, glass, () => night); // prettier-ignore
          if (!isFront) return;
          b.box(0, door, 0.16, nave * 2 + 1, 0.4, 0.3, TRIM);
          b.box(0, -0.02, 2.6, nave * 2 + 2, 0.06, 5.2, { hex: 0xb7b0a2 });
          if (isOpen) {
            // The leaves are pushed aside, one behind the other.
            for (const s of [-1, 1])
              for (let i = 0; i < 3; i += 1) leaf(b, s * (nave + 1.6 - i * 0.8), 0.7 - i * 0.18, door);
          } else for (let i = 0; i < 6; i += 1) leaf(b, ((i + 0.5) / 6 - 0.5) * nave * 2, 0.1, door, nave / 3); // prettier-ignore
        });
      });
    for (const s of [1, -1])
      b.at(0, 0, 0, (s * Math.PI) / 2, () => {
        patch(b, [[-long, 0, half], [long, 0, half], [long, eaves, half], [-long, eaves, half]], (long * 2) / 4, eaves / 4, SKIN); // prettier-ignore
        bays(b, eaves * 0.32, half + 0.05, [-long + 2, long - 2], eaves * 0.5, 5.4, glass, (i) => night && (isOpen || i % 3 === 1)); // prettier-ignore
        bays(b, aisle, nave, [-long, long], clere - aisle, 6, [painted(ART.clerestory), painted(ART.clerestoryLit)], () => night && isOpen); // prettier-ignore
      });
    slopes(b, long + 0.5, half + 0.5, nave, eaves - 0.1, aisle, 6, ROOF);
    slopes(b, long + 0.6, nave + 0.6, 0, clere - 0.12, ridge, 6, ROOF);
    slopes(b, long + 0.5, half + 0.5, nave, eaves - 0.16, aisle - 0.06, 6, UNDER, true);
    slopes(b, long + 0.6, nave + 0.6, 0, clere - 0.18, ridge - 0.06, 6, UNDER, true);
    for (const z of [-long * 0.5, 0, long * 0.5]) {
      b.tin(0, ridge - 0.2, z, 0.5, 0.42, 0.9, IRON, { sides: 6 });
    }
    if (isOpen) floorOfTheHangar(b, plan, night);
  });
}

/** One of the sliding doors: glass above, boards below. */
function leaf(b: PlaceBuilder, x: number, z: number, high: number, wide = 3): void {
  b.box(x, 0.05, z, wide - 0.06, high - 0.1, 0.1, TRIM);
  b.panel(x, high * 0.44, z + 0.07, wide - 0.5, high * 0.46, painted(ART.sash));
  b.panel(x, 0.3, z + 0.07, wide - 0.5, high * 0.36, { hex: 0x677a72 });
}

// -- Inside the open one ---------------------------------------------------------------------------

const BENCHES: readonly (readonly [x: number, z: number])[] = [
  [-6.2, 9],
  [6.2, 9],
  [-6.2, -3],
  [6.2, -3],
];

function floorOfTheHangar(b: PlaceBuilder, plan: HangarPlan, night: boolean): void {
  const { half, nave, eaves, aisle, clere, door } = cutOf(plan);
  const long = plan.deep / 2;
  const walls = night ? INSIDE_LIT : INSIDE;
  const [w, l] = [half - 0.12, long - 0.1];
  b.quad([-w, 0.03, l], [w, 0.03, l], [w, 0.03, -l], [-w, 0.03, -l], night ? FLOOR_LIT : FLOOR);
  for (const x of [-nave + 0.4, nave - 0.4])
    b.quad([x - 0.08, 0.04, l], [x + 0.08, 0.04, l], [x + 0.08, 0.04, -l], [x - 0.08, 0.04, -l], { hex: 0xe5b23a }); // prettier-ignore
  // The walls from within.
  b.at(0, 0, -long + 0.1, 0, () => {
    gable(b, plan, walls, true);
  });
  for (const s of [1, -1])
    b.at(-s * w, 0, 0, (s * Math.PI) / 2, () => {
      patch(b, [[-long, 0, 0], [long, 0, 0], [long, eaves, 0], [-long, eaves, 0]], (long * 2) / 4, eaves / 4, walls); // prettier-ignore
      b.shining(() => {
        for (let i = 0; i < 7; i += 1)
          b.panel((i - 3) * 6.4, eaves * 0.34, 0.05, 4.6, eaves * 0.46, painted(night ? ART.sash : ART.sashLit, 0xf6f1e2)); // prettier-ignore
      });
    });
  // The band of glass between the two roofs: the sky by day.
  for (const s of [1, -1])
    b.at(-s * (nave - 0.03), 0, 0, (s * Math.PI) / 2, () => {
      const pane = painted(night ? ART.clerestory : ART.clerestoryLit, 0xf6f1e2);
      const build = (): void =>
        bays(b, aisle - 0.1, 0, [-long, long], clere - aisle + 0.1, 6, [pane, pane], () => false);
      if (night) build();
      else b.shining(build);
    });
  b.at(0, 0, long - 0.1, Math.PI, () => {
    const out: Paint = walls;
    for (const s of [-1, 1]) {
      const [x0, x1] = s < 0 ? [-half, -nave] : [nave, half];
      const [y0, y1] = s < 0 ? [eaves, aisle] : [aisle, eaves];
      b.quad([x0, 0, 0], [x1, 0, 0], [x1, y1, 0], [x0, y0, 0], out);
    }
    b.quad([-nave, door, 0], [nave, door, 0], [nave, clere, 0], [-nave, clere, 0], out);
  });
  // Posts and trusses, and a lamp under every one of them.
  const steel: Paint = { hex: 0x5c7069 };
  for (let i = 0; i < 6; i += 1) {
    const z = (i / 5 - 0.5) * (long * 2 - 6);
    for (const s of [-1, 1]) {
      b.box(s * nave, 0, z, 0.3, aisle, 0.3, steel);
      strut(b, [s * nave, aisle - 1.8, z], [s * (nave - 1.9), clere - 0.4, z], 0.16, steel, 3);
    }
    b.box(0, clere - 0.45, z, nave * 2, 0.22, 0.2, steel);
    for (const x of [-nave * 0.5, nave * 0.5]) {
      b.tin(x, clere - 1.15, z, 0.62, 0.2, 0.5, DARK, { sides: 7 });
      b.shining(() => {
        b.tin(x, clere - 1.22, z, 0.5, 0.5, 0.1, WARM, { sides: 7, under: WARM });
      });
    }
  }
  stringLights(b, [-nave, door - 0.5, long - 0.6], [nave, door - 0.5, long - 0.6], 0.7);
  b.at(0, clere - 1.1, long + 0.16, 0, () => {
    board(b, 0, 0.1, 0.12, 9.6, 1.8, ART.hangar, night);
  });
  for (const [i, [x, z]] of BENCHES.entries()) workbench(b, x, z, i);
  boatOnTrestles(b, 0, 3);
  glider(b, 0, clere - 2.6, -11);
  // Crates, against the back wall.
  for (const [x, up, hex] of [
    [-4.5, 0, 0xb98a55],
    [-3.1, 0, 0xc79a62],
    [-3.8, 1.2, 0xa87a49],
    [4.2, 0, 0x3a6f8f],
    [4.2, 1.2, 0xd9843a],
  ] as const)
    // prettier-ignore
    b.box(x, up + 0.03, -long + 2, 1.3, 1.15, 1.3, { hex });
}

function workbench(b: PlaceBuilder, x: number, z: number, seed: number): void {
  b.at(x, 0.03, z, 0, () => {
    b.box(0, 0.86, 0, 1.5, 0.08, 5.6, { hex: 0xc99c68 });
    for (const s of [-2.6, 2.6]) b.box(0, 0, s, 1.2, 0.86, 0.12, IRON);
    for (let i = 0; i < 3; i += 1) {
      const at = (i - 1) * 1.8;
      b.box(0.1, 0.94, at, 0.06, 0.52, 0.78, DARK);
      b.at(0.1, 0.94, at, Math.PI / 2, () => {
        b.shining(() => {
          b.panel(0, 0.05, 0.05, 0.7, 0.42, painted(SCREENS[(seed + i) % 4] ?? ART.slide));
        });
      });
      b.box(-0.4, 0.94, at + 0.7, 0.3, 0.16 + 0.1 * ((seed + i) % 3), 0.34, {
        hex: [0xd9423a, 0x2f8fa0, 0xe5b23a, 0x6c5aa8][(seed + i) % 4] ?? 0xd9423a,
      });
    }
  });
}

/** A small boat without anybody in it, half built: orange below, open above, a mast for its eyes. */
function boatOnTrestles(b: PlaceBuilder, x: number, z: number): void {
  const hull: Paint = { hex: 0xe8762c };
  b.at(x, 0.03, z, 0.18, () => {
    for (const s of [-1.6, 1.4]) {
      b.box(0, 0.7, s, 2.1, 0.12, 0.16, { hex: 0xb98a55 });
      for (const t of [-0.85, 0.85])
        for (const u of [-0.3, 0.3]) strut(b, [t, 0, s + u], [t, 0.72, s], 0.09, { hex: 0xb98a55 }, 3); // prettier-ignore
    }
    const at = (side: number, up: number, on: number): Point => [side, up, on];
    const [keel, rim] = [0.82, 1.55];
    for (const s of [-1, 1]) {
      const quad = (p: Point, q: Point, r: Point, t: Point, paint: Paint): void => {
        if (s > 0) b.quad(p, q, r, t, paint);
        else b.quad(q, p, t, r, paint);
      };
      quad(at(s * 0.35, keel, 1.4), at(s * 0.35, keel, -2.8), at(s * 0.95, rim, -2.8), at(s * 0.95, rim, 1.4), hull); // prettier-ignore
      quad(at(0, keel + 0.3, 3.1), at(s * 0.35, keel, 1.4), at(s * 0.95, rim, 1.4), at(0, rim + 0.2, 3.3), hull); // prettier-ignore
    }
    b.quad([-0.95, rim, -2.8], [-0.35, keel, -2.8], [0.35, keel, -2.8], [0.95, rim, -2.8], hull);
    b.quad([-0.95, rim, 1.4], [0.95, rim, 1.4], [0.95, rim, -2.8], [-0.95, rim, -2.8], { hex: 0xf1ede0 }); // prettier-ignore
    b.triangle([-0.95, rim, 1.4], [0, rim + 0.2, 3.3], [0.95, rim, 1.4], { hex: 0xf1ede0 });
    b.triangle([0.95, rim, 1.4], [0, rim + 0.2, 3.3], [-0.95, rim, 1.4], { hex: 0xf1ede0 });
    b.box(0, rim, -1, 1.1, 0.5, 1.5, { hex: 0x2f4048 });
    b.tin(0, rim + 0.5, -1.2, 0.06, 0.05, 1.5, WHITE, { sides: 5 });
    ball(b, 0, rim + 2.1, -1.2, [0.2, 0.17, 0.2], WHITE, 6, 4);
  });
}

/** Somebody's wings, hung from the roof: the shed was built for them. */
function glider(b: PlaceBuilder, x: number, y: number, z: number): void {
  const cloth: Paint = { hex: 0xf2ead4 };
  const red: Paint = { hex: 0xc4392c };
  b.at(x, y, z, 0.5, () => {
    ball(b, 0, 0, 0.6, [0.42, 0.45, 2.6], cloth, 7, 6);
    b.box(0, 0.42, 0.9, 13.5, 0.12, 1.25, cloth);
    for (const s of [-1, 1]) b.box(s * 6.1, 0.43, 0.9, 1.1, 0.13, 1.27, red);
    strut(b, [0, 0, -1.2], [0, 0.25, -4.4], 0.22, cloth);
    b.box(0, 0.25, -4.3, 3.1, 0.08, 0.8, cloth);
    b.box(0, 0.25, -4.4, 0.08, 1.2, 0.85, red);
    for (const s of [-3.4, 3.4]) strut(b, [s, 0.5, 0.9], [s, 2.2, 0.9], 0.04, DARK, 3);
  });
}

// -- What one runs into ----------------------------------------------------------------------------

export function hangarSolids(heights: readonly number[]): Blocker[] {
  return HANGARS.flatMap((plan, i) => {
    const { solid } = layOut({ x: plan.x, y: heights[i] ?? HANGAR_Y, z: plan.z }, plan.yawRad);
    const [w, l] = [plan.wide / 2, plan.deep / 2];
    if (i > 0) return [solid(-w, -l, w, l + 0.2, 9)];
    const { nave } = cutOf(plan);
    return [
      solid(-w - 0.2, -l, -w + 0.2, l, 9),
      solid(w - 0.2, -l, w + 0.2, l, 9),
      solid(-w, -l - 0.2, w, -l + 0.2, 9),
      solid(-w, l - 0.2, -nave + 0.4, l + 0.8, 9),
      solid(nave - 0.4, l - 0.2, w, l + 0.8, 9),
      ...BENCHES.map(([x, z]) => solid(x - 0.8, z - 2.9, x + 0.8, z + 2.9, 1.5)),
      solid(-1.1, 0.2, 1.1, 5.8, 2.2),
      solid(-5.3, -l, 5.1, -l + 2.8, 2.4),
    ];
  });
}

const [open] = HANGARS;
const opened = layOut({ x: open.x, y: HANGAR_Y, z: open.z }, open.yawRad);
/** A place on the floor of the open one, z towards its doors. */
export const inHangar = (x: number, z: number): Spot2 => {
  const [cx, cz] = opened.out(x, z);
  return [cx, cz];
};
export const hangarFloor = (x: number, z: number): number | null => {
  const [px, pz] = opened.into(x, z);
  const l = open.deep / 2;
  return Math.abs(px) < open.wide / 2 && pz > -l && pz < l + 5 ? HANGAR_Y + 0.03 : null;
};
