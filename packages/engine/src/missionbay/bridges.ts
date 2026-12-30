/**
 * The two drawbridges over Mission Creek. The city has their decks and the streets over them; here
 * is the steel: a leaf of trusses either side of the traffic, and overhead at the south end the
 * block of concrete that weighs as much as the leaf does.
 */

import {
  paint,
  parkBuilder,
  putUp,
  railing,
  type ParkPlace,
  type ParkSite,
} from '../park/parts.js';
import type { Paint, Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { layOut, strut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { textWide, write } from './letters.js';
import { streetOf } from './track.js';

interface Bridge {
  readonly name: string;
  readonly sign: string;
  /** The middle of the road at either bank, the north one first. */
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  /** Where the trusses stand, and the rails outside the footways; east of the middle is positive. */
  readonly truss: readonly [number, number];
  readonly rail: readonly [number, number];
  readonly panels: number;
  /** Over the road: at the tip of the leaf and at its heel. */
  readonly high: readonly [number, number];
  readonly steel: number;
}

const BRIDGES: readonly Bridge[] = Object.freeze([
  {
    name: 'the Fourth Street Bridge',
    sign: 'FOURTH STREET BRIDGE',
    from: [2338.8, 410.2],
    to: [2371.6, 443.9],
    truss: [-7.7, 7.7],
    rail: [-12, 12.1],
    panels: 7,
    high: [7.2, 10],
    steel: 0x8e9b9c,
  },
  {
    name: "the Lefty O'Doul Bridge",
    sign: "LEFTY O'DOUL BRIDGE",
    from: [2532.4, 223.2],
    to: [2553.6, 256.2],
    truss: [-10.6, 10.4],
    rail: [-14.9, 13.6],
    panels: 6,
    high: [7.4, 11],
    steel: 0xa3aeae,
  },
]);

const CONCRETE = paint(0xb8b2a4);
const CONCRETE_DARK = paint(0x8d877b);
const GLASS = paint(0x36474e);
const LIT = paint(0x6a6553);
const RED = paint(0xc8362e);
const WHITE = paint(0xf0ede3);
const DARK = paint(0x2b3134);

function* bridge(host: WorldHost, one: Bridge, id: number): Building<ParkPlace> {
  const street = streetOf(host);
  const { from, to, truss, rail, panels, high } = one;
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const yaw = Math.atan2(to[0] - from[0], to[1] - from[1]);
  const at = { x: from[0], y: 0, z: from[1] };
  const laid = layOut(at, yaw);
  const b = parkBuilder();
  const steel = paint(one.steel);
  const solids: Blocker[] = [];
  // The road falls from bank to bank, and steel is straight.
  const [y0, y1] = [street(from[0], from[1]), street(to[0], to[1])];
  const roadY = (z: number): number => y0 + ((y1 - y0) * z) / long;
  const deckY = (x: number, z: number): number => street(...laid.out(x, z));
  const step = long / panels;
  const topAt = (i: number): number => {
    const t = Math.min(1, Math.max(0, (i - 1) / (panels - 1)));
    return roadY(i * step) + high[0] + (high[1] - high[0]) * t * t;
  };
  const beam = (p: Point, q: Point, thick: number, wears: Paint = steel): void =>
    strut(b, p, q, thick, wears, 4);

  for (const x of truss) {
    const low = (i: number): Point => [x, roadY(i * step) + 0.75, i * step];
    const up = (i: number): Point => [x, topAt(i), i * step];
    for (let i = 0; i < panels; i += 1) {
      beam(low(i), low(i + 1), 0.55);
      if (i > 0) beam(up(i), up(i + 1), 0.42);
      // A slanting post at the tip, and then up and down in turn.
      if (i === 0) beam(low(0), up(1), 0.42);
      else if (i % 2 === 1) beam(up(i), low(i + 1), 0.26);
      else beam(low(i), up(i + 1), 0.26);
      if (i > 0) beam(low(i), up(i), 0.22);
    }
    beam(low(panels), up(panels), 0.5);
    // Plates where they meet, as thick as rivets make them.
    for (let i = 1; i <= panels; i += 1) {
      b.box(x, roadY(i * step) + 0.4, i * step, 0.62, 0.95, 0.95, steel);
      b.box(x, topAt(i) - 0.42, i * step, 0.5, 0.8, 0.8, steel);
    }
    yield;
    // The tower over the heel, and the link that swings the weight up as the leaf goes down.
    const [zt, foot] = [long + 4.6, deckY(x, long + 4.6)];
    const head = roadY(long) + high[1] + 2.6;
    beam([x, foot - 0.3, long + 1], [x, head, zt], 0.5);
    beam([x, foot - 0.3, long + 9.4], [x, head, zt], 0.5);
    beam([x, foot + 4.6, long + 2.6], [x, foot + 4.6, long + 7.4], 0.28);
    beam(up(panels), [x, head, zt], 0.42);
    beam(up(panels - 1), [x, head + 0.7, zt + 1.6], 0.3);
    for (const z of [long + 1, long + 9.4]) b.box(x, foot - 0.4, z, 1.3, 1.5, 1.3, CONCRETE);
    solids.push(
      laid.fence(x, 0, x, long / 2, roadY(0) + 3, 0.7),
      laid.fence(x, long / 2, x, long, roadY(long / 2) + 3, 0.7),
      laid.solid(x - 0.65, long + 0.35, x + 0.65, long + 1.65, foot + 6),
      laid.solid(x - 0.65, long + 8.75, x + 0.65, long + 10.05, foot + 6),
    );
    yield;
  }
  const [xl, xr] = truss;
  const mid = (xl + xr) / 2;
  // From one side to the other over the traffic.
  for (let i = 1; i <= panels; i += 1) {
    const [y, z] = [topAt(i), i * step];
    beam([xl, y, z], [xr, y, z], 0.3);
    if (i === panels) continue;
    const [yn, zn] = [topAt(i + 1), (i + 1) * step];
    beam([xl, y, z], [xr, yn, zn], 0.16);
    beam([xr, y, z], [xl, yn, zn], 0.16);
  }
  yield;
  // The portal at the tip, with the name on it, and the same on the weight.
  const portalY = topAt(1) - 0.1;
  const size = 0.62;
  for (const s of [-1, 1]) {
    beam([s < 0 ? xl : xr, portalY - 1.5, step], [(s < 0 ? xl : xr) - s * 1.6, portalY, step], 0.2);
  }
  b.at(mid, portalY + 0.25, step - 0.22, Math.PI, () => {
    b.box(0, 0, -0.12, textWide(one.sign, size) + 1, 1.05, 0.14, DARK);
    write(b, one.sign, size, WHITE);
  });
  // The weight itself: concrete, stained by a hundred winters.
  const head = roadY(long) + high[1] + 2.6;
  const [wz, wide, deep, tall] = [long + 6.4, xr - xl - 1, 4.4, 5];
  const wy = head - tall + 0.6;
  b.box(mid, wy, wz, wide, tall, deep, CONCRETE);
  for (const [z, turn] of [
    [wz + deep / 2, 0],
    [wz - deep / 2, Math.PI],
  ] as const)
    // prettier-ignore
    b.at(mid, wy, z, turn, () => {
      for (const y of [1.2, 2.5, 3.8]) b.panel(0, y, 0.02, wide - 0.1, 0.07, CONCRETE_DARK);
      for (let i = 0; i < 7; i += 1)
        b.panel(((i + 0.5) / 7 - 0.5) * wide + (i % 3) * 0.4, tall - 1.1 - (i % 4) * 0.5, 0.03, 0.22, 1.1 + (i % 4) * 0.5, CONCRETE_DARK); // prettier-ignore
      if (turn === 0) {
        b.panel(0, 1.55, 0.04, textWide(one.sign, size) + 1, 1.15, DARK);
        b.at(0, 1.82, 0.06, 0, () => {
          write(b, one.sign, size, WHITE);
        });
      }
    });
  beam([xl, head, long + 4.6], [xr, head, long + 4.6], 0.5);
  yield;
  // The house of who opens it for a mast, on legs of its own beside the footway.
  const hx = rail[1] + 1.9;
  const hz = long * 0.8;
  const hy = roadY(hz) + 0.15;
  for (const [dx, dz] of [
    [-1.2, -1.2],
    [1.2, -1.2],
    [-1.2, 1.2],
    [1.2, 1.2],
  ] as const)
    // prettier-ignore
    b.tin(hx + dx, -1.6, hz + dz, 0.2, 0.2, hy + 1.7, CONCRETE_DARK, { sides: 6, top: null });
  b.box(hx, hy - 0.25, hz, 3.4, 0.35, 3.4, CONCRETE);
  b.box(hx, hy + 0.1, hz, 2.9, 1, 2.9, steel);
  b.box(hx, hy + 2.25, hz, 2.9, 0.4, 2.9, steel);
  for (const turn of [0, 1, 2, 3])
    b.at(hx, hy + 1.1, hz, (turn * Math.PI) / 2, () => {
      if (turn % 2 === 0) b.panel(0, 0, 1.4, 2.7, 1.15, GLASS);
      else
        b.shining(() => {
          b.panel(0, 0, 1.4, 2.7, 1.15, LIT);
        });
      for (const x of [-1.38, -0.46, 0.46]) b.box(x, 0, 1.42, 0.1, 1.15, 0.08, steel);
    });
  b.tin(hx, hy + 2.65, hz, 2.5, 0.12, 1.1, paint(0x6b4b3a), { sides: 4, top: null });
  solids.push(laid.solid(hx - 1.6, hz - 1.6, hx + 1.6, hz + 1.6, hy + 4));
  yield;
  // Rails along the footways, and what comes down when the bridge goes up.
  for (const x of rail) {
    const line = Array.from({ length: 9 }, (_, i): Point => {
      const z = -1 + ((long + 3) * i) / 8;
      return [x, deckY(x - Math.sign(x) * 0.8, z), z];
    });
    railing(b, line, 1.15, steel, 1.9);
    for (let i = 0; i + 1 < line.length; i += 1)
      solids.push(laid.fence(x, line[i]![2], x, line[i + 1]![2], line[i]![1] + 1.3, 0.16));
  }
  for (const [z, s] of [
    [-4, 1],
    [long + 13, -1],
  ] as const) {
    // prettier-ignore
    const x = s > 0 ? xl - 0.6 : xr + 0.6;
    const y = deckY(x, z);
    b.box(x, y - 0.1, z, 0.5, 1.2, 0.5, DARK);
    for (let i = 0; i < 6; i += 1)
      b.box(x, y + 1.1 + i * 0.75, z, 0.14, 0.75, 0.1, i % 2 === 0 ? RED : WHITE);
    b.shining(() => {
      b.box(x, y + 5.55, z, 0.24, 0.2, 0.24, RED);
    });
    solids.push(laid.solid(x - 0.25, z - 0.25, x + 0.25, z + 0.25, y + 5));
  }
  const built = putUp(host, `bridge-${id}`, b.finish(), at);
  built.mesh.rotation.y = yaw;
  return {
    meshes: [built.mesh],
    solids,
    step({ night, boost }): void {
      built.light(night ? boost * 1.4 : 1);
    },
  };
}

export const BRIDGE_SITES: readonly ParkSite[] = Object.freeze(
  BRIDGES.map((one, i): ParkSite => ({
    name: one.name,
    x: (one.from[0] + one.to[0]) / 2,
    z: (one.from[1] + one.to[1]) / 2,
    seenM: 420,
    build: (host) => bridge(host, one, i),
  })),
);
