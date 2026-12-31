/** Aquatic Park with its bathhouse, Hyde Street Pier with its ships, and the turntable above. */

import type { Mesh } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Sight, SightHost, Spot, Yard } from '../sights/scene.js';
import { layOut, meshesOf, type Origin } from '../sights/shapes.js';
import { playSound } from '../sights/sounds.js';
import type { Role } from '../wharf/crowd.js';
import type { Spot2 } from '../wharf/wharf-plan.js';
import { turningTable } from './cable-car.js';
import {
  APRON_R,
  bathSpot,
  coveSolids,
  HYDE_RAD,
  raiseCove,
  rowAt,
  seatAt,
  SEAT_YAW,
  SWIMMERS,
  TABLE_Y,
} from './cove.js';
import { onRun } from './kit.js';
import { paintNorth } from './north-art.js';
import { bell, creak, placed } from './props.js';
import {
  BELL_AT,
  deckOf,
  pierSpot,
  raiseShips,
  shipBell,
  shipSolids,
  shipWheel,
  WHEEL_AT,
} from './ships.js';
import {
  BATH_Y,
  CURVED_HALF,
  CURVED_PIER,
  CURVED_Y,
  PIER_END,
  SHIP_PIER,
  SHIP_PIER_Y,
  SQUARE_RIGGER,
  TURNTABLE,
} from './shore-plan.js';
import { type Extra, groundOr, shoreYard } from './shore-yard.js';
import { NORTH_SITES } from './sites-plan.js';

const HERE: Origin = Object.freeze({
  x: NORTH_SITES.aquatic.x,
  y: CURVED_Y,
  z: NORTH_SITES.aquatic.z,
});
const REACH_M = 1.7;
/** One half turn of the table, and how long a car waits on it when nobody lends a hand. */
const TURN_S = 6.5;
const WAITS_S = 34;

const SPINE = CURVED_PIER.map(([x, z]): [number, number, number] => [x, CURVED_Y, z]);

function isInside(ring: readonly Spot2[], x: number, z: number): boolean {
  let isIn = false;
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length] ?? [ax, az];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) isIn = !isIn;
  });
  return isIn;
}

/** The piers, the steps, the table and the deck of the ship. */
export function floorOf(x: number, z: number, feetY: number): number | null {
  const deck = deckOf(x, z);
  // Under her rail one is in the water beside her and not on her deck.
  if (deck !== null && feetY > deck - 1.2) return deck;
  if (isInside(SHIP_PIER, x, z)) return SHIP_PIER_Y;
  if (z < -3255 && x < -440) {
    if (Math.hypot(x - PIER_END.x, z - PIER_END.z) < PIER_END.r) return CURVED_Y;
    if (onRun(SPINE, CURVED_HALF, x, z) !== null) return CURVED_Y;
  }
  if (Math.hypot(x - TURNTABLE.x, z - TURNTABLE.z) < APRON_R) return TABLE_Y;
  return rowAt(x, z);
}

/** Which way somebody looks who stands on the curved pier, over its wall. */
const seaward = (i: number, side: number): Role => {
  const [x, z] = CURVED_PIER[i] ?? [0, 0];
  const [nx, nz] = CURVED_PIER[i + 1] ?? [x, z];
  const long = Math.hypot(nx - x, nz - z) || 1;
  const [ox, oz] = [((nz - z) / long) * side, (-(nx - x) / long) * side];
  const off = CURVED_HALF - 1.1;
  return {
    doing: 'rail',
    path: [[x + (nx - x) * 0.4 + ox * off, z + (nz - z) * 0.4 + oz * off]],
    yaw: Math.atan2(ox, oz),
  };
};
const away = (path: readonly Spot2[], x: number, z: number): Role => {
  const [px, pz] = path[0] ?? [0, 0];
  return { doing: 'watch', path, yaw: Math.atan2(x - px, z - pz) };
};

const ROLES: readonly Role[] = Object.freeze([
  // On the steps over the sand.
  ...(
    [
      [-14, 2],
      [-12.8, 2],
      [-6, 4],
      [2, 1],
      [3.2, 1],
      [9, 5],
      [14, 3],
      [-2.5, 6],
    ] as const
  ).map(
    // prettier-ignore
    ([along, row]): Role => ({
      doing: 'watch',
      path: [seatAt(along, row)],
      yaw: SEAT_YAW,
      isSeated: true,
    }),
  ),
  // Along the bathhouse, and on the sand.
  { doing: 'stroll', path: [bathSpot(12, -58), bathSpot(12, 56), [-350, -3104], [-262, -3160]], yaw: 0 }, // prettier-ignore
  { doing: 'stroll', path: [bathSpot(13.4, 50), bathSpot(13.4, -55)], yaw: 0 },
  { doing: 'stroll', path: [bathSpot(11, -56), bathSpot(11, 54)], yaw: 0, mps: 3 },
  away([bathSpot(19, -30)], -460, -3200),
  away([bathSpot(21, 8)], -420, -3200),
  { ...away([bathSpot(20.4, 9.4)], ...bathSpot(21, 8)), isChild: true },
  // Fishing off the pier, and those who walk out to its end.
  seaward(1, -1),
  seaward(3, -1),
  seaward(4, 1),
  seaward(6, -1),
  seaward(8, 1),
  { doing: 'stroll', path: CURVED_PIER.map(([x, z]): Spot2 => [x + 2, z + 1]), yaw: 0 },
  { doing: 'stroll', path: [...CURVED_PIER].reverse(), yaw: 0, mps: 2.9 },
  // Among the old ships.
  { doing: 'stroll', path: [pierSpot(6, 1), pierSpot(230, 1.4)], yaw: 0 },
  { doing: 'stroll', path: [pierSpot(220, -1.6), pierSpot(8, -1.2)], yaw: 0 },
  away([pierSpot(34, -1.4)], ...pierSpot(38, 3.6)),
  away([pierSpot(36, -1.8)], ...pierSpot(38, 3.6)),
  away([pierSpot(94, 0.6)], ...pierSpot(96, 4.4)),
  // Waiting for a car, and watching it go round.
  ...(
    [
      [-1.9, 7.4],
      [-2.6, 7],
      [-3.3, 7.3],
      [-7.4, 1],
      [-7.3, -0.4],
      [-6.6, -3],
    ] as const
  ).map(([dx, dz], i): Role => ({
    ...away([[TURNTABLE.x + dx, TURNTABLE.z + dz]], TURNTABLE.x, TURNTABLE.z),
    isChild: i === 4,
  })),
]);

/** 0 the beach, 1 the curved pier, 2 the ships, 3 the table. */
const partAt = (x: number, z: number): number => {
  if (z < -3255 && x < -440) return 1;
  if (z < -3300) return 2;
  return x > -240 ? 3 : 0;
};

/** The table with a car on it. Whoever stands by may put his shoulder to it. */
function table(host: WorldHost): Extra {
  const own = new PlaceBuilder();
  turningTable(own);
  const built = own.finish();
  const meshes: Mesh[] = meshesOf(host, 'aquatic-table', built, {
    x: TURNTABLE.x,
    y: TABLE_Y,
    z: TURNTABLE.z,
  });
  for (const mesh of meshes) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.rotation.y = HYDE_RAD;
  }
  let turnedS = TURN_S;
  let waitedS = 0;
  let isFacingBay = false;
  let isNear = false;
  const push = (): void => {
    turnedS = 0;
    waitedS = 0;
    isFacingBay = !isFacingBay;
    if (!isNear) return;
    host.mixer.cue('cableCarBell');
    playSound(host.mixer, creak(), 0.3);
  };
  const spot: Spot = { prompt: 'to push the cable car round', run: push };
  return {
    meshes,
    offer: (now) => {
      const off = Math.hypot(now.x - TURNTABLE.x, now.z - TURNTABLE.z);
      return turnedS >= TURN_S && off < APRON_R + 1 && off > 1 ? spot : null;
    },
    step: (now) => {
      isNear = Math.hypot(now.x - TURNTABLE.x, now.z - TURNTABLE.z) < 45;
      if (turnedS >= TURN_S) {
        waitedS += now.deltaS;
        if (waitedS > WAITS_S) push();
        return;
      }
      turnedS = Math.min(TURN_S, turnedS + now.deltaS);
      const t = turnedS / TURN_S;
      const gone = t * t * (3 - 2 * t);
      for (const mesh of meshes)
        mesh.rotation.y = HYDE_RAD + Math.PI * ((isFacingBay ? 0 : 1) + gone);
    },
    light: built.light,
    collectBlockers: (x, z, radiusM, into) => {
      if (Math.hypot(x - TURNTABLE.x, z - TURNTABLE.z) > radiusM + 5) return;
      // While it goes round there is room for whoever pushes.
      const half = turnedS < TURN_S ? 1 : 3.8;
      into.push({
        minX: TURNTABLE.x - 1.2,
        maxX: TURNTABLE.x + 1.2,
        minZ: TURNTABLE.z - half,
        maxZ: TURNTABLE.z + half,
        maxY: TABLE_Y + 3,
      });
    },
  };
}

/** Her bell can be rung and her wheel turned. */
function aboard(host: WorldHost): Extra {
  const nought: Origin = { x: 0, y: 0, z: 0 };
  const brass = placed(host, nought, 'aquatic-bell', BELL_AT, shipBell, SQUARE_RIGGER.yawRad);
  const wheel = placed(host, nought, 'aquatic-wheel', WHEEL_AT, shipWheel, SQUARE_RIGGER.yawRad);
  let rungS = 99;
  let spinS = 99;
  const ring: Spot = {
    prompt: 'to ring the bell',
    run: () => {
      rungS = 0;
      playSound(host.mixer, bell(), 0.55);
    },
  };
  const turn: Spot = {
    prompt: 'to turn the wheel',
    run: () => {
      spinS = 0;
      playSound(host.mixer, creak(), 0.6);
    },
  };
  const isAt = (
    [x, y, z]: readonly [number, number, number],
    now: { x: number; y: number; z: number },
  ): boolean =>
    // prettier-ignore
    Math.hypot(x - now.x, z - now.z) < REACH_M && Math.abs(y - now.y) < 2.4;
  return {
    meshes: [brass, wheel],
    offer: (now) => (isAt(BELL_AT, now) ? ring : isAt(WHEEL_AT, now) ? turn : null),
    step: ({ deltaS, elapsedS }) => {
      rungS += deltaS;
      spinS += deltaS;
      brass.rotation.x = Math.sin(rungS * 9) * 0.5 * Math.exp(-rungS * 1.4);
      wheel.rotation.z =
        3.4 * (1 - Math.exp(-Math.min(spinS, 9) * 1.5)) * (spinS < 9 ? 1 : 0) +
        Math.sin(elapsedS * 0.4) * 0.04;
    },
  };
}

function* yard({ host }: SightHost, night: boolean): Building<Yard> {
  const known = (x: number, z: number): number =>
    z < -3100 ? 0.4 : x > -360 ? 6 : z < -3089 ? 0.6 : BATH_Y;
  const ground = (x: number, z: number): number => groundOr(host, x, z, known(x, z), 7);
  const floor = (x: number, z: number): number => floorOf(x, z, 99) ?? ground(x, z);
  return yield* shoreYard(host, {
    name: 'aquatic',
    here: HERE,
    *build(b) {
      yield* raiseCove(b, ground, night);
      yield* raiseShips(b, night);
    },
    partOf: partAt,
    companies: [
      {
        laid: layOut({ x: 0, y: 0, z: 0 }, 0),
        roles: ROLES,
        pieceOf: ({ path }) => partAt(path[0]?.[0] ?? 0, path[0]?.[1] ?? 0),
        floorAt: floor,
      },
    ],
    flags: [
      { x: -416, y: BATH_Y + 23, z: -3064.5, wide: 2.6, high: 1.4, hexes: [0x2a5a92, 0xf6f1e4, 0xc4392c] }, // prettier-ignore
    ],
    pots: [],
    hung: SWIMMERS,
    gulls: [
      { x: 120, y: 26, z: -170, r: 30, mps: 7, turn: 0 },
      { x: 180, y: 34, z: -150, r: 38, mps: 8, turn: 2 },
      { x: -90, y: 14, z: -120, r: 24, mps: 6, turn: 4 },
      { x: 20, y: 10, z: 120, r: 26, mps: 6, turn: 1 },
    ],
    solids: [...coveSolids(ground), ...shipSolids()],
    extras: [table(host), aboard(host)],
    landAt: floorOf,
    quayY: SHIP_PIER_Y,
    hears: (x, z) => (partAt(x, z) === 1 || z < -3085 ? 'ambWater' : null),
  });
}

export function aquaticPark(sight: SightHost): Sight {
  return {
    doors: [],
    paint: () => paintNorth(sight.picture),
    yard: (night) => yard(sight, night),
    isLitByNight: true,
    halls: {},
  };
}
