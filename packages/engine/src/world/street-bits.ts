/**
 * The bits: splinters, glass, rubbish, soil, leaves, newspaper and small change. They fly, bounce,
 * lie about for a while and are gone. Paper and leaves are light, and go up again behind a car.
 */

import { Color, Matrix4, Quaternion, Vector3 } from 'three';

import type { KnockKind } from '../gameplay/knock.js';
import type { StreetBatch } from './street-batch.js';
import type { Piece } from './street-shapes.js';

interface Bit {
  slot: number;
  piece: Piece;
  readonly at: Vector3;
  readonly speed: Vector3;
  readonly turn: Quaternion;
  readonly axis: Vector3;
  spin: number;
  size: number;
  ageS: number;
  lifeS: number;
  floorY: number;
  isDown: boolean;
}

interface Load {
  readonly piece: Piece;
  readonly count: number;
  readonly colours: readonly number[];
  readonly size: readonly [least: number, most: number];
  /** Where on the thing they come from: up from its foot, and how far round. */
  readonly highM: readonly [from: number, to: number];
  readonly wideM: number;
  /** How much of the car's speed they take along. */
  readonly along: number;
  readonly upMps: number;
}

const GLASS = [0xbfd6da, 0xdce9ea, 0x9fbcc2];
const RUBBISH = [0xd8d2c2, 0x8a5b3a, 0xb8433a, 0x3f6f9a, 0x57734a, 0xe4c65a];
const PAPER = [0xf1eee4, 0xe5e1d3, 0xd9d8d0];

/** What comes off, by what was hit. */
const LOADS: Readonly<Record<KnockKind, readonly Load[]>> = Object.freeze({
  bin: [
    {
      piece: 'lump',
      count: 7,
      colours: RUBBISH,
      size: [0.7, 1.5],
      highM: [0.5, 1],
      wideM: 0.2,
      along: 0.62,
      upMps: 3.6,
    },
    {
      piece: 'page',
      count: 5,
      colours: PAPER,
      size: [0.6, 1],
      highM: [0.7, 1.1],
      wideM: 0.2,
      along: 0.5,
      upMps: 4.4,
    },
    {
      piece: 'plate',
      count: 2,
      colours: [0x2f4a3d, 0x23372e],
      size: [0.9, 1.4],
      highM: [0.8, 1],
      wideM: 0.2,
      along: 0.7,
      upMps: 3,
    },
  ],
  newsbox: [
    {
      piece: 'page',
      count: 11,
      colours: PAPER,
      size: [0.85, 1.25],
      highM: [0.7, 1.1],
      wideM: 0.2,
      along: 0.55,
      upMps: 4.8,
    },
    {
      piece: 'shard',
      count: 4,
      colours: GLASS,
      size: [0.7, 1.2],
      highM: [0.8, 1],
      wideM: 0.2,
      along: 0.6,
      upMps: 2.6,
    },
  ],
  meter: [
    {
      piece: 'plate',
      count: 9,
      colours: [0xd9b04a, 0xc9ccd0, 0xb87a45],
      size: [0.26, 0.36],
      highM: [1.1, 1.4],
      wideM: 0.08,
      along: 0.6,
      upMps: 3.4,
    },
    {
      piece: 'shard',
      count: 3,
      colours: GLASS,
      size: [0.5, 0.8],
      highM: [1.2, 1.4],
      wideM: 0.08,
      along: 0.6,
      upMps: 2.6,
    },
  ],
  hydrant: [
    {
      piece: 'lump',
      count: 7,
      colours: [0x9c988e, 0x87837a, 0x6d6a63],
      size: [0.7, 1.5],
      highM: [0, 0.2],
      wideM: 0.25,
      along: 0.4,
      upMps: 4,
    },
    {
      piece: 'plate',
      count: 2,
      colours: [0xe6e2d6],
      size: [0.6, 0.9],
      highM: [0.4, 0.6],
      wideM: 0.15,
      along: 0.7,
      upMps: 3.5,
    },
  ],
  bench: [
    {
      piece: 'plank',
      count: 9,
      colours: [0x8a6242, 0x7a5437, 0x9b7350],
      size: [0.7, 1.5],
      highM: [0.4, 0.85],
      wideM: 0.75,
      along: 0.68,
      upMps: 3.8,
    },
    {
      piece: 'plate',
      count: 2,
      colours: [0x3f474c],
      size: [0.6, 1],
      highM: [0.2, 0.5],
      wideM: 0.7,
      along: 0.6,
      upMps: 2.5,
    },
  ],
  lamp: [
    {
      piece: 'lump',
      count: 5,
      colours: [0x9c988e, 0x87837a],
      size: [0.6, 1.2],
      highM: [0, 0.2],
      wideM: 0.2,
      along: 0.35,
      upMps: 2.8,
    },
    {
      piece: 'plate',
      count: 3,
      colours: [0x3f474c, 0x565e63],
      size: [0.6, 1.1],
      highM: [0.2, 0.7],
      wideM: 0.12,
      along: 0.6,
      upMps: 2.8,
    },
  ],
  planter: [
    {
      piece: 'lump',
      count: 12,
      colours: [0x4b3a2c, 0x5a4735, 0x3e3026, 0x9a968c],
      size: [0.7, 1.9],
      highM: [0.3, 0.7],
      wideM: 0.6,
      along: 0.55,
      upMps: 3.6,
    },
    {
      piece: 'leaf',
      count: 12,
      colours: [0x5f7a3c, 0x6f8a48, 0x4d6833],
      size: [0.7, 1.4],
      highM: [0.6, 1.1],
      wideM: 0.5,
      along: 0.5,
      upMps: 4,
    },
  ],
  shelter: [
    {
      piece: 'shard',
      count: 26,
      colours: GLASS,
      size: [0.8, 2.1],
      highM: [0.5, 2.1],
      wideM: 1.7,
      along: 0.5,
      upMps: 2.6,
    },
    {
      piece: 'plate',
      count: 4,
      colours: [0xb8462f, 0x3f474c],
      size: [1, 1.8],
      highM: [1.8, 2.4],
      wideM: 1.6,
      along: 0.5,
      upMps: 2.4,
    },
  ],
});

/** What the head of a lamp leaves where it comes down. */
const LANTERN: Load = {
  piece: 'shard',
  count: 9,
  colours: [0xffedc4, 0xe9e4d2, 0xbfd6da],
  size: [0.6, 1.3],
  highM: [0, 0.15],
  wideM: 0.15,
  along: 0.2,
  upMps: 2.8,
};
const LEAVES: Load = {
  piece: 'leaf',
  count: 4,
  colours: [0xa8853e, 0x8c6a35, 0x6f7f41],
  size: [0.8, 1.35],
  highM: [0.02, 0.05],
  wideM: 1.6,
  along: 0,
  upMps: 0,
};
const LOOSE_PAGES: Load = { ...LEAVES, piece: 'page', count: 2, colours: PAPER, size: [0.8, 1.05] };

const MOST_BITS = 84;
const GRAVITY = 9.81;
/** Lying about, and the last of it shrinking away. */
const GOES_S = 1.2;
/** A car this near and this fast lifts paper off the road. */
const WAKE_M = 2.7;
const WAKE_MPS = 4;

export interface StreetBits {
  /** A thing is hit: `(vx, vz)` is what hit it. `share` is less for a punch. */
  burst(
    kind: KnockKind,
    at: Vector3,
    headingRad: number,
    vx: number,
    vz: number,
    share?: number,
  ): void;
  lantern(at: Vector3): void;
  /** Leaves and old newspaper lying about, for the next car to blow away. */
  litter(at: Vector3, isPaper: boolean): void;
  /** Something that big went past at that speed. */
  wake(x: number, z: number, vx: number, vz: number): void;
  update(deltaS: number): void;
  clear(): void;
}

export function createStreetBits(
  batch: StreetBatch,
  groundAt: (x: number, z: number) => number,
  rng: () => number,
): StreetBits {
  const bits: Bit[] = Array.from({ length: MOST_BITS }, () => ({
    slot: -1,
    piece: 'lump',
    at: new Vector3(),
    speed: new Vector3(),
    turn: new Quaternion(),
    axis: new Vector3(0, 1, 0),
    spin: 0,
    size: 1,
    ageS: 0,
    lifeS: 0,
    floorY: 0,
    isDown: false,
  }));
  let next = 0;
  const matrix = new Matrix4();
  const scale = new Vector3();
  const step = new Quaternion();
  const flat = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const colour = new Color();

  const between = (range: readonly [number, number]): number =>
    range[0] + (range[1] - range[0]) * rng();
  const isLight = ({ piece }: Bit): boolean => piece === 'page' || piece === 'leaf';

  function draw(bit: Bit): void {
    const left = Math.min(1, (bit.lifeS - bit.ageS) / GOES_S);
    batch.place(bit.slot, matrix.compose(bit.at, bit.turn, scale.setScalar(bit.size * left)));
  }

  function throwOne(
    load: Load,
    at: Vector3,
    headingRad: number,
    vx: number,
    vz: number,
    lifeS: number,
  ): Bit | null {
    const bit = bits[next]!;
    next = (next + 1) % MOST_BITS;
    if (bit.slot === -1) bit.slot = batch.take(load.piece);
    else batch.reshape(bit.slot, load.piece);
    if (bit.slot === -1) return null;
    batch.paint(bit.slot, colour.set(load.colours[Math.floor(rng() * load.colours.length)]!));
    bit.piece = load.piece;
    const along = (rng() * 2 - 1) * load.wideM;
    bit.at.set(
      at.x + Math.cos(headingRad) * along,
      at.y + between(load.highM),
      at.z - Math.sin(headingRad) * along,
    );
    const share = load.along * (0.6 + rng() * 0.9);
    const out = rng() * Math.PI * 2;
    const loose = 0.5 + rng() * (0.9 + Math.hypot(vx, vz) * 0.13);
    bit.speed.set(
      vx * share + Math.sin(out) * loose,
      load.upMps * (0.45 + rng() * 0.85),
      vz * share + Math.cos(out) * loose,
    );
    bit.turn.setFromAxisAngle(up, rng() * Math.PI * 2);
    bit.axis.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    bit.spin = (isLight(bit) ? 5 : 13) * (0.5 + rng());
    bit.size = between(load.size);
    bit.ageS = 0;
    bit.lifeS = lifeS * (0.75 + rng() * 0.5);
    bit.floorY = at.y;
    bit.isDown = false;
    return bit;
  }

  /** Lies flat, whichever way round it came down. */
  function rest(bit: Bit): void {
    bit.isDown = true;
    bit.speed.set(0, 0, 0);
    if (bit.piece !== 'lump') {
      flat.setFromAxisAngle(up, bit.spin * 7);
      bit.turn.copy(flat);
    }
    bit.at.y = bit.floorY + (bit.piece === 'lump' ? 0.03 * bit.size : 0.02);
  }

  function fly(bit: Bit, s: number): void {
    const { at, speed } = bit;
    const light = isLight(bit);
    speed.y -= GRAVITY * (light ? 0.42 : 1) * s;
    if (light) {
      // Slides about on the air on the way down, one way and then the other.
      const drag = Math.exp(-1.7 * s);
      speed.x *= drag;
      speed.z *= drag;
      speed.y = Math.max(speed.y, -1.15);
      const sway = Math.sin(bit.ageS * 5.2 + bit.size * 40) * 1.9 * s;
      speed.x += bit.axis.x * sway * 3;
      speed.z += bit.axis.z * sway * 3;
    }
    at.addScaledVector(speed, s);
    bit.turn.premultiply(step.setFromAxisAngle(bit.axis, bit.spin * s));
    if (at.y > bit.floorY + 0.02 && speed.y < 0 && at.y < bit.floorY + 0.4) {
      bit.floorY = groundAt(at.x, at.z);
    }
    if (at.y > bit.floorY + 0.02) return;
    bit.floorY = groundAt(at.x, at.z);
    if (at.y > bit.floorY + 0.02) return;
    at.y = bit.floorY + 0.021;
    if (light || (-speed.y < 1.1 && Math.hypot(speed.x, speed.z) < 1)) {
      rest(bit);
      return;
    }
    speed.y = -speed.y * 0.36;
    speed.x *= 0.62;
    speed.z *= 0.62;
    bit.spin *= 0.6;
  }

  function throwAll(
    load: Load,
    at: Vector3,
    headingRad: number,
    vx: number,
    vz: number,
    share: number,
    lifeS = 13,
  ): void {
    const count = Math.ceil(load.count * share);
    for (let i = 0; i < count; i += 1) throwOne(load, at, headingRad, vx, vz, lifeS);
  }

  return {
    burst(kind, at, headingRad, vx, vz, share = 1): void {
      for (const load of LOADS[kind]) throwAll(load, at, headingRad, vx, vz, share);
    },
    lantern(at): void {
      throwAll(LANTERN, at, 0, 0, 0, 1);
    },
    litter(at, isPaper): void {
      const load = isPaper ? LOOSE_PAGES : LEAVES;
      for (let i = 0; i < load.count; i += 1) {
        const bit = throwOne(load, at, rng() * Math.PI, 0, 0, 90);
        if (bit === null) return;
        bit.floorY = groundAt(bit.at.x, bit.at.z);
        rest(bit);
        draw(bit);
      }
    },
    wake(x, z, vx, vz): void {
      const speed = Math.hypot(vx, vz);
      if (speed < WAKE_MPS) return;
      for (const bit of bits) {
        if (bit.slot === -1 || !bit.isDown || !isLight(bit)) continue;
        const dx = bit.at.x - x;
        const dz = bit.at.z - z;
        const away = Math.hypot(dx, dz);
        if (away > WAKE_M) continue;
        const hard = Math.min(1, speed / 14) * (1.2 - away / WAKE_M);
        bit.speed.set(
          vx * 0.3 * hard + (dx / Math.max(away, 0.2)) * 2.4 * hard,
          2 + rng() * 3.6 * hard,
          vz * 0.3 * hard + (dz / Math.max(away, 0.2)) * 2.4 * hard,
        );
        bit.isDown = false;
        bit.ageS = 0;
        bit.lifeS = Math.min(bit.lifeS, 16);
      }
    },
    update(deltaS): void {
      const s = Math.min(deltaS, 0.05);
      for (const bit of bits) {
        if (bit.slot === -1) continue;
        bit.ageS += deltaS;
        if (bit.ageS >= bit.lifeS) {
          batch.give(bit.slot);
          bit.slot = -1;
          continue;
        }
        if (!bit.isDown) fly(bit, s);
        else if (bit.lifeS - bit.ageS > GOES_S) continue;
        draw(bit);
      }
    },
    clear(): void {
      for (const bit of bits) {
        if (bit.slot !== -1) batch.give(bit.slot);
        bit.slot = -1;
      }
    },
  };
}
