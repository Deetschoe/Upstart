/**
 * The small things of the wharf that never keep still, all of them in one mesh: flags in the
 * wind, steam over the pots, the balls of the juggler and the cars of the big wheel.
 */

import { type BufferAttribute, DynamicDrawUsage, type Mesh } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Step } from '../sights/scene.js';
import { ball, meshOf, type Origin } from '../sights/shapes.js';
import { inPieces } from './pieces.js';

/** Everything in metres of the city, and `y` over the sea. */
export interface Flag {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly wide: number;
  readonly high: number;
  readonly hexes: readonly [number, number, number];
}
export interface Pot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
export interface Hung {
  /** Builds it round nought. */
  build(b: PlaceBuilder): void;
  /** Writes where it is now. */
  place(out: { x: number; y: number; z: number }, elapsedS: number): void;
  /** Seen from this far off. */
  readonly farM: number;
}
export interface Lively {
  readonly meshes: readonly Mesh[];
  step(now: Readonly<Step>): void;
}

const PUFFS = 5;
const PUFF_S = 2.6;
const COLUMNS = 4;
const FLAG_M = 190;
const POT_M = 70;
const JUGGLER_M = 60;
const BALLS = 4;
/** The wind comes in from the ocean, all day long. */
const WIND_RAD = 1.75;

interface Piece {
  readonly from: number;
  readonly to: number;
  readonly farM: number;
  readonly x: number;
  readonly z: number;
  move(flat: Float32Array, out: Float32Array, from: number, to: number, t: number): void;
}

export function createLively(
  host: WorldHost,
  name: string,
  at: Origin,
  things: {
    readonly flags: readonly Flag[];
    readonly pots: readonly Pot[];
    readonly juggler: Pot | null;
    readonly hung: readonly Hung[];
  },
): Lively {
  const b = new PlaceBuilder();
  const pieces: Piece[] = [];
  const add = (
    x: number,
    z: number,
    farM: number,
    move: Piece['move'],
    build: () => void,
  ): void => {
    const from = b.triangles * 3;
    build();
    pieces.push({ from, to: b.triangles * 3, farM, x, z, move });
  };
  /** Puts a piece down somewhere, at some size. */
  const put = (
    flat: Float32Array,
    out: Float32Array,
    [from, to]: readonly [number, number],
    [x, y, z]: readonly [number, number, number],
    size: number,
  ): void => {
    for (let k = from; k < to; k += 1) {
      out[k * 3] = x - at.x + (flat[k * 3] ?? 0) * size;
      out[k * 3 + 1] = y - at.y + (flat[k * 3 + 1] ?? 0) * size;
      out[k * 3 + 2] = z - at.z + (flat[k * 3 + 2] ?? 0) * size;
    }
  };

  things.flags.forEach(({ x, y, z, wide, high, hexes }, index) => {
    const [s, c] = [Math.sin(WIND_RAD), Math.cos(WIND_RAD)];
    add(
      x,
      z,
      FLAG_M,
      (flat, out, from, to, t) => {
        for (let k = from; k < to; k += 1) {
          const along = flat[k * 3] ?? 0;
          const share = along / wide;
          const wave = Math.sin(t * 7 + index * 1.7 - share * 5.5) * 0.16 * share * wide;
          const turn = wave + Math.sin(t * 0.6 + index) * 0.12 * along;
          out[k * 3] = x - at.x + along * s + turn * c;
          out[k * 3 + 1] = y - at.y + (flat[k * 3 + 1] ?? 0) - share * share * wide * 0.12;
          out[k * 3 + 2] = z - at.z + along * c - turn * s;
        }
      },
      () => {
        for (let i = 0; i < COLUMNS; i += 1)
          hexes.forEach((hex, band) => {
            const [l, r] = [(i / COLUMNS) * wide, ((i + 1) / COLUMNS) * wide];
            const [low, top] = [-((band + 1) / 3) * high, -(band / 3) * high];
            b.quad([l, low, 0], [r, low, 0], [r, top, 0], [l, top, 0], { hex });
            b.quad([r, low, 0], [l, low, 0], [l, top, 0], [r, top, 0], { hex });
          });
      },
    );
  });
  things.pots.forEach(({ x, y, z }, index) => {
    for (let i = 0; i < PUFFS; i += 1) {
      add(
        x,
        z,
        POT_M,
        (flat, out, from, to, t) => {
          const age = (t / PUFF_S + i / PUFFS + index * 0.37) % 1;
          const size = Math.sin(age * Math.PI) ** 0.7 * (0.5 + age * 0.9);
          const drift = age * age;
          put(
            flat,
            out,
            [from, to],
            [
              x + drift * 1.1 + Math.sin(t * 1.3 + i * 2.1) * 0.12 * age,
              y + age * 1.9,
              z - drift * 0.2 + Math.cos(t * 1.1 + i * 1.4) * 0.12 * age,
            ],
            size,
          );
        },
        () => {
          ball(b, 0, 0, 0, [0.13, 0.12, 0.13], { hex: 0xffffff, glow: 1.25 }, 5, 3);
        },
      );
    }
  });
  const { juggler } = things;
  if (juggler !== null)
    for (let i = 0; i < BALLS; i += 1)
      add(
        juggler.x,
        juggler.z,
        JUGGLER_M,
        (flat, out, from, to, t) => {
          // From one hand up and over into the other, and back again underneath.
          const way = (t * 0.95 + i / BALLS) % 1;
          const isOver = way < 0.72;
          const s = isOver ? way / 0.72 : (way - 0.72) / 0.28;
          const side = (isOver ? 1 - 2 * s : 2 * s - 1) * 0.3;
          const up = isOver ? 4 * s * (1 - s) * 1.7 : -4 * s * (1 - s) * 0.12;
          put(flat, out, [from, to], [juggler.x + side, juggler.y + up, juggler.z], 1);
        },
        () => {
          ball(
            b,
            0,
            0,
            0,
            [0.075, 0.075, 0.075],
            { hex: [0xe8553d, 0xf2b134, 0x3a88b8, 0xffffff][i] ?? 0xffffff },
            6,
            4,
          );
        },
      );
  const spot = { x: 0, y: 0, z: 0 };
  for (const one of things.hung) {
    one.place(spot, 0);
    add(
      spot.x,
      spot.z,
      one.farM,
      (flat, out, from, to, t) => {
        one.place(spot, t);
        put(flat, out, [from, to], [spot.x, spot.y, spot.z], 1);
      },
      () => {
        one.build(b);
      },
    );
  }

  const geometry = b.build();
  const position = geometry.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const out = position.array as Float32Array;
  const flat = Float32Array.from(out);
  const mesh = meshOf(host, name, geometry, at);
  // The steam of the pots is nothing from afar, so it can be left out by itself.
  const isSteam = (triangle: number): boolean =>
    pieces.some(
      ({ from, to, farM }) => farM === POT_M && triangle * 3 >= from && triangle * 3 < to,
    );
  const meshes = inPieces(mesh, (_x, _y, _z, triangle) => (isSteam(triangle) ? 1 : 0));
  const steam = meshes[1];
  // They reach from one end of the wharf to the other.
  for (const one of meshes) one.frustumCulled = false;
  for (const one of pieces) one.move(flat, out, one.from, one.to, 0);

  return {
    meshes,
    step(now): void {
      const eye = now.camera.position;
      let isAny = false;
      if (steam !== undefined) steam.visible = false;
      position.clearUpdateRanges();
      for (const one of pieces) {
        if (Math.abs(one.x - eye.x) > one.farM || Math.abs(one.z - eye.z) > one.farM) continue;
        one.move(flat, out, one.from, one.to, now.elapsedS);
        position.addUpdateRange(one.from * 3, (one.to - one.from) * 3);
        isAny = true;
        if (steam !== undefined && one.farM === POT_M) steam.visible = true;
      }
      if (isAny) position.needsUpdate = true;
    },
  };
}
