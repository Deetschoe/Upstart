/**
 * The frisbee over the slope of Dolores Park, and the dog that has never once caught it.
 *
 * The two who throw it stand in the park's own mesh. The disc and the dog are the only things there
 * that move, a mesh each on the material the park is drawn with, and only for whoever is near.
 */

import { Group, Mesh, type Material } from 'three';

import { Shape } from '../airport/shape.js';

import { THROWERS } from './park-plan.js';
import type { Place } from './place.js';
import { toWorld } from './plan.js';

/** One way and back again. */
export const ROUND_S = 7.2;
const FLIGHT_S = 1.7;
/** How long each of them holds it, waiting for the dog to come over. */
export const HELD_S = ROUND_S / 2 - FLIGHT_S;
const HAND_M = 1.28;
const LOB_M = 1.7;
/** It hangs to one side on its way, as they do. */
const CURVE_M = 1.5;
/** The dog starts late and runs beside the line, not on it. */
const LATE_S = 0.35;
const BESIDE_M = 1.5;

export interface GameState {
  /** Along the line from the first thrower to the second, `0`–`1`. */
  disc: number;
  /** Over the hands, and to the side. */
  lift: number;
  aside: number;
  dog: number;
  /** How fast it is going, `-1`–`1`, and so which way it looks. */
  pace: number;
}

const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Where the two of them are at a time. Writes into `out`. */
export function gameAt(seconds: number, out: GameState): GameState {
  const now = ((seconds % ROUND_S) + ROUND_S) % ROUND_S;
  const back = now >= ROUND_S / 2;
  const since = (back ? now - ROUND_S / 2 : now) - HELD_S;
  const t = Math.min(1, Math.max(0, since / FLIGHT_S));
  // Quick out of the hand and slow at the end of it.
  const gone = 1 - (1 - t) * (1 - t) * (1 - 0.35 * t);
  out.disc = back ? 1 - gone : gone;
  out.lift = Math.sin(t * Math.PI) * LOB_M;
  out.aside = Math.sin(t * Math.PI) * (back ? -CURVE_M : CURVE_M);
  // It arrives when the disc has long been caught, in the time the other one holds it.
  const run = (since - LATE_S) / (FLIGHT_S + HELD_S * 0.7);
  const whole = since >= LATE_S;
  const last = (since + ROUND_S / 2 - LATE_S) / (FLIGHT_S + HELD_S * 0.7);
  const far = ease(whole ? run : last);
  const outward = whole ? !back : back;
  out.dog = outward ? far : 1 - far;
  const moving = 4 * far * (1 - far);
  out.pace = outward ? moving : -moving;
  return out;
}

export interface ParkGame {
  readonly group: Group;
  update(seconds: number): void;
  dispose(): void;
}

const FUR = 0xe6dcc8;
const PATCH = 0x6f5238;
const DISC = 0xd8574a;

function discShape(): Shape {
  const shape = new Shape(0, 0, 0);
  const sides = 10;
  for (let n = 0; n < sides; n += 1) {
    const at = (k: number, r: number): readonly [number, number] => {
      const angle = (k / sides) * Math.PI * 2;
      return [Math.sin(angle) * r, Math.cos(angle) * r];
    };
    const [ax, az] = at(n, 0.19);
    const [bx, bz] = at(n + 1, 0.19);
    shape.tri([ax, 0.02, az], [bx, 0.02, bz], [0, 0.05, 0], n % 5 === 0 ? 0xf1eee4 : DISC);
    shape.tri([bx, 0, bz], [ax, 0, az], [0, 0.03, 0], DISC);
    shape.quad([ax, -0.02, az], [bx, -0.02, bz], [bx, 0.02, bz], [ax, 0.02, az], DISC);
  }
  return shape;
}

/** Looking along +z, at full stretch. */
function dogShape(): Shape {
  const shape = new Shape(0, 0, 0);
  const put = (x: number, y: number, z: number, w: number, h: number, d: number, hex: number): void =>
    shape.box(x, y, z, w, h, d, hex, undefined, 0, true); // prettier-ignore
  put(0, 0.32, 0, 0.24, 0.26, 0.64, FUR);
  put(0, 0.34, -0.1, 0.26, 0.26, 0.24, PATCH);
  put(0, 0.5, 0.42, 0.2, 0.22, 0.26, FUR);
  put(0, 0.5, 0.6, 0.1, 0.1, 0.16, 0x2a2018);
  for (const x of [-0.08, 0.08]) {
    put(x, 0.68, 0.36, 0.06, 0.1, 0.08, PATCH);
    put(x, 0.06, 0.4, 0.07, 0.3, 0.12, FUR);
    put(x, 0.06, -0.42, 0.07, 0.3, 0.12, FUR);
  }
  put(0, 0.52, -0.44, 0.06, 0.08, 0.3, PATCH);
  return shape;
}

export function createParkGame(
  place: Place,
  material: Material,
  shiftX: number,
  shiftZ: number,
): ParkGame {
  const [from, to] = THROWERS;
  const [ax, az] = toWorld(...from);
  const [bx, bz] = toWorld(...to);
  const long = Math.hypot(bx - ax, bz - az);
  const [nx, nz] = [(bz - az) / long, -(bx - ax) / long];
  const along = Math.atan2(bx - ax, bz - az);
  const [ay, by] = [place.groundAt(ax, az), place.groundAt(bx, bz)];
  const group = new Group();
  group.name = 'park-game';
  group.position.set(shiftX, 0, shiftZ);
  const disc = new Mesh(discShape().geometry(), material);
  const dog = new Mesh(dogShape().geometry(), material);
  disc.castShadow = dog.castShadow = true;
  group.add(disc, dog);
  const state: GameState = { disc: 0, lift: 0, aside: 0, dog: 0, pace: 0 };
  return {
    group,
    update(seconds): void {
      gameAt(seconds, state);
      // From one pair of hands to the other, not through the two of them.
      const t = (0.75 + state.disc * (long - 1.5)) / long;
      disc.position.set(
        ax + (bx - ax) * t + nx * state.aside,
        ay + (by - ay) * t + HAND_M + state.lift,
        az + (bz - az) * t + nz * state.aside,
      );
      disc.rotation.set(0.12, seconds * 14, state.aside * 0.16);
      const d = (1.6 + state.dog * (long - 3.2)) / long;
      const x = ax + (bx - ax) * d + nx * BESIDE_M;
      const z = az + (bz - az) * d + nz * BESIDE_M;
      const bound = Math.abs(state.pace);
      dog.position.set(x, place.groundAt(x, z) + 0.16 * bound * Math.abs(Math.sin(seconds * 9)), z);
      if (bound > 0.02) dog.rotation.y = state.pace > 0 ? along : along + Math.PI;
      dog.rotation.x = 0.16 * bound * Math.sin(seconds * 18);
    },
    dispose(): void {
      group.removeFromParent();
      disc.geometry.dispose();
      dog.geometry.dispose();
    },
  };
}
