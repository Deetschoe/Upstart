/** The airport outside the terminals' own walls: loop, garage, tower, trains, tarmac. */

import { AIRPORT_Y } from './land.js';
import { BART_BOX, TAXI_STAND } from './hall-plan.js';
import { drawGardens } from './gardens.js';
import { drawPickupLane } from './pickup-mesh.js';
import { strokeText, GLYPH_HIGH, lineWidth } from './lettering.js';
import { drawCab } from './heights-mesh.js';
import { SKIN, type Shape } from './shape.js';
import { gantry, panel, writeOn } from './signs.js';
import {
  APRON_LIFT, FLOOR_Y, GARAGE, PADS, RING, RUNWAYS, TAXIWAYS, TOWER, type Runway, type Strip,
} from './site.js'; // prettier-ignore
import { atGate, planeAt, TERMINALS, terminalOf, worldX, worldZ } from './terminals.js';
import { GUIDEWAY, GUIDE_Y, STATIONS } from './train.js';

const WHITE = 0xf1efe9;
const STEEL = 0x8c9499;
const DARK = 0x23282e;
const PAINT = 0xe9e8e2;
const YELLOW = 0xe0b13c;
const TARMAC = 0x4c5156;
const WEST = -Math.PI / 2;
const PARKED: readonly number[] = Object.freeze([
  0xd9d6cc, 0x9aa3a8, 0x33506b, 0xa63c33, 0x4d6b52, 0xc7a24a, 0x2e3236,
]);

/** A flat ribbon from one point to another. */
function ribbon(
  shape: Shape,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  half: number,
  y: number,
  hex: number,
  skin: number = SKIN.sign,
): void {
  const long = Math.hypot(bx - ax, bz - az) || 1;
  const [dx, dz] = [(bx - ax) / long, (bz - az) / long];
  const put = (along: number, across: number): void => {
    shape.corner(ax + dx * along - dz * across, y, az + dz * along + dx * across, hex, skin, across, along, half);
  };
  put(0, half);
  put(long, half);
  put(long, -half);
  put(0, half);
  put(long, -half);
  put(0, -half);
} // prettier-ignore

/** Paint on a strip: `along` from its `a` end, `across` to the right of whoever drives that way. */
function painter(shape: Shape, s: Strip, y: number, hex: number) {
  const long = Math.hypot(s.bx - s.ax, s.bz - s.az);
  const [dx, dz] = [(s.bx - s.ax) / long, (s.bz - s.az) / long];
  const at = (along: number, across: number): readonly [number, number] => [
    s.ax + dx * along - dz * across,
    s.az + dz * along + dx * across,
  ];
  return {
    long,
    at,
    mark(along: number, across: number, run: number, wide: number): void {
      const [x0, z0] = at(along - run / 2, across);
      const [x1, z1] = at(along + run / 2, across);
      ribbon(shape, x0, z0, x1, z1, wide / 2, y, hex);
    },
  };
}

/** Big enough to land by. Read by whoever comes in over this end. */
function groundText(shape: Shape, text: string, x: number, z: number, high: number, heading: number, y: number): void {
  const [ux, uz] = [Math.sin(heading), Math.cos(heading)];
  const start = -(lineWidth(text) * high) / 2;
  strokeText(text, GLYPH_HIGH * 0.13, (corners) => {
    const [p, q, r, s] = corners.map(([u, v]) => {
      const [across, along] = [start + u * high, v * high];
      return [x + ux * along - uz * across, y, z + uz * along + ux * across] as const;
    });
    if (p && q && r && s) shape.quad(p, q, r, s, PAINT, SKIN.sign);
  });
} // prettier-ignore

function runway(shape: Shape, r: Runway): void {
  const y = AIRPORT_Y + r.lift;
  ribbon(shape, r.ax, r.az, r.bx, r.bz, r.half, y, TARMAC, SKIN.tar);
  const { long, at, mark } = painter(shape, r, y + 0.04, PAINT);
  const heading = Math.atan2(r.bx - r.ax, r.bz - r.az);
  for (const [name, from, way] of [
    [r.names[0], 0, 1],
    [r.names[1], long, -1],
  ] as const) {
    for (let bar = 0; bar < 12; bar += 1) mark(from + way * 24, (bar - 5.5) * 4.4, 30, 2.2);
    const facing = way > 0 ? heading : heading + Math.PI;
    const [nx, nz] = at(from + way * 74, 0);
    groundText(shape, name.slice(0, 2), nx, nz, 18, facing, y + 0.04);
    const [lx, lz] = at(from + way * 48, 0);
    groundText(shape, name.slice(2), lx, lz, 16, facing, y + 0.04);
    for (const side of [-9, 9]) mark(from + way * 320, side, 45, 6);
    for (const side of [-11, 11]) for (let n = 0; n < 3; n += 1) mark(from + way * 170, side + n * 2.6 * Math.sign(side), 23, 1.6);
    // The lights that lead down to it, and the row of green over the edge.
    for (let n = 0; n <= 12; n += 1) {
      const [gx, gz] = at(from, (n / 6 - 1) * r.half);
      shape.box(gx, AIRPORT_Y, gz, 0.9, 0.6, 0.9, 0x5fe08a, SKIN.sign);
    }
  }
  for (let along = 120; along < long - 110; along += 60) mark(along, 0, 36, 0.9);
  for (const side of [-1, 1]) {
    mark(long / 2, side * (r.half - 1.6), long, 0.9);
    for (let along = 0; along <= long; along += 40) {
      const [x, z] = at(along, side * (r.half + 1));
      shape.box(x, AIRPORT_Y, z, 0.95, 0.65, 0.95, along > long - 610 ? 0xffc25a : 0xfff0c4, SKIN.sign);
    }
  }
} // prettier-ignore

/** The International Terminal's great roof: three wings on trusses, over both halls and the road. */
function greatRoof(shape: Shape): void {
  const [x0, x1] = [2262, 2352];
  const spans = [
    [18_068, 18_130, 0],
    [18_126, 18_194, 1],
    [18_190, 18_252, 2],
  ] as const;
  const steps = 12;
  for (const [z0, z1, which] of spans) {
    const height = (t: number): number => {
      const arch = Math.sin(Math.PI * (0.12 + t * 0.76));
      return FLOOR_Y + (which === 1 ? 17.4 + arch * 6.4 : 15.6 + arch * 4.6);
    };
    for (let n = 0; n < steps; n += 1) {
      const [t0, t1] = [n / steps, (n + 1) / steps];
      const [za, zb] = [z0 + (z1 - z0) * t0, z0 + (z1 - z0) * t1];
      const [ya, yb] = [height(t0), height(t1)];
      shape.quad([x0, ya + 0.7, za], [x0, yb + 0.7, zb], [x1, yb + 0.7, zb], [x1, ya + 0.7, za], 0xeef0ee);
      shape.quad([x1, ya, za], [x1, yb, zb], [x0, yb, zb], [x0, ya, za], n % 2 === 0 ? 0xf4f2ec : 0xe2e4e0, SKIN.sign);
      shape.quad([x1, ya, za], [x1, ya + 0.7, za], [x1, yb + 0.7, zb], [x1, yb, zb], WHITE);
      shape.quad([x0, yb, zb], [x0, yb + 0.7, zb], [x0, ya + 0.7, za], [x0, ya, za], WHITE);
    }
    // White masts in pairs. None of them stands in the road or in a doorway.
    for (const z of which === 1 ? [18_144.5, 18_175.5] : []) {
      for (let x = x0 + 8; x < x1; x += 24) {
        const t = (z - z0) / (z1 - z0);
        shape.box(x, AIRPORT_Y, z, 0.7, height(t) - AIRPORT_Y, 0.7, WHITE);
      }
    }
  }
  const mid = FLOOR_Y + 24.8;
  for (const [x, facing] of [[x1 + 0.3, -WEST], [x0 - 0.3, WEST]] as const) {
    writeOn(shape, 'INTERNATIONAL', x, mid, 18_160, 3.2, facing, 0x2a8494);
  }
} // prettier-ignore

/** The train round the garage, on its own bridge, with a stop beside every terminal. */
function* guideway(shape: Shape): Generator<void> {
  const y = GUIDE_Y;
  GUIDEWAY.forEach((p, n) => {
    const q = GUIDEWAY[(n + 1) % GUIDEWAY.length] ?? p;
    const long = Math.hypot(q.x - p.x, q.z - p.z);
    const turn = Math.atan2(q.x - p.x, q.z - p.z);
    const [x, z] = [(p.x + q.x) / 2, (p.z + q.z) / 2];
    shape.box(x, y - 1, z, 3.6, 1, long + 0.8, 0xc9c5ba, SKIN.plain, turn, true);
    for (const side of [-1.6, 1.6]) {
      shape.box(x + Math.cos(turn) * side, y, z - Math.sin(turn) * side, 0.25, 0.55, long + 0.5, 0xb7b3a8, SKIN.plain, turn);
    }
    const posts = Math.max(1, Math.round(long / 22));
    for (let k = 0; k < posts; k += 1) {
      const t = (k + 0.5) / posts;
      shape.box(p.x + (q.x - p.x) * t, AIRPORT_Y, p.z + (q.z - p.z) * t, 1.3, y - 1 - AIRPORT_Y, 1.3, 0xb7b3a8, SKIN.plain, turn);
    }
  });
  yield;
  for (const { x, z, heading, name } of STATIONS) {
    const put = (across: number, up: number, along: number, wide: number, high: number, long: number, hex: number, skin: number = SKIN.plain): void => {
      shape.box(x + Math.cos(heading) * across + Math.sin(heading) * along, y + up,
        z - Math.sin(heading) * across + Math.cos(heading) * along, wide, high, long, hex, skin, heading, true);
    };
    for (const side of [-1, 1]) {
      put(side * 3.6, 0, 0, 3.4, 0.5, 26, 0xc9c5ba);
      put(side * 5.2, 0.5, 0, 0.16, 2.6, 26, 0xa9c4cb, SKIN.sign);
      for (const along of [-11, 0, 11]) put(side * 4.9, 0.5, along, 0.3, 4, 0.3, STEEL);
      panel(shape, ['AIRTRAIN', name], x + Math.cos(heading) * side * 6.6, y + 3.6, z - Math.sin(heading) * side * 6.6, 9, 2, heading + side * (Math.PI / 2), 0x14456b, WHITE);
    }
    put(0, 4.5, 0, 13, 0.4, 28, WHITE);
    put(0, 4.42, 0, 9, 0.08, 24, 0xfff6de, SKIN.sign);
  }
} // prettier-ignore

/** Which way, said early enough to change lanes. */
function loopSigns(shape: Shape): void {
  const half = 8;
  gantry(shape, 2210, AIRPORT_Y, 18_152, Math.PI / 2, half, ['INTL A   T1   T2', 'T3   INTL G']);
  gantry(shape, RING.minX, AIRPORT_Y, 18_225, 0, half, ['TERMINALS 1 2 3', 'KEEP RIGHT']);
  gantry(shape, 2490, AIRPORT_Y, RING.maxZ, Math.PI / 2, half, ['TERMINAL 2', 'GATES D']);
  gantry(shape, RING.maxX, AIRPORT_Y, 18_080, Math.PI, half, ['TERMINAL 3', 'GATES E F']);
  gantry(shape, 2420, AIRPORT_Y, RING.minZ, -Math.PI / 2, half, ['INTERNATIONAL G', '101 TO CITY']);
} // prettier-ignore

/** From the outer wall of the garage to the back of the first row of cars. */
const BAY_M = 7;
/** Every level has its own, and nobody remembers which. */
const LEVELS = [
  [0xd9a13a, '1 OTTER'], [0xb8452f, '2 CRAB'], [0x2a8494, '3 PELICAN'], [0x6a4a7a, '4 WHALE'],
] as const; // prettier-ignore

/** One level: a floor, a wall as high as a bumper, posts, light, and whoever is parked there. */
function garageFloor(shape: Shape, floor: number, y: number): void {
  const { minX, maxX, minZ, maxZ } = GARAGE;
  const [midX, midZ, long, wide] = [(minX + maxX) / 2, (minZ + maxZ) / 2, maxZ - minZ, maxX - minX];
  const [hue, name] = LEVELS[floor] ?? LEVELS[0];
  shape.box(midX, y - 0.1, midZ, wide, 0.42, long, 0xbdb9af, SKIN.plain, 0, true);
  // `along` runs along a face from its middle, and `inward` into the building.
  const faces = [
    { long, put: (along: number, inward: number) => [minX + inward, midZ + along] as const, isEnd: false, facing: WEST },
    { long, put: (along: number, inward: number) => [maxX - inward, midZ + along] as const, isEnd: false, facing: -WEST },
    { long: wide, put: (along: number, inward: number) => [midX + along, minZ + inward] as const, isEnd: true, facing: Math.PI },
    { long: wide, put: (along: number, inward: number) => [midX + along, maxZ - inward] as const, isEnd: true, facing: 0 },
  ];
  faces.forEach((face, side) => {
    const piece = (along: number, inward: number, up: number, run: number, high: number, deep: number, hex: number, skin: number = SKIN.plain): void => {
      const [x, z] = face.put(along, inward);
      shape.box(x, y + up, z, face.isEnd ? run : deep, high, face.isEnd ? deep : run, hex, skin, 0, true);
    };
    piece(0, 0.15, 0.3, face.long, 0.72, 0.3, 0xcbc7bd);
    piece(0, 0.12, 0.78, face.long, 0.12, 0.3, hue);
    piece(0, 5.4, 3.02, face.long - 16, 0.08, 0.3, 0xfff0c4, SKIN.sign);
    const posts = Math.round(face.long / 12.5);
    for (let n = 0; n <= posts; n += 1) piece((n / posts - 0.5) * (face.long - 0.9), 0.5, 0.3, 0.7, 3, 0.7, 0xa9a59b);
    const bays = Math.floor((face.long - 18) / 2.9);
    for (let bay = 0; bay < bays; bay += 1) {
      const pick = (bay * 41 + floor * 67 + side * 29) % 89;
      if (pick > 52) continue;
      const along = (bay + 0.5 - bays / 2) * 2.9;
      const paint = PARKED[pick % PARKED.length] ?? WHITE;
      piece(along, 3, 0.55, 1.8, 0.62, 4.4, paint);
      piece(along, 3.5, 1.17, 1.56, 0.52, 2.3, 0x2c3a44, SKIN.sign);
      piece(along, 3.5, 1.69, 1.5, 0.06, 2, paint);
    }
    const [x, z] = face.put(face.long / 2 - 9, -0.02);
    panel(shape, [name], x, y + 0.36, z, 7.4, 1.1, face.facing, hue, WHITE, 0.1);
  });
} // prettier-ignore

export function* drawYard(shape: Shape): Generator<void> {
  for (const pad of PADS) {
    // Tarmac is a sheet; anything with a kerb gets its edge drawn as well.
    const y = AIRPORT_Y + pad.lift;
    if (pad.lift < 0.15) {
      const lay = { x: 0, z: 0, dx: 0, dz: 1, half: 5 };
      shape.slab(pad.minX, pad.maxX, pad.minZ, pad.maxZ, y, pad.colour, SKIN.ground, lay);
    } else {
      shape.box(
        (pad.minX + pad.maxX) / 2, AIRPORT_Y - 0.4, (pad.minZ + pad.maxZ) / 2,
        pad.maxX - pad.minX, pad.lift + 0.4, pad.maxZ - pad.minZ, pad.colour, pad.lift < 0.25 ? SKIN.ground : SKIN.plain,
      ); // prettier-ignore
    }
  }
  for (const way of TAXIWAYS) {
    const y = AIRPORT_Y + way.lift;
    ribbon(shape, way.ax, way.az, way.bx, way.bz, way.half, y, 0x5c6166, SKIN.tar);
    ribbon(shape, way.ax, way.az, way.bx, way.bz, 0.35, y + 0.03, YELLOW);
    const { long, at } = painter(shape, way, y, YELLOW);
    for (let along = 20; along < long; along += 40) {
      for (const side of [-1, 1]) {
        const [x, z] = at(along, side * (way.half + 0.8));
        shape.box(x, AIRPORT_Y, z, 0.7, 0.55, 0.7, 0x5b8cff, SKIN.sign);
      }
    }
  }
  yield;
  for (const r of RUNWAYS) {
    runway(shape, r);
    yield;
  }

  // --- The kerbs -----------------------------------------------------------------------------------
  for (const t of TERMINALS) {
    if (t.international) continue;
    const y = FLOOR_Y + 0.02;
    const [x0, z0] = [worldX(t, -13.7, -66), worldZ(t, -13.7, -66)];
    const [x1, z1] = [worldX(t, -13.7, 66), worldZ(t, -13.7, 66)];
    ribbon(shape, x0, z0, x1, z1, 0.17, y, WHITE);
    for (const b of [-62, -40, 40, 62]) {
      // At Terminal 2 the lane of the taxis is in between.
      const post = t.id === 't2' ? -9.9 : -11.6;
      shape.box(worldX(t, post, b), FLOOR_Y, worldZ(t, post, b), 0.16, 7, 0.16, DARK);
      shape.box(worldX(t, post - 0.8, b), FLOOR_Y + 6.9, worldZ(t, post - 0.8, b), t.inX === 0 ? 0.4 : 2.2, 0.14, t.inX === 0 ? 2.2 : 0.4, 0xffe2ad, SKIN.sign, 0, true);
    }
  }
  const home = terminalOf('t2');
  const taxi = { x: worldX(home, TAXI_STAND.a, TAXI_STAND.b), z: worldZ(home, TAXI_STAND.a, TAXI_STAND.b) };
  shape.box(taxi.x, FLOOR_Y, taxi.z, 0.22, 3.4, 0.22, STEEL);
  panel(shape, ['WAYMORE PICKUP', 'RIDES HOME'], taxi.x, FLOOR_Y + 2.7, taxi.z, 4.6, 1.3, WEST, 0x11161b, 0x9fdbe2);
  const bartA = (BART_BOX.a0 + BART_BOX.a1) / 2;
  const bartB = (BART_BOX.b0 + BART_BOX.b1) / 2;
  const bart = { x: worldX(home, bartA, bartB), z: worldZ(home, bartA, bartB) };
  shape.box(bart.x, FLOOR_Y, bart.z, 5, 2.9, 10, 0x5b6469);
  shape.box(bart.x, FLOOR_Y + 2.9, bart.z, 6.4, 0.5, 11.4, WHITE, SKIN.plain, 0, true);
  shape.box(bart.x, FLOOR_Y, bart.z - 5.05, 3, 2.4, 0.12, 0x10161c, SKIN.sign);
  panel(shape, ['BART', 'SAN FRANCISCO'], bart.x, FLOOR_Y + 3.5, bart.z - 4.4, 5.4, 1.9, Math.PI, 0x2166b0, 0xffffff);
  panel(shape, ['BART'], bart.x - 2.9, FLOOR_Y + 3.5, bart.z, 6, 1.6, WEST, 0x2166b0, 0xffffff);
  drawPickupLane(shape);
  greatRoof(shape);
  loopSigns(shape);
  yield;
  yield* guideway(shape);
  yield;

  // --- Parking ---------------------------------------------------------------------------------------
  const { minX, maxX, minZ, maxZ } = GARAGE;
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  const ground = AIRPORT_Y + 0.2;
  // Dark at the back, and open in front, where the cars stand with their noses to the light.
  shape.box(midX, ground, midZ, maxX - minX - 2 * BAY_M, 13, maxZ - minZ - 2 * BAY_M, 0x2b3034);
  for (let floor = 0; floor < 4; floor += 1) {
    const y = ground + 0.1 + floor * 3.4;
    garageFloor(shape, floor, y);
  }
  shape.box(midX, ground + 13.6, midZ, maxX - minX, 1.1, maxZ - minZ, 0xbdb9af);
  yield;
  // The top deck: four double rows of bays, and the cars of people who believed the board.
  const deck = ground + 14.7;
  for (let row = 0; row < 4; row += 1) {
    const x = minX + 14 + row * 24;
    shape.slab(x - 0.1, x + 0.1, minZ + 8, maxZ - 8, deck + 0.03, WHITE, SKIN.sign);
    for (let bay = 0; bay * 3 + 8 < maxZ - minZ - 8; bay += 1) {
      const z = minZ + 8 + bay * 3;
      shape.slab(x - 5, x + 5, z - 0.07, z + 0.07, deck + 0.03, WHITE, SKIN.sign);
      for (const side of [-1, 1]) {
        const pick = (bay * 37 + row * 101 + (side + 1) * 53) % 97;
        if (pick > 24) continue;
        const paint = PARKED[pick % PARKED.length] ?? WHITE;
        shape.box(x + side * 2.7, deck + 0.28, z + 1.5, 4.3, 0.62, 1.8, paint);
        shape.box(x + side * 2.9, deck + 0.9, z + 1.5, 2.3, 0.55, 1.56, 0x2c3a44, SKIN.sign);
        shape.box(x + side * 2.9, deck + 1.45, z + 1.5, 2, 0.06, 1.5, paint);
        shape.box(x + side * 2.7, deck, z + 1.5, 3.4, 0.4, 1.7, DARK);
      }
    }
  }
  for (const z of [minZ + 30, midZ, maxZ - 30]) {
    shape.box(midX, deck, z, 0.2, 6, 0.2, STEEL);
    shape.box(midX, deck + 6, z, 5, 0.16, 0.5, 0xffe2ad, SKIN.sign, 0, true);
  }
  panel(
    shape,
    ['PARKING', 'HOURLY AND DAILY'],
    maxX + 0.5,
    ground + 5.2,
    midZ,
    26,
    5,
    Math.PI / 2,
    0x2a3c63,
    WHITE,
  );
  panel(shape, ['P', 'GARAGE'], minX - 0.5, ground + 5.2, midZ, 16, 5, WEST, 0x2a3c63, WHITE);
  yield;

  drawGardens(shape);
  yield;

  // --- Tower -----------------------------------------------------------------------------------------
  const sides = 10;
  const levels = [[0, 5.2], [9, 4], [34, 3.4], [42, 6.4], [43.4, 6.6], [43.6, 6.1], [48, 7.6], [48.6, 7.8], [49.8, 5.6]] as const; // prettier-ignore
  for (let n = 0; n + 1 < levels.length; n += 1) {
    const low = levels[n] ?? [0, 1];
    const high = levels[n + 1] ?? low;
    const glass = n === 5;
    for (let k = 0; k < sides; k += 1) {
      const p = (k / sides) * Math.PI * 2;
      const q = ((k + 1) / sides) * Math.PI * 2;
      const corner = (
        angle: number,
        level: readonly [number, number],
      ): readonly [number, number, number] => [
        TOWER.x + Math.sin(angle) * level[1],
        FLOOR_Y + level[0],
        TOWER.z + Math.cos(angle) * level[1],
      ];
      shape.quad(
        corner(p, low),
        corner(q, low),
        corner(q, high),
        corner(p, high),
        glass ? 0x86c3cc : k % 2 === 0 ? 0xe9e6de : 0xdcd9d0,
        glass ? SKIN.sign : SKIN.plain,
      );
      if (n === levels.length - 2) {
        shape.tri(corner(p, high), corner(q, high), [TOWER.x, FLOOR_Y + 51, TOWER.z], 0xc9cfd0);
      }
    }
  }
  shape.box(TOWER.x, FLOOR_Y + 50.6, TOWER.z, 0.2, 7, 0.2, STEEL);
  shape.box(TOWER.x, FLOOR_Y + 57.4, TOWER.z, 0.6, 0.6, 0.6, 0xff4a3a, SKIN.sign, 0, true);
  drawCab(shape);
  writeOn(shape, 'SFO', TOWER.x - 6.7, FLOOR_Y + 41.9, TOWER.z, 1.3, WEST, 0x1f4f63);
  yield;

  // --- Where the planes stand ----------------------------------------------------------------------
  const flat = AIRPORT_Y + APRON_LIFT + 0.05;
  for (const t of TERMINALS) {
    for (const g of t.gates) {
      const on = (out: number, side: number): readonly [number, number] => {
        const [a, b] = atGate(g, out, side);
        return [worldX(t, a, b), worldZ(t, a, b)];
      };
      const [pa, pb] = planeAt(g);
      const middle = (pa - g.a) * -g.outB + (pb - g.b) * g.outA;
      const line = (o0: number, s0: number, o1: number, s1: number, half: number, hex: number): void => {
        const [x0, z0] = on(o0, s0);
        const [x1, z1] = on(o1, s1);
        ribbon(shape, x0, z0, x1, z1, half, flat, hex);
      };
      line(9, middle, 58, middle, 0.2, YELLOW);
      line(14.6, middle - 2.4, 14.6, middle + 2.4, 0.2, WHITE);
      for (const side of [-17.4, 17.4]) line(9, middle + side, 46, middle + side, 0.14, 0xd8503c);
    }
    yield;
  }
} // prettier-ignore
