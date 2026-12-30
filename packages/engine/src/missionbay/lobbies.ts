/**
 * The fronts of Mission Bay: a roof over the door with the name of the house along its edge, a
 * door that turns, and what stands about there. The walls behind are the city's own.
 */

import { IRON, paint, parkBuilder, putUp, WOOD, type ParkPlace, type ParkSite } from '../park/parts.js'; // prettier-ignore
import type { PlaceBuilder } from '../places/place-builder.js';
import { choose, dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { ball, layOut, strut, type Laid } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { textWide, write } from './letters.js';
import { LOBBIES, quarters, type Lobby } from './lobby-plan.js';

const LETTERS = paint(0xf6f3e6);
const STEEL = paint(0x8f979b);
const GLASS = paint(0x5c7f8a);
const WARM = paint(0xf3d6a0);
const MAT = paint(0x34373a);
const POT = paint(0x6d7072);
const BOX_TREE = paint(0x47733c);
const CARD = [0xb98a55, 0xc79a63, 0xa87848].map(paint);
const TAPE = paint(0xe5d3a8);
const FULL = paint(0xff5a3c);
const RACKS = [0xd5432f, 0x2d6fa3, 0x3b3f42, 0xe0b13a].map(paint);

/** Something of the front that is walked round. */
type Solid = (x0: number, z0: number, x1: number, z1: number, high: number) => void;

/** The roof, and the band along its edge that the name is on. `outM` from the wall. */
function roof(
  b: PlaceBuilder,
  name: string,
  hex: number,
  high: number,
  atY: number,
  outM: number,
): number {
  // prettier-ignore
  const wide = Math.max(5.6, textWide(name, high) + 1.1);
  const band = high * 1.75;
  b.box(0, atY + band * 0.3, outM / 2, wide - 0.1, band * 0.4, outM - 0.1, WOOD);
  b.box(0, atY, outM - 0.06, wide, band, 0.12, paint(hex));
  b.box(0, atY + band, outM - 0.06, wide + 0.08, 0.06, 0.2, STEEL);
  for (const s of [-1, 1]) b.box(s * (wide / 2 - 0.05), atY, outM / 2, 0.1, band, outM, paint(hex));
  b.shining(() => {
    b.at(0, atY + (band - high) / 2, outM + 0.012, 0, () => {
      write(b, name, high, LETTERS);
    });
    for (const x of [-0.3, 0, 0.3]) b.box(x * wide, atY + band * 0.24, outM * 0.55, 0.34, 0.05, 0.34, WARM); // prettier-ignore
  });
  return wide;
}

/** A drum with leaves in it that one gets stuck in, half of it out of the wall. */
function turningDoor(b: PlaceBuilder, high: number): void {
  const [r, sides] = [1.15, 8];
  b.box(0, 0.0, 1.1, 3, 0.025, 2.1, MAT);
  b.shining(() => {
    b.box(0, 0.03, 0.03, 2.9, high - 0.05, 0.04, WARM);
  });
  for (let i = 0; i < sides; i += 1) {
    const [p, q] = [i, i + 1].map((n) => -Math.PI / 2 + (n / sides) * Math.PI) as [number, number];
    const at = (turn: number, y: number) => [Math.sin(turn) * r, y, 0.06 + Math.cos(turn) * r] as const; // prettier-ignore
    if (i === 0 || i === sides - 1 || i === 1 || i === sides - 2)
      b.quad(at(p, 0.05), at(q, 0.05), at(q, high - 0.35), at(p, high - 0.35), GLASS);
    b.quad(at(p, high - 0.35), at(q, high - 0.35), at(q, high), at(p, high), STEEL);
    strut(b, at(p, 0), at(p, high - 0.3), 0.05, STEEL, 4);
  }
  for (const turn of [0.5, -0.75]) {
    const [x, z] = [Math.sin(turn) * (r - 0.06), Math.cos(turn) * (r - 0.06)];
    for (const y of [0.1, high - 0.45]) strut(b, [0, y, 0.08], [x, y, 0.08 + z], 0.05, STEEL, 4);
    strut(b, [x, 0.1, 0.08 + z], [x, high - 0.45, 0.08 + z], 0.045, STEEL, 4);
    strut(b, [x * 0.8, 1.05, 0.08 + z * 0.8], [x * 0.25, 1.05, 0.08 + z * 0.25], 0.05, IRON, 4);
  }
  // A plain one on either side, for whoever has a trolley.
  for (const s of [-1, 1]) {
    b.box(s * 2.0, 0.02, 0.05, 1.15, high - 0.1, 0.07, GLASS);
    for (const x of [-0.6, 0.6]) b.box(s * 2.0 + x, 0, 0.07, 0.07, high, 0.1, STEEL);
    strut(b, [s * 1.6, 0.85, 0.14], [s * 1.6, 1.4, 0.14], 0.045, IRON, 4);
  }
  b.box(0, high, 0.05, 5.4, 0.12, 0.14, STEEL);
}

/** Two leaves of glass that are pushed. */
function doubleDoor(b: PlaceBuilder, high: number, wide: number): void {
  b.box(0, 0.0, 0.8, wide, 0.025, 1.4, MAT);
  b.box(0, 0, 0.02, wide + 0.5, high + 0.25, 0.05, WOOD);
  b.shining(() => {
    b.box(0, 0.05, 0.06, wide, high, 0.03, WARM);
  });
  for (const s of [-1, 1]) {
    for (const x of [0.03, wide / 2 - 0.05]) b.box(s * x, 0.02, 0.1, 0.09, high, 0.07, IRON);
    for (const y of [0.02, 0.95, high - 0.08]) b.box(s * wide * 0.25, y, 0.1, wide / 2, 0.09, 0.06, IRON); // prettier-ignore
  }
}

function planter(b: PlaceBuilder, x: number, z: number, solid: Solid): void {
  b.box(x, 0, z, 0.72, 0.55, 0.72, POT);
  ball(b, x, 0.95, z, [0.42, 0.45, 0.42], BOX_TREE, 7, 4);
  ball(b, x, 1.6, z, [0.3, 0.32, 0.3], BOX_TREE, 7, 4);
  solid(x - 0.36, z - 0.36, x + 0.36, z + 0.36, 1.4);
}

/** Everybody was at work when it came. */
function parcels(b: PlaceBuilder, x: number, z: number, roll: () => number, solid: Solid): void {
  let y = 0;
  for (let i = 0; i < 6; i += 1) {
    const [w, h, d] = [0.34 + roll() * 0.3, 0.2 + roll() * 0.2, 0.3 + roll() * 0.15];
    const [px, py] = i < 4 ? [x, y] : [x + 0.62, (i - 4) * 0.28];
    b.at(px, py, z, (roll() - 0.5) * 0.5, () => {
      b.box(0, 0, 0, w, h, d, choose(roll, CARD, TAPE));
      b.box(0, h, 0, 0.06, 0.005, d, TAPE);
      b.box(0, 0.02, d / 2, 0.06, h - 0.02, 0.006, TAPE);
    });
    if (i < 4) y += h;
  }
  solid(x - 0.3, z - 0.25, x + 0.9, z + 0.25, 1);
}

/** Hoops, and the bicycles of those who start early. */
function rack(b: PlaceBuilder, x: number, z: number, roll: () => number, solid: Solid): void {
  for (let i = 0; i < 4; i += 1) {
    const at = x + i * 0.8;
    strut(b, [at, 0, z - 0.3], [at, 0.8, z - 0.3], 0.05, STEEL, 4);
    strut(b, [at, 0.8, z - 0.3], [at, 0.8, z + 0.3], 0.05, STEEL, 4);
    strut(b, [at, 0.8, z + 0.3], [at, 0, z + 0.3], 0.05, STEEL, 4);
    if (roll() < 0.25) continue;
    const wears = choose(roll, RACKS, IRON);
    const by = at + 0.14;
    for (const s of [-1, 1])
      for (let k = 0; k < 9; k += 1) {
        const [p, q] = [(k / 9) * Math.PI * 2, ((k + 1) / 9) * Math.PI * 2];
        const on = (a: number) => [by, 0.34 + Math.cos(a) * 0.33, z + s * 0.52 + Math.sin(a) * 0.33] as const; // prettier-ignore
        strut(b, on(p), on(q), 0.035, MAT, 3);
      }
    const [back, front, crank, seat, head] = [[by, 0.34, z - 0.52], [by, 0.34, z + 0.52], [by, 0.3, z - 0.08], [by, 0.88, z - 0.2], [by, 0.86, z + 0.38]] as const; // prettier-ignore
    for (const [from, to] of [
      [back, crank],
      [crank, seat],
      [seat, head],
      [head, crank],
      [head, front],
      [seat, back],
    ] as const)
      // prettier-ignore
      strut(b, from, to, 0.04, wears, 4);
    b.box(by, 0.9, z - 0.22, 0.12, 0.06, 0.26, MAT);
    strut(b, [by - 0.24, 0.98, z + 0.36], [by + 0.24, 0.98, z + 0.36], 0.035, IRON, 4);
  }
  solid(x - 0.1, z - 0.85, x + 2.7, z + 0.85, 1);
}

function posts(b: PlaceBuilder, wide: number, outM: number, high: number, solid: Solid): void {
  for (const s of [-1, 1]) {
    const x = s * (wide / 2 - 0.35);
    b.tin(x, 0, outM - 0.35, 0.09, 0.09, high, STEEL, { sides: 8, top: null });
    solid(x - 0.1, outM - 0.45, x + 0.1, outM - 0.25, high);
  }
}

function front(b: PlaceBuilder, lobby: Lobby, roll: () => number, solid: Solid): void {
  const { name, hex } = lobby;
  switch (lobby.front) {
    case 'lab': {
      const wide = roof(b, name, hex, 0.52, 3.15, 2.5);
      posts(b, wide, 2.5, 3.2, solid);
      turningDoor(b, 2.7);
      solid(-1.2, 0, 1.2, 1.25, 2.7);
      rack(b, wide / 2 + 0.6, 1.35, roll, solid);
      planter(b, -wide / 2 + 0.2, 1, solid);
      return;
    }
    case 'home': {
      const wide = roof(b, name, hex, 0.4, 2.9, 1.7);
      doubleDoor(b, 2.4, 2.1);
      for (const s of [-1, 1]) planter(b, s * 1.9, 0.6, solid);
      parcels(b, wide / 2 - 0.3 < 2.7 ? 2.7 : wide / 2 - 0.3, 0.5, roll, solid);
      return;
    }
    case 'care': {
      const wide = roof(b, name, hex, 0.62, 3.3, 3.2);
      posts(b, wide, 3.2, 3.35, solid);
      doubleDoor(b, 2.5, 3.2);
      // Posts that a van cannot pass, and the chairs with wheels that are never where one is.
      for (let i = 0; i < 5; i += 1) {
        const x = (i - 2) * (wide / 5.5);
        b.tin(x, 0, 3.75, 0.11, 0.11, 0.9, paint(i % 2 === 0 ? hex : 0xe9b83a), { sides: 8 });
        solid(x - 0.12, 3.63, x + 0.12, 3.87, 0.9);
      }
      for (const x of [2.7, 3.4]) wheelchair(b, x, 0.75);
      solid(2.35, 0.3, 3.75, 1.2, 1);
      return;
    }
    case 'garage': {
      roof(b, name, hex, 0.6, 3.1, 0.9);
      b.box(3.9, 4.6, 0.75, 0.2, 1.5, 1.3, paint(0x2262a8));
      b.box(3.9, 2.5, 0.2, 0.12, 3.4, 0.12, IRON);
      b.shining(() => {
        for (const turn of [1, -1])
          b.at(3.9 + turn * 0.112, 4.8, 0.75, (turn * Math.PI) / 2, () => {
            write(b, 'P', 1.1, LETTERS);
          });
        // As ever.
        b.at(0, 2.5, 0.92, 0, () => {
          write(b, 'FULL', 0.34, FULL);
        });
      });
      b.box(0, 2.38, 0.82, 1.7, 0.6, 0.14, MAT);
      return;
    }
    case 'brick':
      b.at(0, lobby.highM ?? 9, 0.07, 0, () => {
        write(b, name, 1.35, paint(hex));
      });
  }
}

function wheelchair(b: PlaceBuilder, x: number, z: number): void {
  b.at(x, 0, z, 0, () => {
    b.box(0, 0.46, 0, 0.44, 0.06, 0.42, paint(0x2f5f86));
    b.box(0, 0.52, -0.2, 0.44, 0.44, 0.05, paint(0x2f5f86));
    for (const s of [-1, 1]) {
      for (let k = 0; k < 9; k += 1) {
        const [p, q] = [(k / 9) * Math.PI * 2, ((k + 1) / 9) * Math.PI * 2];
        const on = (a: number) => [s * 0.27, 0.3 + Math.cos(a) * 0.29, -0.06 + Math.sin(a) * 0.29] as const; // prettier-ignore
        strut(b, on(p), on(q), 0.03, MAT, 3);
      }
      strut(b, [s * 0.22, 0.5, 0.2], [s * 0.22, 0.1, 0.42], 0.035, STEEL, 4);
      strut(b, [s * 0.22, 0.7, -0.2], [s * 0.22, 0.7, 0.16], 0.04, MAT, 4);
      strut(b, [s * 0.22, 0.94, -0.2], [s * 0.22, 0.98, -0.36], 0.035, MAT, 4);
    }
  });
}

function* building(
  host: WorldHost,
  group: readonly Lobby[],
  mid: { x: number; z: number },
  i: number,
): Building<ParkPlace> {
  // prettier-ignore
  const b = parkBuilder();
  const solids: Blocker[] = [];
  const floor = host.streetAt(mid.x, mid.z);
  for (const lobby of group) {
    const { x, z, yaw } = lobby;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    // Close to a wall the ground is at times what the roof is.
    const outM = lobby.front === 'brick' ? 5 : 1.6;
    const y = host.streetAt(x + s * outM, z + c * outM);
    const laid: Laid = layOut({ x, y, z }, yaw);
    b.at(x - mid.x, y - floor, z - mid.z, yaw, () => {
      front(b, lobby, dice(Math.round(x * 3 + z)), (x0, z0, x1, z1, high) => {
        solids.push(laid.solid(x0, z0, x1, z1, high));
      });
    });
    yield;
  }
  const { mesh, light } = putUp(host, `lobbies-${i}`, b.finish(), { x: mid.x, y: floor, z: mid.z });
  return {
    meshes: [mesh],
    solids,
    step(now): void {
      light(now.boost);
    },
  };
}

/** One draw for all of a quarter. */
const QUARTER_M = 330;
export const LOBBY_SITES: readonly ParkSite[] = Object.freeze(
  quarters(LOBBIES, QUARTER_M).map((group, i): ParkSite => {
    const mid = {
      x: group.reduce((sum, { x }) => sum + x, 0) / group.length,
      z: group.reduce((sum, { z }) => sum + z, 0) / group.length,
    };
    const reach = Math.max(...group.map(({ x, z }) => Math.hypot(x - mid.x, z - mid.z)));
    return {
      name: `lobbies ${i}`,
      ...mid,
      seenM: reach + 190,
      build: (host) => building(host, group, mid, i),
    };
  }),
);
