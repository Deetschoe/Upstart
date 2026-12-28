/**
 * The road of the bridge and what carries it: six lanes and two walks, the stiffening truss under
 * them, the arch over the fort between its pylons, the steel legs of the approach, the rails and
 * the lamps.
 */

import type { Building } from '../sights/scene.js';
import {
  ARCH,
  BULGE,
  DECK,
  LAMPS,
  NORTH_LAND_S,
  ROAD_S,
  SOUTH_LAND_S,
  SPAN,
  WALK_S,
  deckY,
  on,
  onBridge,
  over,
  placeAt,
  roadHalfAt,
} from './bridge-plan.js';
import { PAINT } from './paint.js';
import type { Point, Shine, Steel } from './steel.js';

const PANEL_M = 7.62;
const RAIL_M = 1.22;

/** A box that stands along the bridge between two places and two heights. */
export function block(
  steel: Steel,
  [s0, s1]: readonly [number, number],
  [o0, o1]: readonly [number, number],
  [y0, y1]: readonly [number, number],
  hex: number,
  topHex = hex,
): void {
  const ring = (y: number): Point[] => [
    over(s0, o0, y),
    over(s0, o1, y),
    over(s1, o1, y),
    over(s1, o0, y),
  ];
  const [low, high] = [ring(y0), ring(y1)];
  steel.walls(low, high, hex);
  const [a, b, c, d] = high;
  if (a !== undefined && b !== undefined && c !== undefined && d !== undefined) {
    steel.quad(a, b, c, d, topHex);
  }
}

/** Pools of light on the road under every pair of lamps, and dusk between them. */
const underLamps: Shine = (x, _y, z) => {
  const { s, off } = onBridge(x, z) ?? { s: 0, off: 0 };
  const nearest = LAMPS.reduce((best, lamp) => Math.min(best, Math.abs(lamp - s)), Infinity);
  // The lanterns hang over the outer lanes.
  const beside = Math.max(0, Math.abs(Math.abs(off) - 7) - 2) / 14;
  return 0.14 + 3 * Math.max(0, 1 - nearest / 17) ** 1.5 * (1 - beside);
};

/** Cuts a length into steps of two panels, three to a lamp, with a cut right under every lamp. */
function lampSteps(from: number, to: number, step = PANEL_M * 2): readonly number[] {
  const first = LAMPS[0] ?? 0;
  const cuts = [from];
  for (let s = first + Math.ceil((from - first) / step + 0.1) * step; s < to - 1; s += step) {
    cuts.push(s);
  }
  return [...cuts, to];
}

const LANE_LINES = [-0.655, -0.33, 0.33, 0.655] as const;

function road(steel: Steel, small: Steel): void {
  const across = [-1, -0.49, 0, 0.49, 1];
  const cuts = lampSteps(ROAD_S.from, ROAD_S.to);
  const count = cuts.length - 1;
  const along = (n: number): number => cuts[n] ?? ROAD_S.to;
  steel.lit(underLamps, PAINT.lamplight, () => {
    for (let n = 0; n < count; n += 1) {
      const [a, b] = [along(n), along(n + 1)];
      const [wa, wb] = [roadHalfAt(a), roadHalfAt(b)];
      for (let k = 0; k + 1 < across.length; k += 1) {
        const [l, r] = [across[k] ?? 0, across[k + 1] ?? 0];
        const hex = n % 2 === 0 ? PAINT.asphalt : PAINT.asphaltWorn;
        steel.quad(on(a, l * wa), on(a, r * wa), on(b, r * wb), on(b, l * wb), hex);
      }
    }
  });
  small.lit(underLamps, PAINT.lamplight, () => {
    for (let n = 0; n < count; n += 1) {
      const [a, b] = [along(n), along(n + 1)];
      small.quad(
        on(a, -0.13, 0.03),
        on(a, 0.13, 0.03),
        on(b, 0.13, 0.03),
        on(b, -0.13, 0.03),
        PAINT.yellow,
      );
      for (const lane of LANE_LINES) {
        const off = lane * DECK.road;
        const [p, q] = [a + 1, a + 4.6];
        small.quad(
          on(p, off - 0.07, 0.03),
          on(p, off + 0.07, 0.03),
          on(q, off + 0.07, 0.03),
          on(q, off - 0.07, 0.03),
          PAINT.line,
        );
      }
    }
  });
}

function walks(steel: Steel): void {
  // Nobody walks on the one in the west.
  const sides = [
    [1, lampSteps(WALK_S.from, WALK_S.to)],
    [-1, lampSteps(WALK_S.from, WALK_S.to, PANEL_M * 3)],
  ] as const;
  steel.lit(underLamps, PAINT.lamplight, () => {
    const c = DECK.curb;
    for (const [side, cuts] of sides) {
      cuts.forEach((a, n) => {
        const b = cuts[n + 1];
        if (b === undefined) return;
        const put = (o0: number, y0: number, o1: number, y1: number, hex: number): void => {
          const [p, q, r, t] = [
            on(a, side * o0, y0),
            on(a, side * o1, y1),
            on(b, side * o1, y1),
            on(b, side * o0, y0),
          ];
          if (side > 0) steel.quad(p, q, r, t, hex);
          else steel.quad(t, r, q, p, hex);
        };
        put(DECK.road, 0, DECK.road, 0.3, PAINT.curb);
        // On the far side nobody comes near it: there the curb slopes up to the walk, with no step.
        put(DECK.road, 0.3, DECK.walkFrom, side > 0 ? 0.3 : c, PAINT.curb);
        if (side > 0) put(DECK.walkFrom, 0.3, DECK.walkFrom, c, PAINT.curb);
        put(DECK.walkFrom, c, DECK.railing + 0.1, c, n % 4 < 2 ? PAINT.walk : 0xaca79d);
      });
    }
    // Round the towers the walk stands out over the water.
    for (const tower of [SPAN.south, SPAN.north]) {
      for (const side of [-1, 1]) {
        for (let i = 0; i + 1 < BULGE.length; i += 1) {
          const [p, q] = [BULGE[i], BULGE[i + 1]];
          if (p === undefined || q === undefined) continue;
          const at = (s: number, off: number, up: number): Point => on(tower + s, side * off, up);
          const inner = DECK.railing;
          const [a, b, c, d] = [
            at(p[0], inner, DECK.curb),
            at(p[0], p[1], DECK.curb),
            at(q[0], q[1], DECK.curb),
            at(q[0], inner, DECK.curb),
          ];
          const [lowP, lowQ] = [at(p[0], p[1], -1.1), at(q[0], q[1], -1.1)];
          const [inP, inQ] = [at(p[0], inner, -1.1), at(q[0], inner, -1.1)];
          if (side > 0) {
            steel.quad(a, b, c, d, PAINT.walk);
            steel.quad(lowP, lowQ, c, b, PAINT.orange);
            steel.quad(inQ, lowQ, lowP, inP, PAINT.steelUnder);
          } else {
            steel.quad(d, c, b, a, PAINT.walk);
            steel.quad(lowQ, lowP, b, c, PAINT.orange);
            steel.quad(inP, lowP, lowQ, inQ, PAINT.steelUnder);
          }
        }
      }
    }
  });
}

/** The edge of the road seen from beside and from below. */
function edges(steel: Steel): void {
  const [from, to] = [SOUTH_LAND_S - 8, NORTH_LAND_S + 6];
  const count = Math.round((to - from) / (PANEL_M * 4));
  for (let n = 0; n < count; n += 1) {
    const [a, b] = [n, n + 1].map((k) => from + ((to - from) * k) / count) as [number, number];
    const e = DECK.side + 0.28;
    steel.quad(on(a, e, -1), on(b, e, -1), on(b, e, 0.12), on(a, e, 0.12), PAINT.orange);
    steel.quad(on(b, -e, -1), on(a, -e, -1), on(a, -e, 0.12), on(b, -e, 0.12), PAINT.orange);
    steel.quad(on(a, 13.1, 0.12), on(a, e, 0.12), on(b, e, 0.12), on(b, 13.1, 0.12), PAINT.orange);
    steel.quad(
      on(a, -e, 0.12),
      on(a, -13.1, 0.12),
      on(b, -13.1, 0.12),
      on(b, -e, 0.12),
      PAINT.orange,
    );
    steel.quad(on(b, -e, -1), on(b, e, -1), on(a, e, -1), on(a, -e, -1), PAINT.steelUnder);
  }
}

/** One panel of a truss: its two chords, a post and a brace that leans the other way every time. */
function trussSide(steel: Steel, small: Steel, off: number, from: number, to: number): void {
  const count = Math.round((to - from) / PANEL_M);
  const at = (n: number): number => from + ((to - from) * n) / count;
  const deep = -DECK.trussDeep;
  for (let n = 0; n < count; n += 1) {
    const [a, b] = [at(n), at(n + 1)];
    if (n % 4 === 0) {
      const end = at(Math.min(count, n + 4));
      steel.bar(on(a, off, deep), on(end, off, deep), 0.8, PAINT.orange, 4, 0.95);
    }
    // Thinner than a pixel where the small parts end.
    small.bar(on(a, off, deep), on(a, off, -0.9), 0.42, PAINT.orange);
    const [low, high] = n % 2 === 0 ? [a, b] : [b, a];
    steel.bar(on(low, off, deep), on(high, off, -0.9), 0.6, PAINT.orange);
  }
}

function truss(steel: Steel, small: Steel, from: number, to: number): void {
  for (const side of [-1, 1]) trussSide(steel, small, side * DECK.side, from, to);
  const count = Math.round((to - from) / PANEL_M);
  const deep = -DECK.trussDeep;
  for (let n = 0; n <= count; n += 1) {
    const s = from + ((to - from) * n) / count;
    small.bar(on(s, -DECK.side, -1.7), on(s, DECK.side, -1.7), 0.5, PAINT.steelUnder, 3, 1.5);
    if (n === count || n % 2 === 1) continue;
    const next = from + ((to - from) * (n + 2)) / count;
    const lean = n % 4 === 0 ? 1 : -1;
    small.bar(
      on(s, -lean * DECK.side, deep),
      on(next, lean * DECK.side, deep),
      0.5,
      PAINT.steelUnder,
    );
    small.bar(on(s, -DECK.side, deep), on(s, DECK.side, deep), 0.45, PAINT.steelUnder);
  }
}

/** How high the arch over the fort is. Its feet stand on the pylons' own footings. */
const ARCH_FOOT_Y = 17;
const ARCH_TOP_Y = 52;
function archY(s: number, deep: number): number {
  const t = (s - (ARCH.from + ARCH.to) / 2) / ((ARCH.to - ARCH.from) / 2);
  return ARCH_FOOT_Y + (ARCH_TOP_Y - ARCH_FOOT_Y) * (1 - t * t) - deep * (1 + 0.55 * t * t);
}

function arch(steel: Steel): void {
  const count = 14;
  const at = (n: number): number => ARCH.from + 5 + ((ARCH.to - ARCH.from - 10) * n) / count;
  for (const off of [-DECK.side, DECK.side]) {
    for (let n = 0; n < count; n += 1) {
      const [a, b] = [at(n), at(n + 1)];
      const rib = (s: number, deep: number): Point => over(s, off, archY(s, deep));
      steel.bar(rib(a, 0), rib(b, 0), 1.1, PAINT.orange, 4, 1.3);
      steel.bar(rib(a, 4.4), rib(b, 4.4), 1.1, PAINT.orange, 4, 1.3);
      const isUp = n % 2 === 0;
      steel.bar(rib(isUp ? a : b, 4.4), rib(isUp ? b : a, 0), 0.6, PAINT.orange);
      steel.bar(rib(a, 4.4), rib(a, 0), 0.5, PAINT.orange);
      if (n === 0) continue;
      // From the arch up to the road, laced in two storeys like the real one.
      const top = deckY(a) - DECK.trussDeep;
      steel.bar(rib(a, 0), over(a, off, top), 0.9, PAINT.orange, 4);
      if (n === count - 1) continue;
      const foot = archY(a, 0);
      const footB = archY(b, 0);
      const topB = deckY(b) - DECK.trussDeep;
      const storeys = Math.max(1, Math.round((top - Math.max(foot, footB)) / 11));
      for (let k = 0; k < storeys; k += 1) {
        const up = (from: number, to: number, j: number): number =>
          from + ((to - from) * j) / storeys;
        const [p, q] = [over(a, off, up(foot, top, k)), over(b, off, up(footB, topB, k + 1))];
        const [r, t] = [over(b, off, up(footB, topB, k)), over(a, off, up(foot, top, k + 1))];
        steel.bar(p, q, 0.42, PAINT.orange);
        steel.bar(r, t, 0.42, PAINT.orange);
        if (k > 0) steel.bar(p, r, 0.42, PAINT.orange);
      }
    }
  }
  for (let n = 0; n <= count; n += 1) {
    const s = at(n);
    const y = archY(s, 0);
    steel.bar(over(s, -DECK.side, y), over(s, DECK.side, y), 0.7, PAINT.steelUnder);
    if (n === count) continue;
    const lean = n % 2 === 0 ? 1 : -1;
    const next = archY(at(n + 1), 0);
    steel.bar(
      over(s, -lean * DECK.side, y),
      over(at(n + 1), lean * DECK.side, next),
      0.5,
      PAINT.steelUnder,
    );
  }
}

/** A pair of tall concrete blocks beside the road, stepped like everything else here. */
function pylon(steel: Steel, s: number, footY: number): void {
  const half = 5.1;
  const top = deckY(s);
  // Lit from below, like the towers.
  steel.lit(
    (_x, y) => 0.5 * Math.exp(-Math.max(0, y - 14) / 60),
    PAINT.floodlight,
    () => {
      for (const side of [-1, 1]) {
        const [near, far] = [14.1, 19.6];
        const flank = (
          s0: number,
          s1: number,
          o0: number,
          o1: number,
          y0: number,
          y1: number,
          hex: number,
        ): void => {
          const [low, high] = side > 0 ? [o0, o1] : [-o1, -o0];
          block(steel, [s + s0, s + s1], [low, high], [y0, y1], hex, PAINT.concretePale);
        };
        flank(-half - 1.6, half + 1.6, near - 1.2, far + 1.6, footY, footY + 9, PAINT.concreteDeep);
        flank(-half, half, near, far, footY + 9, top + 5.2, PAINT.concrete);
        flank(-half + 1.1, half - 1.1, near + 0.7, far - 0.7, top + 5.2, top + 9.4, PAINT.concrete);
        flank(
          -half + 2.4,
          half - 2.4,
          near + 1.6,
          far - 1.6,
          top + 9.4,
          top + 12.6,
          PAINT.concretePale,
        );
        // Three ribs up every side that shows.
        for (const rib of [-2.9, 0, 2.9]) {
          flank(rib - 0.75, rib + 0.75, far, far + 0.5, footY + 9, top + 3.4, PAINT.concretePale);
        }
        for (const rib of [near + 1.2, near + 2.75, near + 4.3]) {
          flank(
            -half - 0.45,
            -half,
            rib - 0.5,
            rib + 0.5,
            footY + 9,
            top + 3.4,
            PAINT.concretePale,
          );
          flank(half, half + 0.45, rib - 0.5, rib + 0.5, footY + 9, top + 3.4, PAINT.concretePale);
        }
      }
      block(steel, [s - 3.4, s + 3.4], [-13.5, 13.5], [footY, 40], PAINT.concreteDeep);
      block(steel, [s - 2.6, s + 2.6], [-13.5, 13.5], [top - 12.5, top - 8.4], PAINT.concrete);
    },
  );
}

/** Steel legs in pairs under the approaches, where there is a hill to stand on. */
function trestle(steel: Steel, s: number, groundY: number): void {
  const top = deckY(s) - DECK.trussDeep;
  if (top - groundY < 4) return;
  block(steel, [s - 2, s + 2], [-14.6, -10.8], [groundY - 3, groundY + 1.6], PAINT.concrete);
  block(steel, [s - 2, s + 2], [10.8, 14.6], [groundY - 3, groundY + 1.6], PAINT.concrete);
  for (const side of [-1, 1]) {
    steel.bar(over(s, side * 12.7, groundY), over(s, side * 12.7, top), 1.2, PAINT.orange, 4);
  }
  const storeys = Math.max(1, Math.round((top - groundY) / 14));
  for (let k = 0; k < storeys; k += 1) {
    const [low, high] = [k, k + 1].map(
      (n) => groundY + 1.6 + ((top - groundY - 1.6) * n) / storeys,
    ) as [number, number];
    steel.bar(over(s, -12.7, low), over(s, 12.7, high), 0.6, PAINT.orange);
    steel.bar(over(s, 12.7, low), over(s, -12.7, high), 0.6, PAINT.orange);
    steel.bar(over(s, -12.7, high), over(s, 12.7, high), 0.7, PAINT.orange);
  }
}

/** The rails as one sees them from afar. Close by `./rails.ts` puts the bars between. */
function rails(steel: Steel, small: Steel): void {
  const step = 30;
  const reach = 10.6;
  const count = Math.round((WALK_S.to - WALK_S.from) / step);
  const line = (a: number, b: number, off: number, isOuter: boolean): void => {
    const to = isOuter ? steel : small;
    to.bar(
      on(a, off, DECK.curb + RAIL_M),
      on(b, off, DECK.curb + RAIL_M),
      isOuter ? 0.2 : 0.16,
      PAINT.orangePale,
      4,
      0.13,
    );
    if (isOuter) small.bar(on(a, off, 0.34), on(b, off, 0.34), 0.1, PAINT.orange, 4, 0.16);
  };
  for (let n = 0; n < count; n += 1) {
    const [a, b] = [n, n + 1].map((k) => WALK_S.from + ((WALK_S.to - WALK_S.from) * k) / count) as [
      number,
      number,
    ];
    for (const side of [-1, 1]) {
      line(a, b, side * (DECK.road + 0.28), false);
      const tower = [SPAN.south, SPAN.north].find((at) => a < at + reach && b > at - reach);
      if (tower === undefined) line(a, b, side * DECK.railing, true);
      else {
        if (a < tower - reach) line(a, tower - reach, side * DECK.railing, true);
        if (b > tower + reach) line(tower + reach, b, side * DECK.railing, true);
      }
    }
  }
  for (const tower of [SPAN.south, SPAN.north]) {
    for (const side of [-1, 1]) {
      for (let i = 0; i + 1 < BULGE.length; i += 1) {
        const [p, q] = [BULGE[i], BULGE[i + 1]];
        if (p === undefined || q === undefined) continue;
        const at = (t: number, up: number): Point =>
          on(tower + p[0] + (q[0] - p[0]) * t, side * (p[1] + (q[1] - p[1]) * t), up);
        steel.bar(at(0, 1.38), at(1, 1.38), 0.2, PAINT.orangePale, 4, 0.13);
        steel.bar(at(0, 0.34), at(1, 0.34), 0.1, PAINT.orange, 4, 0.16);
        steel.bar(at(0, 0.16), at(0, 1.38), 0.18, PAINT.orange, 4);
        if (side < 0 || tower !== SPAN.south) continue;
        const bars = Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.32);
        for (let n = 1; n < bars; n += 1) {
          steel.bar(at(n / bars, 0.4), at(n / bars, 1.34), 0.05, PAINT.orange);
        }
      }
    }
  }
}

/** A post by the walk, whose arm reaches in over the road with a lantern at the end of it. */
function lamps(steel: Steel): void {
  for (const s of LAMPS) {
    for (const side of [-1, 1]) {
      const at = (off: number, up: number): Point => on(s, side * off, up);
      steel.lit(
        () => 0.4,
        PAINT.floodlight,
        () => {
          steel.bar(at(10.2, 0.2), at(10.2, 6.6), 0.26, PAINT.orange);
          steel.bar(at(10.2, 6.6), at(9.7, 7.7), 0.22, PAINT.orange);
          steel.bar(at(9.7, 7.7), at(8.6, 8.2), 0.2, PAINT.orange);
          steel.bar(at(8.6, 8.2), at(6.9, 8.2), 0.2, PAINT.orange);
          steel.bar(at(8.1, 8.06), at(6.3, 8.06), 0.62, PAINT.orange, 4, 0.34);
        },
      );
      steel.bar(at(8, 7.78), at(6.4, 7.78), 0.5, PAINT.lampGlass, 4, 0.24, 2.6);
    }
  }
}

/** `small` takes what only shows from close by, see `./stretch.ts`. */
export function* deck(
  steel: Steel,
  small: Steel,
  groundAt: (x: number, z: number) => number,
): Building<void> {
  road(steel, small);
  yield;
  walks(steel);
  yield;
  edges(steel);
  yield;
  truss(steel, small, SPAN.southEnd + 6, SPAN.south);
  yield;
  for (let n = 0; n < 4; n += 1) {
    truss(steel, small, (SPAN.north * n) / 4, (SPAN.north * (n + 1)) / 4);
    yield;
  }
  truss(steel, small, SPAN.north, NORTH_LAND_S - 20);
  yield;
  truss(steel, small, ARCH.from, ARCH.to);
  arch(steel);
  yield;
  truss(steel, small, SOUTH_LAND_S + 40, ARCH.from - 12);
  const foot = (s: number): number => {
    const [x, z] = placeAt(s, 0);
    return Math.max(0, groundAt(x, z));
  };
  // The south anchorage is a house of concrete, and the steel stands on its roof.
  block(steel, [-561, -461], [-21.8, 17.6], [0, 33], PAINT.concrete, PAINT.concretePale);
  for (let s = -553; s < -465; s += 13) {
    block(steel, [s, s + 1.1], [17.6, 18.2], [0, 31.5], PAINT.concretePale);
  }
  for (const s of [-484, -508, -532, -556]) trestle(steel, s, 33);
  for (const s of [-584, -610]) trestle(steel, s, foot(s));
  trestle(steel, NORTH_LAND_S - 40, foot(NORTH_LAND_S - 40));
  yield;
  for (const s of [ARCH.to + 5, ARCH.from - 6.5]) pylon(steel, s, 1);
  pylon(steel, SPAN.northEnd + 5, foot(SPAN.northEnd) - 4);
  yield;
  rails(steel, small);
  yield;
  lamps(small);
  yield;
}
