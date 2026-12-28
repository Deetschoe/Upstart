/** A handful of paper, thrown, and what becomes of it: it flutters down and lies there a while. */

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Mesh,
  type Material,
} from 'three';

import { regionUv } from '../places/sheet.js';

/** Three handfuls lie about at once. After that the first one is picked up again and thrown. */
const HANDFUL = 64;
const PIECES = HANDFUL * 3;
const LIES_S = 12;
const SHRINKS_S = 1.5;
const FALLS_MPS2 = 7;
const DRAG = 2.6;
const COLOURS = Object.freeze([
  0xf6b8c8, 0xfff6e8, 0xf2c14e, 0x9fd6c9, 0xe8708a, 0xc3b1ea, 0xfdf3d0,
]);

export interface Confetti {
  readonly mesh: Mesh;
  /** @param headingRad The way it is thrown, and `farM` about how far most of it gets. */
  throw(x: number, y: number, z: number, headingRad: number, farM: number): void;
  update(deltaS: number): void;
  dispose(): void;
}

/** @param floorAt What it comes to rest on, in the same coordinates it is thrown in. */
export function createConfetti(
  material: Material,
  floorAt: (x: number, y: number, z: number) => number,
  random: () => number = Math.random,
): Confetti {
  const spots = new Float32Array(PIECES * 12);
  const colours = new Float32Array(PIECES * 12);
  const ups = new Float32Array(PIECES * 12);
  const uvs = new Float32Array(PIECES * 8);
  const index = new Uint16Array(PIECES * 12);
  const white = regionUv('white');
  const [u, v] = [(white.u0 + white.u1) / 2, (white.v0 + white.v1) / 2];
  const colour = new Color();
  for (let piece = 0; piece < PIECES; piece += 1) {
    colour.setHex(COLOURS[piece % COLOURS.length] ?? 0xffffff);
    for (let corner = 0; corner < 4; corner += 1) {
      const at = piece * 4 + corner;
      colours.set([colour.r, colour.g, colour.b], at * 3);
      ups[at * 3 + 1] = 1;
      uvs.set([u, v], at * 2);
    }
    const a = piece * 4;
    // Both sides of it.
    index.set([a, a + 1, a + 2, a, a + 2, a + 3, a, a + 2, a + 1, a, a + 3, a + 2], piece * 12);
  }
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(spots, 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', new BufferAttribute(ups, 3));
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(new BufferAttribute(index, 1));
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;

  /** x, y, z, their speeds, a turn, how fast that goes, and the seconds since it was thrown. */
  const FIELDS = 9;
  const state = new Float32Array(PIECES * FIELDS).fill(0);
  const isLying = new Uint8Array(PIECES);
  for (let piece = 0; piece < PIECES; piece += 1) state[piece * FIELDS + 8] = Infinity;
  let next = 0;
  let isAny = false;

  function lay(piece: number, size: number): void {
    const s = piece * FIELDS;
    const [x, y, z] = [state[s] ?? 0, state[s + 1] ?? 0, state[s + 2] ?? 0];
    const turn = state[s + 6] ?? 0;
    const tilt = isLying[piece] === 1 ? 0 : turn * 1.7 + piece;
    const [sin, cos] = [Math.sin(turn) * size, Math.cos(turn) * size];
    const [lean, rise] = [Math.cos(tilt), Math.sin(tilt) * size];
    for (let corner = 0; corner < 4; corner += 1) {
      const a = corner === 0 || corner === 3 ? -1 : 1;
      const c = (corner < 2 ? -1 : 1) * 0.7;
      const at = (piece * 4 + corner) * 3;
      spots[at] = x + a * cos * lean + c * sin;
      spots[at + 1] = y + a * rise;
      spots[at + 2] = z - a * sin * lean + c * cos;
    }
  }

  return {
    mesh,
    throw(x, y, z, headingRad, farM): void {
      for (let i = 0; i < HANDFUL; i += 1) {
        const piece = (next + i) % PIECES;
        const heading = headingRad + (random() - 0.5) * 0.9;
        const speed = farM * DRAG * (0.45 + random() * 0.8);
        state.set(
          [
            x + (random() - 0.5) * 0.2,
            y + (random() - 0.5) * 0.2,
            z + (random() - 0.5) * 0.2,
            Math.sin(heading) * speed,
            3.2 + random() * 3.4,
            Math.cos(heading) * speed,
            random() * 6.3,
            (random() - 0.5) * 16,
            // Not all on the same frame, or it looks like a sheet.
            -random() * 0.1,
          ],
          piece * FIELDS,
        );
        isLying[piece] = 0;
      }
      next = (next + HANDFUL) % PIECES;
      isAny = true;
      mesh.visible = true;
    },
    update(deltaS): void {
      if (!isAny || deltaS <= 0) return;
      isAny = false;
      const keeps = Math.exp(-DRAG * deltaS);
      for (let piece = 0; piece < PIECES; piece += 1) {
        const s = piece * FIELDS;
        const age = (state[s + 8] ?? Infinity) + deltaS;
        if (age > LIES_S + SHRINKS_S) {
          state[s + 8] = Infinity;
          lay(piece, 0);
          continue;
        }
        isAny = true;
        state[s + 8] = age;
        if (age > 0 && isLying[piece] === 0) {
          const [x, y, z] = [state[s] ?? 0, state[s + 1] ?? 0, state[s + 2] ?? 0];
          const vy = ((state[s + 4] ?? 0) - FALLS_MPS2 * deltaS) * keeps;
          state[s + 3] = (state[s + 3] ?? 0) * keeps;
          state[s + 4] = vy;
          state[s + 5] = (state[s + 5] ?? 0) * keeps;
          const sway = Math.sin(age * 5 + piece) * 0.35 * deltaS;
          state[s] = x + (state[s + 3] ?? 0) * deltaS + sway;
          state[s + 2] = z + (state[s + 5] ?? 0) * deltaS - sway;
          state[s + 6] = (state[s + 6] ?? 0) + (state[s + 7] ?? 0) * deltaS;
          const floor = floorAt(state[s] ?? 0, y, state[s + 2] ?? 0) + 0.02 + (piece % 5) * 0.002;
          state[s + 1] = Math.max(floor, y + vy * deltaS);
          if (state[s + 1] === floor || Math.abs((state[s + 1] ?? 0) - floor) < 0.001) {
            isLying[piece] = 1;
          }
        }
        lay(piece, 0.045 * Math.min(1, (LIES_S + SHRINKS_S - age) / SHRINKS_S));
      }
      position.needsUpdate = true;
      mesh.visible = isAny;
    },
    dispose(): void {
      geometry.dispose();
    },
  };
}
