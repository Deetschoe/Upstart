/**
 * Birds on the ground, and what they do about somebody coming.
 *
 * A flock pecks about a patch of pavement. Whatever frightens one frightens them all, the nearest
 * first and the rest a moment behind; they go up scattered, find each other in the air and come
 * down together somewhere else. Where that is, and how high the ground is, the caller knows.
 *
 * Nothing here draws or allocates once a flock is made. Chance comes from the caller.
 */

import { clamp, wrapAngle } from '../core/math.js';

export type BirdMood = 'stand' | 'peck' | 'walk' | 'startled' | 'fly' | 'land';

export interface Bird {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  headingRad: number;
  mood: BirdMood;
  /** Until it does something else. */
  leftS: number;
  /** Where it is walking, or coming down. */
  toX: number;
  toZ: number;
  /** Of its wings or its feet, going round. */
  beat: number;
  /** Which side of the others it keeps to in the air, and how much faster than them it is. */
  readonly sideX: number;
  readonly sideY: number;
  readonly sideZ: number;
  readonly pace: number;
}

export interface Flock {
  readonly birds: readonly Bird[];
  /** The middle of the patch, which is longer along the street than across it. */
  x: number;
  z: number;
  headingRad: number;
  alongM: number;
  acrossM: number;
  /** How high they go on the way to the next one. */
  cruiseY: number;
}

export type GroundAt = (x: number, z: number) => number;

const WALK_MPS = 0.42;
const FLY_MPS = 9.5;
/** From this far off they stop beating and come down. */
const DESCEND_M = 17;
const RISE_S = 0.75;
const GRAVITY = 9.81;

export function createFlock(count: number, rng: () => number): Flock {
  const birds = Array.from({ length: count }, (): Bird => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    headingRad: 0,
    mood: 'stand',
    leftS: 0,
    toX: 0,
    toZ: 0,
    beat: rng(),
    sideX: (rng() - 0.5) * 5,
    sideY: rng() * 2.6,
    sideZ: (rng() - 0.5) * 5,
    pace: 0.86 + rng() * 0.28,
  }));
  return { birds, x: 0, z: 0, headingRad: 0, alongM: 1, acrossM: 1, cruiseY: 0 };
}

const spot = { x: 0, z: 0 };

function somewhereIn(flock: Flock, rng: () => number): void {
  const turn = rng() * Math.PI * 2;
  const out = Math.sqrt(rng());
  const along = Math.cos(turn) * out * flock.alongM;
  const across = Math.sin(turn) * out * flock.acrossM;
  const sin = Math.sin(flock.headingRad);
  const cos = Math.cos(flock.headingRad);
  spot.x = flock.x + cos * along + sin * across;
  spot.z = flock.z - sin * along + cos * across;
}

/** Puts the patch somewhere. The birds stay where they are until they are told to go. */
export function movePatch(
  flock: Flock,
  x: number,
  z: number,
  headingRad: number,
  alongM: number,
  acrossM: number,
): void {
  flock.x = x;
  flock.z = z;
  flock.headingRad = headingRad;
  flock.alongM = alongM;
  flock.acrossM = acrossM;
}

/** All of them on the ground in their patch, as if they had been there all morning. */
export function settleFlock(flock: Flock, groundAt: GroundAt, rng: () => number): void {
  for (const bird of flock.birds) {
    somewhereIn(flock, rng);
    bird.x = spot.x;
    bird.z = spot.z;
    bird.y = groundAt(bird.x, bird.z);
    bird.vx = bird.vy = bird.vz = 0;
    bird.headingRad = rng() * Math.PI * 2;
    bird.mood = 'stand';
    bird.leftS = rng() * 1.5;
  }
}

/** Whether any of them is on the ground within `radiusM` of a point. */
export function isNear(flock: Flock, x: number, z: number, radiusM: number): boolean {
  if (Math.hypot(flock.x - x, flock.z - z) > radiusM + flock.alongM + 40) return false;
  for (const { mood, x: atX, z: atZ } of flock.birds) {
    if (mood === 'fly' || mood === 'land' || mood === 'startled') continue;
    if (Math.hypot(atX - x, atZ - z) < radiusM) return true;
  }
  return false;
}

/**
 * Up they go, away from a point, for the patch the flock has just been moved to. Those already in
 * the air only change their minds about where to come down.
 */
export function scare(
  flock: Flock,
  fromX: number,
  fromZ: number,
  cruiseY: number,
  rng: () => number,
): void {
  flock.cruiseY = cruiseY;
  for (const bird of flock.birds) {
    somewhereIn(flock, rng);
    bird.toX = spot.x;
    bird.toZ = spot.z;
    if (bird.mood === 'fly') continue;
    if (bird.mood === 'land') {
      bird.mood = 'fly';
      bird.leftS = 0;
      continue;
    }
    const dx = bird.x - fromX;
    const dz = bird.z - fromZ;
    const away = Math.atan2(dx, dz) + (rng() - 0.5) * 1.7;
    const hard = 3.6 + rng() * 2.6;
    bird.vx = Math.sin(away) * hard;
    bird.vz = Math.cos(away) * hard;
    bird.vy = 3.4 + rng() * 2.2;
    bird.mood = 'startled';
    bird.leftS = Math.min(0.45, Math.hypot(dx, dz) * 0.035) + rng() * 0.16;
  }
}

function onTheGround(flock: Flock, bird: Bird, s: number, groundAt: GroundAt, rng: () => number) {
  bird.leftS -= s;
  if (bird.mood === 'walk') {
    const dx = bird.toX - bird.x;
    const dz = bird.toZ - bird.z;
    const left = Math.hypot(dx, dz);
    const turn = wrapAngle(Math.atan2(dx, dz) - bird.headingRad);
    bird.headingRad += clamp(turn, -5 * s, 5 * s);
    if (Math.abs(turn) < 0.9) {
      const step = Math.min(left, WALK_MPS * bird.pace * s);
      bird.x += Math.sin(bird.headingRad) * step;
      bird.z += Math.cos(bird.headingRad) * step;
      bird.y = groundAt(bird.x, bird.z);
    }
    bird.beat += s * 3.2;
    if (left > 0.06 && bird.leftS > 0) return;
  } else if (bird.leftS > 0) return;

  const next = rng();
  if (bird.mood === 'peck') {
    // Up between one crumb and the next, and never for long.
    bird.mood = 'stand';
    bird.leftS = next < 0.75 ? 0.12 + rng() * 0.2 : 0.6 + rng() * 1.4;
  } else if (next < 0.62) {
    bird.mood = 'peck';
    bird.leftS = 0.14 + rng() * 0.22;
  } else if (next < 0.9) {
    somewhereIn(flock, rng);
    // A few steps, not the length of the street.
    const far = Math.max(1, Math.hypot(spot.x - bird.x, spot.z - bird.z) / 1.3);
    bird.toX = bird.x + (spot.x - bird.x) / far;
    bird.toZ = bird.z + (spot.z - bird.z) / far;
    bird.mood = 'walk';
    bird.leftS = 4;
  } else {
    bird.mood = 'stand';
    bird.leftS = 0.4 + rng() * 1.6;
    bird.headingRad += (rng() - 0.5) * 1.2;
  }
}

function inTheAir(flock: Flock, bird: Bird, s: number, groundAt: GroundAt, rng: () => number) {
  bird.leftS -= s;
  bird.beat += s * (bird.leftS > 0 ? 11 : 7.5) * bird.pace;
  const floorY = groundAt(bird.x, bird.z);
  if (bird.leftS <= 0) {
    const dx = bird.toX - bird.x;
    const dz = bird.toZ - bird.z;
    const left = Math.hypot(dx, dz);
    const isDown = left < DESCEND_M;
    bird.mood = isDown ? 'land' : 'fly';
    const spread = isDown ? left / DESCEND_M : 1;
    const goX = dx + bird.sideX * spread;
    const goZ = dz + bird.sideZ * spread;
    const long = Math.max(Math.hypot(goX, goZ), 0.01);
    const speed = Math.min(FLY_MPS * bird.pace, 0.9 + left * 0.75);
    const wantY = isDown
      ? floorY + 0.05 + Math.min(left * 0.5, Math.max(0, flock.cruiseY - floorY))
      : flock.cruiseY + bird.sideY;
    const ease = 1 - Math.exp(-(isDown ? 5 : 2.4) * s);
    bird.vx += ((goX / long) * speed - bird.vx) * ease;
    bird.vz += ((goZ / long) * speed - bird.vz) * ease;
    bird.vy += (clamp((wantY - bird.y) * 1.9, -5.5, 5.2) - bird.vy) * ease;
    if (left < 0.35 && bird.y < floorY + 0.25) {
      bird.y = floorY;
      bird.vx = bird.vy = bird.vz = 0;
      bird.mood = 'stand';
      bird.leftS = 0.5 + rng() * 1.2;
      return;
    }
  } else {
    // The first beats are all for height.
    bird.vy += (bird.leftS / RISE_S) * 0.35 * GRAVITY * s;
  }
  bird.x += bird.vx * s;
  bird.y = Math.max(bird.y + bird.vy * s, floorY);
  bird.z += bird.vz * s;
  if (Math.hypot(bird.vx, bird.vz) > 0.3) {
    const turn = wrapAngle(Math.atan2(bird.vx, bird.vz) - bird.headingRad);
    bird.headingRad += clamp(turn, -9 * s, 9 * s);
  }
}

export function stepFlock(
  flock: Flock,
  deltaS: number,
  groundAt: GroundAt,
  rng: () => number,
): void {
  const s = Math.min(deltaS, 0.05);
  for (const bird of flock.birds) {
    if (bird.mood === 'startled') {
      bird.leftS -= s;
      if (bird.leftS > 0) continue;
      bird.mood = 'fly';
      bird.leftS = RISE_S * (0.8 + rng() * 0.4);
    }
    if (bird.mood === 'fly' || bird.mood === 'land') inTheAir(flock, bird, s, groundAt, rng);
    else onTheGround(flock, bird, s, groundAt, rng);
  }
}
