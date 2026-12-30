/**
 * What runs, flies and sails along the shore, all of it in one mesh: dogs after a ball, kites on
 * their strings, sails out on the bay. Those near the camera are written anew every frame.
 */

import { type BufferAttribute, DynamicDrawUsage } from 'three';

import { type Paint, PlaceBuilder, type Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { ball, meshOf, type Origin, strut } from '../sights/shapes.js';
import type { Extra } from './shore-yard.js';

/** Where something is, in metres of the city, and how it is held. One object, rewritten. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Which way it goes, how far its nose is up, and how far it leans to its left. */
  yaw: number;
  pitch: number;
  roll: number;
}
export interface Mover {
  /** Round nought, its nose towards +z. */
  build(b: PlaceBuilder): void;
  pose(out: Pose, t: number): void;
  readonly farM: number;
}
/** A string that hangs between two things that move. */
export interface Line {
  readonly farM: number;
  readonly paint: Paint;
  ends(from: Pose, to: Pose, t: number): void;
}

const LINE_PARTS = 6;
const LINE_HALF = 0.018;
const nowhere = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 });

export function createMovers(
  host: WorldHost,
  name: string,
  at: Origin,
  movers: readonly Mover[],
  lines: readonly Line[] = [],
): Extra {
  const b = new PlaceBuilder();
  const parts = movers.map((one) => {
    const from = b.triangles * 3;
    one.build(b);
    return { one, from, to: b.triangles * 3, now: nowhere() };
  });
  const strings = lines.map((one) => {
    const from = b.triangles * 3;
    for (let i = 0; i < LINE_PARTS; i += 1) {
      b.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], one.paint);
      b.quad([1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0], one.paint);
    }
    return { one, from, a: nowhere(), z: nowhere() };
  });
  const geometry = b.build();
  const position = geometry.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const out = position.array as Float32Array;
  const flat = Float32Array.from(out);
  const mesh = meshOf(host, name, geometry, at);
  // They are all over the shore.
  mesh.frustumCulled = false;

  const put = (from: number, to: number, now: Pose): void => {
    const [sy, cy] = [Math.sin(now.yaw), Math.cos(now.yaw)];
    const [sp, cp] = [Math.sin(now.pitch), Math.cos(now.pitch)];
    const [sr, cr] = [Math.sin(now.roll), Math.cos(now.roll)];
    for (let k = from * 3; k < to * 3; k += 3) {
      const [px, py, pz] = [flat[k] ?? 0, flat[k + 1] ?? 0, flat[k + 2] ?? 0];
      const x = px * cr - py * sr;
      const high = px * sr + py * cr;
      const y = high * cp + pz * sp;
      const z = pz * cp - high * sp;
      out[k] = now.x - at.x + x * cy + z * sy;
      out[k + 1] = now.y - at.y + y;
      out[k + 2] = now.z - at.z - x * sy + z * cy;
    }
  };
  /** Which of the two ends of a piece, and which edge of it, each of the corners of a quad is. */
  const corners = geometry.index === null ? flat.length / 3 : 0;
  const hang = (from: number, a: Pose, z: Pose): void => {
    const long = Math.hypot(z.x - a.x, z.z - a.z);
    for (let k = from; k < from + LINE_PARTS * 12 && k < corners; k += 1) {
      const piece = Math.floor((k - from) / 12);
      const t = (piece + (flat[k * 3] ?? 0)) / LINE_PARTS;
      const sag = 4 * t * (1 - t) * long * 0.05;
      out[k * 3] = a.x + (z.x - a.x) * t - at.x;
      out[k * 3 + 1] =
        a.y + (z.y - a.y) * t - sag - at.y + ((flat[k * 3 + 1] ?? 0) - 0.5) * LINE_HALF * 2;
      out[k * 3 + 2] = a.z + (z.z - a.z) * t - at.z;
    }
  };
  const move = (t: number, eye: { readonly x: number; readonly z: number } | null): boolean => {
    let isAny = false;
    position.clearUpdateRanges();
    for (const { one, from, to, now } of parts) {
      one.pose(now, t);
      if (eye !== null && Math.hypot(now.x - eye.x, now.z - eye.z) > one.farM) continue;
      put(from, to, now);
      position.addUpdateRange(from * 3, (to - from) * 3);
      isAny = true;
    }
    for (const { one, from, a, z } of strings) {
      one.ends(a, z, t);
      if (eye !== null && Math.hypot(a.x - eye.x, a.z - eye.z) > one.farM) continue;
      hang(from, a, z);
      position.addUpdateRange(from * 3, LINE_PARTS * 36);
      isAny = true;
    }
    return isAny;
  };
  move(0, null);
  return {
    meshes: [mesh],
    step: ({ elapsedS, camera }) => {
      if (move(elapsedS, camera.position)) position.needsUpdate = true;
    },
  };
}

/** A diamond of cloth with a tail, seen from either side; +z is the way it looks. */
export function kite(hexes: readonly [number, number], size = 1): (b: PlaceBuilder) => void {
  return (b) => {
    const [n, e, s, w]: Point[] = (
      [
        [0, 1.3, 0],
        [1.05, 0.35, -0.16],
        [0, -1.5, 0],
        [-1.05, 0.35, -0.16],
      ] as const
    ).map(([x, y, z]): Point => [x * size, y * size, z * size]);
    if (n === undefined || e === undefined || s === undefined || w === undefined) return;
    const c: Point = [0, 0.35 * size, 0.07 * size];
    const sails = [
      [w, c, n],
      [c, e, n],
      [s, e, c],
      [w, s, c],
    ] as const;
    sails.forEach(([p, q, r], i) => {
      const paint: Paint = { hex: hexes[i % 2] ?? hexes[0] };
      b.triangle(p, q, r, paint);
      b.triangle(q, p, r, paint);
    });
    for (let i = 0; i < 5; i += 1) {
      const y = (-1.95 - i * 0.6) * size;
      const x = Math.sin(i * 1.4) * 0.22;
      const paint: Paint = { hex: hexes[(i + 1) % 2] ?? hexes[0] };
      const wide = 0.27 - i * 0.03;
      b.quad([x - wide, y - 0.1, 0], [x + wide, y - 0.1, 0], [x + wide, y + 0.1, 0], [x - wide, y + 0.1, 0], paint); // prettier-ignore
      b.quad([x + wide, y - 0.1, 0], [x - wide, y - 0.1, 0], [x - wide, y + 0.1, 0], [x + wide, y + 0.1, 0], paint); // prettier-ignore
    }
  };
}

/** The body of a dog of so many metres to its shoulder. Its legs are separate, for they swing. */
export function dogBody(hex: number, high: number): (b: PlaceBuilder) => void {
  return (b) => {
    const coat: Paint = { hex };
    const dark: Paint = { hex: 0x2b2420 };
    const h = high;
    ball(b, 0, h * 0.86, -h * 0.05, [h * 0.24, h * 0.27, h * 0.62], coat, 6, 4);
    ball(b, 0, h * 1.18, h * 0.66, [h * 0.17, h * 0.18, h * 0.22], coat, 6, 4);
    b.box(0, h * 1.06, h * 0.9, h * 0.15, h * 0.14, h * 0.22, coat);
    b.box(0, h * 1.14, h * 1.01, h * 0.07, h * 0.07, h * 0.04, dark);
    for (const s of [-1, 1])
      b.box(s * h * 0.15, h * 1.14, h * 0.6, h * 0.05, h * 0.22, h * 0.13, dark);
    b.box(0, h * 0.98, h * 0.45, h * 0.3, h * 0.09, h * 0.12, { hex: 0xc4392c });
    b.quad([-0.03, h * 0.98, -h * 0.6], [0.03, h * 0.98, -h * 0.6], [0.02, h * 1.4, -h * 0.95], [-0.02, h * 1.4, -h * 0.95], coat); // prettier-ignore
    b.quad([0.03, h * 0.98, -h * 0.6], [-0.03, h * 0.98, -h * 0.6], [-0.02, h * 1.4, -h * 0.95], [0.02, h * 1.4, -h * 0.95], coat); // prettier-ignore
  };
}

/** A dog that runs round a loop on the grass, and stops for a breath now and then. */
export function dog(
  [x, z]: readonly [number, number],
  [rx, rz]: readonly [number, number],
  hex: number,
  high: number,
  beat: number,
  floorAt: (x: number, z: number) => number,
): Mover[] {
  const LAP_S = 15;
  const REST = 0.22;
  const on = (t: number): { turn: number; isOff: boolean } => {
    const lap = ((t + beat) / LAP_S) % 1;
    return { turn: (Math.max(0, lap - REST) / (1 - REST)) * Math.PI * 2, isOff: lap > REST };
  };
  const body = (out: Pose, t: number): void => {
    const { turn, isOff } = on(t);
    out.x = x + Math.sin(turn) * rx;
    out.z = z + Math.sin(turn * 2) * rz;
    out.y = floorAt(out.x, out.z) + (isOff ? Math.abs(Math.sin(t * 9 + beat)) * 0.09 : 0);
    out.yaw = Math.atan2(Math.cos(turn) * rx, Math.cos(turn * 2) * 2 * rz);
    out.pitch = isOff ? Math.sin(t * 18 + beat) * 0.09 : 0;
    out.roll = 0;
  };
  const leg = (sx: number, sz: number): Mover => ({
    farM: 90,
    build: (b) => {
      b.box(0, -high * 0.72, 0, high * 0.09, high * 0.74, high * 0.11, { hex });
    },
    pose: (out, t) => {
      body(out, t);
      const [s, c] = [Math.sin(out.yaw), Math.cos(out.yaw)];
      const [px, pz] = [sx * high * 0.14, sz * high * 0.38];
      out.x += px * c + pz * s;
      out.z += -px * s + pz * c;
      out.y += high * 0.72;
      out.pitch = on(t).isOff ? Math.sin(t * 18 + beat + (sz > 0 ? 0 : 2.4) + sx * 0.4) * 0.8 : 0;
    },
  });
  return [
    { farM: 130, build: dogBody(hex, high), pose: body },
    ...([-1, 1] as const).flatMap((sx) => ([-1, 1] as const).map((sz) => leg(sx, sz))),
  ];
}

/** Somebody in a black suit on a board, who hangs back against the pull of a kite. */
function rider(b: PlaceBuilder): void {
  const suit: Paint = { hex: 0x23303a };
  const skin: Paint = { hex: 0xb9825a };
  b.box(0, 0.22, 0, 0.42, 0.08, 1.7, { hex: 0xf0a53a });
  b.box(0, 0.16, -1.25, 0.5, 0.14, 0.9, { hex: 0xf4f6f2 });
  for (const s of [-0.34, 0.34]) strut(b, [0, 0.3, s], [-0.12, 1, s * 0.4], 0.16, suit, 4);
  strut(b, [-0.1, 0.95, 0], [-0.34, 1.6, 0], 0.32, suit, 4);
  ball(b, -0.4, 1.8, 0, [0.14, 0.17, 0.14], skin, 6, 4);
  // Hair, dark glasses and a mouth, towards the kite.
  ball(b, -0.44, 1.86, 0, [0.145, 0.15, 0.15], { hex: 0x4a3222 }, 6, 4);
  b.box(-0.27, 1.79, 0, 0.04, 0.05, 0.2, { hex: 0x1d1f24 });
  b.box(-0.28, 1.7, 0, 0.03, 0.025, 0.08, { hex: 0x7c3a30 });
  for (const s of [-0.16, 0.16]) strut(b, [-0.3, 1.5, s], [0.3, 1.6, s], 0.1, suit, 3);
  b.box(0.34, 1.57, 0, 0.05, 0.05, 0.6, { hex: 0xe4574a });
}

/** A sail out on the bay, or somebody on a board, going to and fro. */
export function sailor(
  [ax, az]: readonly [number, number],
  [bx, bz]: readonly [number, number],
  lapS: number,
  beat: number,
  waterY: number,
  isBoard = false,
): Mover {
  const long = 9;
  const mast = 12.5;
  return {
    farM: 900,
    build: (b) => {
      if (isBoard) {
        rider(b);
        return;
      }
      const white: Paint = { hex: 0xf7f5ee };
      const deck: Paint = { hex: 0xf1ede0 };
      const w = long * 0.15;
      b.quad([-w, 0.7, -long / 2], [w, 0.7, -long / 2], [w, 0.7, long * 0.2], [-w, 0.7, long * 0.2], deck); // prettier-ignore
      b.quad([-w, 0.7, long * 0.2], [w, 0.7, long * 0.2], [w, 0.7, -long / 2], [-w, 0.7, -long / 2], deck); // prettier-ignore
      b.triangle([-w, 0.7, long * 0.2], [w, 0.7, long * 0.2], [0, 0.85, long / 2], deck);
      for (const s of [-1, 1]) {
        const side: Point[] = [
          [s * w, 0.7, -long / 2],
          [s * w * 0.6, -0.2, -long / 2],
          [0, -0.2, long * 0.45],
          [0, 0.85, long / 2],
          [s * w, 0.7, long * 0.2],
        ];
        const [p, q, r, u, v] = side;
        if (p && q && r && u && v) {
          if (s > 0) {
            b.triangle(p, r, q, deck);
            b.triangle(p, v, r, deck);
            b.triangle(v, u, r, deck);
          } else {
            b.triangle(p, q, r, deck);
            b.triangle(p, r, v, deck);
            b.triangle(v, r, u, deck);
          }
        }
        // Both sails, each seen from either side.
        const foot: Point = [0.02 * s, 1.2, -long * 0.42];
        const peak: Point = [0, mast, long * 0.06];
        const tack: Point = [0, 1.2, long * 0.06];
        const jib: Point = [0, 1.1, long * 0.48];
        b.triangle(foot, s > 0 ? tack : peak, s > 0 ? peak : tack, white);
        b.triangle(jib, s > 0 ? peak : tack, s > 0 ? tack : peak, white);
      }
    },
    pose: (out, t) => {
      const way = ((t + beat) / lapS) * Math.PI * 2;
      const on = (1 - Math.cos(way)) / 2;
      out.x = ax + (bx - ax) * on;
      out.z = az + (bz - az) * on + Math.sin(way) * 24;
      out.y = waterY + Math.sin(t * 0.9 + beat) * 0.1;
      const go = Math.sin(way);
      out.yaw = Math.atan2((bx - ax) * go, (bz - az) * go + Math.cos(way) * 48);
      out.pitch = Math.sin(t * 0.8 + beat) * 0.03;
      out.roll = 0.2 + Math.sin(t * 0.6 + beat) * 0.05;
    },
  };
}
