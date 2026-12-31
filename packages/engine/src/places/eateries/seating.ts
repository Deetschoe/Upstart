/**
 * Ways to sit down to eat. A restaurant is put together out of these, and which of them it uses
 * is most of what makes it another room than the next one.
 */

import type { Paint } from '../place-builder.js';
import type { RoomKit } from '../room-kit.js';

/** From the middle of a table to a chair at it, which is how far a plate is from the eater. */
const CHAIR_M = 0.67;
const [NORTH, SOUTH, EAST, WEST] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const DARK = 0x2c2a2b;

export interface TableLook {
  readonly w?: number;
  readonly d?: number;
  readonly top?: number;
  readonly chair: number;
  /** A cloth over it, hanging down a little. */
  readonly cloth?: number;
}

/** A small table with chairs at the sides named: `s` looks at the door, `n` away from it. */
export function tableFor(kit: RoomKit, x: number, z: number, sides: string, how: TableLook): void {
  const { w = 0.78, d = 0.78, top, chair, cloth } = how;
  kit.table(x, z, { w, d, ...(top === undefined ? {} : { hex: top }) });
  if (cloth !== undefined) kit.b.box(x, 0.56, z, w + 0.03, 0.198, d + 0.03, { hex: cloth });
  if (sides.includes('n')) kit.chair(x, z - CHAIR_M, NORTH, chair);
  if (sides.includes('s')) kit.chair(x, z + CHAIR_M, SOUTH, chair);
  if (sides.includes('w')) kit.chair(x - CHAIR_M, z, EAST, chair);
  if (sides.includes('e')) kit.chair(x + CHAIR_M, z, WEST, chair);
}

/** Two benches with high backs along the z axis and a table between them, for four. */
export function booth(
  kit: RoomKit,
  x: number,
  z: number,
  how: {
    readonly bench: number;
    readonly top?: number;
    readonly w?: number;
    readonly tall?: number;
  },
): void {
  // prettier-ignore
  const { bench, top, w = 1.15, tall = 1.15 } = how;
  const { b } = kit;
  kit.table(x, z, { w, d: 0.66, ...(top === undefined ? {} : { hex: top }) });
  for (const side of [-1, 1]) {
    const at = z + side * 0.72;
    b.box(x, 0.08, at, w, 0.34, 0.46, { hex: bench });
    b.box(x, 0.42, at + side * 0.24, w, tall - 0.42, 0.12, { hex: bench });
    b.box(x, tall, at + side * 0.24, w + 0.04, 0.04, 0.16, { hex: DARK });
    kit.solid(x - w / 2, at + side * 0.18, x + w / 2, at + side * 0.31, tall);
    for (const across of [-1, 1]) kit.seat(x + across * w * 0.25, at - side * 0.05, side < 0 ? NORTH : SOUTH); // prettier-ignore
  }
}

/** One long table with a bench on either side, for as many as there are. Runs along z. */
export function longTable(
  kit: RoomKit,
  x: number,
  z: number,
  long: number,
  how: { readonly top?: number; readonly bench: number; readonly each?: number },
): void {
  // prettier-ignore
  const { b } = kit;
  const wood: Paint = { region: 'wood', hex: how.top ?? 0xffffff };
  b.box(x, 0.7, z, 0.84, 0.055, long, wood);
  for (const end of [-1, 1]) {
    b.box(x, 0, z + end * (long / 2 - 0.35), 0.7, 0.7, 0.08, wood);
    for (const side of [-1, 1]) b.box(x + side * 0.7, 0, z + end * (long / 2 - 0.4), 0.26, 0.41, 0.06, { hex: how.bench }); // prettier-ignore
  }
  kit.solid(x - 0.42, z - long / 2, x + 0.42, z + long / 2, 0.76);
  kit.tableTop(x, 0.757, z, 0.84, long);
  const count = Math.floor(long / (how.each ?? 0.8));
  for (const side of [-1, 1]) {
    b.box(x + side * 0.7, 0.41, z, 0.3, 0.05, long, { hex: how.bench });
    for (let i = 0; i < count; i += 1) {
      kit.seat(x + side * 0.7, z + ((i + 0.5) / count - 0.5) * long, side < 0 ? EAST : WEST);
    }
  }
}

export interface Bar {
  /** The middle of the top, in the room, and how long it is along x or along z. */
  readonly x: number;
  readonly z: number;
  readonly long: number;
  readonly along: 'x' | 'z';
  /** On which side of it people sit: towards more x or z, or towards less. */
  readonly side: 1 | -1;
  readonly front: Paint;
  readonly top: Paint;
  readonly stool: number;
  readonly seats: number;
  readonly deep?: number;
}

/** A bar at the height of a table, with fixed stools: whoever cooks puts it down himself. */
export function bar(kit: RoomKit, how: Bar): void {
  const { b } = kit;
  const { x, z, long, along, side, front, top, stool, seats, deep = 0.62 } = how;
  const isX = along === 'x';
  const [w, d] = isX ? [long, deep] : [deep, long];
  b.box(x, 0, z, w - (isX ? 0 : 0.2), 0.7, d - (isX ? 0.2 : 0), front);
  b.box(x, 0.7, z, w, 0.055, d, top);
  kit.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 1);
  kit.tableTop(x, 0.757, z, w, d);
  const out = side * (deep / 2 + 0.36);
  const heading = isX ? (side > 0 ? SOUTH : NORTH) : side > 0 ? WEST : EAST;
  for (let i = 0; i < seats; i += 1) {
    const at = ((i + 0.5) / seats - 0.5) * long;
    const [sx, sz] = isX ? [x + at, z + out] : [x + out, z + at];
    b.tin(sx, 0.4, sz, 0.19, 0.19, 0.07, { hex: stool }, { sides: 10 });
    b.tin(sx, 0, sz, 0.16, 0.035, 0.05, { hex: DARK }, { sides: 8 });
    b.box(sx, 0.04, sz, 0.05, 0.37, 0.05, { hex: 0xb9c0c4 });
    kit.seat(sx, sz, heading);
  }
}

/** A bench against a side wall with a row of small tables in front of it. */
export function banquette(
  kit: RoomKit,
  wall: 'west' | 'east',
  zs: readonly number[],
  how: TableLook & { readonly bench: number },
): void {
  // prettier-ignore
  const { b } = kit;
  const side = wall === 'west' ? -1 : 1;
  const edge = side * (kit.plan.size.width / 2);
  const [first = 0, last = 0] = [zs[0], zs[zs.length - 1]];
  const [middle, long] = [(first + last) / 2, last - first + 1.1];
  b.box(edge - side * 0.3, 0, middle, 0.56, 0.42, long, { hex: how.bench });
  b.box(edge - side * 0.07, 0.42, middle, 0.14, 0.62, long, { hex: how.bench });
  b.box(edge - side * 0.07, 1.04, middle, 0.18, 0.05, long + 0.04, { hex: DARK });
  for (const z of zs) {
    tableFor(kit, edge - side * 1.02, z, side < 0 ? 'e' : 'w', { w: 0.66, d: 0.66, ...how });
    kit.seat(edge - side * 0.36, z, side < 0 ? EAST : WEST);
  }
}

/** Low stools round a woven table with a brim, where everybody eats off the same tray. */
export function basketTable(
  kit: RoomKit,
  x: number,
  z: number,
  hexes: readonly [number, number],
  count = 4,
): void {
  // prettier-ignore
  const { b } = kit;
  const [one, two] = hexes;
  const rings = [[0.2, 0], [0.27, 0.12], [0.17, 0.3], [0.24, 0.5], [0.44, 0.62], [0.46, 0.7]] as const; // prettier-ignore
  rings.slice(1).forEach(([r, up], i) => {
    const [below, low] = rings[i] ?? [0.2, 0];
    b.tin(x, low, z, below, r, up - low, { hex: i % 2 === 0 ? one : two }, { sides: 14, top: null }); // prettier-ignore
  });
  b.tin(x, 0.69, z, 0.42, 0.42, 0.02, { hex: two }, { sides: 14 });
  kit.solid(x - 0.38, z - 0.38, x + 0.38, z + 0.38, 0.72);
  kit.tableTop(x, 0.712, z, 0.8, 0.8);
  for (let i = 0; i < count; i += 1) {
    const turn = ((i + 0.5) / count) * Math.PI * 2;
    const [sx, sz] = [x + Math.sin(turn) * 0.8, z + Math.cos(turn) * 0.8];
    b.tin(sx, 0, sz, 0.17, 0.21, 0.42, { region: 'wood', hex: 0x9a6236 }, { sides: 9, top: { hex: i % 2 === 0 ? one : two } }); // prettier-ignore
    kit.seat(sx, sz, turn + Math.PI);
  }
}
