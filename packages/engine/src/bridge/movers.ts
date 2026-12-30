/**
 * What moves round the bridge: gulls and pelicans level with the road, cyclists on the west walk,
 * yachts and a container ship far below. All of them are in one buffer that is written again every
 * frame, so that they are one draw, and those that are out of sight are left where they were.
 */

import { type BufferAttribute, DynamicDrawUsage, Mesh, type Material } from 'three';

import { SPAN, deckY, headingAt, placeAt } from './bridge-plan.js';
import { PAINT } from './paint.js';
import { Steel, type Point } from './steel.js';

/** What a corner does on its own. */
export const STILL = 0;
export const LEG_LEFT = 1;
export const LEG_RIGHT = 2;
/** What of a bird is farther out than this is wing. */
const WING_FROM_M = 0.2;

interface Mover {
  readonly from: number;
  readonly to: number;
  /** Writes where it is now into `pose`, and says whether anybody can see it. */
  readonly step: (now: MoversNow, pose: Pose) => boolean;
}
interface Pose {
  x: number;
  y: number;
  z: number;
  headingRad: number;
  /** Leans to one side, in radians, and nods. */
  roll: number;
  /** A wing beat or a turn of the pedals. */
  beat: number;
}
export interface MoversNow {
  readonly elapsedS: number;
  readonly deltaS: number;
  /** The player: on the bridge, and in the world. */
  readonly s: number;
  readonly off: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

const BIRD_SEEN_M = 420;
const BIKE_SEEN_M = 170;

function gull(steel: Steel, big: number, back: number, breast: number, tip: number): void {
  const p = (x: number, y: number, z: number): Point => [x * big, y * big, z * big];
  // A spindle with six sides is a body.
  const ring = (z: number, r: number, up = 0): Point[] =>
    Array.from({ length: 6 }, (_, n) => {
      const turn = (n / 6) * Math.PI * 2;
      return p(Math.cos(turn) * r, up + Math.sin(turn) * r, z);
    });
  const skins = [
    ring(0.34, 0.05, 0.06),
    ring(0.2, 0.09, 0.03),
    ring(-0.05, 0.12),
    ring(-0.42, 0.03),
  ];
  skins.forEach((front, i) => {
    const rear = skins[i + 1];
    if (rear !== undefined) steel.walls(front, rear, [back, back, back, breast, breast, breast]);
  });
  steel.tri(
    p(-0.03, 0.06, 0.34),
    p(0.03, 0.06, 0.34),
    p(0, 0.03, big > 1.4 ? 0.7 : 0.46),
    0xe8a83a,
  );
  steel.tri(
    p(0.03, 0.06, 0.34),
    p(-0.03, 0.06, 0.34),
    p(0, 0.03, big > 1.4 ? 0.7 : 0.46),
    0xe8a83a,
  );
  for (const side of [-1, 1]) {
    for (const [a, b, front, rear, hex] of [
      [0.08, 0.42, 0.14, -0.13, back],
      [0.42, 0.72, 0.09, -0.15, tip],
    ] as const) {
      const [l, r] = side > 0 ? [a, b] : [-b, -a];
      const [fl, fr] = side > 0 ? [front, front - 0.05] : [front - 0.05, front];
      steel.quad(p(l, 0.05, fl), p(r, 0.05, fr), p(r, 0.05, rear), p(l, 0.05, rear), hex);
      steel.quad(p(l, 0.05, rear), p(r, 0.05, rear), p(r, 0.05, fr), p(l, 0.05, fl), breast);
    }
  }
}

function yacht(steel: Steel, hull: number, sail: number): void {
  const deck: Point[] = [[0, 1.1, 5.4], [-1.5, 1, 1.2], [-1.3, 1, -4], [1.3, 1, -4], [1.5, 1, 1.2]]; // prettier-ignore
  const keel = deck.map(([x, , z]): Point => [x * 0.62, -0.5, z * 0.88]);
  const ring = [...deck].reverse();
  steel.walls([...keel].reverse(), ring, hull);
  steel.lid(ring, 0xd8c9a8);
  steel.bar([0, 1, 0.6], [0, 14.5, 0.3], 0.18, PAINT.white, 4);
  steel.bar([0, 2.1, 0.5], [1, 2, -4], 0.14, PAINT.white, 4);
  const cloth = (a: Point, b: Point, c: Point): void => {
    steel.tri(a, b, c, sail);
    steel.tri(c, b, a, sail);
  };
  cloth([0.05, 14.2, 0.2], [0.95, 2.2, -4], [0.1, 2.2, 0.35]);
  cloth([0.1, 12.6, 0.6], [0.8, 1.6, 0.9], [0, 1.4, 5.1]);
}

function crate(steel: Steel, at: Point, size: Point, hex: number, top: number | null = hex): void {
  const [x, y, z] = at;
  const [w, h, d] = [size[0] / 2, size[1], size[2] / 2];
  const ring = (up: number): Point[] => [[x - w, up, z + d], [x + w, up, z + d], [x + w, up, z - d], [x - w, up, z - d]]; // prettier-ignore
  steel.walls(ring(y), ring(y + h), hex);
  if (top !== null) steel.lid(ring(y + h), top);
}

function containerShip(steel: Steel): void {
  const side = (y: number, k: number): Point[] =>
    ([[-14, -112], [14, -112], [15.5, -60], [15.5, 70], [9, 104], [0, 122], [-9, 104], [-15.5, 70], [-15.5, -60]] as const) // prettier-ignore
      .map(([x, z]): Point => [x * k, y, z * (z > 100 ? 0.94 + 0.06 * k : 1)])
      .reverse();
  steel.walls(side(-2, 0.9), side(1.5, 0.96), 0x7b2d26);
  steel.walls(side(1.5, 0.96), side(13, 1), 0x23364a);
  steel.lid(side(13, 1), 0x5d6a63);
  const inks = [0xa8482f, 0x2f6186, 0xd8d3c4, 0x3f7a5b, 0xc98a2d, 0x7d8b95, 0x8c3a3f];
  for (let bay = 0; bay < 11; bay += 1) {
    const z = 88 - bay * 13.6;
    if (bay === 8) continue;
    for (let row = 0; row < 4; row += 1) {
      const high = 3 + ((bay * 5 + row * 3) % 4);
      for (let tier = 0; tier < high; tier += 1) {
        const hex = inks[(bay * 3 + row * 5 + tier * 2) % inks.length] ?? 0;
        crate(
          steel,
          [-10.5 + row * 7, 13.4 + tier * 2.7, z],
          [6.7, 2.7, 12.4],
          hex,
          tier + 1 < high ? null : hex,
        );
      }
    }
  }
  crate(steel, [0, 13, -21], [27, 24, 9], PAINT.white, 0xcfd4d2);
  crate(steel, [0, 37, -20.5], [31, 3.4, 7], 0x2b3a45, PAINT.white);
  crate(steel, [0, 13, -78], [9, 25, 9], 0xc9622e);
}

/** Somebody on a bicycle, facing south. `mark` is told which corners go round with the pedals. */
export function cyclist(
  steel: Steel,
  jacket: number,
  mark: (kind: number, build: () => void) => void,
): void {
  const frame = 0xd6dadd;
  const dark = 0x23252b;
  for (const z of [-0.52, 0.52]) {
    const rim = (n: number): Point => {
      const turn = (n / 9) * Math.PI * 2;
      return [0, 0.35 + Math.cos(turn) * 0.33, z + Math.sin(turn) * 0.33];
    };
    for (let n = 0; n < 9; n += 1) steel.bar(rim(n), rim(n + 1), 0.045, dark);
  }
  for (const [a, b] of [
    [[0, 0.35, -0.52], [0, 0.34, 0]],
    [[0, 0.34, 0], [0, 0.9, -0.2]],
    [[0, 0.34, 0], [0, 0.84, 0.36]],
    [[0, 0.8, -0.17], [0, 0.84, 0.36]],
    [[0, 0.35, 0.52], [0, 0.98, 0.34]],
    [[0, 0.35, -0.52], [0, 0.8, -0.17]],
  ] as const) steel.bar(a, b, 0.045, frame, 4); // prettier-ignore
  steel.bar([-0.24, 1, 0.38], [0.24, 1, 0.38], 0.04, dark, 4);
  steel.bar([0, 0.98, -0.24], [0, 1.45, 0.06], 0.3, jacket, 6, 0.24);
  steel.lid([[-0.12, 1.45, 0.14], [0.12, 1.45, 0.14], [0.12, 1.47, -0.06], [-0.12, 1.47, -0.06]], jacket); // prettier-ignore
  crate(steel, [0, 0.88, -0.24], [0.28, 0.2, 0.26], dark);
  for (const side of [-1, 1]) {
    steel.bar([0.15 * side, 1.4, 0.04], [0.2 * side, 1.03, 0.37], 0.09, jacket, 4);
    mark(side < 0 ? LEG_LEFT : LEG_RIGHT, () => {
      steel.bar([0.1 * side, 0.95, -0.2], [0.11 * side, 0.68, 0.14], 0.13, dark, 4);
      steel.bar([0.11 * side, 0.68, 0.14], [0.1 * side, 0.3, 0.02], 0.1, 0xc99a78, 4);
      crate(steel, [0.1 * side, 0.22, 0.06], [0.09, 0.08, 0.24], PAINT.white);
    });
  }
  crate(steel, [0, 1.5, 0.12], [0.18, 0.2, 0.19], 0xc99a78);
  crate(steel, [0, 1.66, 0.1], [0.24, 0.1, 0.3], jacket);
}

const SAILS = Object.freeze([
  { x: -4650, z: -4080, r: 150, mps: 3.1, turn: 0.4, hull: 0xf3f1ea, sail: 0xf7f5ee },
  { x: -4400, z: -4620, r: 260, mps: 3.8, turn: 2.1, hull: 0x24405c, sail: 0xf7f5ee },
  { x: -4850, z: -4900, r: 130, mps: 2.8, turn: 4, hull: 0xf3f1ea, sail: 0xd9643f },
  { x: -3950, z: -4250, r: 330, mps: 4.2, turn: 5.2, hull: 0xf3f1ea, sail: 0xf4efe0 },
  { x: -5480, z: -4350, r: 170, mps: 3, turn: 1.2, hull: 0x8c2f2a, sail: 0xf7f5ee },
]);
/** The lane of the big ships, in from the ocean under the middle of the span. */
const SHIP = Object.freeze({ fromX: -8200, toX: -2600, fromZ: -4430, toZ: -4760, mps: 7 });
export const SHIP_ROUND_S = (SHIP.toX - SHIP.fromX) / SHIP.mps;

/** Where the ship is at a time. */
export function shipX(elapsedS: number): number {
  // Somebody who walks on in the first minutes sees it come.
  const t = ((elapsedS + SHIP_ROUND_S * 0.42) / SHIP_ROUND_S) % 1;
  return SHIP.fromX + (SHIP.toX - SHIP.fromX) * t;
}

const BIKES = Object.freeze([
  { off: -11, mps: 6.2, s: 80, jacket: 0xe3b23c },
  { off: -11, mps: 5.4, s: 420, jacket: 0x3f7fae },
  { off: -12.1, mps: -6.6, s: 700, jacket: 0xc8503c },
  { off: -12.1, mps: -5.2, s: 1100, jacket: 0x5c9c64 },
  { off: -11, mps: 7.4, s: 1300, jacket: 0xe8e4d8 },
]);
const BIKE_WAY = Object.freeze({ from: -640, to: 1660 });

export interface Movers {
  readonly mesh: Mesh;
  readonly triangles: number;
  step(now: MoversNow): void;
}

export function createMovers(material: Material, origin: Point): Movers {
  const steel = new Steel();
  const kinds: number[] = [];
  const movers: Mover[] = [];
  let filled = 0;
  const fill = (kind: number): void => {
    while (filled < steel.corners) {
      kinds.push(kind);
      filled += 1;
    }
  };
  const mark = (kind: number, build: () => void): void => {
    fill(STILL);
    build();
    fill(kind);
  };
  const add = (build: () => void, step: Mover['step']): void => {
    const from = steel.corners;
    build();
    fill(STILL);
    movers.push({ from, to: steel.corners, step });
  };

  for (let n = 0; n < 9; n += 1) {
    const isPelican = n > 5;
    add(
      () => {
        if (isPelican) gull(steel, 1.75, 0x6f665c, 0x8d8376, 0x3d3833);
        else gull(steel, 1, 0x9aa6b0, 0xf7f8f6, 0x2c3138);
      },
      ({ elapsedS, s, x, z }, pose) => {
        // They hang in the wind that comes up over the road, near whoever is on it.
        const home = Math.min(1380, Math.max(-200, Math.round(s / 160) * 160 + (n % 3) * 46 - 40));
        if (isPelican) {
          // Three of them in a line, a wing's breadth over nothing.
          const t = elapsedS * 9 - (n - 6) * 4.4;
          const way = ((t % 900) + 900) % 900;
          [pose.x, pose.z] = placeAt(home - 420 + way, 27 + (n - 6) * 1.6);
          pose.y = deckY(home) + 1.5 + Math.sin(t * 0.03) * 7;
          pose.headingRad = headingAt(0);
          pose.roll = 0;
          pose.beat =
            0.16 +
            Math.sin(elapsedS * 4.4 - (n - 6) * 0.8) * 0.4 * Math.max(0, Math.sin(elapsedS * 0.31));
        } else {
          const r = 14 + n * 5;
          const angle = elapsedS * ((n % 2 === 0 ? 1 : -1) * (6.5 / r)) + n * 1.9;
          const [mx, mz] = placeAt(home, n % 2 === 0 ? 34 + n * 3 : -36);
          pose.x = mx + Math.sin(angle) * r;
          pose.z = mz + Math.cos(angle) * r;
          pose.y = deckY(home) + 2 + n * 1.3 + Math.sin(angle * 1.7 + n) * 4;
          pose.headingRad = angle + (n % 2 === 0 ? Math.PI / 2 : -Math.PI / 2);
          pose.roll = n % 2 === 0 ? 0.32 : -0.32;
          pose.beat =
            0.22 +
            Math.sin(elapsedS * 9 + n) * 0.7 * Math.max(0, Math.sin(elapsedS * 0.7 + n * 2.1));
        }
        return Math.hypot(pose.x - x, pose.z - z) < BIRD_SEEN_M;
      },
    );
  }
  const wingsEnd = steel.corners;
  SAILS.forEach(({ x, z, r, mps, turn, hull, sail }, n) => {
    add(
      () => {
        yacht(steel, hull, sail);
      },
      ({ elapsedS }, pose) => {
        const angle = elapsedS * (mps / r) + turn;
        pose.x = x + Math.sin(angle) * r;
        pose.z = z + Math.cos(angle) * r * 0.55;
        pose.y = Math.sin(elapsedS * 0.8 + n) * 0.16;
        pose.headingRad = Math.atan2(Math.cos(angle), -Math.sin(angle) * 0.55);
        pose.roll = 0.17 + Math.sin(elapsedS * 0.6 + n) * 0.04;
        pose.beat = 0;
        return true;
      },
    );
  });
  add(
    () => {
      containerShip(steel);
    },
    ({ elapsedS }, pose) => {
      pose.x = shipX(elapsedS);
      const t = (pose.x - SHIP.fromX) / (SHIP.toX - SHIP.fromX);
      pose.z = SHIP.fromZ + (SHIP.toZ - SHIP.fromZ) * t;
      pose.y = 0;
      pose.headingRad = Math.atan2(SHIP.toX - SHIP.fromX, SHIP.toZ - SHIP.fromZ);
      pose.roll = 0;
      pose.beat = 0;
      return true;
    },
  );
  for (const bike of BIKES) {
    let at = bike.s;
    let pace = Math.abs(bike.mps);
    let turned = 0;
    add(
      () => {
        cyclist(steel, bike.jacket, mark);
      },
      ({ deltaS, s, off }, pose) => {
        const way = Math.sign(bike.mps);
        // Nobody rides into somebody who stands in the way.
        const gap = (s - at) * way;
        const isBlocked = gap > 0 && gap < 7 && Math.abs(off - bike.off) < 1.5;
        pace += ((isBlocked ? 0 : Math.abs(bike.mps)) - pace) * Math.min(1, deltaS * 2.4);
        at += way * pace * deltaS;
        if (at > BIKE_WAY.to) at = BIKE_WAY.from;
        if (at < BIKE_WAY.from) at = BIKE_WAY.to;
        turned += (pace / 0.33) * 0.42 * deltaS;
        // Out round the towers with the walk.
        const fromTower = Math.min(Math.abs(at - SPAN.south), Math.abs(at - SPAN.north));
        const round = Math.min(1, Math.max(0, (13 - fromTower) / 5));
        const out = bike.off - 7 * round * round * (3 - 2 * round);
        [pose.x, pose.z] = placeAt(at, out);
        pose.y = deckY(at) + 0.16;
        const swerve = fromTower > 8 && fromTower < 13 ? 0.7 : 0;
        const isComing = (at < SPAN.north / 2 ? at : at - SPAN.north) * way < 0;
        pose.headingRad =
          headingAt(at) + (way < 0 ? Math.PI : 0) + swerve * (isComing ? 1 : -1) * way;
        pose.roll = 0;
        pose.beat = turned;
        return Math.abs(at - s) < BIKE_SEEN_M;
      },
    );
  }

  const { geometry, triangles } = steel.build();
  const position = geometry.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const flat = Float32Array.from(position.array);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'bridge-movers';
  mesh.position.set(...origin);
  mesh.updateMatrixWorld();
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  const pose: Pose = { x: 0, y: 0, z: 0, headingRad: 0, roll: 0, beat: 0 };
  const wasSeen = movers.map(() => true);

  return {
    mesh,
    triangles,
    step(now): void {
      const out = position.array;
      movers.forEach((mover, i) => {
        const isSeen = mover.step(now, pose);
        if (!isSeen && wasSeen[i] === false) return;
        wasSeen[i] = isSeen;
        const [sin, cos] = [Math.sin(pose.headingRad), Math.cos(pose.headingRad)];
        const [ox, oy, oz] = [pose.x - origin[0], pose.y - origin[1], pose.z - origin[2]];
        for (let k = mover.from; k < mover.to; k += 1) {
          if (!isSeen) {
            // Every corner in one place is nothing to draw.
            out[k * 3] = ox;
            out[k * 3 + 1] = -200;
            out[k * 3 + 2] = oz;
            continue;
          }
          const x = flat[k * 3] ?? 0;
          let y = flat[k * 3 + 1] ?? 0;
          let z = flat[k * 3 + 2] ?? 0;
          const kind = kinds[k] ?? STILL;
          if (kind === LEG_LEFT || kind === LEG_RIGHT) {
            // The hip stays where it is, and the foot goes round.
            const turn = pose.beat + (kind === LEG_LEFT ? Math.PI : 0);
            const low = Math.min(1, Math.max(0, (0.95 - y) / 0.65));
            y += Math.cos(turn) * 0.15 * low;
            z += Math.sin(turn) * 0.13 * low;
          } else if (pose.beat !== 0 && Math.abs(x) > WING_FROM_M && mover.to <= wingsEnd) {
            y += (Math.abs(x) - WING_FROM_M) * pose.beat;
          }
          const lean = y + x * pose.roll;
          const sway = x - y * pose.roll;
          out[k * 3] = ox + sway * cos + z * sin;
          out[k * 3 + 1] = oy + lean;
          out[k * 3 + 2] = oz - sway * sin + z * cos;
        }
      });
      position.needsUpdate = true;
    },
  };
}
