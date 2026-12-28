/** The brick fort under the arch, with its yard open to the sky and a small lighthouse on the roof. */

import { PAINT } from './paint.js';
import { onBridge, placeAt } from './bridge-plan.js';
import type { Point, Shine, Steel } from './steel.js';

type OnPlan = readonly [s: number, off: number];

/** Its outer wall in metres along the bridge and east of it, anticlockwise from above. */
export const FORT_WALL: readonly OnPlan[] = Object.freeze([
  [-443, -34], [-443, 31], [-441, 40], [-434, 46.5], [-425, 49], [-416, 47.5], [-409, 42],
  [-407, 34], [-392, 30], [-371, 25], [-368, 21], [-368, -21], [-371, -26], [-386, -33],
  [-392, -42], [-402, -46], [-412, -43], [-416, -36],
] as const); // prettier-ignore
const YARD = Object.freeze({ s0: -429, s1: -400, o0: -24, o1: 13 });
const FLOOR_Y = 5;
const ROOF_Y = 17;
export const FORT_TOP_Y = 18.6;
const PARAPET_M = 3.4;

const at = ([s, off]: OnPlan, y: number): Point => {
  const [x, z] = placeAt(s, off);
  return [x, y, z];
};

/** Floodlights stand along the foot of the walls. */
const flood: Shine = (x, y, z) => {
  const east = onBridge(x, z)?.off ?? 0;
  return 0.12 + (east > 0 ? 0.7 : 0.35) * Math.exp(-Math.max(0, y - 4) / 11);
};

/** Where a line out of the middle of the yard leaves it. */
function edgeOfYard([s, off]: OnPlan): OnPlan {
  const [ms, mo] = [(YARD.s0 + YARD.s1) / 2, (YARD.o0 + YARD.o1) / 2];
  const [ds, dOff] = [s - ms, off - mo];
  const k = Math.min(
    (YARD.s1 - YARD.s0) / 2 / Math.max(1e-6, Math.abs(ds)),
    (YARD.o1 - YARD.o0) / 2 / Math.max(1e-6, Math.abs(dOff)),
  );
  return [ms + ds * k, mo + dOff * k];
}

/** Moved towards the middle by some metres. */
function drawnIn([s, off]: OnPlan, by: number): OnPlan {
  const [ms, mo] = [(YARD.s0 + YARD.s1) / 2, (YARD.o0 + YARD.o1) / 2];
  const long = Math.hypot(s - ms, off - mo) || 1;
  return [s - ((s - ms) / long) * by, off - ((off - mo) / long) * by];
}

function outside(steel: Steel): void {
  FORT_WALL.forEach((a, i) => {
    const b = FORT_WALL[(i + 1) % FORT_WALL.length];
    if (b === undefined) return;
    const course = (y0: number, y1: number, hex: number, out = 0): void => {
      const [p, q] = [drawnIn(a, -out), drawnIn(b, -out)];
      steel.quad(at(p, y0), at(q, y0), at(q, y1), at(p, y1), hex);
    };
    course(1, 6.2, PAINT.stone, 0.5);
    course(6.2, 16.4, i % 2 === 0 ? PAINT.brick : PAINT.brickPale);
    course(16.4, 17.2, PAINT.stone, 0.35);
    course(17.2, FORT_TOP_Y, PAINT.brickPale, 0.35);
    const ledge = (y: number): void => {
      steel.quad(
        at(drawnIn(a, -0.35), y),
        at(drawnIn(b, -0.35), y),
        at(drawnIn(b, PARAPET_M), y),
        at(drawnIn(a, PARAPET_M), y),
        PAINT.brickPale,
      );
    };
    ledge(FORT_TOP_Y);
    const [ia, ib] = [drawnIn(a, PARAPET_M), drawnIn(b, PARAPET_M)];
    steel.quad(at(ib, ROOF_Y), at(ia, ROOF_Y), at(ia, FORT_TOP_Y), at(ib, FORT_TOP_Y), PAINT.brick);

    // Three rows of small windows for the guns, each in a frame of granite.
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const count = Math.floor(long / 5.6);
    for (let n = 0; n < count; n += 1) {
      const t = (n + 0.5) / count;
      const half = 0.62 / long;
      const spot = (u: number, y: number, out: number): Point =>
        at(drawnIn([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], -out), y);
      for (const y of [7.6, 11, 14.2]) {
        steel.quad(
          spot(t - half * 1.7, y - 0.35, 0.08),
          spot(t + half * 1.7, y - 0.35, 0.08),
          spot(t + half * 1.7, y + 1.45, 0.08),
          spot(t - half * 1.7, y + 1.45, 0.08),
          PAINT.stone,
        );
        steel.quad(
          spot(t - half, y, 0.14),
          spot(t + half, y, 0.14),
          spot(t + half, y + 1.1, 0.14),
          spot(t - half, y + 1.1, 0.14),
          PAINT.opening,
        );
      }
    }
  });
}

function roof(steel: Steel): void {
  const corners: OnPlan[] = [[YARD.s0, YARD.o0], [YARD.s0, YARD.o1], [YARD.s1, YARD.o1], [YARD.s1, YARD.o0]]; // prettier-ignore
  const [ms, mo] = [(YARD.s0 + YARD.s1) / 2, (YARD.o0 + YARD.o1) / 2];
  const turnOf = ([s, off]: OnPlan): number => Math.atan2(s - ms, off - mo);
  // The roof is a ring: cut at every corner of the wall outside and of the yard inside.
  const wall = FORT_WALL.map((p) => drawnIn(p, PARAPET_M));
  const hit = (turn: number): OnPlan => {
    const [ds, dOff] = [Math.sin(turn), Math.cos(turn)];
    let best: OnPlan = [ms, mo];
    wall.forEach((a, i) => {
      const b = wall[(i + 1) % wall.length];
      if (b === undefined) return;
      const [es, eo] = [b[0] - a[0], b[1] - a[1]];
      const cross = ds * eo - dOff * es;
      if (Math.abs(cross) < 1e-9) return;
      const [ps, po] = [a[0] - ms, a[1] - mo];
      const far = (ps * eo - po * es) / cross;
      const u = (ps * dOff - po * ds) / cross;
      if (far > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = [ms + ds * far, mo + dOff * far];
    });
    return best;
  };
  const turns = [...wall, ...corners].map(turnOf).sort((a, b) => a - b);
  turns.forEach((turn, i) => {
    const next = turns[(i + 1) % turns.length] ?? turn;
    const [a, b] = [hit(turn), hit(next)];
    const [c, d] = [edgeOfYard(b), edgeOfYard(a)];
    steel.quad(at(d, ROOF_Y), at(a, ROOF_Y), at(b, ROOF_Y), at(c, ROOF_Y), PAINT.stone);
    steel.quad(at(d, ROOF_Y), at(c, ROOF_Y), at(c, FLOOR_Y), at(d, FLOOR_Y), PAINT.brickDeep);
  });
  steel.quad(
    at([YARD.s0, YARD.o0], FLOOR_Y),
    at([YARD.s0, YARD.o1], FLOOR_Y),
    at([YARD.s1, YARD.o1], FLOOR_Y),
    at([YARD.s1, YARD.o0], FLOOR_Y),
    PAINT.concreteDeep,
  );

  // White iron galleries round the yard, three floors of them.
  const inset = 0.5;
  const yard = corners.map((p) => drawnIn(p, inset));
  yard.forEach((a, i) => {
    const b = yard[(i + 1) % yard.length];
    if (b === undefined) return;
    for (const y of [9, 13, ROOF_Y - 0.1]) {
      steel.bar(at(a, y), at(b, y), 0.3, PAINT.white, 4);
      steel.bar(at(a, y + 1), at(b, y + 1), 0.09, PAINT.white);
    }
    const count = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.6);
    for (let n = 0; n < count; n += 1) {
      const p: OnPlan = [a[0] + ((b[0] - a[0]) * n) / count, a[1] + ((b[1] - a[1]) * n) / count];
      steel.bar(at(p, FLOOR_Y), at(p, ROOF_Y), 0.2, PAINT.white);
    }
  });

  // Rings of stone on the roof, where the great guns turned.
  const mounts: OnPlan[] = [[-425, 34], [-425, 42], [-437, 26], [-437, 18], [-437, 8], [-437, -2], [-437, -12], [-437, -22], [-414, 36], [-396, 23.5], [-388, 24], [-377, 14], [-377, 4], [-377, -6], [-377, -16], [-402, -37]]; // prettier-ignore
  for (const [s, off] of mounts) {
    const ring = (r: number, y: number): Point[] =>
      Array.from({ length: 10 }, (_, n) => {
        const turn = (n / 10) * Math.PI * 2;
        return at([s - Math.cos(turn) * r, off + Math.sin(turn) * r], y);
      });
    steel.walls(ring(2.6, ROOF_Y), ring(2.4, ROOF_Y + 0.35), PAINT.concreteDeep);
    steel.lid(ring(2.4, ROOF_Y + 0.35), PAINT.concretePale);
    steel.walls(ring(1.2, ROOF_Y + 0.35), ring(1.1, ROOF_Y + 0.7), PAINT.concreteDeep);
    steel.lid(ring(1.1, ROOF_Y + 0.7), PAINT.concrete);
  }
}

function lighthouse(steel: Steel): void {
  const [s, off] = [-394.5, 15.5];
  const ring = (r: number, y: number): Point[] =>
    Array.from({ length: 8 }, (_, n) => {
      const turn = ((n + 0.5) / 8) * Math.PI * 2;
      return at([s - Math.cos(turn) * r, off + Math.sin(turn) * r], y);
    });
  steel.walls(ring(2.6, FLOOR_Y), ring(2.6, 19.5), PAINT.brick);
  steel.walls(ring(2.9, 19.5), ring(2.5, 24.2), PAINT.white);
  steel.walls(ring(3.1, 24.2), ring(3.1, 24.6), PAINT.ink);
  steel.lid(ring(3.1, 24.6), PAINT.ink);
  steel.walls(ring(1.5, 24.6), ring(1.5, 26.5), PAINT.glass);
  steel.walls(ring(1.8, 26.5), ring(0.1, 27.9), PAINT.ink);
  // A pole for a flag stands at the corner of the yard.
  steel.bar(at([-397, 19], ROOF_Y), at([-397, 19], 36), 0.22, PAINT.white);
}

export function fort(steel: Steel): void {
  steel.lit(flood, 0xffe0b0, () => {
    outside(steel);
    roof(steel);
    lighthouse(steel);
  });
}
