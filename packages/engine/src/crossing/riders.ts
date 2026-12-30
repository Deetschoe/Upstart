/**
 * Cyclists over the bridge: up from Utah Street round the ramp, across, down into San Bruno
 * Avenue, and back. One buffer, written again every frame as on the Golden Gate.
 */

import { type BufferAttribute, DynamicDrawUsage, Mesh, type Material } from 'three';

import { LEG_LEFT, LEG_RIGHT, STILL, cyclist } from '../bridge/movers.js';
import { Steel, type Point } from '../bridge/steel.js';
import { FOOT_S, SPAN, WAY_LONG_M, onWay } from './plan.js';

/** The streets at both ends, from the bridge away. */
const WEST: readonly (readonly [x: number, z: number])[] = Object.freeze([
  [1148.7, 1854.2], [1141, 1857.9], [1139.4, 1852], [1138.6, 1841.6], [1136.2, 1802], [1134.8, 1778],
] as const); // prettier-ignore
const EAST: readonly (readonly [x: number, z: number])[] = Object.freeze([
  [1219, 1881.6], [1223.5, 1884], [1226.8, 1890], [1228.2, 1900], [1229.6, 1918.9],
  [1232.4, 1957.4], [1234.6, 1985],
] as const); // prettier-ignore
/** On the bridge between these, on the streets before and after. */
const ON = Object.freeze({ from: FOOT_S + 0.5, to: WAY_LONG_M - 0.5 });
/** They keep right of the middle, and let whoever walks have the edge. */
const OFF_M = 0.32;
const FADE_M = 4;
const SEEN_M = 190;

const longOf = (line: typeof WEST): number =>
  line.reduce((sum, [x, z], i) => {
    const [px, pz] = line[i - 1] ?? [x, z];
    return sum + Math.hypot(x - px, z - pz);
  }, 0);
export const RIDE = Object.freeze({ from: ON.from - longOf(WEST), to: ON.to + longOf(EAST) });

function along(line: typeof WEST, farM: number): readonly [number, number] {
  let left = farM;
  for (let i = 1; i < line.length; i += 1) {
    const [a, b] = [line[i - 1] ?? [0, 0], line[i] ?? [0, 0]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= long || i === line.length - 1) {
      const t = Math.min(1, left / long);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    left -= long;
  }
  return line[0] ?? [0, 0];
}

type StreetAt = (x: number, z: number) => number;

/** Where somebody is who has ridden so far, keeping to one side. */
export function rideAt(d: number, off: number, streetAt: StreetAt): Point {
  if (d >= ON.from && d <= ON.to) {
    const { x, y, z } = onWay(d, off);
    return [x, y, z];
  }
  const [x, z] = d < ON.from ? along(WEST, ON.from - d) : along(EAST, d - ON.to);
  return [x, streetAt(x, z), z];
}

const RIDERS = Object.freeze([
  { way: 1, at: 24, mps: 4.6, jacket: 0xd8573c },
  { way: -1, at: 118, mps: 4.1, jacket: 0x3f7fae },
  { way: 1, at: -46, mps: 5.1, jacket: 0xe3b23c },
  { way: -1, at: 190, mps: 4.8, jacket: 0x5c9c64 },
]);

/** Somebody or something that stands on the way: how far along it, how far off its middle. */
export interface OnWay {
  readonly s: number;
  readonly off: number;
  readonly halfLongM: number;
  readonly halfWideM: number;
}

const HALF_RIDER_M = 0.55;
/** So far before it they are standing. */
const STOP_M = 4.6;
/** And so far behind the wheel of whoever waits there already. */
const BEHIND_M = 2.6;

/** Whether a rider at `s`, going `way`, has to wait for one of these. */
export const mustWait = (s: number, way: number, off: number, inWay: readonly OnWay[]): boolean =>
  inWay.some((it) => {
    const gap = (it.s - s) * way;
    return gap > 0 && gap < STOP_M + it.halfLongM && Math.abs(it.off - off) < HALF_RIDER_M + it.halfWideM; // prettier-ignore
  });

export interface Riders {
  readonly mesh: Mesh;
  readonly triangles: number;
  step(deltaS: number, x: number, z: number, inWay: readonly OnWay[]): void;
}

export function createRiders(material: Material, origin: Point, streetAt: StreetAt): Riders {
  const steel = new Steel();
  const kinds: number[] = [];
  const fill = (kind: number): void => {
    while (kinds.length < steel.corners) kinds.push(kind);
  };
  const riders = RIDERS.map((one) => {
    const from = steel.corners;
    cyclist(steel, one.jacket, (kind, build) => {
      fill(STILL);
      build();
      fill(kind);
    });
    fill(STILL);
    return { ...one, from, to: steel.corners, pace: one.mps, turned: 0, wasSeen: true };
  });
  const { geometry, triangles } = steel.build();
  const position = geometry.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const flat = Float32Array.from(position.array);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'crossing-riders';
  mesh.position.set(...origin);
  mesh.updateMatrixWorld();
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;

  return {
    mesh,
    triangles,
    step(deltaS, x, z, inWay): void {
      const out = position.array;
      for (const rider of riders) {
        const { way } = rider;
        const off = way * OFF_M;
        const isBehind = riders.some((other) => {
          const gap = (other.at - rider.at) * way;
          return other.way === way && gap > 0 && gap < BEHIND_M;
        });
        const isBlocked = isBehind || mustWait(rider.at, way, off, inWay);
        const onRamp = rider.at > 4 && rider.at < SPAN.from;
        const want = isBlocked ? 0 : onRamp ? rider.mps * (way > 0 ? 0.6 : 0.85) : rider.mps;
        rider.pace += (want - rider.pace) * Math.min(1, deltaS * 2.4);
        rider.at += way * rider.pace * deltaS;
        if (rider.at > RIDE.to) rider.at = RIDE.from;
        if (rider.at < RIDE.from) rider.at = RIDE.to;
        rider.turned += (rider.pace / 0.33) * 0.42 * deltaS;
        const at = rideAt(rider.at, off, streetAt);
        const isSeen = Math.hypot(at[0] - x, at[2] - z) < SEEN_M;
        if (!isSeen && !rider.wasSeen) continue;
        rider.wasSeen = isSeen;
        const [ahead, behind] = [rideAt(rider.at + way * 0.7, off, streetAt), rideAt(rider.at - way * 0.7, off, streetAt)]; // prettier-ignore
        const [dx, dy, dz] = [ahead[0] - behind[0], ahead[1] - behind[1], ahead[2] - behind[2]];
        const long = Math.hypot(dx, dz) || 1;
        const [sin, cos, climb] = [dx / long, dz / long, dy / long];
        const size = Math.min(1, (rider.at - RIDE.from) / FADE_M, (RIDE.to - rider.at) / FADE_M);
        const [ox, oy, oz] = [at[0] - origin[0], (ahead[1] + behind[1]) / 2 - origin[1], at[2] - origin[2]]; // prettier-ignore
        for (let k = rider.from; k < rider.to; k += 1) {
          if (!isSeen) {
            // Every corner in one place is nothing to draw.
            out[k * 3] = ox;
            out[k * 3 + 1] = -200;
            out[k * 3 + 2] = oz;
            continue;
          }
          const px = (flat[k * 3] ?? 0) * size;
          let py = flat[k * 3 + 1] ?? 0;
          let pz = flat[k * 3 + 2] ?? 0;
          const kind = kinds[k] ?? STILL;
          if (kind === LEG_LEFT || kind === LEG_RIGHT) {
            // The hip stays where it is, and the foot goes round.
            const turn = rider.turned + (kind === LEG_LEFT ? Math.PI : 0);
            const low = Math.min(1, Math.max(0, (0.95 - py) / 0.65));
            py += Math.cos(turn) * 0.15 * low;
            pz += Math.sin(turn) * 0.13 * low;
          }
          py = py * size + pz * size * climb;
          pz *= size;
          out[k * 3] = ox + px * cos + pz * sin;
          out[k * 3 + 1] = oy + py;
          out[k * 3 + 2] = oz - px * sin + pz * cos;
        }
      }
      position.needsUpdate = true;
    },
  };
}
