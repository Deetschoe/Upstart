/**
 * One station on paper: where its floors are, what is over them, and where a wall is. Drawing it,
 * walking in it and looking round in it all read this, so they cannot disagree.
 *
 * All of them share one plan. A long hall lies under the street, free at both ends and paid for in
 * the middle, where stairs go on down to an island platform between two tracks.
 */

import { hallY, type Entrance, type Station } from './stations.js';

export const HALL = Object.freeze({ x: 8.2, z: 28, high: 3.6 });
/** The two lines of gates. */
export const GATES_Z = 10;
export const PLATFORM_Y = -6;
export const TRACK_Y = -7.1;
export const PLATFORM = Object.freeze({ x: 5, z: 46, ceil: -1 });
export const TRACK_X = 6.75;
export const TUNNEL_X = 9.2;
/** The stairs down to the platform. */
export const WELL = Object.freeze({ x: 2.8, head: -6, foot: -6 - PLATFORM_Y * Math.sqrt(3) - 6 });

/** The stairs of a shaft, seen going down: `u` to the right. */
export const STAIR = Object.freeze({
  half: 2.8,
  /** The escalator down is on the right, the one up on the left, the steps between. */
  belt: Object.freeze({ from: 1.5, to: 2.7 }),
  rail: 1.4,
  slope: 1 / Math.sqrt(3),
  mps: 0.95,
});
/** As much of a shaft as is open to the sky. */
export const HOLE_M = 8;
export const LANDING_M = 3.6;
/** Level ground before the first step, for whoever comes in from the street. */
export const APRON_M = 0.5;
export const PARAPET_M = 1.05;
export const SOFFIT_M = 0.45;
export const ROOM_M = 2.9;
const THICK_M = 0.2;

/** Seven ways through and a booth, across the hall. A leaf is low enough to jump. */
export const GATE = Object.freeze({
  x: -7.6, pitch: 1.05, lanes: 7, half: 0.125, long: 1.6, high: 1.02, leaf: 0.8,
}); // prettier-ignore
export const BOOTH = Object.freeze({ from: 0.4, to: 3.6, half: 1.2, high: 2.5 });
export const laneX = (lane: number): number => GATE.x + GATE.pitch * (lane + 0.5);
/** Posts and benches down the middle of the platform. */
export const POSTS_Z = Object.freeze([-36, -26, -16, 14, 24, 34]);
export const BENCHES_Z = Object.freeze([-31, -21, 19, 29]);

export interface Shaft {
  readonly x: number;
  readonly z: number;
  /** The way down, and to the right of it. */
  readonly sin: number;
  readonly cos: number;
  /** Height of the top step and of the bottom one, over the floor of the hall. */
  readonly top: number;
  readonly foot: number;
  /** Along the way down. */
  readonly run: number;
  /** Level at the bottom. */
  readonly landing: number;
  readonly entrance: Entrance | null;
}

type Turn = Pick<Shaft, 'x' | 'z' | 'sin' | 'cos'>;
export const shaftX = (at: Turn, s: number, u: number): number => at.x + s * at.sin - u * at.cos;
export const shaftZ = (at: Turn, s: number, u: number): number => at.z + s * at.cos + u * at.sin;
export const alongShaft = (at: Shaft, x: number, z: number): number =>
  (x - at.x) * at.sin + (z - at.z) * at.cos;
export const acrossShaft = (at: Shaft, x: number, z: number): number =>
  -(x - at.x) * at.cos + (z - at.z) * at.sin;
/** The floor of a shaft that far down it. */
export const shaftFloor = ({ top, foot, run }: Shaft, s: number): number =>
  s <= 0 ? top : s >= run ? foot : top - s * STAIR.slope;

export type ZoneKind = 'shaft' | 'corridor' | 'hall' | 'well' | 'platform' | 'track';

export interface Zone {
  readonly kind: ZoneKind;
  /** Corners of a shape without dents, `x, z, x, z`. */
  readonly corners: readonly number[];
  floor(x: number, z: number): number | null;
  ceil(x: number, z: number): number;
  readonly shaft?: Shaft;
}

/** Upright, from corner to corner, and this thick to both sides. */
export interface Wall {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
  readonly low: number;
  readonly high: number;
  readonly half: number;
}

export interface Opening {
  readonly side: 'x+' | 'x-' | 'z+' | 'z-';
  readonly from: number;
  readonly to: number;
}

export interface Corridor {
  /** Its four corners in turn: two at the landing and two at the hall. */
  readonly corners: readonly number[];
  readonly entrance: Entrance;
}

/** What hangs or stands at a side wall of the hall: `side` 1 is at `x` = {@link HALL}. */
export interface Fitting {
  readonly side: -1 | 1;
  readonly z: number;
}

export interface Plan {
  readonly machines: readonly Fitting[];
  /** The way out to a house over the station, in the wall at the low end. */
  readonly hasDoor: boolean;
  readonly station: Station;
  readonly y: number;
  readonly shafts: readonly Shaft[];
  readonly well: Shaft;
  readonly corridors: readonly Corridor[];
  readonly openings: readonly Opening[];
  readonly zones: readonly Zone[];
  readonly walls: readonly Wall[];
}

/** The ceiling of the hall: a barrel in the Mission, flat downtown. */
export function hallCeil({ style }: Pick<Station, 'style'>, x: number): number {
  if (style === 'mission') return 3.15 + 1.75 * Math.cos((Math.PI * x) / (2 * HALL.x));
  return HALL.high;
}

export function isInside(corners: readonly number[], x: number, z: number, by = 0): boolean {
  const count = corners.length;
  let turn = 0;
  for (let i = 0; i < count; i += 2) {
    const [ax = 0, az = 0] = [corners[i], corners[i + 1]];
    const [bx = 0, bz = 0] = [corners[(i + 2) % count], corners[(i + 3) % count]];
    turn += ax * bz - bx * az;
  }
  const sign = turn > 0 ? 1 : -1;
  for (let i = 0; i < count; i += 2) {
    const [ax = 0, az = 0] = [corners[i], corners[i + 1]];
    const [bx = 0, bz = 0] = [corners[(i + 2) % count], corners[(i + 3) % count]];
    const [dx, dz] = [bx - ax, bz - az];
    const off = (sign * (dx * (z - az) - dz * (x - ax))) / (Math.hypot(dx, dz) || 1);
    if (off < -by) return false;
  }
  return true;
}

function shaftOf(entrance: Entrance, floorY: number): Shaft {
  const top = entrance.y - floorY;
  return {
    x: entrance.x,
    z: entrance.z,
    sin: Math.sin(entrance.turn),
    cos: Math.cos(entrance.turn),
    top,
    foot: 0,
    run: top / STAIR.slope,
    landing: LANDING_M,
    entrance,
  };
}

const strip = (at: Shaft, s0: number, s1: number, half = STAIR.half): number[] =>
  [[s0, -half], [s0, half], [s1, half], [s1, -half]].flatMap(([s = 0, u = 0]) => [
    shaftX(at, s, u),
    shaftZ(at, s, u),
  ]); // prettier-ignore

/** Where the way from the landing comes through the wall of the hall. */
export function openingOf(at: Shaft): Opening | null {
  const { entrance } = at;
  if (entrance === null) return null;
  const { door, via } = entrance;
  if (via === 'end') return door;
  // Beside the hall: straight across from the landing.
  const ends = [at.run, at.run + at.landing].map((s) => shaftZ(at, s, 0));
  return { side: door.side, from: Math.min(...ends), to: Math.max(...ends) };
}

function corridorOf(at: Shaft, opening: Opening): readonly number[] {
  const end = at.run + at.landing;
  const u = at.entrance?.via === 'right' ? STAIR.half : -STAIR.half;
  const near =
    at.entrance?.via === 'end'
      ? [[end, -STAIR.half], [end, STAIR.half]]
      : [[at.run, u], [end, u]]; // prettier-ignore
  const [a, b] = near.map(([s = 0, across = 0]) => [shaftX(at, s, across), shaftZ(at, s, across)]);
  const { side, from, to } = opening;
  const wall = side === 'x+' ? HALL.x : side === 'x-' ? -HALL.x : side === 'z+' ? HALL.z : -HALL.z;
  const isX = side.startsWith('x');
  const [c, d] = [from, to].map((along) => (isX ? [wall, along] : [along, wall]));
  const [ax = 0, az = 0] = a ?? [];
  const [bx = 0, bz = 0] = b ?? [];
  const [cx = 0, cz = 0] = c ?? [];
  const [dx = 0, dz = 0] = d ?? [];
  // The two edges point the same way, or the shape would be crossed over.
  const isAlong = (bx - ax) * (dx - cx) + (bz - az) * (dz - cz) > 0;
  return isAlong ? [ax, az, bx, bz, dx, dz, cx, cz] : [ax, az, bx, bz, cx, cz, dx, dz];
}

const wall = (
  [ax, az, bx, bz]: readonly [number, number, number, number],
  low: number,
  high: number,
  half = THICK_M,
): Wall => ({ ax, az, bx, bz, low, high, half });

/** A wall that has its whole thickness on the side away from a point. */
function outer(
  [ax, az, bx, bz]: readonly [number, number, number, number],
  low: number,
  high: number,
  inX: number,
  inZ: number,
): Wall {
  const [dx, dz] = [bx - ax, bz - az];
  const long = Math.hypot(dx, dz) || 1;
  let [nx, nz] = [dz / long, -dx / long];
  if ((inX - ax) * nx + (inZ - az) * nz > 0) [nx, nz] = [-nx, -nz];
  const by = THICK_M;
  return wall([ax + nx * by, az + nz * by, bx + nx * by, bz + nz * by], low, high, by);
}

/** The straight pieces of a wall between its openings. */
export function pieces(from: number, to: number, gaps: readonly Opening[]): [number, number][] {
  const out: [number, number][] = [];
  let at = from;
  for (const gap of [...gaps].sort((a, b) => a.from - b.from)) {
    if (gap.from > at) out.push([at, gap.from]);
    at = Math.max(at, gap.to);
  }
  if (at < to) out.push([at, to]);
  return out;
}

export function planOf(station: Station): Plan {
  const y = hallY(station);
  const shafts = station.entrances.map((entrance) => shaftOf(entrance, y));
  const well: Shaft = {
    x: 0, z: WELL.head, sin: 0, cos: 1, top: 0, foot: PLATFORM_Y,
    run: -PLATFORM_Y / STAIR.slope, landing: 0, entrance: null,
  }; // prettier-ignore
  const zones: Zone[] = [];
  const walls: Wall[] = [];
  const corridors: Corridor[] = [];
  const openings: Opening[] = [];

  for (const at of shafts) {
    const opening = openingOf(at);
    if (opening === null || at.entrance === null) continue;
    openings.push(opening);
    const end = at.run + at.landing;
    const corners = corridorOf(at, opening);
    corridors.push({ corners, entrance: at.entrance });
    zones.push({
      kind: 'shaft',
      corners: strip(at, -APRON_M, end),
      floor: (x, z) => shaftFloor(at, alongShaft(at, x, z)),
      ceil: (x, z) => {
        const s = alongShaft(at, x, z);
        return s < HOLE_M
          ? Infinity
          : Math.min(at.top - SOFFIT_M, shaftFloor(at, s) + ROOM_M + 1.2);
      },
      shaft: at,
    });
    zones.push({ kind: 'corridor', corners, floor: () => 0, ceil: () => ROOM_M });
    const { via } = at.entrance;
    for (const side of [-1, 1] as const) {
      const isOpen = via !== 'end' && (via === 'right' ? 1 : -1) === side;
      const u = side * (STAIR.half + THICK_M);
      const to = isOpen ? at.run : end;
      // Past the hole there is a street over it, where nobody may run into it.
      for (const [from, till, high] of [[0, HOLE_M + 0.2, PARAPET_M], [HOLE_M, to, -SOFFIT_M]] as const) {
        walls.push(wall([shaftX(at, from, u), shaftZ(at, from, u), shaftX(at, till, u), shaftZ(at, till, u)], 0, at.top + high)); // prettier-ignore
      } // prettier-ignore
    }
    const [l, r, s] = [-STAIR.half, STAIR.half, HOLE_M + 0.1];
    walls.push(wall([shaftX(at, s, l), shaftZ(at, s, l), shaftX(at, s, r), shaftZ(at, s, r)], at.top - SOFFIT_M, at.top + PARAPET_M, 0.1)); // prettier-ignore
    if (via !== 'end') {
      const s = end + THICK_M;
      const [a, b] = [-STAIR.half, STAIR.half];
      walls.push(wall([shaftX(at, s, a), shaftZ(at, s, a), shaftX(at, s, b), shaftZ(at, s, b)], 0, ROOM_M)); // prettier-ignore
    }
    const [ax = 0, az = 0, bx = 0, bz = 0, cx = 0, cz = 0, dx = 0, dz = 0] = corners;
    const [mx, mz] = [(ax + bx + cx + dx) / 4, (az + bz + cz + dz) / 4];
    walls.push(
      outer([bx, bz, cx, cz], 0, ROOM_M, mx, mz),
      outer([dx, dz, ax, az], 0, ROOM_M, mx, mz),
    );
  }

  // The hall, with the well in its floor.
  const isWell = (x: number, z: number): boolean =>
    Math.abs(x) < WELL.x && z > WELL.head && z < WELL.head + well.run;
  zones.push({
    kind: 'hall',
    corners: [-HALL.x, -HALL.z, HALL.x, -HALL.z, HALL.x, HALL.z, -HALL.x, HALL.z],
    floor: (x, z) => (isWell(x, z) ? null : 0),
    ceil: (x) => hallCeil(station, x),
  });
  const on = (side: Opening['side']): Opening[] => openings.filter((each) => each.side === side);
  for (const side of [-1, 1] as const) {
    const x = side * (HALL.x + THICK_M);
    for (const [from, to] of pieces(-HALL.z, HALL.z, on(side > 0 ? 'x+' : 'x-'))) {
      walls.push(wall([x, from, x, to], 0, 5));
    }
    const z = side * (HALL.z + THICK_M);
    for (const [from, to] of pieces(-HALL.x, HALL.x, on(side > 0 ? 'z+' : 'z-'))) {
      walls.push(wall([from, z, to, z], 0, 5));
    }
    // The sides of the stairs are a railing up here and a wall down there.
    const rail = side * (WELL.x + 0.12);
    walls.push(wall([rail, WELL.head, rail, WELL.head + well.run], PLATFORM_Y, PARAPET_M, 0.12));
    // The end of the platform, and of what can be walked on of the track.
    walls.push(wall([-TUNNEL_X, side * (PLATFORM.z + 0.2), TUNNEL_X, side * (PLATFORM.z + 0.2)], TRACK_Y, PLATFORM.ceil)); // prettier-ignore
    walls.push(wall([side * (TUNNEL_X + 0.2), -PLATFORM.z, side * (TUNNEL_X + 0.2), PLATFORM.z], TRACK_Y, PLATFORM.ceil)); // prettier-ignore
    walls.push(wall([side * (PLATFORM.x - 0.1), -PLATFORM.z, side * (PLATFORM.x - 0.1), PLATFORM.z], TRACK_Y, PLATFORM_Y, 0.1)); // prettier-ignore
  }
  const foot = WELL.head + well.run;
  walls.push(wall([-WELL.x, foot + 0.12, WELL.x, foot + 0.12], 0, PARAPET_M, 0.12));
  walls.push(wall([-WELL.x, WELL.head - 0.12, WELL.x, WELL.head - 0.12], PLATFORM_Y, PLATFORM.ceil, 0.12)); // prettier-ignore

  zones.push({
    kind: 'well',
    corners: strip(well, 0, well.run),
    floor: (x, z) => shaftFloor(well, alongShaft(well, x, z)),
    ceil: (x) => hallCeil(station, x),
    shaft: well,
  });
  zones.push({
    kind: 'platform',
    corners: [-PLATFORM.x, -PLATFORM.z, PLATFORM.x, -PLATFORM.z, PLATFORM.x, PLATFORM.z, -PLATFORM.x, PLATFORM.z], // prettier-ignore
    floor: (x, z) => (isWell(x, z) ? null : PLATFORM_Y),
    ceil: () => PLATFORM.ceil,
  });
  for (const side of [-1, 1] as const) {
    const [a, b] = [side * PLATFORM.x, side * TUNNEL_X];
    zones.push({
      kind: 'track',
      corners: [a, -PLATFORM.z, b, -PLATFORM.z, b, PLATFORM.z, a, PLATFORM.z],
      floor: () => TRACK_Y,
      ceil: () => PLATFORM.ceil,
    });
  }
  for (const side of [-1, 1] as const) {
    const z = side * GATES_Z;
    for (let n = 0; n <= GATE.lanes; n += 1) {
      const x = GATE.x + n * GATE.pitch;
      walls.push(wall([x, z - GATE.long / 2, x, z + GATE.long / 2], 0, GATE.high, GATE.half));
    }
    for (const [from, to] of [[-HALL.x, GATE.x], [GATE.x + GATE.lanes * GATE.pitch, BOOTH.from], [BOOTH.to, HALL.x]] as const) {
      walls.push(wall([from, z, to, z], 0, 1.3, 0.05));
    } // prettier-ignore
    walls.push(wall([BOOTH.from, z, BOOTH.to, z], 0, BOOTH.high, BOOTH.half));
  }
  for (const z of POSTS_Z) walls.push(wall([-0.45, z, 0.45, z], PLATFORM_Y, PLATFORM.ceil, 0.45));
  for (const z of BENCHES_Z) walls.push(wall([0, z - 1.3, 0, z + 1.3], PLATFORM_Y, PLATFORM_Y + 0.46, 0.3)); // prettier-ignore
  const machines = ([-1, 1] as const).flatMap((end) => {
    // Across from the way in, so that they are what one sees first.
    const side = openings.some((o) => o.side === 'x-' && Math.sign(o.from + o.to) === end) ? 1 : -1;
    return [13, 14.3, 15.6].map((z): Fitting => ({ side, z: end * z }));
  });
  for (const { side, z } of machines) {
    walls.push(wall([side * (HALL.x - 0.3), z - 0.5, side * (HALL.x - 0.3), z + 0.5], 0, 2, 0.3));
  }
  const hasDoor = station.house !== null;
  return { station, y, shafts, well, corridors, openings, zones, walls, machines, hasDoor };
}

/** How far somebody may step up, or stand over a floor and still be on it. */
const STEP_M = 0.7;
const EDGE_M = 0.12;

/** The zone somebody at a height is in: the highest floor that is not over their feet. */
export function zoneAt(plan: Plan, x: number, y: number, z: number): Zone | null {
  let best: Zone | null = null;
  let bestY = -Infinity;
  for (const zone of plan.zones) {
    if (!isInside(zone.corners, x, z, EDGE_M)) continue;
    const floor = zone.floor(x, z);
    if (floor === null || floor > y + STEP_M || floor <= bestY) continue;
    best = zone;
    bestY = floor;
  }
  return best;
}

/** Whether there is air at a point, for the camera. The sky over an open shaft counts. */
export function isAir(plan: Plan, x: number, y: number, z: number): boolean {
  for (const zone of plan.zones) {
    if (!isInside(zone.corners, x, z, -0.14)) continue;
    const floor = zone.floor(x, z);
    if (floor !== null && y > floor + 0.12 && y < zone.ceil(x, z) - 0.12) return true;
  }
  return plan.shafts.some(
    (at) =>
      y > at.top + 0.2 &&
      Math.abs(alongShaft(at, x, z)) < 14 &&
      Math.abs(acrossShaft(at, x, z)) < 9,
  );
}
