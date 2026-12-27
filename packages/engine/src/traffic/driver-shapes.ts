/**
 * Who sits behind the wheel. A handful of people, each modelled once from the hips up with a
 * face like everybody else in the city has: drawn eyes with a white and an iris, brows, a nose,
 * a mouth, ears and hair.
 *
 * They are pieces of their own and not part of the car, so any of them can sit in any car, and
 * two cars of one kind have two drivers in them. Each comes twice: calm, and out of patience.
 */

import { Color } from 'three';

import { HAIR_COLOURS, SKIN_COLOURS } from '../character/look.js';
import { Shape, type Point } from './shape.js';
import type { VehicleKind } from './vehicles.js';

const EYE_WHITE = new Color(0xf7f4ee);
const PUPIL = new Color(0x2a1d18);
const MOUTH = new Color(0x7d3b35);
const TEETH = new Color(0xf3efe6);
const LENS = new Color(0x15181d);
const GLOVE = new Color(0x24272d);
const HELMET_VENT = new Color(0x3a3f48);

type Hair = 'short' | 'side-part' | 'buzz' | 'bob' | 'long' | 'bun' | 'afro' | 'cap' | 'bald';

interface Person {
  readonly skin: string;
  readonly hair: Hair;
  readonly hairColour: string;
  readonly shirt: number;
  readonly hasBeard?: boolean;
  readonly glasses?: 'clear' | 'dark';
  /** The cap or the helmet, where there is one. */
  readonly hat?: number;
}

const [PALE, FAIR, TAN, OLIVE, BRONZE, BROWN, DEEP, DARKEST] = SKIN_COLOURS;
const [BLACK, ESPRESSO, CHESTNUT, COPPER, BLOND, GREY, PINK, TEAL] = HAIR_COLOURS;

const PEOPLE: readonly Person[] = Object.freeze([
  { skin: FAIR, hair: 'short', hairColour: ESPRESSO, shirt: 0x3f6ea5 },
  { skin: BROWN, hair: 'afro', hairColour: BLACK, shirt: 0xe0a63c },
  { skin: PALE, hair: 'long', hairColour: COPPER, shirt: 0x5b8a63 },
  { skin: OLIVE, hair: 'cap', hairColour: BLACK, shirt: 0xb9473f, hat: 0x2d4a73, hasBeard: true },
  { skin: TAN, hair: 'bun', hairColour: BLACK, shirt: 0xd8d3c6, glasses: 'clear' },
  { skin: DEEP, hair: 'buzz', hairColour: BLACK, shirt: 0x7a5aa0 },
  { skin: FAIR, hair: 'side-part', hairColour: BLOND, shirt: 0x34383f, glasses: 'dark' },
  { skin: BRONZE, hair: 'bob', hairColour: CHESTNUT, shirt: 0xcf6a7e },
  { skin: PALE, hair: 'bald', hairColour: GREY, shirt: 0x8a6f52, hasBeard: true },
  { skin: DARKEST, hair: 'long', hairColour: BLACK, shirt: 0x3f938c },
  { skin: TAN, hair: 'bob', hairColour: PINK, shirt: 0x3a3d47 },
  { skin: OLIVE, hair: 'side-part', hairColour: GREY, shirt: 0x9fb4c8 },
]);

const RIDERS: readonly Person[] = Object.freeze([
  { skin: FAIR, hair: 'short', hairColour: ESPRESSO, shirt: 0, hat: 0xf2f2ee, glasses: 'dark' },
  { skin: BROWN, hair: 'short', hairColour: BLACK, shirt: 0, hat: 0xd9503f, hasBeard: true },
  { skin: OLIVE, hair: 'long', hairColour: CHESTNUT, shirt: 0, hat: 0x3c4450 },
  { skin: PALE, hair: 'long', hairColour: TEAL, shirt: 0, hat: 0xe8c84a, glasses: 'clear' },
  { skin: DEEP, hair: 'short', hairColour: BLACK, shirt: 0, hat: 0xf2f2ee },
  { skin: TAN, hair: 'bun', hairColour: BLACK, shirt: 0, hat: 0x4f9fd0 },
]);

const SIDES = 8;

/** Half width and half depth of the head at a height above the hips. */
const RINGS: readonly (readonly [y: number, x: number, z: number, forwards: number])[] = [
  [0.232, 0.05, 0.05, 0.03],
  [0.262, 0.088, 0.092, 0.012],
  [0.33, 0.112, 0.112, 0],
  [0.435, 0.11, 0.112, 0],
  [0.49, 0.086, 0.09, 0],
  [0.51, 0.05, 0.05, 0],
];
/** Where the flat of the face is, eyes to mouth. */
const FACE_Z = 0.112;

/** Eight corners of a rounded square, the first two at the front: a face needs a flat to be on. */
function corner(i: number, x: number, z: number): readonly [number, number] {
  const flat = 0.62;
  const spots = [
    [flat, 1],
    [-flat, 1],
    [-1, flat],
    [-1, -flat],
    [-flat, -1],
    [flat, -1],
    [1, -flat],
    [1, flat],
  ] as const;
  const [sx, sz] = spots[i % SIDES] ?? spots[0];
  return [sx * x, sz * z];
}

function skull(shape: Shape, skin: Color): void {
  const at = (ring: number, i: number): Point => {
    const [y, x, z, forwards] = RINGS[ring] ?? [0, 0, 0, 0];
    const [px, pz] = corner(i, x, z);
    return [px, y, pz + forwards];
  };
  shape.around([0, 0.36, 0]);
  for (let ring = 1; ring < RINGS.length; ring += 1) {
    for (let i = 0; i < SIDES; i += 1) {
      shape.face([at(ring - 1, i), at(ring - 1, i + 1), at(ring, i + 1), at(ring, i)], skin);
    }
  }
}

/** A flat patch on the face, a hair in front of it. */
function patch(
  shape: Shape,
  points: readonly (readonly [number, number])[],
  colour: Color,
  proud = 0.002,
): void {
  shape.around([0, 0.36, -1]);
  shape.face(
    points.map(([x, y]): Point => [x, y, FACE_Z + proud]),
    colour,
  );
}

const slab = (
  x: number,
  y: number,
  w: number,
  h: number,
  tilt = 0,
): readonly (readonly [number, number])[] => [
  [x - w, y - h - tilt],
  [x + w, y - h + tilt],
  [x + w, y + h + tilt],
  [x - w, y + h - tilt],
];

function features(shape: Shape, person: Person, skin: Color, hair: Color, isAngry: boolean): void {
  const shade = skin.clone().multiplyScalar(0.8);
  const brow = hair.clone().lerp(PUPIL, 0.45);
  for (const side of [-1, 1]) {
    const x = 0.042 * side;
    const lid = isAngry ? 0.012 : 0.0185;
    if (person.glasses !== 'dark') {
      patch(shape, slab(x, 0.378, 0.0225, lid), EYE_WHITE);
      patch(shape, slab(x, 0.378, 0.0115, Math.min(lid, 0.0135)), PUPIL, 0.004);
    } else {
      patch(shape, slab(x, 0.378, 0.034, 0.022), LENS, 0.006);
    }
    if (person.glasses === 'clear') {
      for (const up of [-1, 1])
        patch(shape, slab(x, 0.378 + up * 0.027, 0.034, 0.0035), LENS, 0.007);
      for (const out of [-1, 1])
        patch(shape, slab(x + out * 0.033, 0.378, 0.0035, 0.027), LENS, 0.007);
    }
    // Down in the middle is how anybody across the street can tell.
    patch(
      shape,
      slab(x, isAngry ? 0.408 : 0.417, 0.028, 0.0065, (isAngry ? 0.012 : -0.003) * side),
      brow,
      0.008,
    );
    shape.box([0.114 * side, 0.368, -0.006], [0.024, 0.052, 0.034], shade);
  }
  if (person.glasses !== undefined) patch(shape, slab(0, 0.382, 0.012, 0.004), LENS, 0.007);
  // The nose: a wedge, so that there is one from the side as well.
  const tip: Point = [0, 0.33, FACE_Z + 0.032];
  const root: Point = [0, 0.375, FACE_Z];
  shape.around([0, 0.35, 0]);
  shape.face([root, [0.018, 0.322, FACE_Z], tip], skin);
  shape.face([root, [-0.018, 0.322, FACE_Z], tip], shade);
  shape.face([[0.018, 0.322, FACE_Z], [-0.018, 0.322, FACE_Z], tip], shade);
  if (person.hasBeard === true) {
    const [ring] = [RINGS[1]];
    const jaw = ring?.[2] ?? 0;
    shape.box([0, 0.262, jaw * 0.45 + 0.018], [0.178, 0.062, 0.122], hair, 0, 1.14);
    patch(shape, slab(0, 0.312, 0.034, 0.0055), hair, 0.006);
  }
  // Below the wedge, and in front of the beard if there is one.
  const lip = person.hasBeard === true ? 0.014 : 0.003;
  if (isAngry) {
    patch(shape, slab(0, 0.29, 0.034, 0.0165), MOUTH, lip);
    patch(shape, slab(0, 0.2985, 0.028, 0.006), TEETH, lip + 0.002);
  } else {
    patch(
      shape,
      [
        [-0.032, 0.298],
        [-0.016, 0.288],
        [0.016, 0.288],
        [0.032, 0.298],
        [0.016, 0.296],
        [-0.016, 0.296],
      ],
      MOUTH,
      lip,
    );
  }
}

/** How low the hair hangs at each of the eight corners, and how thick it is. */
const CUTS: Readonly<
  Record<Exclude<Hair, 'bald'>, { front: number; side: number; back: number; thick: number }>
> = Object.freeze({
  buzz: { front: 0.448, side: 0.395, back: 0.31, thick: 1.05 },
  short: { front: 0.446, side: 0.39, back: 0.285, thick: 1.14 },
  'side-part': { front: 0.44, side: 0.39, back: 0.285, thick: 1.17 },
  bob: { front: 0.442, side: 0.262, back: 0.235, thick: 1.24 },
  long: { front: 0.445, side: 0.3, back: 0.12, thick: 1.2 },
  bun: { front: 0.452, side: 0.392, back: 0.29, thick: 1.09 },
  afro: { front: 0.436, side: 0.33, back: 0.26, thick: 1.42 },
  cap: { front: 0.44, side: 0.4, back: 0.33, thick: 1.13 },
});

function shell(
  shape: Shape,
  cut: { front: number; side: number; back: number; thick: number },
  colour: Color,
  crownY: number,
): void {
  const half = 0.112;
  const low = [cut.front, cut.front, cut.side, cut.back, cut.back, cut.back, cut.back, cut.side];
  const ring = (i: number, scale: number, y: number): Point => {
    const [x, z] = corner(i, half * scale, half * scale);
    return [x, y, z - 0.004];
  };
  const { thick } = cut;
  const top = 0.72;
  shape.around([0, 0.36, 0]);
  for (let i = 0; i < SIDES; i += 1) {
    const next = (i + 1) % SIDES;
    const a = low[i] ?? 0;
    const b = low[next] ?? 0;
    shape.face(
      [ring(i, thick, a), ring(next, thick, b), ring(next, thick, 0.462), ring(i, thick, 0.462)],
      colour,
    );
    shape.face(
      [
        ring(i, thick, 0.462),
        ring(next, thick, 0.462),
        ring(next, thick * top, crownY),
        ring(i, thick * top, crownY),
      ],
      colour,
    );
  }
  shape.around([0, 0, 0]);
  shape.face(
    [...Array(SIDES).keys()].map((i) => ring(i, thick * top, crownY)),
    colour,
  );
  // The edge underneath, which is what is seen of a fringe from the pavement.
  shape.around([0, 1, 0]);
  const dark = colour.clone().multiplyScalar(0.7);
  for (let i = 0; i < SIDES; i += 1) {
    const next = (i + 1) % SIDES;
    const a = low[i] ?? 0;
    const b = low[next] ?? 0;
    shape.face(
      [ring(i, thick, a), ring(next, thick, b), ring(next, 0.8, b), ring(i, 0.8, a)],
      dark,
    );
  }
}

function hairOf(shape: Shape, person: Person, colour: Color): void {
  if (person.hair === 'bald') return;
  if (person.hair === 'cap') {
    const cloth = new Color(person.hat ?? 0x2d4a73);
    shape.box([0, 0.36, -0.085], [0.2, 0.12, 0.07], colour);
    shell(shape, CUTS.cap, cloth, 0.52);
    shape.box([0, 0.447, 0.165], [0.17, 0.014, 0.12], cloth.clone().multiplyScalar(0.8));
    return;
  }
  shell(shape, CUTS[person.hair], colour, person.hair === 'afro' ? 0.535 : 0.525);
  if (person.hair === 'bun') shape.box([0, 0.45, -0.155], [0.1, 0.1, 0.09], colour, 0, 0.8);
  if (person.hair === 'side-part')
    shape.box([0.03, 0.49, 0.085], [0.17, 0.05, 0.08], colour, 0, 0.75);
}

function head(shape: Shape, person: Person, isAngry: boolean): void {
  const skin = new Color(person.skin);
  const hair = new Color(person.hairColour);
  skull(shape, skin);
  features(shape, person, skin, hair, isAngry);
  hairOf(shape, person, hair);
}

/**
 * A driver, hips at the origin, facing forwards, with both hands on a wheel 0.42 m ahead.
 * Short enough to sit under the roof of the lowest car there is.
 */
function driver(person: Person, isAngry: boolean): Shape {
  const shape = new Shape();
  const skin = new Color(person.skin);
  const shirt = new Color(person.shirt);
  shape.box([0, 0.1, -0.02], [0.4, 0.24, 0.2], shirt, 0, 0.82);
  shape.box([0, 0.225, 0], [0.1, 0.07, 0.1], skin);
  for (const side of [-1, 1]) {
    const elbow: Point = [0.24 * side, 0.05, 0.16];
    shape.bar([0.19 * side, 0.17, 0], elbow, 0.09, shirt);
    shape.bar(elbow, [0.13 * side, 0.13, 0.37], 0.062, skin);
    shape.box([0.13 * side, 0.145, 0.395], [0.06, 0.075, 0.07], skin);
  }
  head(shape, person, isAngry);
  return shape;
}

/** The head and hands of somebody on a bicycle, in the bicycle's own space. */
function cyclistHead(person: Person): Shape {
  const shape = new Shape();
  const skin = new Color(person.skin);
  const hair = new Color(person.hairColour);
  const hat = new Color(person.hat ?? 0xf2f2ee);
  skull(shape, skin);
  features(shape, person, skin, hair, false);
  if (person.hair === 'long') shape.box([0, 0.27, -0.125], [0.17, 0.26, 0.06], hair, 0, 1.1);
  else shape.box([0, 0.34, -0.09], [0.19, 0.12, 0.06], hair);
  if (person.hair === 'bun') shape.box([0, 0.3, -0.15], [0.08, 0.08, 0.07], hair);
  shell(shape, { front: 0.446, side: 0.42, back: 0.385, thick: 1.26 }, hat, 0.56);
  for (const x of [-0.045, 0.045]) shape.box([x, 0.545, 0], [0.022, 0.04, 0.17], HELMET_VENT);
  // The strap, down past the ears.
  for (const side of [-1, 1]) {
    shape.bar([0.113 * side, 0.43, 0.03], [0.07 * side, 0.242, 0.05], 0.014, LENS);
  }
  shape.box([0, 0.2, -0.01], [0.09, 0.1, 0.09], skin);
  const placed = new Shape();
  placed.add(shape, [0, 1.27, 0.1]);
  for (const side of [-1, 1]) placed.box([0.2 * side, 1.02, 0.38], [0.075, 0.07, 0.09], GLOVE);
  return placed;
}

export interface DriverShapes {
  /** One of each person behind a wheel, hips at the origin. */
  readonly calm: readonly Shape[];
  /** The same people, in the same order, who have had enough. */
  readonly angry: readonly Shape[];
  /** Heads and hands for the bicycles. */
  readonly riders: readonly Shape[];
}

export function createDriverShapes(): DriverShapes {
  return {
    calm: PEOPLE.map((person) => driver(person, false)),
    angry: PEOPLE.map((person) => driver(person, true)),
    riders: RIDERS.map(cyclistHead),
  };
}

/** Which of so many people is in this one. Neighbours in the list are not neighbours in the street. */
export function personIn(
  car: { readonly id: number; readonly look: number },
  count: number,
): number {
  return Math.abs(Math.imul(car.id + 1, 7) + car.look * 5) % Math.max(1, count);
}

/** Where the driver's hips are, in the vehicle's own space. `null` where nobody is driving. */
export const SEATS: Readonly<Record<VehicleKind, Point | null>> = Object.freeze({
  waymore: null,
  sedan: [0.38, 0.89, -0.31],
  hatch: [0.38, 0.92, -0.41],
  pickup: [0.38, 1.09, 0.32],
  van: [0.38, 1.22, 1],
  truck: [0.38, 1.45, 2],
  bus: [0.38, 1.2, 4.2],
  cyclist: [0, 0, 0],
});
