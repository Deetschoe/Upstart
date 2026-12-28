/** Everybody in the seats: one mesh, and they get to their feet one after the other. */

import type { BufferAttribute, Mesh } from 'three';

import { PlaceBuilder, type Paint, type Point } from '../../places/place-builder.js';
import { choose, dice } from '../../places/sheet.js';
import type { WorldHost } from '../../runtime/world-layer.js';
import type { Building } from '../scene.js';
import { meshOf } from '../shapes.js';
import { concreteAt, FOOT, inStand, OPEN, rowShare, rowY, ROWS, STAND_COUNT } from './ball-plan.js';
import { BLOCKS, rowEnds, towardsField } from './ball-stands.js';

const PEOPLE = 460;
const HOP_M = 0.42;
const HOP_S = 0.55;
const WAVE_S = 6.5;
const SHIRTS = [0x1f5a63, 0x2f7a86, 0xefb23c, 0xf6edd8, 0xd9502f, 0x3a4f78, 0x8fa6a8, 0x5a3f56];
const FACES = [0xe6b892, 0xc98f62, 0xa86e44, 0x7c4c2f, 0xf0cba6];
const HATS = [0x143c46, 0x1f5a63, 0xefb23c, 0x3a2a20, 0x17181a, 0xb06a3a];

export interface Crowd {
  readonly mesh: Mesh;
  /** Everybody up and down for a while. */
  cheer(lastsS: number): void;
  /** Round the bowl once, from where somebody at `x, z` is. */
  wave(x: number, z: number): void;
  readonly isWaving: boolean;
  step(deltaS: number): void;
  light(boost: number): void;
}

/** Five sides of a box: nobody sees what he sits on. */
function block(
  b: PlaceBuilder,
  y: number,
  z: number,
  [w, h, d]: readonly [number, number, number],
  paint: Paint,
): void {
  const at = (sx: number, sy: number, sz: number): Point => [
    (sx * w) / 2,
    y + sy * h,
    z + (sz * d) / 2,
  ];
  b.quad(at(-1, 0, 1), at(1, 0, 1), at(1, 1, 1), at(-1, 1, 1), paint);
  b.quad(at(1, 0, -1), at(-1, 0, -1), at(-1, 1, -1), at(1, 1, -1), paint);
  b.quad(at(1, 0, 1), at(1, 0, -1), at(1, 1, -1), at(1, 1, 1), paint);
  b.quad(at(-1, 0, -1), at(-1, 0, 1), at(-1, 1, 1), at(-1, 1, -1), paint);
  b.quad(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1), paint);
}
const CORNERS = 5 * 6 * 2;

interface Seated {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

/** In the rows one can walk to, where the good seats go first. */
function seatBelow(roll: () => number): Seated {
  const one = choose(roll, BLOCKS, { stand: OPEN.from, from: 0, to: 1 });
  const row = Math.min(ROWS - 1, Math.floor(roll() ** 1.4 * ROWS));
  const share = rowShare(row + 0.66);
  const [from, to] = rowEnds(one, share);
  const t = from + (to - from) * (0.04 + roll() * 0.92);
  const [x, z] = inStand(one.stand, t, share);
  return { x, y: rowY(row) + 0.42, z, yaw: towardsField(one.stand, t) };
}

/** Up in the decks, or out behind the fence. */
function seatAnywhere(roll: () => number): Seated {
  const stand = Math.floor(roll() * STAND_COUNT);
  const share = stand >= 6 && stand < 17 ? 0.13 + roll() * 0.33 : 0.3 + roll() * 0.55;
  const t = roll();
  const [x, z] = inStand(stand, t, share);
  return { x, y: concreteAt(stand, t, share) + 0.35, z, yaw: towardsField(stand, t) };
}

export function* createCrowd(host: WorldHost): Building<Crowd> {
  const b = new PlaceBuilder();
  const roll = dice(2027);
  /** Where on the way round each of them sits, and when in a cheer he jumps. */
  const turns = new Float32Array(PEOPLE);
  const beats = new Float32Array(PEOPLE);
  const shown = new Float32Array(PEOPLE);
  for (let i = 0; i < PEOPLE; i += 1) {
    b.shining(() => {
      const { x, y, z, yaw } = roll() < 0.45 ? seatBelow(roll) : seatAnywhere(roll);
      turns[i] = Math.atan2(x, z);
      beats[i] = roll();
      b.at(x, y, z, yaw + (roll() - 0.5) * 0.5, () => {
        const face: Paint = { hex: choose(roll, FACES, 0xc98f62) };
        const hat: Paint = { hex: choose(roll, HATS, 0x143c46) };
        block(b, -0.05, 0, [0.46, 0.66, 0.3], { hex: choose(roll, SHIRTS, 0x1f5a63) });
        block(b, 0.62, 0.02, [0.24, 0.3, 0.25], roll() < 0.55 ? hat : face);
      });
    });
    if (i % 40 === 39) yield;
  }
  const built = b.finish();
  yield;
  const mesh = meshOf(host, 'sight-ball-crowd', built.body, FOOT);
  const at = built.body.getAttribute('position') as BufferAttribute;
  const seated = Float32Array.from(at.array);
  let cheerS = 0;
  let cheeredS = 0;
  let waveS = -1;
  let waveFrom = 0;

  const hopOf = (i: number): number => {
    let up = 0;
    if (cheerS > 0) {
      const beat = (cheeredS / HOP_S + (beats[i] ?? 0)) % 1;
      up = Math.sin(beat * Math.PI) * Math.min(1, cheerS * 1.4);
    }
    if (waveS >= 0) {
      const round = ((waveFrom - (turns[i] ?? 0)) / (Math.PI * 2) + 2) % 1;
      const since = waveS / WAVE_S - round * 0.86;
      if (since > 0 && since < 0.14) up = Math.max(up, Math.sin((since / 0.14) * Math.PI) * 1.5);
    }
    return up * HOP_M;
  };

  return {
    mesh,
    get isWaving() {
      return waveS >= 0;
    },
    cheer(lastsS): void {
      cheerS = Math.max(cheerS, lastsS);
      cheeredS = 0;
    },
    wave(x, z): void {
      waveS = 0;
      waveFrom = Math.atan2(x, z);
    },
    step(deltaS): void {
      if (cheerS <= 0 && waveS < 0) return;
      cheerS -= deltaS;
      cheeredS += deltaS;
      if (waveS >= 0) waveS += deltaS;
      if (waveS > WAVE_S) waveS = -1;
      let isMoved = false;
      for (let i = 0; i < PEOPLE; i += 1) {
        const up = hopOf(i);
        if (up === shown[i]) continue;
        shown[i] = up;
        isMoved = true;
        for (let k = i * CORNERS; k < (i + 1) * CORNERS; k += 1) {
          at.array[k * 3 + 1] = (seated[k * 3 + 1] ?? 0) + up;
        }
      }
      if (isMoved) at.needsUpdate = true;
    },
    light: (boost) => {
      built.light(boost);
    },
  };
}
