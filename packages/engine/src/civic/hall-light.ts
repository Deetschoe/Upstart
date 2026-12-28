/**
 * The light in the hall, worked out once as it is built and kept in its colours.
 *
 * Two lights meet in there. The day comes down from the windows under the dome, cool and blue-grey,
 * and fades towards the floor; the lamps on the floor and along the galleries are warm and only
 * reach the walls beside them. After dark the first one is almost gone and the lamps carry the room.
 */

import type { Bake, Paint } from '../places/place-builder.js';
import {
  BAY_M,
  CROSSING_M,
  DESK,
  FLIGHT_TO_M,
  GALLERY_M,
  LAMPS,
  PASSAGE_M,
  PASSAGE_TOP_M,
  SOFFIT_M,
} from './hall-plan.js';

interface Lamp {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly power: number;
  /** How far away it is half as bright. */
  readonly reach: number;
}

/** Where the lamps on the walls of the galleries are, from the middle of the hall. */
export const SCONCES: readonly (readonly [x: number, z: number, turnRad: number])[] = Object.freeze(
  [-1, 1].flatMap((side) => [
    [side * 18.86, -11, side > 0 ? -Math.PI / 2 : Math.PI / 2] as const,
    [side * 18.86, 11, side > 0 ? -Math.PI / 2 : Math.PI / 2] as const,
    [side * 18.86, 0, side > 0 ? -Math.PI / 2 : Math.PI / 2] as const,
    [side * 12, 18.86, Math.PI] as const,
    [side * 12, -18.86, 0] as const,
    [side * 4.1, 18.7, Math.PI] as const,
  ]),
);

const LIGHTS: readonly Lamp[] = [
  ...LAMPS.map(({ x, z }) => ({ x, y: 3.3, z, power: 0.62, reach: 3.4 })),
  ...SCONCES.map(([x, z]) => ({
    x: x * 0.96,
    y: GALLERY_M + 2.7,
    z: z * 0.96,
    power: 0.42,
    reach: 2.6,
  })),
  // Under the gallery over the door, behind the side doors, and over the desk.
  { x: -4.4, y: 4.6, z: -16, power: 0.5, reach: 3.2 },
  { x: 4.4, y: 4.6, z: -16, power: 0.5, reach: 3.2 },
  { x: DESK.x + 0.4, y: 3.4, z: DESK.z, power: 0.4, reach: 2.4 },
  // Warm light thrown up at the arms over the stairs.
  { x: 0, y: GALLERY_M + 3, z: FLIGHT_TO_M + 1.4, power: 0.5, reach: 4.4 },
  { x: 0, y: 19, z: 15.4, power: 0.42, reach: 4.6 },
];

/** Whether something hangs between a point and the dome. */
function isCovered(x: number, y: number, z: number): boolean {
  const [far, near] = [Math.max(Math.abs(x), Math.abs(z)), Math.min(Math.abs(x), Math.abs(z))];
  if (near > BAY_M + 0.05 && far > PASSAGE_M - 0.05) return y < PASSAGE_TOP_M + 0.1;
  return z < -CROSSING_M && y < SOFFIT_M + 0.05;
}

/** How deep in a bay, `0` under the dome to `1` at its back. */
const depthOf = (x: number, z: number): number =>
  Math.min(1, Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - CROSSING_M) / 6));

/** The light at a point, from the middle of the hall. */
export function hallBake(isNight: boolean): Bake {
  const day = isNight ? 0.17 : 1;
  return ([x, y, z], [nx, ny, nz], out) => {
    let warm = 0.05;
    for (const lamp of LIGHTS) {
      const [dx, dy, dz] = [lamp.x - x, lamp.y - y, lamp.z - z];
      const far = dx * dx + dy * dy + dz * dz;
      if (far > 260) continue;
      const facing = (dx * nx + dy * ny + dz * nz) / Math.sqrt(far + 0.01);
      if (facing < -0.35) continue;
      warm +=
        (lamp.power * (0.35 + 0.65 * Math.max(0, facing))) / (1 + far / (lamp.reach * lamp.reach));
    }
    let cool = 0.13;
    if (!isCovered(x, y, z)) {
      const high = Math.min(1, y / 30);
      // What looks up or in at the middle sees the windows; what looks down sees the floor.
      const inward = -(x * nx + z * nz) / (Math.hypot(x, z) + 0.5);
      const open =
        0.42 + 0.22 * Math.max(0, ny) + 0.2 * Math.max(0, inward) - 0.12 * Math.max(0, -ny);
      cool = open * (0.6 + 0.72 * high) * (1 - 0.34 * depthOf(x, z) * (1 - high));
      if (y < 0.3 && !isNight) cool += sunOnFloor(x, z);
    }
    cool *= day;
    warm *= isNight ? 1.18 : 0.86;
    out.r = Math.min(1.25, cool * 0.94 + warm * 1.12);
    out.g = Math.min(1.25, cool * 1.0 + warm * 0.9);
    out.b = Math.min(1.25, cool * 1.1 + warm * 0.62);
  };
}

/** Bars of sun from the windows under the dome, lying across the floor. */
function sunOnFloor(x: number, z: number): number {
  const [u, v] = [x * 0.86 + z * 0.5, z * 0.86 - x * 0.5];
  const across = Math.abs(((u + 40) % 3.4) - 1.7);
  if (v < -10.5 || v > -4.5 || across > 1.05 || Math.abs(u) > 8.6) return 0;
  return 0.34;
}

/** The colour of a window that looks out: a pale sky, or a dark one. */
export const windowPaint =
  (isNight: boolean) =>
  (high: number): Paint =>
    isNight
      ? { hex: high > 0.5 ? 0x1a2846 : 0x22314f, glow: 0.9 }
      : { hex: high > 0.5 ? 0xf4f9ff : 0xe4eefb, glow: 1.15 };

/** A lit room behind an opening. */
export const LAMPLIGHT: Paint = Object.freeze({ hex: 0xffdf9e, glow: 1.5 });
