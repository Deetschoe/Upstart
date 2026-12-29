/**
 * Everything people have with them: phones, a dog, crates of records, a suitcase.
 *
 * One instanced mesh of one soft box. A dog is nine of them and a phone is one, so whoever is
 * about, it stays a single draw on the material the people themselves are drawn with.
 */

import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type Material,
} from 'three';

import type { Companion } from './person.js';
import type { Gesture } from './pose.js';
import { WHITE_SPOT } from './people-paint.js';

export const KIT_ID = 'people-kit';
export const KIT_CAPACITY = 160;

/** A unit cube with its edges taken off, so nothing people carry has a razor for a corner. */
export function softBox(bevel = 0.09): BufferGeometry {
  const positions: number[] = [];
  const inner = 0.5 - bevel;
  const corner = (x: number, y: number, z: number, axis: number): Vector3 =>
    new Vector3(
      x * (axis === 0 ? 0.5 : inner),
      y * (axis === 1 ? 0.5 : inner),
      z * (axis === 2 ? 0.5 : inner),
    );
  const centre = new Vector3();
  const ab = new Vector3();
  const ac = new Vector3();
  const triangle = (a: Vector3, b: Vector3, c: Vector3): void => {
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    centre.copy(a).add(b).add(c);
    // The shape is convex about the origin, so outwards is simply away from it.
    const outward = ab.cross(ac).dot(centre) > 0;
    for (const p of outward ? [a, b, c] : [a, c, b]) positions.push(p.x, p.y, p.z);
  };
  const quad = (a: Vector3, b: Vector3, c: Vector3, d: Vector3): void => {
    triangle(a, b, c);
    triangle(a, c, d);
  };
  const signs = [-1, 1] as const;
  for (const s of signs) {
    quad(corner(s, -1, -1, 0), corner(s, 1, -1, 0), corner(s, 1, 1, 0), corner(s, -1, 1, 0));
    quad(corner(-1, s, -1, 1), corner(1, s, -1, 1), corner(1, s, 1, 1), corner(-1, s, 1, 1));
    quad(corner(-1, -1, s, 2), corner(1, -1, s, 2), corner(1, 1, s, 2), corner(-1, 1, s, 2));
    for (const t of signs) {
      quad(corner(s, t, -1, 0), corner(s, t, 1, 0), corner(s, t, 1, 1), corner(s, t, -1, 1));
      quad(corner(s, -1, t, 0), corner(s, 1, t, 0), corner(s, 1, t, 2), corner(s, -1, t, 2));
      quad(corner(-1, s, t, 1), corner(1, s, t, 1), corner(1, s, t, 2), corner(-1, s, t, 2));
      for (const u of signs) triangle(corner(s, t, u, 0), corner(s, t, u, 1), corner(s, t, u, 2));
    }
  }
  const geometry = new BufferGeometry();
  const count = positions.length / 3;
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    'color',
    new Float32BufferAttribute(new Float32Array(count * 3).fill(1), 3),
  );
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      Array.from({ length: count * 2 }, (_, index) =>
        index % 2 === 0 ? WHITE_SPOT.u : WHITE_SPOT.v,
      ),
      2,
    ),
  );
  geometry.computeVertexNormals();
  return geometry;
}

/** Centre, size, colour, and a turn about x then y then z. */
export type Part = readonly [
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  colour: string,
  rx?: number,
  ry?: number,
  rz?: number,
];

const WOOD = '#b0814f';
const DARK_WOOD = '#7d5836';
const STEEL = '#8e98a6';
const RUBBER = '#23262d';

const crate = (x: number, z: number, ry: number): readonly Part[] => [
  [x, 0.03, z, 0.46, 0.04, 0.36, DARK_WOOD, 0, ry],
  [x, 0.17, z + 0.17, 0.46, 0.25, 0.03, WOOD, 0, ry],
  [x, 0.17, z - 0.17, 0.46, 0.25, 0.03, WOOD, 0, ry],
  [x + 0.22, 0.17, z, 0.03, 0.25, 0.34, WOOD, 0, ry],
  [x - 0.22, 0.17, z, 0.03, 0.25, 0.34, WOOD, 0, ry],
];

const plant = (x: number, z: number, tall: number, pot: string, leaf: string): readonly Part[] => [
  [x, 0.11, z, 0.24, 0.22, 0.24, pot],
  [x, 0.22, z, 0.27, 0.04, 0.27, pot],
  [x, 0.25 + tall * 0.4, z, 0.05, tall * 0.7, 0.05, '#5b7a45'],
  [x + 0.07, 0.3 + tall * 0.55, z + 0.03, 0.08, tall * 0.55, 0.16, leaf, 0.2, 0.5, -0.6],
  [x - 0.08, 0.28 + tall * 0.6, z, 0.08, tall * 0.6, 0.16, leaf, 0, -0.4, 0.55],
  [x, 0.32 + tall * 0.75, z - 0.06, 0.16, tall * 0.5, 0.07, leaf, -0.4, 0, 0.1],
];

/**
 * Xochi's wall, as far as she has got: Saint Pigeon, his halo and two clouds. Flat boxes a hair
 * in front of one another, on plaster that starts 0.82 m from where she stands.
 */
const MURAL: readonly Part[] = [
  [1.15, 1.45, 0.82, 3.1, 2.3, 0.04, '#e58aa0'],
  [1.15, 0.72, 0.812, 3.1, 0.84, 0.04, '#d0668a'],
  ...[0, 0.52, 1.05].map((turn): Part => [1.2, 1.95, 0.8, 0.86, 0.86, 0.04, '#f4c95a', 0, 0, turn]),
  [1.85, 1.02, 0.79, 0.62, 0.24, 0.04, '#5c6b86', 0, 0, -0.5],
  [1.35, 1.24, 0.785, 0.84, 0.56, 0.05, '#8c9bb5', 0, 0, -0.35],
  [1.45, 1.23, 0.77, 0.58, 0.3, 0.04, '#64748f', 0, 0, -0.5],
  [1.1, 1.55, 0.78, 0.3, 0.42, 0.05, '#3f9c8c', 0, 0, 0.25],
  [1.15, 1.9, 0.77, 0.36, 0.34, 0.05, '#8c9bb5', 0, 0, 0.1],
  [0.94, 1.87, 0.765, 0.17, 0.07, 0.05, '#e8a13c', 0, 0, 0.15],
  [1.1, 1.95, 0.745, 0.1, 0.1, 0.03, '#f7f1e1'],
  [1.09, 1.95, 0.732, 0.045, 0.045, 0.03, '#33262b'],
  [1.24, 0.84, 0.785, 0.05, 0.32, 0.04, '#e8703c'],
  [1.44, 0.84, 0.785, 0.05, 0.32, 0.04, '#e8703c'],
  [0.12, 2.3, 0.8, 0.62, 0.2, 0.04, '#f7e9e4'],
  [0.0, 2.2, 0.79, 0.4, 0.18, 0.04, '#f7e9e4'],
  [2.3, 2.1, 0.8, 0.5, 0.17, 0.04, '#f7e9e4'],
  // The line the boy with the crayon drew.
  [2.35, 0.5, 0.79, 0.3, 0.025, 0.04, '#3c5fa8', 0, 0, 0.3],
  [2.12, 0.5, 0.79, 0.22, 0.025, 0.04, '#3c5fa8', 0, 0, -0.5],
];

/** What stands on the pavement in front of somebody. x to their left, z ahead. */
export const WARES: Readonly<Record<'records' | 'plants' | 'paint' | 'stool', readonly Part[]>> =
  Object.freeze({
    records: [
      ...crate(-0.32, 0.86, 0),
      ...crate(0.32, 0.9, 0.12),
      ...['#d9573b', '#e9b23c', '#3c5fa8', '#e8e2d6', '#5b8f55'].map((colour, index): Part => [
        -0.32,
        0.22,
        0.72 + index * 0.065,
        0.36,
        0.33,
        0.02,
        colour,
        -0.2,
      ]),
      ...['#8a5aa8', '#e8e2d6', '#2f7f86', '#c98a8f'].map((colour, index): Part => [
        0.32,
        0.22,
        0.78 + index * 0.07,
        0.36,
        0.33,
        0.02,
        colour,
        -0.16,
        0.12,
      ]),
    ],
    plants: [
      [0.72, 0.2, 0.42, 0.5, 0.06, 1.0, WOOD],
      [0.72, 0.1, 0.05, 0.46, 0.18, 0.05, DARK_WOOD],
      [0.72, 0.1, 0.8, 0.46, 0.18, 0.05, DARK_WOOD],
      ...plant(0.72, 0.12, 0.42, '#c4714f', '#5f9a52').map(raise(0.23)),
      ...plant(0.72, 0.58, 0.3, '#e8e2d6', '#7fb069').map(raise(0.23)),
      ...plant(-0.7, 0.5, 0.75, '#3f6f8a', '#4c8a4e'),
      ...plant(-0.66, 0.02, 0.34, '#c4714f', '#8fbf62'),
    ],
    paint: [
      [0.5, 0.11, 0.3, 0.17, 0.22, 0.17, STEEL],
      [0.5, 0.225, 0.3, 0.14, 0.02, 0.14, '#e36f9c'],
      [0.74, 0.11, 0.12, 0.17, 0.22, 0.17, STEEL],
      [0.74, 0.225, 0.12, 0.14, 0.02, 0.14, '#e9b23c'],
      [0.66, 0.11, 0.46, 0.17, 0.22, 0.17, STEEL],
      [0.66, 0.225, 0.46, 0.14, 0.02, 0.14, '#2f9a96'],
      [0.32, 0.02, 0.5, 0.05, 0.03, 0.3, WOOD, 0, 0.6],
      ...MURAL,
    ],
    stool: [
      [0, 0.41, -0.02, 0.38, 0.06, 0.38, WOOD],
      [0.14, 0.2, 0.12, 0.05, 0.4, 0.05, DARK_WOOD],
      [-0.14, 0.2, 0.12, 0.05, 0.4, 0.05, DARK_WOOD],
      [0.14, 0.2, -0.16, 0.05, 0.4, 0.05, DARK_WOOD],
      [-0.14, 0.2, -0.16, 0.05, 0.4, 0.05, DARK_WOOD],
    ],
  });

function raise(by: number): (part: Part) => Part {
  return ([x, y, z, w, h, d, colour, rx = 0, ry = 0, rz = 0]) => [
    x,
    y + by,
    z,
    w * 0.8,
    h,
    d * 0.8,
    colour,
    rx,
    ry,
    rz,
  ];
}

/** Held in the right hand, whose fingers point along +y. */
export const PHONE: readonly Part[] = Object.freeze([
  [0, 0.11, 0.03, 0.075, 0.15, 0.014, RUBBER],
  [0, 0.11, 0.039, 0.064, 0.132, 0.004, '#9fd6ea'],
]);
export const BRUSH: readonly Part[] = Object.freeze([
  [0, 0.14, 0.03, 0.022, 0.24, 0.022, WOOD],
  [0, 0.28, 0.03, 0.05, 0.07, 0.03, '#e36f9c'],
]);

/** Long and thin, for pulling through a fish in one go. */
export const KNIFE: readonly Part[] = Object.freeze([
  [0, 0.1, 0.035, 0.026, 0.13, 0.03, WOOD],
  [0, 0.29, 0.045, 0.01, 0.27, 0.05, '#dfe7ec'],
]);

/** Six points of a cartoon star, standing up. For somebody who has just been hit. */
export const STAR: readonly Part[] = Object.freeze([
  [0, 0, 0, 0.13, 0.035, 0.03, '#ffd23f'],
  [0, 0, 0, 0.13, 0.035, 0.03, '#ffd23f', 0, 0, Math.PI / 3],
  [0, 0, 0, 0.13, 0.035, 0.03, '#ffd23f', 0, 0, -Math.PI / 3],
]);

type Carried = Exclude<Companion, 'dog'>;

const SILK = '#fbf7f0';
const SILK_SHADE = '#ebe3d8';
const PETAL = '#e79ab0';

/** What only shows while both hands are on it, and how those are then held. */
export const IN_HAND: Partial<Readonly<Record<Carried, Gesture>>> = Object.freeze({
  clipboard: 'carry',
  bouquet: 'carry',
  camera: 'photograph',
});

/** A square laid over itself turned by an eighth, which from any side is a round skirt. */
const hoop = (y: number, wide: number, tall: number, colour: string): readonly Part[] => [
  [0, y, 0, wide, tall, wide, colour],
  [0, y, 0, wide, tall, wide, colour, 0, Math.PI / 4],
];

/** What stays on them whatever their hands are doing. */
export const WORN: Partial<Readonly<Record<Carried, readonly Part[]>>> = Object.freeze({
  bouquet: [
    ...hoop(0.88, 0.36, 0.2, SILK),
    ...hoop(0.7, 0.48, 0.24, SILK),
    ...hoop(0.46, 0.62, 0.3, SILK),
    ...hoop(0.17, 0.78, 0.32, SILK),
    [0, 0.03, -0.5, 0.62, 0.05, 0.66, SILK_SHADE],
    [0, 1.38, -0.2, 0.34, 0.62, 0.035, SILK, 0.12],
    [0, 0.86, -0.27, 0.46, 0.6, 0.03, SILK, 0.1],
  ],
  buttonhole: [
    [0.12, 1.32, 0.155, 0.05, 0.05, 0.04, SILK],
    [0.12, 1.27, 0.15, 0.02, 0.06, 0.02, '#5f9a52'],
    [0, 1.42, 0.13, 0.11, 0.045, 0.04, '#7a2f45'],
  ],
  camera: [[0, 1.0, 0.16, 0.2, 0.1, 0.06, RUBBER]],
});

/** In front of the chest, or at their side, in the person's own frame. */
export const CARRIED: Readonly<Record<Carried, readonly Part[]>> = Object.freeze({
  bouquet: [
    [0.03, 1.0, 0.36, 0.05, 0.2, 0.05, '#5f9a52', 0.25],
    [0.03, 1.13, 0.38, 0.24, 0.12, 0.22, '#7fb069'],
    [-0.04, 1.2, 0.41, 0.12, 0.11, 0.12, PETAL],
    [0.1, 1.2, 0.4, 0.12, 0.11, 0.12, SILK],
    [0.03, 1.24, 0.34, 0.12, 0.11, 0.12, '#d8637f'],
    [0.03, 1.17, 0.47, 0.11, 0.1, 0.1, '#f4c9a8'],
  ],
  buttonhole: [],
  camera: [
    [0, 1.6, 0.33, 0.17, 0.12, 0.08, RUBBER],
    [0, 1.675, 0.33, 0.07, 0.04, 0.07, RUBBER],
    [0, 1.595, 0.42, 0.1, 0.1, 0.12, '#33373f'],
    [0, 1.595, 0.482, 0.075, 0.075, 0.01, '#8fb8d8'],
  ],
  clipboard: [
    [0.03, 1.14, 0.36, 0.24, 0.32, 0.018, DARK_WOOD, -0.85],
    [0.03, 1.152, 0.352, 0.2, 0.27, 0.01, '#f4f1e8', -0.85],
    [0.03, 1.245, 0.46, 0.09, 0.03, 0.03, STEEL, -0.85],
  ],
  suitcase: [
    [-0.42, 0.37, -0.12, 0.2, 0.52, 0.38, '#e36f9c'],
    [-0.42, 0.37, 0.075, 0.13, 0.4, 0.02, '#c4557f'],
    [-0.42, 0.79, -0.24, 0.02, 0.34, 0.02, STEEL],
    [-0.42, 0.79, -0.02, 0.02, 0.34, 0.02, STEEL],
    [-0.42, 0.96, -0.13, 0.03, 0.03, 0.26, RUBBER],
    [-0.42, 0.055, -0.26, 0.16, 0.1, 0.06, RUBBER],
    [-0.42, 0.055, 0.03, 0.16, 0.1, 0.06, RUBBER],
  ],
  skateboard: [
    [-0.5, 0.115, 0.12, 0.2, 0.022, 0.62, '#2f9a96'],
    [-0.5, 0.135, 0.46, 0.18, 0.02, 0.13, '#2f9a96', -0.42],
    [-0.5, 0.135, -0.22, 0.18, 0.02, 0.13, '#2f9a96', 0.42],
    [-0.5, 0.05, 0.32, 0.21, 0.07, 0.07, '#f2c14e'],
    [-0.5, 0.05, -0.08, 0.21, 0.07, 0.07, '#f2c14e'],
  ],
});

const FUR = '#c98f4e';
const FUR_DARK = '#8f6236';
const FUR_PALE = '#ead2aa';

/** A dog of no particular make. Legs and tail are moved by {@link Kit.dog}. */
const DOG: readonly Part[] = Object.freeze([
  [0, 0.37, 0, 0.19, 0.19, 0.46, FUR],
  [0, 0.33, 0.12, 0.17, 0.17, 0.2, FUR_PALE],
  [0, 0.5, 0.26, 0.12, 0.2, 0.14, FUR, 0.5],
  [0, 0.62, 0.34, 0.17, 0.16, 0.18, FUR],
  [0, 0.59, 0.46, 0.09, 0.08, 0.13, FUR_PALE],
  [0, 0.615, 0.525, 0.045, 0.035, 0.03, RUBBER],
  [0.085, 0.66, 0.3, 0.035, 0.13, 0.08, FUR_DARK, 0, 0, -0.35],
  [-0.085, 0.66, 0.3, 0.035, 0.13, 0.08, FUR_DARK, 0, 0, 0.35],
  [0.05, 0.655, 0.43, 0.022, 0.026, 0.012, RUBBER],
  [-0.05, 0.655, 0.43, 0.022, 0.026, 0.012, RUBBER],
  [0, 0.5, 0.25, 0.145, 0.035, 0.16, '#d9573b', 0.5],
]);

export interface Kit {
  begin(): void;
  /** Parts standing on the ground, turned to face `yaw`. */
  place(parts: readonly Part[], x: number, y: number, z: number, yaw: number): void;
  /** Parts in somebody's hand. */
  hold(parts: readonly Part[], hand: Matrix4): void;
  /** `stride` is how far it has walked; `wag` is 0..1. */
  dog(
    x: number,
    y: number,
    z: number,
    yaw: number,
    stride: number,
    wag: number,
    clock: number,
  ): void;
  /** A lead, a string: something thin between two points. */
  string(from: Vector3, to: Vector3, colour: string): void;
  end(): void;
  readonly mesh: InstancedMesh;
  readonly used: number;
  dispose(): void;
}

const UP = new Vector3(0, 1, 0);

export function createKit(material: Material): Kit {
  const mesh = new InstancedMesh(softBox(), material, KIT_CAPACITY);
  mesh.name = KIT_ID;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  // Its things are all over the street, and it is one draw either way.
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.count = 0;
  const colours = new Map<string, Color>();
  const base = new Matrix4();
  const part = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();
  const turn = new Quaternion();
  const euler = new Euler();
  const span = new Vector3();
  let used = 0;

  const colourOf = (hex: string): Color => {
    const known = colours.get(hex);
    if (known !== undefined) return known;
    const made = new Color(hex);
    colours.set(hex, made);
    return made;
  };
  // The attribute has to exist before the first draw, or the shader is compiled without it.
  mesh.setColorAt(0, colourOf('#ffffff'));
  mesh.instanceColor?.setUsage(DynamicDrawUsage);

  const write = (colour: string): void => {
    if (used >= KIT_CAPACITY) return;
    mesh.setMatrixAt(used, part);
    mesh.setColorAt(used, colourOf(colour));
    used += 1;
  };
  const add = (one: Part): void => {
    const [x, y, z, w, h, d, colour, rx = 0, ry = 0, rz = 0] = one;
    turn.setFromEuler(euler.set(rx, ry, rz));
    part.compose(at.set(x, y, z), turn, size.set(w, h, d)).premultiply(base);
    write(colour);
  };
  const stand = (x: number, y: number, z: number, yaw: number): void => {
    base.makeRotationY(yaw).setPosition(x, y, z);
  };
  const limb = (
    x: number,
    y: number,
    z: number,
    long: number,
    thick: number,
    swing: number,
    rz: number,
    colour: string,
  ): void => {
    turn.setFromEuler(euler.set(swing, 0, rz));
    // Hung from its top, so it swings from the hip.
    at.set(0, -long / 2, 0).applyQuaternion(turn);
    at.x += x;
    at.y += y;
    at.z += z;
    part.compose(at, turn, size.set(thick, long, thick)).premultiply(base);
    write(colour);
  };

  return {
    mesh,
    get used() {
      return used;
    },
    begin() {
      used = 0;
    },
    place(parts, x, y, z, yaw) {
      stand(x, y, z, yaw);
      for (const one of parts) add(one);
    },
    hold(parts, hand) {
      // Bones carry the pack's own scale, which these are not in.
      hand.decompose(at, turn, size);
      base.compose(at, turn, size.set(1, 1, 1));
      for (const one of parts) add(one);
    },
    dog(x, y, z, yaw, stride, wag, clock) {
      stand(x, y + Math.abs(Math.sin(stride * 5.2)) * 0.015, z, yaw);
      for (const one of DOG) add(one);
      const swing = Math.sin(stride * 10.4) * 0.6;
      limb(0.06, 0.31, 0.17, 0.31, 0.055, swing, 0, FUR);
      limb(-0.06, 0.31, 0.17, 0.31, 0.055, -swing, 0, FUR);
      limb(0.06, 0.31, -0.18, 0.31, 0.06, -swing, 0, FUR_DARK);
      limb(-0.06, 0.31, -0.18, 0.31, 0.06, swing, 0, FUR_DARK);
      limb(0, 0.42, -0.21, 0.27, 0.05, 2.5, Math.sin(clock * 14) * 0.7 * wag, FUR_DARK);
    },
    string(from, to, colour) {
      span.subVectors(to, from);
      const long = span.length();
      if (long < 0.01) return;
      turn.setFromUnitVectors(UP, span.divideScalar(long));
      part.compose(at.addVectors(from, to).multiplyScalar(0.5), turn, size.set(0.012, long, 0.012));
      write(colour);
    },
    end() {
      const changed = used > 0 || mesh.count > 0;
      mesh.count = used;
      mesh.visible = used > 0;
      if (!changed) return;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      mesh.geometry.dispose();
      mesh.dispose();
    },
  };
}
