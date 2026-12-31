/**
 * What a sundial knows. The hours are laid out for the very sun the sky draws (`render/solar.ts`),
 * so the shadow on the ground is right, which is more than can be said of the clock.
 */

import { dialFace } from '../career/day-dial.js';
import type { Spot2 } from '../squares/squares-plan.js';
import { hourAngleRad, isNight, solarPosition } from '../render/solar.js';

/** The style leans as far from the ground as the city lies from the equator. */
export const LEAN_RAD = (37.78 * Math.PI) / 180;

/** Which way the shadow of the style lies at an hour of the sun: 0 north, and on to the east. */
export function shadowRad(hour: number): number {
  const angle = ((hour - 12) * Math.PI) / 12;
  return Math.atan2(Math.sin(LEAN_RAD) * Math.sin(angle), Math.cos(angle));
}

/** The hour of the sun, from 0 up to 24. */
export const sunHour = (skyMs: number): number => 12 + (hourAngleRad(skyMs) * 12) / Math.PI;

export function readDial(skyMs: number): string {
  const { clock } = dialFace(skyMs);
  if (isNight(solarPosition(skyMs).altitudeRad))
    return `Any time you like. The phone says ${clock}`;
  const minutes = Math.floor(sunHour(skyMs) * 60);
  const hour = Math.floor(minutes / 60);
  const sun = `${((hour + 11) % 12) + 1}:${String(minutes % 60).padStart(2, '0')}`;
  return `The sun says ${sun}, the phone ${clock}. One of them was here first`;
}

/** A wedge on a round floor of radius `r`: from `toe` south of the middle, `long` to the north. */
export interface Wedge {
  readonly r: number;
  readonly toe: number;
  readonly long: number;
  readonly high: number;
  readonly wide: number;
}

/** Around a set of points, the way the clock does not go, x to the east and z to the south. */
function around(points: readonly Spot2[]): Spot2[] {
  const inOrder = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (those: readonly Spot2[]): Spot2[] => {
    const kept: Spot2[] = [];
    for (const p of those) {
      while (kept.length > 1) {
        const [a, b] = [kept.at(-2)!, kept.at(-1)!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < 0) break;
        kept.pop();
      }
      kept.push(p);
    }
    return kept.slice(0, -1);
  };
  return [...half(inOrder), ...half(inOrder.reverse())];
}

const EDGES = 32;

/**
 * The shadow of the wedge on its floor and no further, about the middle of it. The sky's own shadows
 * are the first thing a slow phone goes without, and a sundial is no use without one.
 */
export function shadowOf({ r, toe, long, high, wide }: Wedge, skyMs: number): Spot2[] {
  const { azimuthRad, altitudeRad } = solarPosition(skyMs);
  if (altitudeRad < 0.03) return [];
  const away = high / Math.tan(altitudeRad);
  const [dx, dz] = [-Math.sin(azimuthRad) * away, Math.cos(azimuthRad) * away];
  let shape = around(
    [-wide / 2, wide / 2].flatMap((x): Spot2[] => [
      [x, toe],
      [x, toe - long],
      [x + dx, toe - long + dz],
    ]),
  );
  for (let i = 0; i < EDGES; i += 1) {
    const turn = (i * Math.PI * 2) / EDGES;
    const [nx, nz] = [Math.sin(turn), Math.cos(turn)];
    const over = ([x, z]: Spot2): number => x * nx + z * nz - r;
    shape = shape.flatMap((a, k): Spot2[] => {
      const b = shape[(k + 1) % shape.length]!;
      const [from, to] = [over(a), over(b)];
      const t = from / (from - to);
      const cut: Spot2[] =
        from > 0 === to > 0 ? [] : [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]];
      return from > 0 ? cut : [a, ...cut];
    });
  }
  return shape;
}
