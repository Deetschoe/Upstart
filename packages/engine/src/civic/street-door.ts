/**
 * The doors of City Hall in the street: the round roof, the light, the mat and the sign across the
 * pavement that every way in has, with the dome on the sign. Both fronts are one mesh, and one
 * leaf is hung wherever the player is.
 */

import { Mesh } from 'three';

import {
  addEntrance,
  ENTRANCE,
  entranceBlockers,
  PAST_STEP_M,
  pavementOf,
  type Pavement,
} from '../career/entrance.js';
import { buildLeaf, swing } from '../places/door-leaf.js';
import { beside, DOORSTEP_M, fromDoor } from '../places/doors.js';
import { PlaceBuilder, type Paint, type Point } from '../places/place-builder.js';
import { HINGE, wallBlocker, type FrontLook } from '../places/shopfronts.js';
import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';
import { HALL_DOORS, type HallDoor } from './hall-doors.js';

/** Drawn inside this, and not outside the other, so that they never flicker. */
const SEEN_M = 150;
const GONE_M = 170;
const OPENS_M = 3.4;
const NAVY = 0x1f3a68;
const LEAF_HEX = 0x4a3418;
const WALL: FrontLook = Object.freeze({
  width: ENTRANCE.width,
  body: 0,
  trim: 0,
  door: 0,
  awning: null,
  posts: 0,
  planters: false,
});

type Stroke = readonly (readonly [number, number])[];

/** Only the letters there are, on a field one wide and one high from the lower left. */
const LETTERS: Readonly<Record<string, readonly Stroke[]>> = Object.freeze({
  C: [
    [
      [0.98, 0.78],
      [0.74, 1],
      [0.26, 1],
      [0, 0.74],
      [0, 0.26],
      [0.26, 0],
      [0.74, 0],
      [0.98, 0.22],
    ],
  ],
  I: [
    [
      [0.5, 0],
      [0.5, 1],
    ],
  ],
  T: [
    [
      [0, 1],
      [1, 1],
    ],
    [
      [0.5, 1],
      [0.5, 0],
    ],
  ],
  Y: [
    [
      [0, 1],
      [0.5, 0.48],
      [0.5, 0],
    ],
    [
      [1, 1],
      [0.5, 0.48],
    ],
  ],
  H: [
    [
      [0, 0],
      [0, 1],
    ],
    [
      [1, 0],
      [1, 1],
    ],
    [
      [0, 0.52],
      [1, 0.52],
    ],
  ],
  A: [
    [
      [0, 0],
      [0.5, 1],
      [1, 0],
    ],
    [
      [0.2, 0.34],
      [0.8, 0.34],
    ],
  ],
  L: [
    [
      [0, 1],
      [0, 0],
      [0.9, 0],
    ],
  ],
});

/** Flat letters facing +z, their middle at x 0 and their feet at `y`. */
function write(
  b: PlaceBuilder,
  text: string,
  y: number,
  z: number,
  tall: number,
  ink: Paint,
): void {
  const wide = tall * 0.66;
  const step = wide + tall * 0.36;
  const half = tall * 0.085;
  const widthOf = (letter: string): number =>
    letter === ' ' ? step * 0.62 : letter === 'I' ? step * 0.6 : step;
  let x = -([...text].reduce((sum, letter) => sum + widthOf(letter), 0) - (step - wide)) / 2;
  for (const letter of text) {
    const left = letter === 'I' ? x - wide * 0.3 : x;
    for (const stroke of LETTERS[letter] ?? []) {
      for (let i = 0; i + 1 < stroke.length; i += 1) {
        const [[ax, ay], [bx, by]] = [stroke[i] ?? [0, 0], stroke[i + 1] ?? [0, 0]];
        const from = [left + ax * wide, y + ay * tall] as const;
        const to = [left + bx * wide, y + by * tall] as const;
        const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const [ux, uy] = [((to[0] - from[0]) / long) * half, ((to[1] - from[1]) / long) * half];
        // A little past both ends, which closes the corners.
        b.quad(
          [from[0] - ux + uy, from[1] - uy - ux, z],
          [to[0] + ux + uy, to[1] + uy - ux, z],
          [to[0] + ux - uy, to[1] + uy + ux, z],
          [from[0] - ux - uy, from[1] - uy + ux, z],
          ink,
        );
      }
    }
    x += widthOf(letter);
  }
}

/** The dome from the front, on a field one wide and one high with its foot in the middle at 0. */
function drawDome(b: PlaceBuilder, z: number, body: Paint, gold: Paint): void {
  const bar = (x: number, y: number, w: number, h: number, paint: Paint, up = 0): void => {
    b.quad(
      [x - w / 2, y, z + up],
      [x + w / 2, y, z + up],
      [x + w / 2, y + h, z + up],
      [x - w / 2, y + h, z + up],
      paint,
    );
  };
  bar(0, 0, 0.86, 0.045, body);
  for (let i = -3; i <= 3; i += 1) bar(i * 0.125, 0.06, 0.055, 0.17, body);
  bar(0, 0.245, 0.8, 0.035, body);
  for (let i = -2; i <= 2; i += 1) bar(i * 0.115, 0.29, 0.05, 0.13, body);
  bar(0, 0.43, 0.6, 0.035, gold);
  const rim = (index: number): Point => {
    const angle = Math.PI * (1 - index / 12);
    return [Math.cos(angle) * 0.27, 0.475 + Math.sin(angle) * 0.29, z];
  };
  for (let i = 0; i < 12; i += 1) b.triangle([0, 0.475, z], rim(i + 1), rim(i), body);
  bar(0, 0.475, 0.022, 0.28, gold, 0.004);
  for (const side of [-1, 1]) bar(side * 0.12, 0.475, 0.018, 0.24, gold, 0.004);
  bar(0, 0.765, 0.1, 0.075, gold);
  b.triangle([-0.05, 0.85, z], [0.05, 0.85, z], [0, 0.99, z], gold);
}

/** What is seen through the doors: the stairs, and the light that falls on them. */
function drawInside(b: PlaceBuilder, night: boolean): void {
  const glow = night ? 1.7 : 1.05;
  const plate = (
    x: number,
    y: number,
    w: number,
    h: number,
    hex: number,
    z: number,
    by = 1,
  ): void => {
    b.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], {
      hex,
      glow: glow * by,
    });
  };
  const width = ENTRANCE.width - 0.2;
  plate(0, 0.02, width, 2.5, 0xd8bd8c, 0.06);
  plate(0, 0.02, width, 0.62, 0xb89a86, 0.064);
  for (let step = 0; step < 9; step += 1) {
    plate(
      0,
      0.42 + step * 0.11,
      1.9 - step * 0.13,
      0.12,
      step % 2 === 0 ? 0xf1e1c8 : 0xcfb493,
      0.07,
    );
  }
  for (const side of [-1, 1]) {
    plate(side * 1.22, 0.4, 0.16, 1.9, 0xf3e6cf, 0.07);
    plate(side * 0.98, 0.5, 0.05, 1.05, 0x6b4d22, 0.074);
    plate(side * 0.98, 1.52, 0.16, 0.16, 0xfff3cf, 0.078, 1.25);
  }
  plate(0, 1.45, 0.62, 0.8, 0xfff8e4, 0.074, 1.2);
}

interface Hung {
  readonly door: HallDoor;
  readonly y: number;
  readonly pavement: Pavement;
  readonly blockers: readonly Blocker[];
}

export interface HallStreetDoors {
  update(frame: WorldFrame, how: { readonly shown: boolean; readonly night: boolean }): void;
  /** The one the player is nearest to, once they are hung. */
  nearest(x: number, z: number): HallDoor | null;
  isOpen(door: HallDoor): boolean;
  landAt(x: number, z: number): number | null;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

export function createHallStreetDoors(host: WorldHost): HallStreetDoors {
  const { budget, materials } = host;
  let built: { readonly body: Mesh; readonly leaf: Mesh; readonly night: boolean } | null = null;
  let hung: readonly Hung[] = [];
  let at: Hung | null = null;
  let swungRad = 0;

  function takeDown(): void {
    if (built === null) return;
    for (const mesh of [built.body, built.leaf]) {
      budget.remove(mesh.name);
      mesh.geometry.dispose();
    }
    built = null;
    hung = [];
    at = null;
  }

  /** Nothing yet while the street in front of one of them is still on its way. */
  function hang(night: boolean): void {
    const [first] = HALL_DOORS;
    if (first === undefined) return;
    for (const door of HALL_DOORS) {
      const before = beside(door, 0, PAST_STEP_M);
      if (host.streetAt(before.x, before.z) === 0) return;
    }
    takeDown();
    const b = new PlaceBuilder();
    const gold: Paint = { hex: 0xf0c24f, glow: night ? 1.9 : 1.1 };
    const enamel: Paint = { hex: 0xf4ead2, glow: night ? 1.5 : 1 };
    const navy: Paint = { hex: NAVY, glow: night ? 1.6 : 1 };
    hung = HALL_DOORS.map((door): Hung => {
      const { groundY } = door;
      const pavement = pavementOf(groundY === undefined ? host : { streetAt: () => groundY }, door);
      const y = pavement.doorY;
      b.at(door.x - first.x, y - first.groundY!, door.z - first.z, door.headingRad, () => {
        addEntrance(b, { hex: NAVY, roof: 'round', night, ground: pavement });
        drawInside(b, night);
        const { headroom, roofOut, edge, sign } = ENTRANCE;
        write(b, 'CITY HALL', headroom + (edge - 0.25) / 2 + 0.01, roofOut + 0.014, 0.25, gold);
        for (const side of [1, -1]) {
          const out = sign.from + sign.w / 2;
          b.at((side * sign.thick) / 2, sign.low, out, (side * Math.PI) / 2, () => {
            const half = sign.w / 2;
            b.quad(
              [-half, 0, 0.012],
              [half, 0, 0.012],
              [half, sign.w, 0.012],
              [-half, sign.w, 0.012],
              enamel,
            );
            b.at(0, 0.13, 0.02, 0, () => {
              drawDome(b, 0, navy, gold);
            });
          });
        }
      });
      const blockers = [wallBlocker(WALL, door, y), ...entranceBlockers(door, y)];
      return { door, y, pavement, blockers };
    });
    const add = (name: string, geometry: ReturnType<PlaceBuilder['build']>): Mesh => {
      const mesh = new Mesh(geometry, materials.get('interiors'));
      mesh.name = name;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      budget.addMergedStatic(name, mesh, 'the doors of City Hall');
      return mesh;
    };
    built = {
      body: add('city-hall-doors', b.build()),
      leaf: add('city-hall-leaf', buildLeaf(LEAF_HEX, null)),
      night,
    };
    built.body.position.set(first.x, first.groundY ?? 0, first.z);
  }

  const awayM = ({ x, z }: HallDoor, toX: number, toZ: number): number =>
    Math.hypot(x - toX, z - toZ);

  function closest(x: number, z: number): Hung | null {
    let best: Hung | null = null;
    for (const one of hung) {
      if (best === null || awayM(one.door, x, z) < awayM(best.door, x, z)) best = one;
    }
    return best;
  }

  return {
    update(frame, { shown, night }): void {
      const { player } = frame;
      const near = Math.min(...HALL_DOORS.map((door) => awayM(door, player.x, player.z)));
      if (built === null) {
        if (!shown || near > SEEN_M) return;
        hang(night);
      } else if (near > GONE_M) {
        if (shown) takeDown();
      } else if (shown && built.night !== night) {
        hang(night);
      }
      if (built === null) return;
      built.body.visible = shown;
      built.leaf.visible = shown;
      const next = closest(player.x, player.z);
      if (!shown || next === null) return;
      if (next !== at) swungRad = 0;
      at = next;
      const { door, y } = next;
      const { along, out } = fromDoor(door, player.x, player.z);
      const comes =
        player.alive &&
        player.mode === 'onFoot' &&
        !player.flying &&
        Math.abs(player.y - y) < 3 &&
        out > -0.6 &&
        Math.hypot(along, out) < OPENS_M;
      swungRad = swing(swungRad, comes, frame.held ? 0 : frame.deltaS);
      const hinge = beside(door, HINGE.x, HINGE.z);
      built.leaf.position.set(hinge.x, y + 0.02, hinge.z);
      built.leaf.rotation.y = door.headingRad - swungRad;
    },
    nearest: (x, z) => closest(x, z)?.door ?? null,
    isOpen: (door) => at?.door === door && swungRad > 0.9,
    landAt(x, z): number | null {
      for (const { door, pavement } of hung) {
        if (Math.abs(door.x - x) > 9 || Math.abs(door.z - z) > 9) continue;
        const { along, out } = fromDoor(door, x, z);
        if (out >= DOORSTEP_M || out < -1.2 || Math.abs(along) > ENTRANCE.width / 2) continue;
        return pavement.landAt(along, out);
      }
      return null;
    },
    collectBlockers(x, z, radiusM, out): void {
      if (!(built?.body.visible ?? false)) return;
      for (const { blockers } of hung) {
        for (const box of blockers) {
          if (
            box.minX < x + radiusM &&
            box.maxX > x - radiusM &&
            box.minZ < z + radiusM &&
            box.maxZ > z - radiusM
          ) {
            out.push(box);
          }
        }
      }
    },
    dispose: takeDown,
  };
}
