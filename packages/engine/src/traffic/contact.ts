/** Who is touching whom: cars as the rectangles they are. */

import { pushOut, type Blocker } from '../world/blockers.js';
import type { Car } from './driving.js';

export interface Body {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly halfWidthM: number;
  readonly halfLengthM: number;
}

export interface Touch {
  /** Air between the two. Negative where they overlap. */
  gapM: number;
  /** From the first towards the second, a unit vector. */
  nx: number;
  nz: number;
}

/** The gap between two rectangles, by whichever of their four faces separates them best. */
export function gapBetween(a: Body, b: Body, out: Touch): void {
  out.gapM = -Infinity;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  for (let i = 0; i < 4; i += 1) {
    const heading = (i < 2 ? a.headingRad : b.headingRad) + (i % 2) * (Math.PI / 2);
    const ax = Math.sin(heading);
    const az = Math.cos(heading);
    const along = dx * ax + dz * az;
    const gap = Math.abs(along) - reach(a, ax, az) - reach(b, ax, az);
    if (gap <= out.gapM) continue;
    out.gapM = gap;
    const sign = along < 0 ? -1 : 1;
    out.nx = ax * sign;
    out.nz = az * sign;
  }
}

function reach(body: Body, ax: number, az: number): number {
  const fx = Math.sin(body.headingRad);
  const fz = Math.cos(body.headingRad);
  return (
    Math.abs(fx * ax + fz * az) * body.halfLengthM + Math.abs(fz * ax - fx * az) * body.halfWidthM
  );
}

/** Metres from a point to a rectangle, zero inside it. The direction is towards the point. */
export function gapToPoint(body: Body, x: number, z: number, out: Touch): void {
  const fx = Math.sin(body.headingRad);
  const fz = Math.cos(body.headingRad);
  const dx = x - body.x;
  const dz = z - body.z;
  const along = dx * fx + dz * fz;
  const across = dx * fz - dz * fx;
  const outLong = Math.sign(along) * Math.max(0, Math.abs(along) - body.halfLengthM);
  const outWide = Math.sign(across) * Math.max(0, Math.abs(across) - body.halfWidthM);
  out.gapM = Math.hypot(outLong, outWide);
  const size = Math.hypot(dx, dz) || 1;
  if (out.gapM > 0) {
    out.nx = (fx * outLong + fz * outWide) / out.gapM;
    out.nz = (fz * outLong - fx * outWide) / out.gapM;
  } else {
    out.nx = dx / size;
    out.nz = dz / size;
  }
}

/** Moves a disc out of everything it is in. Whether it was in anything. */
export function moveClear(
  x: number,
  z: number,
  radiusM: number,
  solids: readonly Blocker[],
  out: { x: number; z: number },
): boolean {
  out.x = x;
  out.z = z;
  let isMoved = false;
  for (const solid of solids) {
    // How far to go, not where to.
    const push = pushOut(out.x, out.z, radiusM, solid);
    if (push === null) continue;
    out.x += push.x;
    out.z += push.z;
    isMoved = true;
  }
  return isMoved;
}

/** A solid rectangle in the form the rest of the world is made of, moved instead of remade. */
export interface MovingBlocker extends Blocker {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  goes?: { x: number; z: number };
  readonly outline: Float64Array;
}

export function createMovingBlocker(): MovingBlocker {
  return { minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0, outline: new Float64Array(16) };
}

/** Of a car, what there is to know about where it is in the way. */
export interface Solid {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  readonly spec: Pick<Car['spec'], 'widthM' | 'lengthM' | 'heightM'>;
}

export function placeBlocker(blocker: MovingBlocker, car: Solid): void {
  const fx = Math.sin(car.headingRad);
  const fz = Math.cos(car.headingRad);
  const halfLength = car.spec.lengthM / 2;
  const halfWidth = car.spec.widthM / 2;
  const { outline } = blocker;
  blocker.minX = Infinity;
  blocker.minZ = Infinity;
  blocker.maxX = -Infinity;
  blocker.maxZ = -Infinity;
  blocker.maxY = car.y + car.spec.heightM;
  // Front left, front right, rear right, rear left: that way round the outside is outside.
  for (let i = 0; i < 4; i += 1) {
    const along = i < 2 ? halfLength : -halfLength;
    const right = i === 1 || i === 2 ? halfWidth : -halfWidth;
    const x = car.x + fx * along - fz * right;
    const z = car.z + fz * along + fx * right;
    outline[i * 4] = x;
    outline[i * 4 + 1] = z;
    outline[((i + 3) % 4) * 4 + 2] = x;
    outline[((i + 3) % 4) * 4 + 3] = z;
    blocker.minX = Math.min(blocker.minX, x);
    blocker.maxX = Math.max(blocker.maxX, x);
    blocker.minZ = Math.min(blocker.minZ, z);
    blocker.maxZ = Math.max(blocker.maxZ, z);
  }
}
