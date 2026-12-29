/** Hulls, and storeys with round ends: what the white house by the cove shares with the ships. */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';
import { patch, slat } from '../wharf/decking.js';
import type { Spot2 } from '../wharf/wharf-plan.js';
import { litPanel } from './kit.js';

/** Two straight sides along z with half a circle at each end, the outside on the right hand. */
export function stadium(long: number, wide: number, steps = 6): readonly Spot2[] {
  const r = wide / 2;
  const straight = long / 2 - r;
  const ring: Spot2[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI;
    ring.push([-Math.cos(a) * r, straight + Math.sin(a) * r]);
  }
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI;
    ring.push([Math.cos(a) * r, -straight - Math.sin(a) * r]);
  }
  return ring;
}

type Side = (from: Spot2, to: Spot2, long: number, i: number) => void;
const round = (ring: readonly Spot2[], side: Side): void => {
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length] ?? p;
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (long > 0.05) side(p, q, long, i);
  });
};

/** The wall of a storey all the way round, papered with a picture so many metres wide. */
export function wallRound(
  b: PlaceBuilder,
  ring: readonly Spot2[],
  y: number,
  high: number,
  tileM: number,
  day: Paint,
  lit: Paint | null = null,
): void {
  round(ring, (p, q, long, i) => {
    if (lit === null || i % 5 === 4) {
      patch(b, [[p[0], y, p[1]], [q[0], y, q[1]], [q[0], y + high, q[1]], [p[0], y + high, p[1]]], long / tileM, 1, day); // prettier-ignore
      return;
    }
    const count = Math.max(1, Math.round(long / tileM));
    const yaw = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    b.at(p[0], y, p[1], yaw, () => {
      for (let k = 0; k < count; k += 1)
        litPanel(b, ((k + 0.5) * long) / count, 0, 0, long / count, high, [day, lit]);
    });
  });
}

/** A flat top over a ring that has no dents. */
export function lid(b: PlaceBuilder, ring: readonly Spot2[], y: number, paint: Paint): void {
  const [mx, mz] = ring.reduce(([sx, sz], [x, z]) => [sx + x, sz + z], [0, 0]);
  const mid: Point = [mx / ring.length, y, mz / ring.length];
  round(ring, (p, q) => {
    b.triangle([p[0], y, p[1]], [q[0], y, q[1]], mid, paint);
  });
}

/** Pipes round the edge of a deck, as a ship has them, or only along some of it. */
export function shipRail(
  b: PlaceBuilder,
  ring: readonly Spot2[],
  y: number,
  paint: Paint,
  isOn: (mid: Spot2) => boolean = () => true,
): void {
  round(ring, (p, q, long) => {
    if (!isOn([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])) return;
    for (const up of [0.4, 0.72, 1.06])
      slat(b, [p[0], y + up, p[1]], [q[0], y + up, q[1]], up > 1 ? 0.1 : 0.05, paint);
    const posts = Math.max(1, Math.round(long / 2.6));
    for (let i = 0; i < posts; i += 1) {
      const t = i / posts;
      const [x, z] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      b.tin(x, y, z, 0.04, 0.04, 1.06, paint, { sides: 3, top: null });
    }
  });
}

/** A place along a hull: how far along, how wide at the water and on deck, and its sheer. */
export type Rib = readonly [z: number, foot: number, half: number, up: number];
/** A strake: from this height to that, as shares of the way from the keel to the rail. */
export type Strake = readonly [from: number, to: number, paint: Paint];

/** The planks of a ship from stern to bow. The heights of its ribs are over the water. */
export function planked(
  b: PlaceBuilder,
  ribs: readonly Rib[],
  low: number,
  strakes: readonly Strake[],
  deck: { readonly under: number; readonly paint: Paint } | null,
  // Between these two ribs her right side stops at the deck, for a gangway to come aboard.
  open: readonly [from: number, to: number] | null = null,
): void {
  const at = ([z, foot, half, up]: Rib, s: number, t: number): Point => {
    // Out quickly from the water and then straight up, the way iron ships are.
    const wide = foot + (half - foot) * Math.min(1, t * 1.7);
    return [s * wide, low + (up - low) * t, z];
  };
  for (let i = 0; i + 1 < ribs.length; i += 1) {
    const [p, q] = [ribs[i], ribs[i + 1]];
    if (p === undefined || q === undefined) continue;
    const isOpen = open !== null && deck !== null && p[0] >= open[0] && q[0] <= open[1];
    const sill = isOpen ? 1 - deck.under / (Math.max(p[3], q[3]) - low) : 1;
    for (const [from, to, paint] of strakes) {
      const top = Math.min(to, sill);
      if (from < top) b.quad(at(q, 1, from), at(p, 1, from), at(p, 1, top), at(q, 1, top), paint);
      b.quad(at(p, -1, from), at(q, -1, from), at(q, -1, to), at(p, -1, to), paint);
    }
    const last = strakes[strakes.length - 1];
    if (deck === null || last === undefined) continue;
    const on = (rib: Rib, s: number): Point => [s * rib[2], rib[3] - deck.under, rib[0]];
    b.quad(on(q, -1), on(q, 1), on(p, 1), on(p, -1), deck.paint);
    if (deck.under < 0.2) continue;
    // The inside of the bulwark.
    if (!isOpen) b.quad(at(q, 1, 1), at(p, 1, 1), on(p, 1), on(q, 1), last[2]);
    b.quad(at(p, -1, 1), at(q, -1, 1), on(q, -1), on(p, -1), last[2]);
  }
  for (const [rib, isBow] of [
    [ribs[0], false],
    [ribs[ribs.length - 1], true],
  ] as const) {
    if (rib === undefined || rib[2] < 0.2) continue;
    const s = isBow ? -1 : 1;
    for (const [from, to, paint] of strakes)
      b.quad(at(rib, s, from), at(rib, -s, from), at(rib, -s, to), at(rib, s, to), paint);
  }
}

/** The outline of a deck at the rail, for what holds the feet and keeps them aboard. */
export const outlineOf = (ribs: readonly Rib[], less = 0): readonly Spot2[] => {
  const side = (s: number): Spot2[] =>
    ribs.map(([z, , half]) => [s * Math.max(0.05, half - less), z]);
  return [...side(-1), ...side(1).reverse()];
};

/** How far out a ship is at `z`, or null beyond its ends. */
export function halfAt(ribs: readonly Rib[], z: number): number | null {
  for (let i = 0; i + 1 < ribs.length; i += 1) {
    const [p, q] = [ribs[i], ribs[i + 1]];
    if (p === undefined || q === undefined || z < p[0] || z > q[0]) continue;
    return p[2] + ((q[2] - p[2]) * (z - p[0])) / (q[0] - p[0]);
  }
  return null;
}
