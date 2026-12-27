/**
 * What gives way when a car or a fist hits it, and how it falls.
 *
 * Every kind of street furniture has a speed it breaks at. Under that it is a post, and stops a
 * car as a wall does. Over it, it comes off its bolts: the car loses what it cost to break and to
 * push, and the thing flies, bounces, rolls and comes to rest as one solid piece.
 *
 * Nothing here draws or allocates. Chance comes from the caller.
 */

import { clamp } from '../core/math.js';

export type KnockKind =
  'lamp' | 'bench' | 'bin' | 'shelter' | 'planter' | 'hydrant' | 'meter' | 'newsbox';

export interface KnockSpec {
  /** Slower than this, a car is stopped by it. Metres a second. */
  readonly breaksMps: number;
  /** What the car has to push along. Kilograms. */
  readonly massKg: number;
  /** How much of the car's speed it leaves with, and how much of that goes up. */
  readonly share: number;
  readonly lift: number;
  /** Turning over forwards as it goes, radians a second at 10 m/s, and most it can ever be. */
  readonly spin: number;
  readonly mostSpin: number;
  /** A tall thing that turns over forwards swings its foot back: how much faster it goes for that. */
  readonly leads: number;
  /** Punches until it goes over. `Infinity` for what only shakes. */
  readonly punches: number;
  /** How far a punch rocks it. Radians a second. */
  readonly rock: number;
  /** Half its size on the ground, along the street and across it. */
  readonly halfAlongM: number;
  readonly halfAcrossM: number;
  /** Height of its weight. */
  readonly middleM: number;
  /** Where it can touch the ground, from the foot of its middle. */
  readonly corners: readonly (readonly [x: number, y: number, z: number])[];
  /** Radius of gyration round its own three axes. */
  readonly gyration: readonly [x: number, y: number, z: number];
  readonly bounce: number;
  /** How it grips the ground it slides over: an iron post slides, a tub of earth digs in. */
  readonly grip: number;
}

type Corner = readonly [number, number, number];

function box(halfX: number, high: number, halfZ: number, low = 0): readonly Corner[] {
  const out: Corner[] = [];
  for (const y of [low, high]) {
    for (const x of [-halfX, halfX]) for (const z of [-halfZ, halfZ]) out.push([x, y, z]);
  }
  return out;
}

/** Six-sided, so that it rolls. */
function drum(radius: number, high: number): readonly Corner[] {
  const out: Corner[] = [];
  for (const y of [0, high]) {
    for (let side = 0; side < 6; side += 1) {
      const turn = (side / 6) * Math.PI * 2;
      out.push([Math.sin(turn) * radius, y, Math.cos(turn) * radius]);
    }
  }
  return out;
}

export const KNOCKS: Readonly<Record<KnockKind, KnockSpec>> = Object.freeze({
  bin: {
    breaksMps: 2.5,
    massKg: 45,
    share: 1.05,
    lift: 0.34,
    spin: 7,
    mostSpin: 15,
    leads: 0,
    punches: 3,
    rock: 2.6,
    halfAlongM: 0.29,
    halfAcrossM: 0.29,
    middleM: 0.5,
    corners: drum(0.3, 1.02),
    gyration: [0.36, 0.22, 0.36],
    bounce: 0.38,
    grip: 0.55,
  },
  newsbox: {
    breaksMps: 2.5,
    massKg: 40,
    share: 1,
    lift: 0.36,
    spin: 6,
    mostSpin: 13,
    leads: 0,
    punches: 3,
    rock: 2.4,
    halfAlongM: 0.24,
    halfAcrossM: 0.21,
    middleM: 0.62,
    corners: box(0.24, 1.18, 0.21),
    gyration: [0.36, 0.2, 0.37],
    bounce: 0.32,
    grip: 0.55,
  },
  meter: {
    breaksMps: 3,
    massKg: 25,
    share: 1,
    lift: 0.42,
    spin: 8,
    mostSpin: 17,
    leads: 0,
    punches: 4,
    rock: 3.2,
    halfAlongM: 0.09,
    halfAcrossM: 0.09,
    middleM: 0.85,
    corners: box(0.1, 1.5, 0.08),
    gyration: [0.45, 0.1, 0.45],
    bounce: 0.35,
    grip: 0.55,
  },
  hydrant: {
    breaksMps: 4,
    massKg: 80,
    share: 1,
    lift: 0.5,
    spin: 8,
    mostSpin: 15,
    leads: 0,
    punches: 4,
    rock: 0.9,
    halfAlongM: 0.2,
    halfAcrossM: 0.2,
    middleM: 0.4,
    corners: drum(0.19, 0.82),
    gyration: [0.27, 0.15, 0.27],
    bounce: 0.3,
    grip: 0.55,
  },
  bench: {
    breaksMps: 4,
    massKg: 85,
    share: 1,
    lift: 0.3,
    spin: 4.5,
    mostSpin: 9,
    leads: 0,
    punches: 5,
    rock: 1.5,
    halfAlongM: 0.85,
    halfAcrossM: 0.26,
    middleM: 0.4,
    corners: [...box(0.85, 0.48, 0.24), [-0.85, 0.87, -0.23], [0.85, 0.87, -0.23]],
    gyration: [0.28, 0.52, 0.55],
    bounce: 0.25,
    grip: 0.65,
  },
  lamp: {
    breaksMps: 5.5,
    massKg: 130,
    share: 0.95,
    lift: 0.12,
    spin: 0.9,
    mostSpin: 1.5,
    leads: 1,
    punches: Infinity,
    rock: 0.22,
    halfAlongM: 0.13,
    halfAcrossM: 0.13,
    middleM: 3,
    corners: [
      ...box(0.13, 0.5, 0.13),
      ...box(0.07, 6.65, 0.07, 6.6),
      [-0.17, 6.6, 1.86],
      [0.17, 6.6, 1.86],
    ],
    gyration: [2.1, 0.45, 2.1],
    bounce: 0.18,
    grip: 0.75,
  },
  planter: {
    breaksMps: 5.5,
    massKg: 330,
    share: 0.95,
    lift: 0.09,
    spin: 1.1,
    mostSpin: 2.2,
    leads: 0.5,
    punches: Infinity,
    rock: 0.5,
    halfAlongM: 0.75,
    halfAcrossM: 0.42,
    middleM: 0.4,
    corners: [...box(0.75, 0.54, 0.42), [-0.3, 1.12, 0], [0.34, 1, 0]],
    gyration: [0.33, 0.5, 0.5],
    bounce: 0.05,
    grip: 1.2,
  },
  shelter: {
    breaksMps: 6,
    massKg: 300,
    share: 0.9,
    lift: 0.16,
    spin: 1.3,
    mostSpin: 2.6,
    leads: 0.8,
    punches: Infinity,
    rock: 0.16,
    halfAlongM: 1.9,
    halfAcrossM: 0.68,
    middleM: 1.35,
    corners: box(1.9, 2.5, 0.68),
    gyration: [0.95, 1.2, 1.35],
    bounce: 0.15,
    grip: 0.9,
  },
});

/** Everything on four wheels weighs about this. */
export const CAR_KG = 1450;
export const BIKE_KG = 95;

/** Whether something driven at this speed goes through it rather than up against it. */
export function givesWay(kind: KnockKind, speedMps: number, carKg = CAR_KG): boolean {
  const { breaksMps, massKg } = KNOCKS[kind];
  // A bicycle has a tenth of the weight behind it, and rides into a bench rather than through.
  const need = carKg < 300 ? breaksMps * (1 + massKg / carKg) * 1.4 : breaksMps;
  return Math.abs(speedMps) > need;
}

/**
 * How much of its speed a car keeps, `0`–`1`: some is gone in breaking the bolts, and what is left
 * is shared with what it now pushes. Nothing at all just at the speed the thing breaks at, so a
 * slow bump and a stop at a post run into each other.
 */
export function speedKept(kind: KnockKind, speedMps: number, carKg = CAR_KG): number {
  const speed = Math.abs(speedMps);
  if (speed < 1e-3) return 1;
  const { breaksMps, massKg, share } = KNOCKS[kind];
  const broken = Math.sqrt(Math.max(0, speed * speed - (breaksMps * breaksMps) / 2));
  return (broken / speed) * (carKg / (carKg + massKg * share));
}

/** The outline of a car, for one frame. */
export interface Ram {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly halfWidthM: number;
  readonly halfLengthM: number;
  /** How far it came since the last look, so that nothing is stepped over at speed. */
  readonly cameM: number;
  /** Below 0 in reverse. */
  readonly speedMps: number;
}

/**
 * Where across the car something of a kind is touched, `-1` at its right side to `1` at its left,
 * or `null` when it is not. Both are boxes, each turned its own way.
 */
export function touchedAt(
  ram: Ram,
  kind: KnockKind,
  x: number,
  z: number,
  headingRad: number,
): number | null {
  const { halfAlongM, halfAcrossM } = KNOCKS[kind];
  const sin = Math.sin(ram.headingRad);
  const cos = Math.cos(ram.headingRad);
  const dx = x - ram.x;
  const dz = z - ram.z;
  const ahead = dx * sin + dz * cos;
  const aside = dx * cos - dz * sin;
  const turn = headingRad - ram.headingRad;
  const s = Math.abs(Math.sin(turn));
  const c = Math.abs(Math.cos(turn));
  const wide = ram.halfWidthM + halfAlongM * c + halfAcrossM * s;
  const long = ram.halfLengthM + halfAlongM * s + halfAcrossM * c;
  if (Math.abs(aside) > wide) return null;
  const behind = ram.speedMps >= 0 ? ram.cameM : 0;
  const before = ram.speedMps < 0 ? ram.cameM : 0;
  if (ahead > long + before || ahead < -long - behind) return null;
  return clamp(aside / wide, -1, 1);
}

/** One loose thing. Its place is that of its weight; `q` is how it lies. */
export interface KnockBody {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  ageS: number;
  /** How long it has hardly moved. */
  stillS: number;
  isAsleep: boolean;
}

export function createBody(): KnockBody {
  return {
    x: 0,
    y: 0,
    z: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    vx: 0,
    vy: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    ageS: 0,
    stillS: 0,
    isAsleep: false,
  };
}

/** Stands a thing up on its foot, at rest. */
export function standBody(
  body: KnockBody,
  kind: KnockKind,
  x: number,
  y: number,
  z: number,
  headingRad: number,
): void {
  body.x = x;
  body.y = y + KNOCKS[kind].middleM;
  body.z = z;
  body.qx = 0;
  body.qy = Math.sin(headingRad / 2);
  body.qz = 0;
  body.qw = Math.cos(headingRad / 2);
  body.vx = body.vy = body.vz = 0;
  body.wx = body.wy = body.wz = 0;
  body.ageS = 0;
  body.stillS = 0;
  body.isAsleep = false;
}

/**
 * Sends it off along a direction, as hit by something at `speedMps`. `aside` is how far from the
 * middle of the car it was caught: off to that side it goes, and turning.
 */
export function launch(
  body: KnockBody,
  kind: KnockKind,
  speedMps: number,
  dirX: number,
  dirZ: number,
  aside: number,
  rng: () => number,
): void {
  const { share, lift, spin, mostSpin, leads, middleM } = KNOCKS[kind];
  const speed = Math.abs(speedMps);
  // To its left, seen from above with z to the south.
  const px = dirX + dirZ * aside * 0.45;
  const pz = dirZ - dirX * aside * 0.45;
  const long = Math.max(Math.hypot(px, pz), 1e-6);
  const over = Math.min((spin * speed) / 10, mostSpin) * (0.75 + rng() * 0.5);
  const away = speed * share * (0.94 + rng() * 0.16) + over * middleM * leads;
  body.vx = (px / long) * away;
  body.vz = (pz / long) * away;
  body.vy = Math.min(speed * share * lift, 7) * (0.8 + rng() * 0.4) + 0.6;
  body.wx = (pz / long) * over + (rng() - 0.5) * over * 0.35;
  body.wz = (-px / long) * over + (rng() - 0.5) * over * 0.35;
  body.wy = (aside * 0.6 + (rng() - 0.5) * 0.7) * over;
  body.ageS = 0;
  body.stillS = 0;
  body.isAsleep = false;
}

/** The ground under a thing: a height at a point, and which way is up from it. */
export interface Slope {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
}

const GRAVITY = 9.81;
const STEP_S = 1 / 120;
const MOST_STEPS = 6;
/** Slower than this a corner just stays down. */
const SETTLES_MPS = 0.9;
const STILL_AFTER_S = 0.35;
/** Whatever is still rocking by now has rocked enough. */
const STILL_ANYWAY_S = 14;

function turnBy(body: KnockBody, s: number): void {
  const { qx, qy, qz, qw, wx, wy, wz } = body;
  const h = s / 2;
  const x = qx + h * (wx * qw + wy * qz - wz * qy);
  const y = qy + h * (wy * qw + wz * qx - wx * qz);
  const z = qz + h * (wz * qw + wx * qy - wy * qx);
  const w = qw - h * (wx * qx + wy * qy + wz * qz);
  const long = Math.hypot(x, y, z, w);
  body.qx = x / long;
  body.qy = y / long;
  body.qz = z / long;
  body.qw = w / long;
}

// Scratch, for one corner at a time.
const spun = { x: 0, y: 0, z: 0 };

/** What a twist does to the turning: through its own axes, since a post is easy to spin only one way. */
function intoSpin(
  body: KnockBody,
  gyration: readonly [number, number, number],
  tx: number,
  ty: number,
  tz: number,
): void {
  const { qx, qy, qz, qw } = body;
  // Into the thing's own axes, by the turn backwards.
  let ux = qy * tz - qz * ty;
  let uy = qz * tx - qx * tz;
  let uz = qx * ty - qy * tx;
  const lx = (tx - 2 * (qw * ux - (qy * uz - qz * uy))) / (gyration[0] * gyration[0]);
  const ly = (ty - 2 * (qw * uy - (qz * ux - qx * uz))) / (gyration[1] * gyration[1]);
  const lz = (tz - 2 * (qw * uz - (qx * uy - qy * ux))) / (gyration[2] * gyration[2]);
  ux = qy * lz - qz * ly;
  uy = qz * lx - qx * lz;
  uz = qx * ly - qy * lx;
  spun.x = lx + 2 * (qw * ux + (qy * uz - qz * uy));
  spun.y = ly + 2 * (qw * uy + (qz * ux - qx * uz));
  spun.z = lz + 2 * (qw * uz + (qx * uy - qy * ux));
}

/** Pushes one corner, `r` from the middle, along `(ix, iy, iz)` for each kilogram. */
function push(
  body: KnockBody,
  gyration: readonly [number, number, number],
  rx: number,
  ry: number,
  rz: number,
  ix: number,
  iy: number,
  iz: number,
): void {
  body.vx += ix;
  body.vy += iy;
  body.vz += iz;
  intoSpin(body, gyration, ry * iz - rz * iy, rz * ix - rx * iz, rx * iy - ry * ix);
  body.wx += spun.x;
  body.wy += spun.y;
  body.wz += spun.z;
}

/** How hard a corner is to move along a direction: 1 for a push straight at the middle. */
function heft(
  body: KnockBody,
  gyration: readonly [number, number, number],
  rx: number,
  ry: number,
  rz: number,
  nx: number,
  ny: number,
  nz: number,
): number {
  const tx = ry * nz - rz * ny;
  const ty = rz * nx - rx * nz;
  const tz = rx * ny - ry * nx;
  intoSpin(body, gyration, tx, ty, tz);
  return 1 + spun.x * tx + spun.y * ty + spun.z * tz;
}

function strikeGround(body: KnockBody, spec: KnockSpec, ground: Slope): number {
  const { corners, gyration, middleM, bounce, grip } = spec;
  const { nx, ny, nz } = ground;
  let hardest = 0;
  let deepest = 0;
  for (let i = 0; i < corners.length; i += 1) {
    const corner = corners[i]!;
    const cx = corner[0];
    const cy = corner[1] - middleM;
    const cz = corner[2];
    const { qx, qy, qz, qw } = body;
    const ux = qy * cz - qz * cy;
    const uy = qz * cx - qx * cz;
    const uz = qx * cy - qy * cx;
    const rx = cx + 2 * (qw * ux + (qy * uz - qz * uy));
    const ry = cy + 2 * (qw * uy + (qz * ux - qx * uz));
    const rz = cz + 2 * (qw * uz + (qx * uy - qy * ux));
    const above =
      (body.x + rx - ground.x) * nx + (body.y + ry - ground.y) * ny + (body.z + rz - ground.z) * nz;
    if (above >= 0) continue;
    deepest = Math.min(deepest, above);
    const vx = body.vx + body.wy * rz - body.wz * ry;
    const vy = body.vy + body.wz * rx - body.wx * rz;
    const vz = body.vz + body.wx * ry - body.wy * rx;
    const into = vx * nx + vy * ny + vz * nz;
    if (into >= 0) continue;
    hardest = Math.max(hardest, -into);
    const back = -into > SETTLES_MPS ? 1 + bounce : 1;
    const hit = (-into * back) / heft(body, gyration, rx, ry, rz, nx, ny, nz);
    push(body, gyration, rx, ry, rz, nx * hit, ny * hit, nz * hit);
    // What is left is along the ground, and rubs.
    const sx = vx - nx * into;
    const sy = vy - ny * into;
    const sz = vz - nz * into;
    const slip = Math.hypot(sx, sy, sz);
    if (slip < 1e-4) continue;
    const tx = sx / slip;
    const ty = sy / slip;
    const tz = sz / slip;
    const rub = Math.min(grip * hit, slip / heft(body, gyration, rx, ry, rz, tx, ty, tz));
    push(body, gyration, rx, ry, rz, -tx * rub, -ty * rub, -tz * rub);
  }
  if (deepest < -0.004) {
    const out = -(deepest + 0.004) * 0.5;
    body.x += nx * out;
    body.y += ny * out;
    body.z += nz * out;
  }
  return hardest;
}

/** Moves it on. Answers how hard it struck the ground, 0 for not at all. */
export function stepBody(body: KnockBody, kind: KnockKind, ground: Slope, deltaS: number): number {
  if (body.isAsleep) return 0;
  const spec = KNOCKS[kind];
  const steps = Math.min(MOST_STEPS, Math.max(1, Math.round(deltaS / STEP_S)));
  const s = Math.min(deltaS / steps, STEP_S * 1.5);
  let hardest = 0;
  for (let step = 0; step < steps; step += 1) {
    body.vy -= GRAVITY * s;
    body.x += body.vx * s;
    body.y += body.vy * s;
    body.z += body.vz * s;
    turnBy(body, s);
    const struck = strikeGround(body, spec, ground);
    const isDown = struck > 0;
    hardest = Math.max(hardest, struck);
    // A round thing on a hill would never stop. Neither would a post that spins.
    const drag = 1 - 0.7 * s;
    // What is heavy and square does not tumble on like a bin: each corner that lands digs in.
    if (isDown && spec.grip > 0.6) {
      const kept = 1 - (spec.grip - 0.6) * 4 * s;
      body.vx *= kept;
      body.vz *= kept;
    }
    body.wx *= drag;
    body.wy *= drag;
    body.wz *= drag;
  }
  body.ageS += deltaS;
  const isSlow =
    Math.hypot(body.vx, body.vy, body.vz) < 0.28 && Math.hypot(body.wx, body.wy, body.wz) < 0.45;
  body.stillS = isSlow ? body.stillS + deltaS : 0;
  if (body.stillS > STILL_AFTER_S || body.ageS > STILL_ANYWAY_S) {
    body.isAsleep = true;
    body.vx = body.vy = body.vz = 0;
    body.wx = body.wy = body.wz = 0;
  }
  return hardest;
}

/** Back off a wall it was about to go through. `(outX, outZ)` points away from the wall. */
export function bounceOff(body: KnockBody, outX: number, outZ: number): void {
  const into = body.vx * outX + body.vz * outZ;
  if (into >= 0) return;
  body.vx -= outX * into * 1.35;
  body.vz -= outZ * into * 1.35;
  body.wy = -body.wy * 0.6;
}

/** A thing on its bolts that has been punched: a stiff spring, over in half a second. */
export interface Rocking {
  angleRad: number;
  speed: number;
}
const ROCK_STIFFNESS = 240;
const ROCK_DAMPING = 9;

/** True while it still moves. */
export function stepRock(rock: Rocking, deltaS: number): boolean {
  const steps = Math.max(1, Math.min(MOST_STEPS, Math.ceil(deltaS / STEP_S)));
  const s = Math.min(deltaS, 0.05) / steps;
  for (let step = 0; step < steps; step += 1) {
    rock.speed += (-ROCK_STIFFNESS * rock.angleRad - ROCK_DAMPING * rock.speed) * s;
    rock.angleRad += rock.speed * s;
  }
  if (Math.abs(rock.angleRad) > 0.0015 || Math.abs(rock.speed) > 0.03) return true;
  rock.angleRad = 0;
  rock.speed = 0;
  return false;
}
