/**
 * What makes an empty lot a party: string lights on four poles, balloons, and the ice, the speaker
 * and the chairs the player was sent to fetch.
 *
 * One geometry and one draw call, on the `car-body` material. That one is always in use already,
 * and its `lamp` attribute makes a vertex shine in its own colour after dark, which is a light bulb.
 */

import {
  BoxGeometry,
  BufferAttribute,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  Matrix4,
  OctahedronGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Somewhere on the lot, in world metres, with the ground already looked up. */
export interface Ground {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface DecorLayout {
  /** Everything is measured from here, so vertices stay small numbers. */
  readonly origin: Ground;
  /** Corners of the lights, in order round the lot. */
  readonly poles: readonly Ground[];
  readonly chairs: readonly Ground[];
  readonly speaker: Ground;
  readonly ice: Ground;
}

export interface Decor {
  readonly geometry: BufferGeometry;
  /** Indices to draw before the errands are done. The rest is what was fetched. */
  readonly withoutFetched: number;
}

export const POLE_HEIGHT_M = 4.5;
/** Clear of a jumping player's head at the lowest point of the lowest string. */
const SAG_M = 0.75;
const BULB_EVERY_M = 1.1;
const WIRE_PIECES = 8;
const WIRE_M = 0.011;

const WOOD = 0x6b5544;
const WIRE = 0x25272b;
const CHAIR = 0x4f86a0;
const STEEL = 0xa9adb2;
const BULBS = Object.freeze([0xffc46b, 0xff7d5c, 0xffe3a6, 0x7fd0c0, 0xf596b4]);
const BALLOONS = Object.freeze([0xd9573b, 0xe9b23c, 0x4f9aa8, 0xe36f9c, 0x7ba05b]);

export function buildDecor(layout: DecorLayout): Decor {
  const { origin } = layout;
  const parts: BufferGeometry[] = [];
  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Quaternion();
  const size = new Vector3(1, 1, 1);
  const up = new Vector3(0, 1, 0);
  const along = new Vector3();
  const tint = new Color();

  /** Colours a shape, moves it into place and keeps it. `lamp` is how brightly it shines. */
  const put = (shape: BufferGeometry, colour: number, at: Vector3, lamp = 0): void => {
    tint.set(colour);
    const part = shape.getIndex() === null ? shape : shape.toNonIndexed();
    if (part !== shape) shape.dispose();
    const corners = part.getAttribute('position').count;
    const filled = new Float32Array(corners * 3);
    for (let index = 0; index < corners; index += 1) {
      filled.set([tint.r, tint.g, tint.b], index * 3);
    }
    part.deleteAttribute('uv');
    part.setAttribute('color', new BufferAttribute(filled, 3));
    part.setAttribute('lamp', new BufferAttribute(new Float32Array(corners).fill(lamp), 1));
    part.applyMatrix4(matrix.compose(at, rotation, size));
    parts.push(part);
  };
  const local = (at: Ground, x: number, y: number, z: number): Vector3 =>
    position.set(at.x - origin.x + x, at.y - origin.y + y, at.z - origin.z + z);

  /** A thin straight thing from one point to another. */
  const rod = (from: Vector3, to: Vector3, thick: number, colour: number, sides = 3): void => {
    along.subVectors(to, from);
    const length = along.length();
    rotation.setFromUnitVectors(up, along.divideScalar(length));
    position.addVectors(from, to).multiplyScalar(0.5);
    put(new CylinderGeometry(thick, thick, length, sides, 1, true), colour, position);
    rotation.identity();
  };

  const from = new Vector3();
  const to = new Vector3();
  const tops = layout.poles.map((pole) => {
    put(
      new CylinderGeometry(0.045, 0.06, POLE_HEIGHT_M + 0.3, 6),
      WOOD,
      local(pole, 0, (POLE_HEIGHT_M - 0.3) / 2, 0),
    );
    return local(pole, 0, POLE_HEIGHT_M, 0).clone();
  });

  let bulbs = 0;
  const string = (a: Vector3, b: Vector3): void => {
    const point = (t: number, out: Vector3): Vector3 => {
      out.lerpVectors(a, b, t);
      out.y -= SAG_M * 4 * t * (1 - t);
      return out;
    };
    for (let piece = 0; piece < WIRE_PIECES; piece += 1) {
      rod(point(piece / WIRE_PIECES, from), point((piece + 1) / WIRE_PIECES, to), WIRE_M, WIRE);
    }
    const count = Math.max(2, Math.round(a.distanceTo(b) / BULB_EVERY_M));
    for (let bulb = 1; bulb < count; bulb += 1) {
      point(bulb / count, from);
      from.y -= 0.09;
      put(new OctahedronGeometry(0.085), BULBS[bulbs % BULBS.length] ?? WIRE, from, 1);
      bulbs += 1;
    }
  };
  tops.forEach((top, index) => {
    const next = tops[(index + 1) % tops.length];
    if (next !== undefined) string(top, next);
  });
  // And across the middle, so there is something overhead and not only a fence of lights.
  const [first, second, third, fourth] = tops;
  if (first !== undefined && third !== undefined) string(first, third);
  if (second !== undefined && fourth !== undefined) string(second, fourth);

  // A bunch of balloons at each pole, on strings long enough to lift clear of a head.
  layout.poles.forEach((pole, index) => {
    for (let balloon = 0; balloon < 3; balloon += 1) {
      const turn = balloon * 2.1 + index;
      from.copy(local(pole, 0, 1.3, 0));
      to.copy(
        local(pole, Math.cos(turn) * 0.42, 2.45 + (balloon % 2) * 0.36, Math.sin(turn) * 0.42),
      );
      rod(from, to, 0.006, STEEL);
      to.y += 0.24;
      size.set(1, 1.2, 1);
      put(
        new IcosahedronGeometry(0.23, 1),
        BALLOONS[(index * 2 + balloon) % BALLOONS.length] ?? WIRE,
        to,
        0.1,
      );
      size.setScalar(1);
    }
  });

  const cornersOf = (all: readonly BufferGeometry[]): number =>
    all.reduce((total, part) => total + part.getAttribute('position').count, 0);
  const withoutFetched = cornersOf(parts);

  /** A box in a thing's own frame, which faces the middle of the lot. */
  const facing = new Quaternion();
  const block = (
    at: Ground,
    colour: number,
    [x, y, z]: readonly [number, number, number],
    [width, height, depth]: readonly [number, number, number],
    tiltRad = 0,
    lamp = 0,
  ): void => {
    facing.setFromAxisAngle(up, Math.atan2(origin.x - at.x, origin.z - at.z));
    along.set(x, y, z).applyQuaternion(facing);
    rotation.copy(facing);
    if (tiltRad !== 0) rotation.multiply(TILT.setFromAxisAngle(SIDEWAYS, tiltRad));
    put(new BoxGeometry(width, height, depth), colour, local(at, along.x, along.y, along.z), lamp);
    rotation.identity();
  };

  for (const chair of layout.chairs) {
    block(chair, CHAIR, [0, 0.45, 0], [0.44, 0.035, 0.42]);
    block(chair, CHAIR, [0, 0.74, -0.24], [0.44, 0.24, 0.03], -0.18);
    for (const side of [-1, 1]) {
      // Crossed legs, which is what says "folding". One of each pair runs up to the back.
      block(chair, STEEL, [side * 0.21, 0.42, -0.06], [0.03, 0.92, 0.03], -0.42);
      block(chair, STEEL, [side * 0.18, 0.22, 0], [0.03, 0.56, 0.03], 0.62);
    }
  }

  const { speaker, ice } = layout;
  block(speaker, 0x25272b, [0, 0.62, 0], [0.62, 1.24, 0.5]);
  block(speaker, 0xc8385a, [0, 1.27, 0], [0.64, 0.06, 0.52]);
  for (const [y, radius] of [
    [0.4, 0.23],
    [0.93, 0.15],
  ] as const) {
    for (const [ring, colour, proud] of [
      [radius, STEEL, 0.01],
      [radius * 0.84, 0x3b3f47, 0.02],
      [radius * 0.36, 0x9da2a8, 0.035],
    ] as const) {
      facing.setFromAxisAngle(up, Math.atan2(origin.x - speaker.x, origin.z - speaker.z));
      along.set(0, y, 0.25 + proud / 2).applyQuaternion(facing);
      rotation.copy(facing).multiply(TILT.setFromAxisAngle(SIDEWAYS, Math.PI / 2));
      put(
        new CylinderGeometry(ring, ring, proud, 14),
        colour,
        local(speaker, along.x, along.y, along.z),
      );
      rotation.identity();
    }
  }
  block(speaker, 0x7fd0c0, [0.2, 1.14, 0.255], [0.08, 0.035, 0.01], 0, 1);

  // A cooler with its lid off, heaped with what is left of the ice.
  block(ice, 0xc0432f, [0, 0.25, 0], [0.8, 0.5, 0.48]);
  block(ice, 0xe9e2d0, [0, 0.52, 0], [0.86, 0.07, 0.54]);
  block(ice, 0xe9e2d0, [-0.62, 0.3, 0.05], [0.06, 0.56, 0.84], 0.12);
  for (let cube = 0; cube < 13; cube += 1) {
    const turn = cube * 2.4;
    const out = 0.045 * cube ** 0.7;
    block(
      ice,
      cube % 3 === 0 ? 0xf2f8fb : 0xbfdcec,
      [Math.cos(turn) * out * 1.25, 0.71 - out * 0.5, Math.sin(turn) * out * 0.8],
      [0.13, 0.12, 0.12],
      turn,
    );
  }

  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  geometry.computeBoundingSphere();
  return { geometry, withoutFetched };
}

const SIDEWAYS = Object.freeze(new Vector3(1, 0, 0));
const TILT = new Quaternion();
