/**
 * What stands on Civic Center, thing by thing: a clipped plane tree, a flagpole, a lantern, a pillar
 * of light, the monument, the playground, a market stall.
 *
 * Each stands on `y = 0` and is laid out in the plan of City Hall: `x` runs along the axis from the
 * dome towards Market Street, and `-z` towards McAllister. The number that goes with a colour is how
 * much a thing shines by itself at night.
 */

import type { BufferGeometry } from 'three';

import { Shape, type Point, type Size } from '../world/sf-furniture-shapes.js';

const BARK = 0x9a8f7c;
const NAVY = 0x26324f;
const WHITE = 0xe9e7e0;
const GILT = 0xd2a13c;
const GRANITE = 0xb9b4a8;
const GRANITE_DARK = 0x9c978c;
const BRONZE = 0x4c5b4e;
const LAMPLIGHT = 0xffe7b8;
const WOOD = 0x9a7148;
const BURIED_M = 0.7;
/** What `render/city-shader.ts` reads as a trunk. */
const TRUNK = -1;

/** Of the corners of {@link pollardTree}, the leaves, which come first. */
export const POLLARD_LEAVES = 120;

/**
 * Cut back to the same knuckles every winter: a short thick trunk, four arms that go out rather than
 * up, and the year's leaves in a flat cushion on top.
 */
export function pollardTree(): BufferGeometry {
  const tree = new Shape();
  tree.leaves([0.6, 3.95, 0.35], [1.45, 0.72, 1.4], 0x6c8440, 0.6);
  tree.leaves([-0.6, 4.05, -0.3], [1.4, 0.75, 1.45], 0x64793a, 0.6);
  tree.post([0, -BURIED_M, 0], [0.04, 2.5, 0.02], 0.2, 0.15, 5, BARK, TRUNK);
  for (const [x, y, z] of [
    [1.15, 3.35, 0.4],
    [-0.45, 3.4, 1.1],
    [-1.1, 3.3, -0.45],
    [0.5, 3.45, -1.05],
  ] as const) {
    tree.post([0.04, 2.35, 0.02], [x, y, z], 0.11, 0.09, 3, BARK, TRUNK);
  }
  return tree.build('sway');
}

/** A white pole with a gilt ball. The flag is `civic/flags.ts`. */
export function flagpole(highM: number): BufferGeometry {
  const pole = new Shape();
  const thick = 0.05 + highM * 0.0045;
  pole.post([0, -BURIED_M, 0], [0, 0.75, 0], thick * 2.1, thick * 2.1, 6, WHITE);
  pole.post([0, 0.75, 0], [0, 0.8, 0], thick * 2.1, 0, 6, WHITE);
  pole.post([0, 0.75, 0], [0, highM, 0], thick, thick * 0.55, 6, WHITE);
  ball(pole, [0, highM + 0.13, 0], 0.17, 6, GILT, 0.2);
  return pole.build('lamp');
}

/** Something round, in three bands. */
function ball(
  shape: Shape,
  [x, y, z]: Point,
  radius: number,
  sides: number,
  hex: number,
  glow: number,
): void {
  const at = (turn: number): Point => [x, y - Math.cos(turn) * radius, z];
  const wide = (turn: number): number => Math.sin(turn) * radius;
  const cuts = [0, 0.95, Math.PI / 2, 2.2, Math.PI];
  for (let i = 1; i < cuts.length; i += 1) {
    const [a, b] = [cuts[i - 1] ?? 0, cuts[i] ?? 0];
    shape.post(at(a), at(b), wide(a), wide(b), sides, hex, glow);
  }
}

/** The navy posts of the plaza, with a lantern in a crown. */
export function lantern(): BufferGeometry {
  const lamp = new Shape();
  lamp.post([0, -BURIED_M, 0], [0, 0.28, 0], 0.3, 0.27, 8, NAVY);
  lamp.post([0, 0.28, 0], [0, 0.95, 0], 0.27, 0.12, 8, NAVY);
  lamp.post([0, 0.95, 0], [0, 4.5, 0], 0.095, 0.075, 6, NAVY);
  lamp.post([0, 4.5, 0], [0, 4.72, 0], 0.08, 0.2, 6, NAVY);
  lamp.post([0, 4.72, 0], [0, 5.3, 0], 0.17, 0.27, 6, LAMPLIGHT, 1.7);
  lamp.post([0, 5.3, 0], [0, 5.4, 0], 0.34, 0.34, 6, NAVY);
  lamp.post([0, 5.4, 0], [0, 5.7, 0], 0.34, 0.03, 6, NAVY);
  return lamp.build('lamp');
}

/** UN Plaza's: a square pillar of granite with the moon on it. */
export function pillarOfLight(): BufferGeometry {
  const pillar = new Shape();
  pillar.box([0, 2.3, 0], [0.4, 3, 0.4], GRANITE);
  pillar.box([0, 5.38, 0], [0.3, 0.08, 0.3], 0x3d3f42);
  ball(pillar, [0, 5.98, 0], 0.56, 10, 0xfff3dc, 1.5);
  pillar.post([0, 5.95, 0], [0, 6.02, 0], 0.58, 0.58, 10, 0x4a4c4f);
  return pillar.build('lamp');
}

export function hedge(longM: number): BufferGeometry {
  const row = new Shape();
  row.box([longM / 2, 0.2, 0], [longM / 2, 0.75, 0.42], 0x4d6335);
  return row.build('lamp');
}

/** Somebody in bronze, from the hem up. `scale` 1 is as tall as a person. */
function figure(shape: Shape, [x, y, z]: Point, scale: number, hex: number): void {
  const at = (dx: number, dy: number, dz: number): Point => [
    x + dx * scale,
    y + dy * scale,
    z + dz * scale,
  ];
  shape.post(at(0, 0, 0), at(0, 0.95, 0), 0.34 * scale, 0.2 * scale, 6, hex);
  shape.post(at(0, 0.95, 0), at(0, 1.45, 0), 0.2 * scale, 0.25 * scale, 6, hex);
  shape.post(at(0, 1.45, 0), at(0, 1.55, 0), 0.25 * scale, 0.07 * scale, 6, hex);
  ball(shape, at(0, 1.7, 0), 0.14 * scale, 6, hex, 0);
}

export const MONUMENT_STEPS = Object.freeze([
  { half: 4.6, topM: 0.18 },
  { half: 3.9, topM: 0.48 },
  { half: 3.2, topM: 0.78 },
] as const);

/** The Pioneer Monument: Eureka on her column, and four piers with their groups round her. */
export function monument(): BufferGeometry {
  const stone = new Shape();
  MONUMENT_STEPS.forEach(({ half, topM }, i) => {
    stone.box([0, topM - 0.33, 0], [half, 0.33, half], i === 1 ? GRANITE_DARK : GRANITE);
  });
  stone.box([0, 2.2, 0], [1.75, 1.6, 1.75], GRANITE);
  stone.box([0, 3.95, 0], [2, 0.18, 2], GRANITE_DARK);
  stone.post([0, 4.1, 0], [0, 8.1, 0], 1.25, 1.1, 12, GRANITE);
  stone.post([0, 6.9, 0], [0, 7.3, 0], 1.27, 1.27, 12, BRONZE);
  stone.post([0, 8.1, 0], [0, 8.5, 0], 1.1, 1.5, 12, GRANITE_DARK);
  stone.post([0, 8.5, 0], [0, 8.6, 0], 1.5, 0, 12, GRANITE);
  figure(stone, [0, 8.55, 0], 2, BRONZE);
  stone.post([0.75, 8.6, 0.2], [0.75, 13, 0.2], 0.05, 0.03, 4, BRONZE);
  stone.post([-0.3, 11.3, 0.1], [-0.95, 10.6, 0.3], 0.13, 0.1, 4, BRONZE);
  stone.post([-1, 10.2, 0.3], [-1, 10.35, 0.35], 0.5, 0.5, 8, BRONZE);
  for (const [x, z] of [
    [4, 0],
    [-4, 0],
    [0, 4],
    [0, -4],
  ] as const) {
    stone.box([x, 1.1, z], [0.85, 1.6, 0.85], GRANITE);
    stone.box([x, 2.75, z], [1, 0.1, 1], GRANITE_DARK);
    figure(stone, [x + 0.3, 2.85, z - 0.25], 1.15, BRONZE);
    figure(stone, [x - 0.35, 2.85, z + 0.2], 0.95, BRONZE);
  }
  return stone.build('lamp');
}

/** Bolívar on his horse, which has two feet in the air. */
export function rider(): BufferGeometry {
  const statue = new Shape();
  statue.box([0, 1.2, 0], [1.5, 1.6, 0.8], GRANITE);
  statue.box([0, 2.85, 0], [1.65, 0.1, 0.95], GRANITE_DARK);
  const at = (x: number, y: number, z = 0): Point => [x, y + 2.95, z];
  // He looks down the mall towards the dome.
  statue.post(at(0.85, 1.15), at(-0.6, 1.95), 0.42, 0.45, 7, BRONZE);
  statue.post(at(0.85, 1.15), at(1.1, 1.05), 0.42, 0, 7, BRONZE);
  statue.post(at(-0.6, 1.95), at(-1.15, 2.85), 0.42, 0.2, 6, BRONZE);
  statue.post(at(-1.05, 2.95), at(-1.6, 2.6), 0.24, 0.12, 5, BRONZE);
  for (const z of [-0.22, 0.22]) {
    statue.post(at(0.8, 1.1, z), at(0.95, 0, z), 0.2, 0.09, 5, BRONZE);
    statue.post(at(-0.6, 1.8, z), at(-1.25, 1.25, z), 0.14, 0.09, 4, BRONZE);
    statue.post(at(-1.25, 1.25, z), at(-1, 0.75, z), 0.09, 0.07, 4, BRONZE);
    statue.post(at(0, 2, z), at(-0.25, 1.3, z * 2.1), 0.13, 0.08, 4, BRONZE);
  }
  statue.post(at(1.05, 1.4), at(1.45, 0.5), 0.14, 0.04, 4, BRONZE);
  statue.post(at(0.1, 1.9), at(0, 2.85), 0.26, 0.24, 6, BRONZE);
  statue.post(at(0, 2.6, 0.1), at(-0.6, 3.15, 0.35), 0.08, 0.06, 4, BRONZE);
  ball(statue, at(-0.02, 3.08), 0.17, 6, BRONZE, 0);
  return statue.build('lamp');
}

/** Lincoln in his chair, looking over the street at the plaza. */
export function lincoln(): BufferGeometry {
  const statue = new Shape();
  statue.box([0, 0.5, 0], [0.95, 1.1, 0.95], GRANITE);
  statue.box([0, 1.65, 0], [1.05, 0.08, 1.05], GRANITE_DARK);
  statue.box([-0.35, 2.3, 0], [0.4, 0.6, 0.5], BRONZE);
  statue.box([-0.7, 2.9, 0], [0.1, 0.7, 0.5], BRONZE);
  statue.box([0.2, 2.75, 0.2], [0.42, 0.12, 0.13], BRONZE);
  statue.box([0.2, 2.75, -0.2], [0.42, 0.12, 0.13], BRONZE);
  statue.box([0.55, 2.25, 0.2], [0.12, 0.5, 0.12], BRONZE);
  statue.box([0.55, 2.25, -0.2], [0.12, 0.5, 0.12], BRONZE);
  statue.post([-0.35, 2.75, 0], [-0.4, 3.65, 0], 0.3, 0.33, 6, BRONZE);
  statue.post([-0.4, 3.65, 0], [-0.4, 3.75, 0], 0.33, 0.1, 6, BRONZE);
  ball(statue, [-0.36, 3.98, 0], 0.22, 7, BRONZE, 0);
  return statue.build('lamp');
}

/** A glass box under a thin roof, lit from inside. */
export function kiosk([halfLong, halfDeep]: readonly [number, number]): BufferGeometry {
  const box = new Shape();
  box.box([0, 0, 0], [halfLong, 0.5, halfDeep], GRANITE_DARK);
  box.box([0, 1.6, 0], [halfLong - 0.12, 1.15, halfDeep - 0.12], 0x7f979c, 0.75);
  box.box([0, 3, 0], [halfLong + 0.9, 0.14, halfDeep + 0.9], WHITE);
  const count = Math.round(halfLong);
  for (let i = 0; i <= count; i += 1) {
    const x = -halfLong + 0.08 + ((halfLong - 0.08) * 2 * i) / count;
    for (const z of [-halfDeep + 0.06, halfDeep - 0.06]) {
      box.box([x, 1.65, z], [0.06, 1.25, 0.06], NAVY);
    }
  }
  return box.build('lamp');
}

const CROPS: readonly number[] = Object.freeze([
  0xd8622b, 0x5f8f3a, 0xc23b32, 0xe0b23c, 0x7a4a7d, 0x8fae4b,
]);
const AWNINGS: readonly number[] = Object.freeze([0xe8e4da, 0x3f7a5c, 0xe8e4da, 0xc8553d]);

/** A tent, and crates of what is in season. Its front is towards `+z`. */
export function stall(which: number): BufferGeometry {
  const tent = new Shape();
  const cloth = AWNINGS[which % AWNINGS.length] ?? WHITE;
  for (const x of [-1.45, 1.45]) {
    for (const z of [-1.4, 1.4]) tent.post([x, -0.3, z], [x, 2.3, z], 0.03, 0.03, 3, 0xb9bcbd);
  }
  const top: Point = [0, 3.15, 0];
  const eave = (x: number, z: number, y = 2.3): Point => [x * 1.55, y, z * 1.5];
  const round = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ] as const;
  round.forEach(([x, z], i) => {
    const [nx, nz] = round[(i + 1) % 4] ?? [0, 0];
    tent.triangle([eave(x, z), eave(nx, nz), top], cloth, 0.12, i % 2 === 0 ? 1 : 0.92);
    tent.triangle([eave(nx, nz), eave(x, z), top], cloth, 0.3, 0.8);
    tent.quad(eave(x, z, 2.02), eave(nx, nz, 2.02), eave(nx, nz), eave(x, z), cloth);
    tent.quad(eave(nx, nz, 2.02), eave(x, z, 2.02), eave(x, z), eave(nx, nz), cloth);
  });
  tent.box([0, 0.36, 0.75], [1.35, 0.4, 0.42], WOOD);
  for (let i = 0; i < 4; i += 1) {
    const crop = CROPS[(which * 2 + i) % CROPS.length] ?? 0xffffff;
    const x = -1.02 + i * 0.68;
    tent.box([x, 0.86, 0.78], [0.31, 0.11, 0.37], 0xb58a59);
    tent.leaves([x, 0.97, 0.78], [0.29, 0.14, 0.34], crop, 0);
  }
  return tent.build('lamp');
}

/** Three hills of rubber to run over, in the playground. */
export const HILLS = Object.freeze([
  { x: 6.4, z: -4, r: 2.3, hex: 0x4aa3c7 },
  { x: 7.2, z: 0.6, r: 1.7, hex: 0x7fc0a4 },
  { x: 6.2, z: 4.4, r: 2, hex: 0xe3b23c },
] as const);

/** How high the rubber is, that far from the middle of a hill. */
export function hillAt(r: number, awayM: number): number {
  const out = awayM / r;
  if (out > 1.05) return 0;
  if (out > 0.8) return ((1.05 - out) / 0.25) * r * 0.22;
  return out > 0.4 ? r * (0.22 + ((0.8 - out) / 0.4) * 0.12) : r * 0.355;
}

/** What the children of the Tenderloin have: a net to climb, a tower with a slide, swings, hills. */
export function playground(): BufferGeometry {
  const play = new Shape();
  const bar = (from: Point, to: Point, thick: number, hex: number): void =>
    play.post(from, to, thick, thick, 4, hex);
  const block = (at: Point, half: Size, hex: number): void => play.box(at, half, hex);

  // The net: rings of rope on eight ropes, up to a mast.
  const mast: Point = [-1.5, 6.2, -10.5];
  const [mx, , mz] = mast;
  bar([mx, -BURIED_M, mz], mast, 0.09, 0xd9572f);
  const ring = (turn: number, radius: number, y: number): Point => [
    mx + Math.sin((turn * Math.PI) / 3) * radius,
    y,
    mz + Math.cos((turn * Math.PI) / 3) * radius,
  ];
  for (let i = 0; i < 6; i += 1) {
    play.post(ring(i, 4.2, 0), mast, 0.035, 0.03, 3, 0x2f5f8f);
    for (const share of [0.22, 0.44, 0.66, 0.84]) {
      const y = 6.2 * share;
      play.post(
        ring(i, 4.2 * (1 - share), y),
        ring(i + 1, 4.2 * (1 - share), y),
        0.03,
        0.03,
        3,
        0x2f5f8f,
      );
    }
  }

  // The tower, and the slide out of it.
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) bar([x, -BURIED_M, z + 0.5], [x, 3.9, z + 0.5], 0.09, 0xe3b23c);
  }
  block([0, 2, 0.5], [1.05, 0.07, 1.05], 0x3c8c8a);
  play.post([0, 3.8, 0.5], [0, 5.3, 0.5], 1.75, 0, 6, 0xd9572f);
  for (const x of [-1, 1]) block([x, 2.45, 0.5], [0.05, 0.4, 0.95], 0x3c8c8a);
  for (let rung = 0; rung < 6; rung += 1) {
    bar([-0.4, 0.3 + rung * 0.33, -0.6], [0.4, 0.3 + rung * 0.33, -0.6], 0.03, 0xe3b23c);
  }
  const run: readonly (readonly [number, number])[] = [
    [1.5, 2.05],
    [2.5, 1.45],
    [3.6, 0.7],
    [4.5, 0.35],
    [5.1, 0.32],
  ];
  run.slice(1).forEach(([z, y], i) => {
    const [z0, y0] = run[i] ?? [0, 0];
    play.quad([-0.35, y0, z0], [-0.35, y, z], [0.35, y, z], [0.35, y0, z0], 0x4aa3c7);
    play.quad([0.35, y0, z0], [0.35, y, z], [-0.35, y, z], [-0.35, y0, z0], 0x3a86a6);
    for (const x of [-0.38, 0.38]) bar([x, y0 + 0.14, z0], [x, y + 0.14, z], 0.05, 0x2f7391);
  });

  // Two swings, one of them still going.
  for (const x of [-2.4, 2.4]) {
    for (const z of [-0.9, 0.9]) bar([x, -BURIED_M, 9.5 + z], [x, 2.6, 9.5], 0.06, 0x3c8c8a);
  }
  bar([-2.45, 2.6, 9.5], [2.45, 2.6, 9.5], 0.06, 0x3c8c8a);
  for (const [x, swung] of [
    [-1.1, 0],
    [1.1, 0.75],
  ] as const) {
    const seatY = 0.5 + swung * swung * 0.28;
    for (const side of [-0.24, 0.24]) {
      bar([x + side, 2.6, 9.5], [x + side, seatY, 9.5 + swung], 0.015, 0x8d9294);
    }
    block([x, seatY, 9.5 + swung], [0.28, 0.03, 0.13], 0x2b2d30);
  }

  for (const { x, z, r, hex } of HILLS) {
    play.post([x, -0.4, z], [x, r * 0.22, z], r * 1.05, r * 0.8, 10, hex);
    play.post([x, r * 0.22, z], [x, r * 0.34, z], r * 0.8, r * 0.4, 10, hex);
    play.post([x, r * 0.34, z], [x, r * 0.37, z], r * 0.4, 0, 10, hex);
  }
  return play.build('lamp');
}
