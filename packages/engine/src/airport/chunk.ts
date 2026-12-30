/**
 * Draws one 800 m square of the peninsula into a single mesh, a little at a time.
 *
 * The work is a generator, so whoever runs it decides how much of a frame it may have. What can
 * be seen from far away goes first and what cannot (paint, signs, lamps, trees) goes last, so a
 * distant square is the same buffer drawn shorter.
 */

import type { BufferGeometry } from 'three';

import { FOOT_Z } from '../outer/ground.js';

import {
  CELL_M, GRID_X0, GRID_Z0, hash2, inlandAt, SIGN_HILL,
} from './land.js'; // prettier-ignore
import type { Ground } from './ground.js';
import { lineWidth, strokeText } from './lettering.js';
import { FREEWAY_HALF, LANE_M, type RoadPoint, type Route } from './routes.js';
import {
  DIAMONDS, GREENS, isBareAt, isPlayedOn, LOOP, LOOP_HALF, parklandAt, POOL, TRAIL_HALF, TRAILS, WATER_TOWER,
} from './parkland.js'; // prettier-ignore
import { Shape, SKIN, type Lay, type Plan } from './shape.js';
import { BILLBOARDS, billboard, GANTRIES, gantry, panel, writeOn } from './signs.js';
import { isAirport, padAt } from './site.js';
import {
  FIRST_ROW, PAVEMENT_M, STREET_DX, STREET_DZ, STREET_HALF, STREET_LIFT, STREET_X0, STREET_Z0, streetX, streetZ, type Lot,
} from './town.js'; // prettier-ignore

export const CHUNK_M = 800;
/** How finely the pavements of the city's last streets are cut where two of the streets meet. */
const END_STEP_M = 4;
const CELLS = CHUNK_M / CELL_M;
export const CHUNK_COLS = 12;
export const CHUNK_ROWS = 24;

export interface ChunkGeometry {
  readonly geometry: BufferGeometry;
  /** Vertices that are worth drawing from far away. */
  readonly farCount: number;
}

const TAR = 0x3a3b3e;
const PAVING = 0xa5a196;
const PAINT = 0xe6e4da;
const YELLOW = 0xe0b13c;
const BARRIER = 0xb4b2aa;
/**
 * The green the city's own last streets end in, `sfSouth` in render/sf-ground-shader.ts: any other
 * one draws a line across the ground where the model stops.
 */
const MEADOW = 0x69976c;
/** A park the city waters. */
const LAWN = 0x6f9e5c;
const INFIELD = 0xb98a5c;
const GREEN = 0x82b865;
const TOWER_BLUE = 0x6fa9c9;
const TOWER_PALE = 0x9cc4d6;
/** Trees that are tried for in one square, where there is a park in it. */
const PARK_TREES = 900;
const WORKS_NAMES: readonly string[] = Object.freeze([
  'SALAMI', 'BIOTECH', 'MORE BIOTECH', 'COLD STORAGE', 'PIVOT LABS', 'PRINTING', 'ROBOTS', 'YEAST CO',
]); // prettier-ignore

export const chunkX = (cx: number): number => GRID_X0 + cx * CHUNK_M;
export const chunkZ = (cz: number): number => GRID_Z0 + cz * CHUNK_M;

/** Which square a point belongs to. The strip along the seam belongs to the first row. */
function owns(cx: number, cz: number, x: number, z: number): boolean {
  return (
    Math.floor((x - GRID_X0) / CHUNK_M) === cx &&
    Math.max(0, Math.floor((z - GRID_Z0) / CHUNK_M)) === cz
  );
}

export function* buildChunk(
  ground: Ground,
  cx: number,
  cz: number,
): Generator<void, ChunkGeometry> {
  const { land, routes, town, fences } = ground;
  const x0 = chunkX(cx);
  const z0 = chunkZ(cz);
  const far = new Shape(x0, 0, z0);
  const near = new Shape(x0, 0, z0);

  // --- Bare ground -----------------------------------------------------------------------------
  const paintAt = (x: number, z: number, y: number): number => {
    const inland = inlandAt(x, z);
    if (inland < 55) return 0xbfb293;
    if (isAirport(x, z)) return MEADOW;
    const park = parklandAt(x, z);
    if (park !== null) {
      // Lawns that are watered, and between them slopes that nobody waters.
      if (isPlayedOn(x, z)) return LAWN;
      const dry = woodedAt(x, z) + 0.3 * hash2(Math.round(x / 80), Math.round(z / 80) + 7);
      return dry > 0.95 ? 0xb3a765 : dry > 0.7 ? 0x92a562 : LAWN;
    }
    const slope = town.slopeAt(x, z);
    if (slope > 0.42) return 0x9c8a63;
    const dry = hash2(Math.round(x / 80), Math.round(z / 80));
    if (slope > 0.17 || y > 120) return dry > 0.45 ? 0xb8a566 : 0xa39a5c;
    if (town.homesAt(x, z)) return dry > 0.5 ? MEADOW : 0x7ba274;
    return dry > 0.6 ? 0xa7a588 : dry > 0.25 ? 0x7ea078 : 0xaca58f;
  };
  const cellAt = (i: number, j: number): void => {
    const grid = land.main;
    const west = grid.x0 + i * grid.dx;
    const north = grid.z0 + j * grid.dz;
    const a = grid.node(i, j);
    const b = grid.node(i + 1, j);
    const c = grid.node(i, j + 1);
    const d = grid.node(i + 1, j + 1);
    // Nobody sees the bottom of the Bay.
    if (Math.max(a, b, c, d) < -0.9) return;
    const east = west + grid.dx;
    const south = north + grid.dz;
    // The tarmac is drawn with the terminal, and nothing shows from under it.
    const pad = padAt(west, north);
    if (
      pad !== null &&
      [padAt(east, north), padAt(west, south), padAt(east, south)].every((p) => p === pad)
    )
      return;
    // Asked for at the corners, so that one kind of ground runs into the next instead of
    // meeting it along a straight line forty metres long.
    const nw = paintAt(west, north, a);
    const ne = paintAt(east, north, b);
    const sw = paintAt(west, south, c);
    const se = paintAt(east, south, d);
    far.corner(west, a, north, nw, SKIN.ground);
    far.corner(east, d, south, se, SKIN.ground);
    far.corner(east, b, north, ne, SKIN.ground);
    far.corner(west, a, north, nw, SKIN.ground);
    far.corner(west, c, south, sw, SKIN.ground);
    far.corner(east, d, south, se, SKIN.ground);
  };
  for (let j = 0; j < CELLS; j += 1) {
    if (z0 + j * CELL_M < FOOT_Z) continue;
    for (let i = 0; i < CELLS; i += 1) cellAt(cx * CELLS + i, cz * CELLS + j);
    if (j % 2 === 1) yield;
  }
  // --- Streets ---------------------------------------------------------------------------------
  const strip = (
    shape: Shape,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    skin: number,
    how: Lay,
  ): void => {
    // prettier-ignore
    const plan: Plan = [[minX, maxZ], [maxX, maxZ], [maxX, minZ], [minX, minZ]]; // prettier-ignore
    const hex = skin === SKIN.pavement ? PAVING : TAR;
    shape.drape(land.main, plan, () => STREET_LIFT, hex, skin, how);
  };
  const lampAt = (x: number, z: number, armX: number, armZ: number): void => {
    const y = land.groundAt(x, z);
    near.box(x, y, z, 0.16, 7.2, 0.16, 0x4b5054);
    near.box(
      x + armX * 0.8,
      y + 7.1,
      z + armZ * 0.8,
      0.3 + Math.abs(armX) * 1.4,
      0.14,
      0.3 + Math.abs(armZ) * 1.4,
      0xffe2ad,
      SKIN.sign,
      0,
      true,
    );
  };
  const fromI = Math.floor((x0 - STREET_X0) / STREET_DX) - 1;
  const toI = Math.ceil((x0 + CHUNK_M - STREET_X0) / STREET_DX) + 1;
  const fromK = Math.max(FIRST_ROW, Math.floor((z0 - STREET_Z0) / STREET_DZ) - 1);
  const toK = Math.ceil((z0 + CHUNK_M - STREET_Z0) / STREET_DZ) + 1;
  const out = STREET_HALF + PAVEMENT_M;
  for (let k = fromK; k <= toK; k += 1) {
    for (let i = fromI; i <= toI; i += 1) {
      const x = streetX(i);
      const z = streetZ(k);
      if (k > FIRST_ROW && owns(cx, cz, x, z) && town.crossing(i, k)) {
        strip(far, x - STREET_HALF, x + STREET_HALF, z - STREET_HALF, z + STREET_HALF, SKIN.tar, {
          x,
          z,
          dx: 0,
          dz: 1,
          half: STREET_HALF,
        });
      }
      if (owns(cx, cz, x, z + STREET_DZ / 2) && town.aliveNS(i, k)) {
        const north = z + STREET_HALF;
        const south = z + STREET_DZ - STREET_HALF;
        const how: Lay = { x, z, dx: 0, dz: 1, half: STREET_HALF };
        strip(far, x - STREET_HALF, x + STREET_HALF, north, south, SKIN.road, how);
        strip(near, x - out, x - STREET_HALF, north, south, SKIN.pavement, {
          ...how,
          kerb: STREET_HALF,
        });
        strip(near, x + STREET_HALF, x + out, north, south, SKIN.pavement, {
          ...how,
          kerb: STREET_HALF,
        });
        lampAt(x - STREET_HALF - 0.6, z + STREET_DZ * 0.27, 1, 0);
        lampAt(x + STREET_HALF + 0.6, z + STREET_DZ * 0.73, -1, 0);
      }
      if (owns(cx, cz, x + STREET_DX / 2, z) && town.aliveEW(i, k)) {
        const how: Lay = { x, z, dx: 1, dz: 0, half: STREET_HALF };
        const west = x + STREET_HALF;
        const east = x + STREET_DX - STREET_HALF;
        strip(far, west, east, z - STREET_HALF, z + STREET_HALF, SKIN.road, how);
        // The first street has no lattice north of it to leave corners for, only the city's streets.
        const isFirst = k === FIRST_ROW + 1;
        const inset = isFirst ? 0 : out;
        let from = x + inset;
        const pave = (to: number): void => {
          if (to - from < 0.1) return;
          strip(near, from, to, z - out, z - STREET_HALF, SKIN.pavement, {
            ...how,
            kerb: STREET_HALF,
          });
        };
        for (const end of isFirst ? town.ends : []) {
          if (end.isSlip) continue;
          const middle = end.x + end.turn * (z - STREET_HALF - PAVEMENT_M / 2 - FOOT_Z);
          const reach = end.outX + (Math.abs(end.turn) * PAVEMENT_M) / 2;
          if (middle + reach < from || middle - reach > x + STREET_DX) continue;
          pave(middle - reach);
          from = Math.max(from, middle + reach);
        }
        pave(x + STREET_DX - inset);
        strip(near, x + out, x + STREET_DX - out, z + STREET_HALF, z + out, SKIN.pavement, {
          ...how,
          kerb: STREET_HALF,
        });
      }
      // Half of the first row is the city's, and with it the middle.
      if (owns(cx, cz, x + STREET_DX / 2, Math.max(FOOT_Z, z + STREET_DZ / 2))) {
        for (const lot of town.lots(i, k)) building(far, near, lot);
      }
    }
    yield;
  }

  // --- The city's own streets, as far as the first of these ----------------------------------------
  for (const { x, turn, halfX, outX, toZ, isSlip } of town.ends) {
    if (!owns(cx, cz, x, FOOT_Z)) continue;
    const long = Math.hypot(1, turn);
    const to = isSlip ? toZ : toZ - STREET_HALF;
    const drift = turn * (to - FOOT_Z);
    const how: Lay = { x, z: FOOT_Z, dx: turn / long, dz: 1 / long, half: halfX / long };
    const lay = (
      shape: Shape,
      [west, east]: readonly [number, number],
      [north, south]: readonly [number, number],
      skin: number,
      kerb?: number,
    ): void => {
      const plan: Plan = [
        [x + west + turn * (south - FOOT_Z), south],
        [x + east + turn * (south - FOOT_Z), south],
        [x + east + turn * (north - FOOT_Z), north],
        [x + west + turn * (north - FOOT_Z), north],
      ];
      const hex = skin === SKIN.pavement ? PAVING : TAR;
      const side: Lay = kerb === undefined ? how : { ...how, kerb };
      shape.drape(land.main, plan, () => STREET_LIFT, hex, skin, side);
    };
    lay(far, [-halfX, halfX], [FOOT_Z, to], SKIN.road);
    if (isSlip) continue;
    for (const [west, east] of [
      [-outX, -halfX],
      [halfX, outX],
    ] as const) {
      // Not over the road of a neighbour that runs into this one.
      const isFree = (z: number): boolean =>
        town.partAt(x + (west + east) / 2 + turn * (z - FOOT_Z), z) !== 'road';
      let from = FOOT_Z;
      for (let z = FOOT_Z; z < to; z += END_STEP_M) {
        const next = Math.min(to, z + END_STEP_M);
        if (isFree((z + next) / 2)) {
          if (next < to) continue;
          lay(near, [west, east], [from, to], SKIN.pavement, halfX / long);
        } else if (z > from) {
          lay(near, [west, east], [from, z], SKIN.pavement, halfX / long);
        }
        from = next;
      }
    }
    lampAt(x + drift / 2 - halfX - 0.6, (FOOT_Z + to) / 2, 1, 0);
  }
  yield;

  // --- The freeway and its friends ---------------------------------------------------------------
  for (const route of routes.all) {
    for (let n = 0; n + 1 < route.points.length; n += 1) {
      const a = route.points[n];
      const b = route.points[n + 1];
      // One end of its slanted front lies past the line where the city ends before its middle does.
      if (a === undefined || b === undefined || b.z + Math.abs(b.dx) * b.half < FOOT_Z) continue;
      if (!owns(cx, cz, (a.x + b.x) / 2, Math.max(FOOT_Z, (a.z + b.z) / 2))) continue;
      ribbon(route, a, b);
      if (n % 6 === 0) yield;
    }
    yield;
  }

  function ribbon(route: Route, a: RoadPoint, b: RoadPoint): void {
    const along: Lay = {
      x: a.x,
      z: a.z,
      dx: (b.x - a.x) / (b.s - a.s),
      dz: (b.z - a.z) / (b.s - a.s),
      half: a.half,
    };
    const freeway = route.id === 'freeway';
    /** Between two offsets to the right, over part of the stretch. */
    const piece = (
      shape: Shape,
      from: number,
      to: number,
      start: number,
      end: number,
      lift: number,
      hex: number,
      skin: number,
    ): void => {
      const at = (offset: number, t: number): readonly [number, number] => {
        const dx = a.dx + (b.dx - a.dx) * t;
        const dz = a.dz + (b.dz - a.dz) * t;
        return [a.x + (b.x - a.x) * t - dz * offset, a.z + (b.z - a.z) * t + dx * offset];
      };
      const plan: Plan = [at(to, end), at(from, end), at(from, start), at(to, start)];
      shape.drape(land.main, plan, () => lift, hex, skin, along);
    };
    // The edges are their own width at either end where the road narrows.
    const at = (point: RoadPoint, offset: number): readonly [number, number] => [
      point.x - point.dz * offset,
      point.z + point.dx * offset,
    ];
    const plan: Plan = [at(b, b.half), at(b, -b.half), at(a, -a.half), at(a, a.half)];
    far.drape(land.main, plan, () => route.lift, TAR, SKIN.tar, along);
    const paint = route.lift + 0.02;
    const wide = freeway && a.half > 10;
    const lane = wide ? LANE_M : 3.6;
    const lanes = wide ? 3 : 2;
    const metres = b.s - a.s;
    for (const side of [-1, 1]) {
      for (let n = 1; n < lanes; n += 1) {
        for (let from = 2; from + 3 < metres; from += 9) {
          const offset = side * lane * n;
          piece(
            near,
            offset - 0.08,
            offset + 0.08,
            from / metres,
            (from + 3) / metres,
            paint,
            PAINT,
            SKIN.sign,
          );
        }
      }
      const edge = side * lane * lanes;
      piece(near, edge - 0.09, edge + 0.09, 0, 1, paint, PAINT, SKIN.sign);
      const centre = side * (freeway ? 0.62 : 0.16);
      piece(near, centre - 0.07, centre + 0.07, 0, 1, paint, YELLOW, SKIN.sign);
    }
    // A lamp for both sides at once, standing in the concrete.
    if (freeway && a.s > 120 && Math.round(a.s / 20) % 3 === 0) {
      const x = (a.x + b.x) / 2;
      const z = (a.z + b.z) / 2;
      const y = land.groundAt(x, z);
      near.box(x, y, z, 0.24, 11, 0.24, 0x70767a);
      near.box(x, y + 10.9, z, 5.4, 0.18, 0.4, 0xffdfa6, SKIN.sign, Math.atan2(a.dx, a.dz), true);
    }
  }
  for (const fence of fences.all) {
    const { ax, ay, az, bx, by, bz, thick, high, kind } = fence;
    if (!owns(cx, cz, (ax + bx) / 2, (az + bz) / 2)) continue;
    const hex = kind === 'divider' ? BARRIER : kind === 'sound' ? 0xc2ab8a : 0xe0702a;
    far.fence(ax, ay, az, bx, by, bz, thick, high, hex);
    if (kind === 'sound') far.fence(ax, ay + high, az, bx, by + high, bz, 0.55, 0.22, 0x9b8567);
    if (kind === 'closed') closed(ax, az, bx, bz, ay);
  }
  yield;

  /** 101 goes on to San Jose. Not today. */
  function closed(ax: number, az: number, bx: number, bz: number, y: number): void {
    const x = (ax + bx) / 2;
    const z = (az + bz) / 2;
    // The road's own heading here, turned round to face whoever is arriving on it.
    const toDriver = Math.atan2(-(bz - az), bx - ax) + Math.PI;
    panel(
      near,
      ['ROAD CLOSED', 'BECAUSE: FOG'],
      x,
      y + 1.7,
      z,
      11,
      3.2,
      toDriver,
      0xe0702a,
      0x14161c,
      0.3,
    );
    for (const side of [-4.8, 4.8]) {
      near.box(
        x + Math.cos(toDriver) * side,
        y,
        z - Math.sin(toDriver) * side,
        0.25,
        2,
        0.25,
        0x4b5054,
      );
    }
  }

  // --- Signs -------------------------------------------------------------------------------------
  const { points } = routes.freeway;
  for (const sign of GANTRIES) {
    const point = points.find((each) => each.z >= sign.z);
    if (point === undefined || !owns(cx, cz, point.x, point.z)) continue;
    const heading = Math.atan2(point.dx, point.dz) + (sign.bound === 'north' ? Math.PI : 0);
    gantry(
      near,
      point.x,
      land.groundAt(point.x, point.z),
      point.z,
      heading,
      point.half,
      sign.lines,
    );
  }
  yield;
  for (const sign of BILLBOARDS) {
    const point = points.find((each) => each.z >= sign.z);
    if (point === undefined) continue;
    const right = sign.side === 'west' ? 1 : -1;
    const x = point.x - point.dz * right * (FREEWAY_HALF + 11);
    const z = point.z + point.dx * right * (FREEWAY_HALF + 11);
    if (!owns(cx, cz, x, z)) continue;
    // Turned a little towards the lanes that read it: southbound on the west side, north on the east.
    const facing = Math.atan2(point.dx, point.dz) + (right > 0 ? Math.PI + 0.22 : 0.22);
    billboard(near, x, land.groundAt(x, z), z, facing, sign);
    yield;
  }
  if (owns(cx, cz, SIGN_HILL.x + 180, SIGN_HILL.z - 105)) {
    hillsideLetters();
    yield;
  }

  /** White letters laid on the slope, the way a town that made steel would sign its name. */
  function hillsideLetters(): void {
    const { x, z, upX, upZ } = SIGN_HILL;
    const alongX = -upZ;
    const alongZ = upX;
    const how: Lay = { x, z, dx: 1, dz: 0, half: 1 };
    const high = 34;
    ['SOUTH SAN FRANCISCO', 'THE INDUSTRIAL CITY'].forEach((line, n) => {
      const start = -(lineWidth(line) * high) / 2;
      const foot = -165 - n * 50;
      strokeText(line, 1.15, (corners) => {
        const plan = corners.map(([u, v]) => {
          const a = start + u * high;
          const b = foot + v * high;
          return [x + alongX * a + upX * b, z + alongZ * a + upZ * b] as const;
        });
        far.drape(land.main, plan, () => 0.7, 0xf6f4ec, SKIN.sign, how);
      });
    });
  }

  // A loose row of them along the freeway, which is most of what a driver sees going past.
  for (let n = 0; n < points.length; n += 1) {
    const point = points[n];
    if (point === undefined || point.s < 300 || !owns(cx, cz, point.x, point.z)) continue;
    for (const side of [-1, 1]) {
      const chance = hash2(n, side + 40);
      if (chance > 0.55) continue;
      const offset = side * (point.half + 9 + chance * 14);
      const x = point.x - point.dz * offset;
      const z = point.z + point.dx * offset;
      if (town.streetAt(x, z) || inLot(x, z) || isAirport(x, z) || inlandAt(x, z) < 60) continue;
      // The verge of one road can be the middle of the next, where the old 101 lets go of ours.
      const other = routes.near(x, z);
      if (other !== null && other.distance < other.half + 5) continue;
      tree(near, x, land.groundAt(x, z), z, 1 + chance * 1.6);
    }
    if (n % 24 === 0) yield;
  }

  // --- Trees -------------------------------------------------------------------------------------
  for (let n = 0; n < 150; n += 1) {
    const x = x0 + hash2(n * 7 + cx, cz * 13 + 1) * CHUNK_M;
    const z = z0 + hash2(n * 11 + cz, cx * 17 + 2) * CHUNK_M;
    if (inlandAt(x, z) < 90 || isAirport(x, z) || town.slopeAt(x, z) > 0.5) continue;
    const road = routes.near(x, z);
    if (road !== null && road.distance < road.half + 9) continue;
    if (town.streetAt(x, z) || inLot(x, z) || z < FOOT_Z) continue;
    tree(near, x, land.groundAt(x, z), z, 0.8 + hash2(n, cx + cz * 31) * 0.9);
    if (n % 16 === 0) yield;
  }

  // --- The parks ---------------------------------------------------------------------------------
  for (let n = 0; n < PARK_TREES; n += 1) {
    const x = x0 + hash2(n * 5 + 3, cx * 29 + cz * 7) * CHUNK_M;
    const z = z0 + hash2(n * 3 + 1, cz * 23 + cx * 11) * CHUNK_M;
    const park = parklandAt(x, z);
    if (park === null || isBareAt(x, z) || town.streetAt(x, z)) continue;
    if (woodedAt(x, z) > park.wooded + 0.1 * hash2(n, 77) - 0.05) continue;
    const road = routes.near(x, z);
    if (road !== null && road.distance < road.half + 9) continue;
    const size = 1.3 + hash2(n, cx + cz * 31) * 1.1;
    (hash2(n, 311) > 0.3 ? cypress : tree)(near, x, land.groundAt(x, z), z, size);
    if (n % 32 === 0) yield;
  }
  if (owns(cx, cz, WATER_TOWER.x, WATER_TOWER.z)) waterTower(far, land.groundAt);
  const lift = (): number => 0.06;
  for (const [line, half, hex] of [
    ...TRAILS.map((trail) => [trail, TRAIL_HALF, 0xb7a583] as const),
    [LOOP, LOOP_HALF, 0x8a8d8b] as const,
  ]) {
    for (let n = 1; n < line.length; n += 1) {
      const [ax, az] = line[n - 1]!;
      const [bx, bz] = line[n]!;
      if (!owns(cx, cz, (ax + bx) / 2, (az + bz) / 2)) continue;
      const long = Math.hypot(bx - ax, bz - az);
      const [dx, dz] = [(bx - ax) / long, (bz - az) / long];
      const [wx, wz] = [-dz * half, dx * half];
      const plan: Plan = [
        [ax + wx, az + wz], [bx + wx, bz + wz], [bx - wx, bz - wz], [ax - wx, az - wz],
      ]; // prettier-ignore
      const how: Lay = { x: ax, z: az, dx, dz, half };
      const over = (): number => (half > 2 ? 0.08 : 0.05);
      far.drape(land.main, facingUp(plan), over, hex, SKIN.ground, how);
      // Round at the bend, or its outer side would have a notch.
      const bend = Array.from({ length: 8 }, (_, m): readonly [number, number] => [
        bx + Math.sin((m / 8) * Math.PI * 2) * half,
        bz + Math.cos((m / 8) * Math.PI * 2) * half,
      ]);
      far.drape(land.main, facingUp(bend), over, hex, SKIN.ground, how);
    }
    yield;
  }
  if (owns(cx, cz, POOL.x, POOL.z)) poolHall(far, land.groundAt(POOL.x, POOL.z));
  for (const { x, z, turn, longM } of DIAMONDS) {
    if (!owns(cx, cz, x, z)) continue;
    const how: Lay = { x, z, dx: 1, dz: 0, half: 1 };
    const spot = (across: number, ahead: number): readonly [number, number] => [
      x + Math.sin(turn) * ahead + Math.cos(turn) * across,
      z + Math.cos(turn) * ahead - Math.sin(turn) * across,
    ];
    const fan = (radius: number): Plan => [
      spot(0, -3),
      ...[-0.8, -0.4, 0, 0.4, 0.8].map((at) => spot(Math.sin(at) * radius, Math.cos(at) * radius)),
    ];
    far.drape(land.main, facingUp(fan(longM * 0.42)), lift, INFIELD, SKIN.ground, how);
    const square = longM * 0.27;
    const inner = [spot(0, 3), spot(-square * 0.7, square * 0.72), spot(0, square * 1.36), spot(square * 0.7, square * 0.72)]; // prettier-ignore
    far.drape(land.main, facingUp(inner), () => 0.1, LAWN, SKIN.ground, how);
    // The net behind the batter.
    const [ax, az] = spot(-6, -4);
    const [bx, bz] = spot(6, -4);
    for (const [px, pz] of [[ax, az], spot(0, -7), [bx, bz]] as const)
      near.box(px, land.groundAt(px, pz) - 0.3, pz, 0.18, 6, 0.18, 0x6b7476);
    // Lamps on masts beside first and third base, for the games after work.
    for (const side of [-1, 1]) {
      const [px, pz] = spot(side * longM * 0.42, longM * 0.2);
      const y = land.groundAt(px, pz);
      near.box(px, y - 0.4, pz, 0.36, 17, 0.36, 0x6b7476);
      near.box(px, y + 16.4, pz, 3.4, 1.3, 0.4, 0xf6ecc9, SKIN.sign, turn, true);
    }
    yield;
  }
  for (const [x, z] of GREENS) {
    if (!owns(cx, cz, x, z)) continue;
    const how: Lay = { x, z, dx: 1, dz: 0, half: 1 };
    const round = Array.from({ length: 10 }, (_, n): readonly [number, number] => {
      const at = (n / 10) * Math.PI * 2;
      return [x + Math.sin(at) * 13, z + Math.cos(at) * 10];
    });
    far.drape(land.main, facingUp(round), lift, GREEN, SKIN.ground, how);
    const y = land.groundAt(x, z);
    near.box(x, y, z, 0.07, 2.6, 0.07, 0xf3f1ea);
    near.box(x + 0.4, y + 2.1, z, 0.75, 0.5, 0.05, 0xd2452f);
  }

  function inLot(x: number, z: number): boolean {
    const i = Math.floor((x - STREET_X0) / STREET_DX);
    const k = Math.floor((z - STREET_Z0) / STREET_DZ);
    return town
      .lots(i, k)
      .some(
        ({ box }) => x > box.minX - 3 && x < box.maxX + 3 && z > box.minZ - 3 && z < box.maxZ + 3,
      );
  }

  yield;
  const farCount = far.vertices;
  far.append(near);
  yield;
  return { geometry: far.geometry(), farCount };
}

function building(far: Shape, near: Shape, lot: Lot): void {
  const { minX, maxX, minZ, maxZ } = lot.box;
  const { baseY, topY, colour, seed } = lot;
  const { front } = lot;
  const west = front === 'west';
  const face = lot.use === 'works' ? SKIN.side : lot.use === 'shop' ? SKIN.shop : SKIN.home;
  const back = lot.use === 'works' ? SKIN.side : SKIN.home;
  const trade = 1 + Math.floor(seed * 2.99);
  far.wall(
    minX,
    maxZ,
    minX,
    minZ,
    baseY,
    topY,
    colour,
    front === 'west' ? face : front === 'south' ? SKIN.side : back,
    seed,
    baseY + 0.4,
    trade,
  );
  far.wall(
    maxX,
    minZ,
    maxX,
    maxZ,
    baseY,
    topY,
    colour,
    front === 'east' ? face : front === 'south' ? SKIN.side : back,
    seed,
    baseY + 0.4,
    trade,
  );
  const [north, south] = front === 'south' ? [back, face] : [SKIN.side, SKIN.side];
  far.wall(maxX, maxZ, minX, maxZ, baseY, topY, colour, south, seed, baseY + 0.4, trade);
  far.wall(minX, minZ, maxX, minZ, baseY, topY, colour, north, seed, baseY + 0.4, trade);
  far.slab(minX, maxX, minZ, maxZ, topY, lot.use === 'works' ? 0xa9aba6 : 0x7c7770, SKIN.roof);
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  const wide = front === 'south' ? maxX - minX : maxZ - minZ;
  const faceX = front === 'south' ? midX : west ? minX : maxX;
  const faceZ = front === 'south' ? maxZ : midZ;
  const outward = front === 'south' ? 0 : west ? -Math.PI / 2 : Math.PI / 2;
  const [outX, outZ] = [Math.sin(outward), Math.cos(outward)];
  if (lot.use === 'works') {
    near.box(midX, topY, midZ, 5, 2.2, 4, 0x8f9698);
    if (seed > 0.35) {
      const name = WORKS_NAMES[Math.floor(seed * 991) % WORKS_NAMES.length] ?? 'WORKS';
      const size = Math.min(2.2, (wide - 6) / lineWidth(name));
      writeOn(
        near,
        name,
        faceX + outX * 0.08,
        topY - 3.4,
        faceZ + outZ * 0.08,
        size,
        outward,
        0x26323d,
      );
    }
    return;
  }
  // A cornice over the street, which is what makes a box a San Francisco box.
  near.box(
    faceX + outX * 0.15,
    topY - 0.45,
    faceZ + outZ * 0.15,
    front === 'south' ? wide : 0.6,
    0.6,
    front === 'south' ? 0.6 : wide,
    0xf2ede2,
    SKIN.plain,
    0,
    true,
  );
}

/** The same corners the way round that `drape` wants them. */
function facingUp(plan: Plan): Plan {
  const area = plan.reduce((sum, [x, z], n) => {
    const [nx, nz] = plan[(n + 1) % plan.length]!;
    return sum + x * nz - nx * z;
  }, 0);
  return area < 0 ? plan : [...plan].reverse();
}

/** A drum of pale blue plates with a lid like a shallow hat. */
function waterTower(shape: Shape, groundAt: (x: number, z: number) => number): void {
  const { x, z, radius, highM } = WATER_TOWER;
  const SIDES = 20;
  const y = groundAt(x, z);
  const rim = (n: number, r: number, up: number): readonly [number, number, number] => {
    const at = (n / SIDES) * Math.PI * 2;
    return [x + Math.sin(at) * r, y + up, z + Math.cos(at) * r];
  };
  for (let n = 0; n < SIDES; n += 1) {
    const wears = n % 2 === 0 ? TOWER_BLUE : 0x679fbe;
    const lid = highM - 1.6;
    shape.quad(rim(n, radius, -3), rim(n + 1, radius, -3), rim(n + 1, radius, lid), rim(n, radius, lid), wears); // prettier-ignore
    shape.quad(rim(n, radius + 0.5, lid), rim(n + 1, radius + 0.5, lid), rim(n + 1, radius + 0.5, lid + 0.5), rim(n, radius + 0.5, lid + 0.5), TOWER_PALE); // prettier-ignore
    shape.tri(rim(n, radius + 0.5, lid + 0.5), rim(n + 1, radius + 0.5, lid + 0.5), [x, y + highM, z], TOWER_PALE); // prettier-ignore
  }
}

/** A swimming hall of the fifties: pale walls, a band of glass under the roof, a flat lid. */
function poolHall(shape: Shape, y: number): void {
  const { x, z, wide, deep, highM } = POOL;
  shape.box(x, y - 2, z, wide, highM + 1.2, deep, 0xd9d3c4);
  shape.box(x, y + highM - 2.9, z, wide + 0.12, 1.5, deep + 0.12, 0x4f8d9c);
  shape.box(x, y + highM - 0.8, z, wide + 1.8, 0.7, deep + 1.8, 0xf0ece0);
  // The way in, under a small roof of its own.
  shape.box(x, y - 1, z + deep / 2 + 0.05, 4.6, 3.8, 0.2, 0x2f5a68);
  shape.box(x, y + 3.1, z + deep / 2 + 1.4, 7, 0.35, 3, 0x3d8fa6);
}

/** How far from the middle of a wood a point is: low in the groves, high on the open slopes. */
function woodedAt(x: number, z: number): number {
  const [gx, gz] = [x / 95, z / 95];
  return 0.5 + 0.27 * (Math.sin(gx * 1.7 + Math.sin(gz)) + Math.sin(gz * 1.9 - gx * 0.8));
}

/** The dark flat-topped cypress of the coast. */
function cypress(shape: Shape, x: number, y: number, z: number, size: number): void {
  shape.box(x, y - 0.5, z, 0.42 * size, 2.7 * size, 0.42 * size, 0x5d4a38);
  const SIDES = 6;
  const ring = (n: number, up: number, wide: number): readonly [number, number, number] => {
    const at = (n / SIDES) * Math.PI * 2 + size * 9;
    const uneven = 0.82 + 0.36 * hash2(n % SIDES, Math.round(x));
    return [x + Math.sin(at) * wide * uneven, y + up * size, z + Math.cos(at) * wide * uneven];
  };
  const green = size > 1.8 ? 0x3f5f40 : 0x4b6b45;
  for (let n = 0; n < SIDES; n += 1) {
    const [low, next] = [ring(n, 2.6, 2.5 * size), ring(n + 1, 2.6, 2.5 * size)];
    shape.tri([x, y + 1.5 * size, z], next, low, 0x35503a);
    shape.quad(low, next, ring(n + 1, 4.4, 1.9 * size), ring(n, 4.4, 1.9 * size), green);
    shape.tri(ring(n, 4.4, 1.9 * size), ring(n + 1, 4.4, 1.9 * size), [x, y + 5.2 * size, z], 0x587a4c); // prettier-ignore
  }
}

function tree(shape: Shape, x: number, y: number, z: number, size: number): void {
  shape.box(x, y - 0.4, z, 0.35 * size, 2.6 * size, 0.35 * size, 0x5d4a38);
  const crown = (foot: number, top: number, wide: number, hex: number): void => {
    for (let n = 0; n < 5; n += 1) {
      const from = (n / 5) * Math.PI * 2 + size;
      const to = ((n + 1) / 5) * Math.PI * 2 + size;
      shape.tri(
        [x + Math.sin(from) * wide, y + foot, z + Math.cos(from) * wide],
        [x + Math.sin(to) * wide, y + foot, z + Math.cos(to) * wide],
        [x, y + top, z],
        hex,
      );
    }
  };
  const green = size > 1.3 ? 0x4c6b45 : 0x5c7a4a;
  crown(1.6 * size, 5.2 * size, 2 * size, green);
  crown(3.4 * size, 7.4 * size, 1.45 * size, green);
}
