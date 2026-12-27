/** The airport outside the terminal's own walls: kerb, garage, tower, tarmac. */

import { AIRPORT_Y } from './land.js';
import {
  BART_BOX,
  BOLLARD_A,
  BOLLARDS,
  COLUMN_A,
  COLUMNS,
  roofAt,
  TAXI_STAND,
  worldX,
  worldZ,
} from './hall-plan.js';
import { SKIN, type Shape } from './shape.js';
import { panel, writeOn } from './signs.js';
import { FLOOR_Y, GARAGE, PADS, RUNWAY_HALF, RUNWAYS, TOWER } from './site.js';

const WHITE = 0xf1efe9;
const STEEL = 0x8c9499;
const DARK = 0x23282e;
const WEST = -Math.PI / 2;
const PARKED: readonly number[] = Object.freeze([
  0xd9d6cc, 0x9aa3a8, 0x33506b, 0xa63c33, 0x4d6b52, 0xc7a24a, 0x2e3236,
]);

export function* drawYard(shape: Shape): Generator<void> {
  for (const pad of PADS) {
    // Tarmac is a sheet; anything with a kerb gets its edge drawn as well.
    const y = AIRPORT_Y + pad.lift;
    if (pad.lift < 0.15) {
      const lay = { x: 0, z: 0, dx: 0, dz: 1, half: 5 };
      const skin =
        pad.maxX - pad.minX > 200 && pad.maxZ - pad.minZ > 200 ? SKIN.pavement : SKIN.tar;
      if (skin === SKIN.tar)
        shape.slab(pad.minX, pad.maxX, pad.minZ, pad.maxZ, y, pad.colour, skin, lay);
      else shape.slab(pad.minX, pad.maxX, pad.minZ, pad.maxZ, y, pad.colour, SKIN.ground, lay);
    } else {
      const green = pad.lift < 0.25;
      shape.box(
        (pad.minX + pad.maxX) / 2, AIRPORT_Y - 0.4, (pad.minZ + pad.maxZ) / 2,
        pad.maxX - pad.minX, pad.lift + 0.4, pad.maxZ - pad.minZ, pad.colour, green ? SKIN.ground : SKIN.plain,
      ); // prettier-ignore
    }
  }
  yield;

  // --- The kerb ------------------------------------------------------------------------------------
  for (const b of COLUMNS) {
    shape.box(worldX(COLUMN_A), FLOOR_Y, worldZ(b), 0.7, roofAt(COLUMN_A), 0.7, WHITE);
  }
  for (const b of BOLLARDS) {
    shape.box(worldX(BOLLARD_A), FLOOR_Y, worldZ(b), 0.26, 0.95, 0.26, 0xe0b13c);
    shape.box(worldX(BOLLARD_A), FLOOR_Y + 0.72, worldZ(b), 0.28, 0.12, 0.28, DARK);
  }
  // Kerb paint: white is for people, and there is nowhere else to stop either.
  shape.slab(
    worldX(-13.9),
    worldX(-13.55),
    worldZ(-110),
    worldZ(110),
    FLOOR_Y + 0.02,
    WHITE,
    SKIN.sign,
  );
  for (let b = -104; b <= 104; b += 26) {
    if (Math.abs(b) < 34) continue;
    shape.box(worldX(-11.6), FLOOR_Y, worldZ(b), 0.16, 7, 0.16, DARK);
    shape.box(
      worldX(-12.6),
      FLOOR_Y + 6.9,
      worldZ(b),
      2.2,
      0.14,
      0.4,
      0xffe2ad,
      SKIN.sign,
      0,
      true,
    );
  }
  const taxi = { x: worldX(TAXI_STAND.a), z: worldZ(TAXI_STAND.b) };
  shape.box(taxi.x, FLOOR_Y, taxi.z, 0.22, 3.4, 0.22, STEEL);
  panel(
    shape,
    ['WAYMORE PICKUP', 'RIDES HOME'],
    taxi.x,
    FLOOR_Y + 2.7,
    taxi.z,
    4.6,
    1.3,
    WEST,
    0x11161b,
    0x9fdbe2,
  );
  const bart = {
    x: worldX((BART_BOX.a0 + BART_BOX.a1) / 2),
    z: worldZ((BART_BOX.b0 + BART_BOX.b1) / 2),
  };
  shape.box(bart.x, FLOOR_Y, bart.z, 5, 2.9, 10, 0x5b6469);
  shape.box(bart.x, FLOOR_Y + 2.9, bart.z, 6.4, 0.5, 11.4, WHITE, SKIN.plain, 0, true);
  shape.box(bart.x, FLOOR_Y, bart.z - 5.05, 3, 2.4, 0.12, 0x10161c, SKIN.sign);
  panel(
    shape,
    ['BART', 'TO THE MISSION'],
    bart.x,
    FLOOR_Y + 3.5,
    bart.z - 4.4,
    5.4,
    1.9,
    Math.PI,
    0x2166b0,
    0xffffff,
  );
  panel(shape, ['BART'], bart.x - 2.9, FLOOR_Y + 3.5, bart.z, 6, 1.6, WEST, 0x2166b0, 0xffffff);
  yield;

  // --- Parking ---------------------------------------------------------------------------------------
  const { minX, maxX, minZ, maxZ } = GARAGE;
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  const ground = AIRPORT_Y + 0.2;
  shape.box(midX, ground, midZ, maxX - minX - 3, 13, maxZ - minZ - 3, 0x3a3f43);
  for (let floor = 0; floor < 4; floor += 1) {
    const y = ground + 0.1 + floor * 3.4;
    shape.box(
      midX,
      y + (floor === 0 ? 0 : -0.1),
      midZ,
      maxX - minX,
      floor === 0 ? 0.7 : 1.15,
      maxZ - minZ,
      0xbdb9af,
    );
    for (let z = minZ + 8; z < maxZ; z += 16) {
      for (const x of [minX + 0.4, maxX - 0.4]) shape.box(x, y, z, 0.8, 3.4, 0.8, 0xa9a59b);
    }
    // Strip lights deep inside, one level each.
    for (const x of [minX + 1.42, maxX - 1.42])
      shape.box(x, y + 2.5, midZ, 0.05, 0.16, maxZ - minZ - 20, 0xfff0c4, SKIN.sign);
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
    ['PARKING', '$9 PER 12 MINUTES'],
    maxX + 0.5,
    ground + 5.2,
    midZ,
    26,
    5,
    Math.PI / 2,
    0x2a3c63,
    WHITE,
  );
  panel(shape, ['P', 'FULL. ALWAYS'], minX - 0.5, ground + 5.2, midZ, 16, 5, WEST, 0x2a3c63, WHITE);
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
  writeOn(shape, 'SFO', TOWER.x - 6.7, FLOOR_Y + 41.9, TOWER.z, 1.3, WEST, 0x1f4f63);
  yield;

  // --- Runways ---------------------------------------------------------------------------------------
  for (const runway of RUNWAYS) {
    const y = AIRPORT_Y + 0.17;
    const mark = (x: number, z: number, wide: number, long: number): void => {
      shape.slab(
        runway.x + x - wide / 2,
        runway.x + x + wide / 2,
        z - long / 2,
        z + long / 2,
        y,
        0xe9e8e2,
        SKIN.sign,
      );
    };
    for (const [end, inward] of [
      [runway.minZ, 1],
      [runway.maxZ, -1],
    ] as const) {
      for (let bar = 0; bar < 12; bar += 1) mark((bar - 5.5) * 3.4, end + inward * 24, 1.8, 30);
      for (const x of [-7, 7]) mark(x, end + inward * 320, 5, 45);
      const facing = inward > 0 ? 'S' : 'N';
      groundText(shape, facing === 'N' ? '01' : '19', runway.x, end + inward * 62, 16, inward, y);
    }
    for (let z = runway.minZ + 110; z < runway.maxZ - 100; z += 60) mark(0, z, 0.9, 30);
    for (const side of [-1, 1]) {
      mark(
        side * (RUNWAY_HALF - 1.4),
        (runway.minZ + runway.maxZ) / 2,
        0.8,
        runway.maxZ - runway.minZ,
      );
      for (let z = runway.minZ; z <= runway.maxZ; z += 60) {
        shape.box(
          runway.x + side * (RUNWAY_HALF + 1),
          AIRPORT_Y,
          z,
          0.3,
          0.5,
          0.3,
          0xfff0c4,
          SKIN.sign,
        );
      }
    }
    yield;
  }
  for (let z = 16_600; z < 19_420; z += 40) {
    shape.slab(3067.8, 3068.2, z, z + 40, AIRPORT_Y + 0.15, 0xe0b13c, SKIN.sign);
  }
  // Lines the planes are meant to park on.
  const paint = (a0: number, a1: number, b0: number, b1: number, hex: number): void => {
    shape.slab(a0, a1, b0, b1, AIRPORT_Y + 0.1, hex, SKIN.sign);
  };
  for (const z of STANDS) {
    paint(2650, 2760, z - 0.2, z + 0.2, 0xe0b13c);
    // The box a plane has to stay in, which is also where nobody may stand.
    for (const side of [-24, 24]) paint(2652, 2716, z + side - 0.15, z + side + 0.15, 0xd8503c);
    paint(2657, 2657.4, z - 4, z + 4, WHITE);
  }
  // The way out to the taxiways, and the joints the concrete was poured in.
  paint(2759.8, 2760.2, 17_640, 18_740, 0xe0b13c);
  paint(2760, 3040, 18_179.8, 18_180.2, 0xe0b13c);
  for (let x = 2660; x < 3040; x += 60) {
    shape.slab(x, x + 0.35, 17_620, 18_760, AIRPORT_Y + 0.09, 0x747674, SKIN.sign);
  }
  for (let z = 17_680; z < 18_760; z += 60) {
    shape.slab(2650, 3040, z, z + 0.35, AIRPORT_Y + 0.09, 0x747674, SKIN.sign);
  }
  // Things that drive about under planes, not driving.
  for (const [x, z, hex] of [
    [2662, 18152, 0xe0b13c],
    [2666, 18156, 0xd8d5cc],
    [2664, 18232, 0xe0702a],
    [2740, 18205, 0xd8d5cc],
  ] as const) {
    shape.box(x, AIRPORT_Y + 0.35, z, 2, 0.9, 3.6, hex);
    shape.box(x, AIRPORT_Y + 1.25, z - 0.8, 1.7, 0.9, 1.4, 0x5d7f8c, SKIN.sign);
    shape.box(x, AIRPORT_Y + 0.05, z, 2.1, 0.35, 2.6, DARK);
  }
}

/** Where the planes are parked, nose to the terminal. */
export const STANDS: readonly number[] = Object.freeze([18_128, 18_180, 18_232]);

function groundText(
  shape: Shape,
  text: string,
  x: number,
  z: number,
  high: number,
  inward: number,
  y: number,
): void {
  // Read by whoever lines up at this end, so "up" is down the runway.
  text.split('').forEach((letter, n) => {
    const across = (n - (text.length - 1) / 2) * high * 0.75 * -inward;
    const bar = (dx: number, dz: number, wide: number, long: number): void => {
      const px = x + across + dx * -inward;
      const pz = z + dz * inward;
      shape.slab(
        px - wide / 2,
        px + wide / 2,
        pz - long / 2,
        pz + long / 2,
        y,
        0xe9e8e2,
        SKIN.sign,
      );
    };
    const w = high * 0.5;
    if (letter === '1') return bar(0, 0, 1.8, high);
    bar(w / 2, letter === '9' ? high / 4 : 0, 1.8, letter === '9' ? high / 2 : high);
    bar(w / -2, letter === '9' ? 0 : 0, 1.8, high);
    bar(0, high / 2, w + 1.8, 1.8);
    if (letter === '9') bar(0, 0, w, 1.8);
    else bar(0, -high / 2, w + 1.8, 1.8);
    return undefined;
  });
}
