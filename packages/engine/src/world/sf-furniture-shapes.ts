/**
 * The trees and street furniture of San Francisco, built from a few dozen triangles each.
 *
 * Every shape stands on `y = 0` and faces `+z`, and reaches a little way below its own ground,
 * because the city is hills and a foot that ends at the middle of a slope hangs over its lower side.
 */

import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, Vector3 } from 'three';

import { chanceAt } from './sf-furniture.js';

export type Point = readonly [x: number, y: number, z: number];
/** Half sizes, for a box round a middle. */
export type Size = readonly [x: number, y: number, z: number];

const BURIED_M = 0.6;
const BARK = 0x5d4c3e;
const BARK_DARK = 0x4a4038;
const STEEL = 0x3f474c;
const WOOD = 0x8a6242;
const CONCRETE = 0x9a968c;
const GLASS = 0x8fa3a8;
const LAMPLIGHT = 0xffe2ad;

/** Collects flat triangles, each with a colour and one number more for the shader. */
export class Shape {
  private readonly position: number[] = [];
  private readonly colour: number[] = [];
  private readonly weight: number[] = [];
  private readonly tint = new Color();

  triangle(corners: readonly [Point, Point, Point], hex: number, weight = 0, light = 1): void {
    this.tint.set(hex).multiplyScalar(light);
    for (const corner of corners) {
      this.position.push(...corner);
      this.colour.push(this.tint.r, this.tint.g, this.tint.b);
      this.weight.push(weight);
    }
  }

  quad(a: Point, b: Point, c: Point, d: Point, hex: number, weight = 0): void {
    this.triangle([a, b, c], hex, weight);
    this.triangle([a, c, d], hex, weight);
  }

  box([x, y, z]: Point, [w, h, d]: Size, hex: number, weight = 0): void {
    const at = (sx: number, sy: number, sz: number): Point => [x + sx * w, y + sy * h, z + sz * d];
    this.quad(at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), hex, weight);
    this.quad(at(1, -1, -1), at(-1, -1, -1), at(-1, 1, -1), at(1, 1, -1), hex, weight);
    this.quad(at(1, -1, 1), at(1, -1, -1), at(1, 1, -1), at(1, 1, 1), hex, weight);
    this.quad(at(-1, -1, -1), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, -1), hex, weight);
    this.quad(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1), hex, weight);
    this.quad(at(-1, -1, -1), at(1, -1, -1), at(1, -1, 1), at(-1, -1, 1), hex, weight);
  }

  /** The sides of a post from one point to another, open at both ends. */
  post(
    from: Point,
    to: Point,
    wide: number,
    narrow: number,
    sides: number,
    hex: number,
    weight = 0,
  ): void {
    const ring = ([x, y, z]: Point, radius: number, side: number): Point => {
      const turn = (side / sides) * Math.PI * 2;
      return [x + Math.sin(turn) * radius, y, z + Math.cos(turn) * radius];
    };
    for (let side = 0; side < sides; side += 1) {
      this.quad(
        ring(from, wide, side),
        ring(from, wide, side + 1),
        ring(to, narrow, side + 1),
        ring(to, narrow, side),
        hex,
        weight,
      );
    }
  }

  /** A lump of leaves: twenty faces with their corners pushed about, darker underneath. */
  leaves([x, y, z]: Point, [w, h, d]: Size, hex: number, sway: number): void {
    const ball = new IcosahedronGeometry(1, 0);
    const corners = ball.getAttribute('position');
    const at = new Vector3();
    const point = (i: number): Point => {
      at.fromBufferAttribute(corners, i);
      // By the corner and not by the face, or the lump would come apart.
      const push = 0.84 + 0.32 * chanceAt(at.x * 9 + x * 5, at.y * 9 + at.z * 31 + y * 7, 3);
      return [x + at.x * w * push, y + at.y * h * push, z + at.z * d * push];
    };
    for (let i = 0; i < corners.count; i += 3) {
      const face = [point(i), point(i + 1), point(i + 2)] as const;
      const middle = (face[0][1] + face[1][1] + face[2][1]) / 3;
      const light = 0.8 + 0.3 * ((middle - y) / h) + 0.12 * chanceAt(i, x * 11 + y * 3, 4);
      this.triangle(face, hex, sway, light);
    }
    ball.dispose();
  }

  build(weightName: 'sway' | 'lamp'): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colour, 3));
    geometry.setAttribute(weightName, new Float32BufferAttribute(this.weight, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** What `render/city-shader.ts` reads as a trunk: it stands still, and fades with its crown. */
const TRUNK = -1;

/** A round tree with a fork in it, 7 m to the top. */
export function broadTree(): BufferGeometry {
  const tree = new Shape();
  tree.post([0, -BURIED_M, 0], [0.08, 2.5, 0.03], 0.19, 0.12, 5, BARK, TRUNK);
  tree.post([0.08, 2.2, 0.03], [0.95, 4, 0.35], 0.1, 0.05, 3, BARK, TRUNK);
  tree.post([0.08, 2.3, 0.03], [-0.7, 4.1, -0.4], 0.1, 0.05, 3, BARK, TRUNK);
  tree.leaves([0.05, 5.5, -0.05], [1.65, 1.5, 1.6], 0x66793f, 0.9);
  tree.leaves([1.15, 4.25, 0.45], [1.25, 1.05, 1.2], 0x5d7139, 0.7);
  tree.leaves([-0.95, 4.35, -0.75], [1.3, 1.1, 1.25], 0x5a6e3a, 0.7);
  tree.leaves([-0.35, 4.0, 1.05], [1.15, 0.95, 1.1], 0x61753c, 0.7);
  return tree.build('sway');
}

/** A Monterey cypress: dark, in shelves, leaning a little out of the wind. 7 m at a scale of 1. */
export function cypressTree(): BufferGeometry {
  const tree = new Shape();
  tree.post([0, -BURIED_M, 0], [0.22, 4.6, 0.1], 0.2, 0.09, 5, BARK_DARK, TRUNK);
  tree.leaves([-0.55, 2.75, 0.3], [1.35, 0.55, 1.15], 0x33472f, 0.4);
  tree.leaves([0.8, 3.65, -0.25], [1.6, 0.65, 1.3], 0x384d32, 0.5);
  tree.leaves([-0.25, 4.75, 0.2], [1.55, 0.75, 1.4], 0x3b5134, 0.6);
  tree.leaves([0.4, 5.95, 0.05], [1.15, 0.95, 1.05], 0x405737, 0.8);
  return tree.build('sway');
}

/** A date palm: a thick stem, and a head of long leaves of which the lower ones hang. */
export function palmTree(): BufferGeometry {
  const tree = new Shape();
  tree.post([0, -BURIED_M, 0], [0, 5.4, 0], 0.3, 0.24, 6, 0x7d6a53, TRUNK);
  tree.leaves([0, 5.55, 0], [0.42, 0.5, 0.42], 0x8a7347, 0.1);
  for (const [count, upM, outM, dropM, hex] of [
    [8, 1.35, 1.5, 0.1, 0x6f8646],
    [9, 0.75, 1.7, 1.5, 0x5f7a3e],
    [7, -0.1, 1.3, 2.3, 0x566c38],
  ] as const) {
    for (let i = 0; i < count; i += 1) {
      const turn = ((i + chanceAt(i, count, 5) * 0.4) / count + upM * 0.17) * Math.PI * 2;
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      const from: Point = [0, 5.6, 0];
      const side = (hand: number): Point => [
        sin * outM + cos * hand * 0.42,
        5.6 + upM,
        cos * outM - sin * hand * 0.42,
      ];
      const tip: Point = [sin * outM * 1.95, 5.6 + upM - dropM, cos * outM * 1.95];
      // Both sides of a leaf, for it is looked at from under it more than from anywhere else.
      tree.triangle([from, side(1), side(-1)], hex, 0.5, 1.05);
      tree.triangle([side(-1), side(1), tip], hex, 0.8, 0.95);
      tree.triangle([from, side(-1), side(1)], hex, 0.5, 0.7);
      tree.triangle([side(1), side(-1), tip], hex, 0.8, 0.66);
    }
  }
  return tree.build('sway');
}

/**
 * Either of them from far away: a lump of twelve triangles on a trunk of three. The crown is
 * white, for the instance to paint, and the trunk is the red that any of those greens turns brown.
 */
export function distantTree(): BufferGeometry {
  const tree = new Shape();
  const around = (quarter: number, radius: number, y: number): Point => {
    const turn = (quarter / 4) * Math.PI * 2;
    return [Math.sin(turn) * radius, y, Math.cos(turn) * radius];
  };
  // Widest in the middle and round on top: with a level lid it is a crate on a stick.
  const wide = [0, 1, 2, 3, 4].map((i) =>
    around(i * 0.8, 2.25 - 0.3 * (i % 2), 4.3 + 0.7 * (i % 3)),
  );
  const high = [0, 1].map((i) => around(i * 2 + 0.6, 0.75, 7 - 0.5 * i));
  const [w0, w1, w2, w3, w4] = wide;
  const [h0, h1] = high;
  const foot: Point = [0.1, 2.9, 0];
  for (const [a, b, c, shade] of [
    [w0, w1, h0, 1],
    [w1, w2, h0, 0.94],
    [w2, h1, h0, 1.1],
    [w2, w3, h1, 0.86],
    [w3, w4, h1, 0.84],
    [w4, h0, h1, 1.04],
    [w4, w0, h0, 0.94],
  ] as const) {
    tree.triangle([a!, b!, c!], 0xffffff, 0.3, shade);
  }
  for (let i = 0; i < 5; i += 1) {
    tree.triangle([wide[(i + 1) % 5]!, wide[i]!, foot], 0xffffff, 0.3, 0.62);
  }
  for (let side = 0; side < 3; side += 1) {
    const at = (turn: number): Point => around((turn * 4) / 3, 0.24, -BURIED_M);
    tree.triangle([at(side), at(side + 1), [0, 4.2, 0]], 0xff9a90, TRUNK, 0.8);
  }
  return tree.build('sway');
}

/** Its arm reaches over the road, which is the way it faces. No light in a broken one. */
export function streetLamp(isBroken = false): BufferGeometry {
  const lamp = new Shape();
  lamp.post([0, -BURIED_M, 0], [0, 0.55, 0], 0.15, 0.11, 5, STEEL);
  lamp.post([0, 0.55, 0], [0, 6.6, 0], 0.075, 0.05, 5, STEEL);
  lamp.box([0, 6.62, 0.7], [0.035, 0.035, 0.75], STEEL);
  lamp.box([0, 6.66, 1.5], [0.17, 0.06, 0.36], STEEL);
  lamp.box([0, 6.57, 1.5], [0.13, 0.04, 0.3], LAMPLIGHT, isBroken ? 0 : 1.6);
  return lamp.build('lamp');
}

export function bench(): BufferGeometry {
  const seat = new Shape();
  for (const x of [-0.6, 0.6]) seat.box([x, 0.1, 0], [0.04, 0.33, 0.2], STEEL);
  seat.box([0, 0.45, 0.04], [0.85, 0.03, 0.22], WOOD);
  seat.box([0, 0.72, -0.21], [0.85, 0.15, 0.025], WOOD);
  return seat.build('lamp');
}

export function litterBin(): BufferGeometry {
  const bin = new Shape();
  bin.post([0, -0.3, 0], [0, 0.88, 0], 0.27, 0.3, 6, 0x2f4a3d);
  bin.post([0, 0.88, 0], [0, 1.04, 0], 0.33, 0.12, 6, STEEL);
  bin.box([0, 1.04, 0], [0.11, 0.015, 0.11], STEEL);
  return bin.build('lamp');
}

/** Open to the road, with a lit poster at one end. A broken one has lost its glass and its light. */
export function busShelter(isBroken = false): BufferGeometry {
  const shelter = new Shape();
  shelter.box([0, 2.45, 0.05], [1.95, 0.05, 0.75], 0xb8462f);
  for (const x of [-1.8, 0, 1.8])
    shelter.post([x, -BURIED_M, -0.6], [x, 2.4, -0.6], 0.05, 0.05, 4, STEEL);
  shelter.post([-1.8, -BURIED_M, 0.6], [-1.8, 2.4, 0.6], 0.05, 0.05, 4, STEEL);
  if (isBroken) shelter.box([0, 0.47, -0.62], [1.78, 0.03, 0.02], STEEL);
  else shelter.box([0, 1.3, -0.62], [1.78, 0.85, 0.02], GLASS);
  shelter.box([1.8, 1.25, 0], [0.07, 0.95, 0.58], STEEL);
  shelter.box([1.8, 1.27, 0], [0.09, 0.78, 0.48], 0xd9d2b8, isBroken ? 0 : 0.55);
  shelter.box([-0.35, 0.47, -0.35], [1.1, 0.03, 0.17], WOOD);
  return shelter.build('lamp');
}

export function planter(): BufferGeometry {
  const pot = new Shape();
  pot.box([0, 0.12, 0], [0.75, 0.42, 0.42], CONCRETE);
  pot.leaves([-0.28, 0.78, 0], [0.48, 0.42, 0.4], 0x5e7a3c, 0);
  pot.leaves([0.34, 0.7, 0.03], [0.4, 0.34, 0.38], 0x8b8a45, 0);
  return pot.build('lamp');
}
