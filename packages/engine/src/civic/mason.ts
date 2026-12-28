/**
 * The mason's tools for the hall under the dome: walls with openings cut in them, mouldings that run
 * round corners, fluted pilasters, columns, coffers and iron balustrades.
 *
 * Everything goes into a `PlaceBuilder`, so none of it is an object of its own. Walls are given by
 * the two ends somebody standing in front of them sees on the left and on the right.
 */

import type { Paint, PlaceBuilder, Point } from '../places/place-builder.js';

export type Spot = readonly [x: number, z: number];

export const STONE: Paint = Object.freeze({ hex: 0xd9d1c3 });
export const UPPER: Paint = Object.freeze({ hex: 0xe6e3dc });
export const MOULDING: Paint = Object.freeze({ hex: 0xf0ece3 });
export const SHADOW: Paint = Object.freeze({ hex: 0xada598 });
const FLUTE: Paint = Object.freeze({ hex: 0xb9b5ad });
export const RECESS: Paint = Object.freeze({ hex: 0xc6c1b8 });
export const GILT: Paint = Object.freeze({ hex: 0xc99a3f });
export const BRONZE: Paint = Object.freeze({ hex: 0x6b4d22 });
export const WOOD: Paint = Object.freeze({ hex: 0x63351f });

/** An opening in a wall: where its middle is from the left end, and how it is closed at the top. */
export interface Opening {
  readonly at: number;
  readonly wide: number;
  readonly from?: number;
  /** Where the arch starts, or where a straight lintel is. */
  readonly to: number;
  readonly isArched?: boolean;
}

const ARCH_CUTS = 8;
/** Round the rose in the middle of a coffer, and back to where it began. */
const PETALS = [
  [0.14, 0],
  [0, 0.14],
  [-0.14, 0],
  [0, -0.14],
  [0.14, 0],
] as const;

/** Lays points out on a wall: along it, up, and out towards whoever looks at it. */
export function onWall(
  [px, pz]: Spot,
  [qx, qz]: Spot,
): { readonly long: number; readonly at: (u: number, y: number, out?: number) => Point } {
  const long = Math.hypot(qx - px, qz - pz);
  const [dx, dz] = [(qx - px) / long, (qz - pz) / long];
  // To the right of the direction it runs in, which is towards the one who sees `p` on the left.
  return { long, at: (u, y, out = 0) => [px + dx * u - dz * out, y, pz + dz * u + dx * out] };
}

const cutsOf = (from: number, to: number, step: number): number[] => {
  const count = Math.max(1, Math.ceil((to - from) / step - 0.01));
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
};

const eachPair = <T>(list: readonly T[], run: (a: T, b: T) => void): void => {
  for (let i = 1; i < list.length; i += 1) run(list[i - 1] as T, list[i] as T);
};

const topOf = (hole: Opening, u: number): number => {
  const half = hole.wide / 2;
  const off = Math.min(half, Math.abs(u - hole.at));
  return hole.to + (hole.isArched === true ? Math.sqrt(half * half - off * off) : 0);
};

/** A wall with openings. `joints` is how far apart the lines between its courses are. */
export function wall(
  b: PlaceBuilder,
  p: Spot,
  q: Spot,
  low: number,
  high: number,
  paint: Paint,
  how: {
    readonly holes?: readonly Opening[];
    readonly joints?: number;
    /** A skirting of stone that stops at the openings. */
    readonly hasPlinth?: boolean;
    readonly step?: number;
    readonly out?: number;
  } = {},
): void {
  const { long, at } = onWall(p, q);
  const { holes = [], joints = 0, step = 2.1, out = 0 } = how;
  const patch = (from: number, to: number, bottom: number, top: number): void => {
    if (to - from < 1e-3 || top - bottom < 1e-3) return;
    eachPair(cutsOf(from, to, step), (u0, u1) => {
      eachPair(cutsOf(bottom, top, step), (y0, y1) => {
        b.quad(at(u0, y0, out), at(u1, y0, out), at(u1, y1, out), at(u0, y1, out), paint);
      });
    });
  };
  let from = 0;
  for (const hole of holes) {
    const [left, right] = [hole.at - hole.wide / 2, hole.at + hole.wide / 2];
    patch(from, left, low, high);
    patch(left, right, low, hole.from ?? low);
    if (hole.isArched === true) {
      eachPair(cutsOf(left, right, hole.wide / ARCH_CUTS), (u0, u1) => {
        const [t0, t1] = [topOf(hole, u0), topOf(hole, u1)];
        b.quad(at(u0, t0, out), at(u1, t1, out), at(u1, high, out), at(u0, high, out), paint);
      });
    } else patch(left, right, hole.to, high);
    from = right;
  }
  patch(from, long, low, high);
  if (how.hasPlinth === true) {
    const [tall, proud] = [0.34, out + 0.13];
    let left = 0;
    const lay = (right: number): void => {
      if (right - left < 0.05) return;
      eachPair(cutsOf(left, right, step), (u0, u1) => {
        b.quad(
          at(u0, low, proud),
          at(u1, low, proud),
          at(u1, low + tall, proud),
          at(u0, low + tall, proud),
          MOULDING,
        );
        b.quad(
          at(u0, low + tall, proud),
          at(u1, low + tall, proud),
          at(u1, low + tall + 0.07, out),
          at(u0, low + tall + 0.07, out),
          MOULDING,
        );
      });
    };
    for (const hole of holes) {
      if ((hole.from ?? low) > low + tall) continue;
      lay(hole.at - hole.wide / 2 - 0.26);
      left = hole.at + hole.wide / 2 + 0.26;
    }
    lay(long);
  }
  if (joints === 0) return;
  const line = out + 0.012;
  for (let y = low + joints; y < high - 0.1; y += joints) {
    let start = 0;
    const draw = (end: number): void => {
      if (end - start < 0.05) return;
      eachPair(cutsOf(start, end, step * 1.6), (u0, u1) => {
        b.quad(
          at(u0, y, line),
          at(u1, y, line),
          at(u1, y + 0.05, line),
          at(u0, y + 0.05, line),
          SHADOW,
        );
      });
    };
    for (const hole of holes) {
      const half = hole.wide / 2;
      const over = Math.max(0, y + 0.05 - hole.to);
      if (y < (hole.from ?? low) || over >= (hole.isArched === true ? half : 0.001)) continue;
      const reach = Math.sqrt(half * half - over * over) + 0.02;
      draw(hole.at - reach);
      start = hole.at + reach;
    }
    draw(long);
  }
}

/** The inside of an opening, and a frame round it. */
export function reveal(
  b: PlaceBuilder,
  p: Spot,
  q: Spot,
  low: number,
  hole: Opening,
  deep: number,
  paint: Paint,
  frame = 0.28,
): void {
  const { at } = onWall(p, q);
  const half = hole.wide / 2;
  const bottom = hole.from ?? low;
  /** The edge of the opening moved outwards by `by`, from the foot on the left to the right. */
  const edge = (by: number): readonly (readonly [number, number])[] => {
    const wide = half + by;
    const head: (readonly [number, number])[] =
      hole.isArched === true
        ? Array.from({ length: ARCH_CUTS + 1 }, (_, i) => {
            const turn = Math.PI * (1 - i / ARCH_CUTS);
            return [hole.at + Math.cos(turn) * wide, hole.to + Math.sin(turn) * wide];
          })
        : [
            [hole.at - wide, hole.to + by],
            [hole.at + wide, hole.to + by],
          ];
    return [[hole.at - wide, bottom], ...head, [hole.at + wide, bottom]];
  };
  const [inner, outer] = [edge(0), edge(frame)];
  if (hole.from !== undefined) {
    // A window stands on a sill.
    const [l, r, lip] = [hole.at - half - frame, hole.at + half + frame, 0.16];
    b.quad(
      at(l, bottom, lip),
      at(r, bottom, lip),
      at(r, bottom, -deep),
      at(l, bottom, -deep),
      MOULDING,
    );
    b.quad(
      at(l, bottom - 0.16, lip),
      at(r, bottom - 0.16, lip),
      at(r, bottom, lip),
      at(l, bottom, lip),
      MOULDING,
    );
    b.quad(
      at(l, bottom - 0.16, 0),
      at(r, bottom - 0.16, 0),
      at(r, bottom - 0.16, lip),
      at(l, bottom - 0.16, lip),
      MOULDING,
    );
  }
  for (let i = 1; i < inner.length; i += 1) {
    const [c, a] = [inner[i - 1], inner[i]];
    const [e, d] = [outer[i - 1], outer[i]];
    if (a === undefined || c === undefined || d === undefined || e === undefined) continue;
    b.quad(
      at(a[0], a[1], -deep),
      at(a[0], a[1], 0.08),
      at(c[0], c[1], 0.08),
      at(c[0], c[1], -deep),
      paint,
    );
    if (frame === 0) continue;
    b.quad(
      at(d[0], d[1], 0.08),
      at(e[0], e[1], 0.08),
      at(c[0], c[1], 0.08),
      at(a[0], a[1], 0.08),
      MOULDING,
    );
    b.quad(
      at(e[0], e[1], 0),
      at(e[0], e[1], 0.08),
      at(d[0], d[1], 0.08),
      at(d[0], d[1], 0),
      MOULDING,
    );
  }
}

/** Panes of light in a window, with bars across them. */
export function panes(
  b: PlaceBuilder,
  p: Spot,
  q: Spot,
  low: number,
  hole: Opening,
  deep: number,
  light: (high: number) => Paint,
  bars: Paint,
  grid: readonly [across: number, up: number],
): void {
  const { at } = onWall(p, q);
  const [left, right] = [hole.at - hole.wide / 2, hole.at + hole.wide / 2];
  const bottom = hole.from ?? low;
  const crown = hole.to + (hole.isArched === true ? hole.wide / 2 : 0);
  const columns = hole.isArched === true ? ARCH_CUTS : 2;
  b.shining(() => {
    eachPair(cutsOf(left, right, hole.wide / columns), (u0, u1) => {
      eachPair(cutsOf(bottom, hole.to, 1.6), (y0, y1) => {
        const paint = light((y0 - bottom) / (crown - bottom));
        b.quad(at(u0, y0, -deep), at(u1, y0, -deep), at(u1, y1, -deep), at(u0, y1, -deep), paint);
      });
      if (hole.isArched !== true) return;
      const [t0, t1] = [topOf(hole, u0), topOf(hole, u1)];
      const paint = light(1);
      b.quad(
        at(u0, hole.to, -deep),
        at(u1, hole.to, -deep),
        at(u1, t1, -deep),
        at(u0, t0, -deep),
        paint,
      );
    });
  });
  const near = 0.04 - deep;
  const bar = (u0: number, u1: number, y0: number, y1: number): void => {
    b.quad(at(u0, y0, near), at(u1, y0, near), at(u1, y1, near), at(u0, y1, near), bars);
  };
  const [across, up] = grid;
  for (let i = 1; i < across; i += 1) {
    const u = left + (hole.wide * i) / across;
    bar(u - 0.05, u + 0.05, bottom, topOf(hole, u));
  }
  for (let i = 1; i < up; i += 1) {
    const y = bottom + ((crown - bottom) * i) / up;
    const over = Math.max(0, y - hole.to);
    const reach = Math.sqrt(Math.max(0, (hole.wide / 2) ** 2 - over * over));
    bar(hole.at - reach, hole.at + reach, y - 0.05, y + 0.05);
  }
}

/** A moulding along walls that meet at corners. `profile` runs from its foot to its top. */
export function moulding(
  b: PlaceBuilder,
  line: readonly Spot[],
  profile: readonly (readonly [out: number, y: number])[],
  paint: Paint,
  isClosed = false,
): void {
  const ends = line.length;
  const side = (i: number): Spot => {
    const [a, c] = [line[(i + ends) % ends] as Spot, line[(i + 1 + ends) % ends] as Spot];
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    return [-(c[1] - a[1]) / long, (c[0] - a[0]) / long];
  };
  const point = (i: number, [out, y]: readonly [number, number]): Point => {
    const spot = line[i % ends] as Spot;
    const first = isClosed || i > 0 ? side(i - 1) : side(i);
    const next = isClosed || i < ends - 1 ? side(i % ends) : side(i - 1);
    // Where two walls meet, their mouldings meet on the line that halves the angle.
    const shared = 1 + first[0] * next[0] + first[1] * next[1];
    const mitre = out / shared;
    return [spot[0] + (first[0] + next[0]) * mitre, y, spot[1] + (first[1] + next[1]) * mitre];
  };
  const mix = (a: Point, c: Point, t: number): Point => [
    a[0] + (c[0] - a[0]) * t,
    a[1],
    a[2] + (c[2] - a[2]) * t,
  ];
  for (let i = 0; i < (isClosed ? ends : ends - 1); i += 1) {
    const [a, c] = [line[i] as Spot, line[(i + 1) % ends] as Spot];
    const cuts = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 2.4));
    eachPair(profile, (low, high) => {
      const [la, lc] = [point(i, low), point(i + 1, low)];
      const [ha, hc] = [point(i, high), point(i + 1, high)];
      for (let cut = 0; cut < cuts; cut += 1) {
        const [t0, t1] = [cut / cuts, (cut + 1) / cuts];
        b.quad(mix(la, lc, t0), mix(la, lc, t1), mix(ha, hc, t1), mix(ha, hc, t0), paint);
      }
    });
  }
}

/** Little blocks in a row under a cornice. */
export function dentils(b: PlaceBuilder, p: Spot, q: Spot, y: number, pitch = 0.62): void {
  const { long, at } = onWall(p, q);
  const count = Math.max(1, Math.round(long / pitch));
  const [half, out, tall] = [(long / count) * 0.28, 0.42, 0.3];
  for (let i = 0; i < count; i += 1) {
    const u = ((i + 0.5) * long) / count;
    const [l, r] = [u - half, u + half];
    b.quad(at(l, y, out), at(r, y, out), at(r, y + tall, out), at(l, y + tall, out), MOULDING);
    b.quad(at(l, y, 0.2), at(l, y, out), at(l, y + tall, out), at(l, y + tall, 0.2), RECESS);
    b.quad(at(r, y, out), at(r, y, 0.2), at(r, y + tall, 0.2), at(r, y + tall, out), RECESS);
    b.quad(at(l, y, 0.2), at(r, y, 0.2), at(r, y, out), at(l, y, out), RECESS);
  }
}

/** A flat column with flutes and a leafy capital, standing against a wall. */
export function pilaster(
  b: PlaceBuilder,
  p: Spot,
  q: Spot,
  u: number,
  low: number,
  high: number,
  wide = 1.05,
): void {
  const { at } = onWall(p, q);
  const slab = (
    half: number,
    out: number,
    y0: number,
    y1: number,
    flare: number,
    paint: Paint,
  ): void => {
    const [top, far] = [half + flare, out + flare];
    b.quad(
      at(u - half, y0, out),
      at(u + half, y0, out),
      at(u + top, y1, far),
      at(u - top, y1, far),
      paint,
    );
    b.quad(
      at(u - half, y0, 0),
      at(u - half, y0, out),
      at(u - top, y1, far),
      at(u - top, y1, 0),
      paint,
    );
    b.quad(
      at(u + half, y0, out),
      at(u + half, y0, 0),
      at(u + top, y1, 0),
      at(u + top, y1, far),
      paint,
    );
    b.quad(
      at(u - top, y1, far),
      at(u + top, y1, far),
      at(u + top, y1, 0),
      at(u - top, y1, 0),
      paint,
    );
  };
  const half = wide / 2;
  const [foot, head] = [low + 0.75, high - 1.25];
  slab(half + 0.14, 0.4, low, low + 0.5, 0, MOULDING);
  slab(half + 0.1, 0.36, low + 0.5, foot, -0.09, MOULDING);
  eachPair(cutsOf(foot, head, 3), (y0, y1) => {
    slab(half, 0.25, y0, y1, 0, UPPER);
  });
  const flutes = 6;
  for (let i = 0; i < flutes; i += 1) {
    const mid = u - half + (wide * (i + 0.5)) / flutes;
    const thin = wide / flutes / 3.6;
    eachPair(cutsOf(foot + 0.2, head - 0.15, 4), (y0, y1) => {
      b.quad(
        at(mid - thin, y0, 0.262),
        at(mid + thin, y0, 0.262),
        at(mid + thin, y1, 0.262),
        at(mid - thin, y1, 0.262),
        FLUTE,
      );
    });
  }
  capital(b, at, u, head, half);
  slab(half + 0.2, 0.46, high - 0.16, high, 0.02, MOULDING);
}

/** Two rows of leaves and the scrolls at the corners. */
function capital(
  b: PlaceBuilder,
  at: (u: number, y: number, out?: number) => Point,
  u: number,
  y: number,
  half: number,
): void {
  const tall = 1.09;
  b.quad(
    at(u - half, y, 0.26),
    at(u + half, y, 0.26),
    at(u + half, y + tall, 0.34),
    at(u - half, y + tall, 0.34),
    RECESS,
  );
  b.quad(
    at(u - half, y, 0),
    at(u - half, y, 0.26),
    at(u - half, y + tall, 0.34),
    at(u - half, y + tall, 0),
    RECESS,
  );
  b.quad(
    at(u + half, y, 0.26),
    at(u + half, y, 0),
    at(u + half, y + tall, 0),
    at(u + half, y + tall, 0.34),
    RECESS,
  );
  for (const [row, leaves] of [
    [0, 4],
    [1, 3],
  ] as const) {
    const [low, high] = [y + 0.04 + row * 0.38, y + 0.5 + row * 0.38];
    for (let i = 0; i < leaves; i += 1) {
      const wide = (half * 2.1) / leaves;
      const mid = u + (i - (leaves - 1) / 2) * wide;
      const [l, r] = [mid - wide * 0.46, mid + wide * 0.46];
      b.quad(
        at(l, low, 0.29),
        at(r, low, 0.29),
        at(r * 0.7 + mid * 0.3, high, 0.45),
        at(l * 0.7 + mid * 0.3, high, 0.45),
        MOULDING,
      );
      b.quad(
        at(l * 0.7 + mid * 0.3, high, 0.45),
        at(r * 0.7 + mid * 0.3, high, 0.45),
        at(mid, high - 0.1, 0.52),
        at(mid, high - 0.1, 0.52),
        MOULDING,
      );
    }
  }
  for (const side of [-1, 1]) {
    const mid = u + side * (half + 0.03);
    const [l, r] = [mid - 0.16, mid + 0.16];
    b.quad(
      at(l, y + 0.76, 0.5),
      at(r, y + 0.76, 0.5),
      at(r, y + tall, 0.5),
      at(l, y + tall, 0.5),
      MOULDING,
    );
    b.quad(
      at(l, y + 0.76, 0.2),
      at(r, y + 0.76, 0.2),
      at(r, y + 0.76, 0.5),
      at(l, y + 0.76, 0.5),
      RECESS,
    );
    b.quad(
      at(l, y + 0.76, 0.3),
      at(l, y + 0.76, 0.5),
      at(l, y + tall, 0.5),
      at(l, y + tall, 0.3),
      RECESS,
    );
    b.quad(
      at(r, y + 0.76, 0.5),
      at(r, y + 0.76, 0.3),
      at(r, y + tall, 0.3),
      at(r, y + tall, 0.5),
      RECESS,
    );
  }
}

/** A round column with a base, a belly and a flat capital. */
export function column(
  b: PlaceBuilder,
  x: number,
  z: number,
  low: number,
  high: number,
  radius: number,
  sides = 12,
): void {
  const part = (y: number, h: number, r0: number, r1: number, paint: Paint): void => {
    b.tin(x, y, z, r0, r1, h, paint, { sides, top: null });
  };
  b.box(x, low, z, radius * 2.7, 0.16, radius * 2.7, MOULDING);
  part(low + 0.16, 0.16, radius * 1.3, radius * 1.05, MOULDING);
  const [foot, head] = [low + 0.32, high - radius * 1.5];
  const third = foot + (head - foot) / 3;
  part(foot, third - foot, radius, radius, UPPER);
  part(third, head - third, radius, radius * 0.86, UPPER);
  part(head, radius * 0.5, radius * 0.92, radius * 0.92, RECESS);
  part(head + radius * 0.5, radius * 0.6, radius * 0.9, radius * 1.3, MOULDING);
  b.box(x, high - radius * 0.4, z, radius * 2.7, radius * 0.4, radius * 2.7, MOULDING);
}

/** A strip seen from both sides. */
function strip(b: PlaceBuilder, p: Point, q: Point, r: Point, s: Point, paint: Paint): void {
  b.quad(p, q, r, s, paint);
  b.quad(q, p, s, r, paint);
}

/**
 * An iron balustrade of gilded scrolls between two rails. It may climb, and then its scrolls climb
 * with it.
 */
export function balustrade(b: PlaceBuilder, p: Point, q: Point, tall = 1.02): void {
  const flat = onWall([p[0], p[2]], [q[0], q[2]]);
  const slope = (q[1] - p[1]) / flat.long;
  const at = (u: number, y: number, out = 0): Point => {
    const [x, , z] = flat.at(u, 0, out);
    return [x, p[1] + slope * u + y, z];
  };
  const rail = (y0: number, y1: number, half: number, paint: Paint): void => {
    eachPair(cutsOf(0, flat.long, 2.6), (u0, u1) => {
      b.quad(at(u0, y0, half), at(u1, y0, half), at(u1, y1, half), at(u0, y1, half), paint);
      b.quad(at(u1, y0, -half), at(u0, y0, -half), at(u0, y1, -half), at(u1, y1, -half), paint);
      b.quad(at(u0, y1, half), at(u1, y1, half), at(u1, y1, -half), at(u0, y1, -half), paint);
      b.quad(at(u0, y0, -half), at(u1, y0, -half), at(u1, y0, half), at(u0, y0, half), paint);
    });
  };
  rail(tall - 0.09, tall, 0.09, BRONZE);
  rail(tall - 0.19, tall - 0.15, 0.035, GILT);
  rail(0.1, 0.15, 0.035, GILT);
  rail(0, 0.06, 0.07, BRONZE);
  const [low, high] = [0.15, tall - 0.19];
  const radius = (high - low) / 2;
  const count = Math.max(1, Math.round(flat.long / (radius * 2.35)));
  const sides = 10;
  for (let i = 0; i < count; i += 1) {
    const u = ((i + 0.5) * flat.long) / count;
    const mid = (low + high) / 2;
    /** A scroll: once round at the outside, then in towards the middle. */
    const along = (step: number): readonly [number, number, number] => {
      const turn = (step / sides) * Math.PI * 2 * (i % 2 === 0 ? 1 : -1);
      const r = step <= sides ? radius : radius * (1 - (step - sides) / (sides * 0.75));
      return [Math.cos(turn) * r, Math.sin(turn) * r, step <= sides ? 0.8 : 0.72];
    };
    for (let step = 0; step < sides * 1.5; step += 1) {
      const [x0, y0, in0] = along(step);
      const [x1, y1, in1] = along(step + 1);
      strip(
        b,
        at(u + x0, mid + y0),
        at(u + x1, mid + y1),
        at(u + x1 * in1, mid + y1 * in1),
        at(u + x0 * in0, mid + y0 * in0),
        step % 5 < 3 ? GILT : BRONZE,
      );
    }
    const gap = u + flat.long / count / 2;
    if (i < count - 1)
      strip(
        b,
        at(gap - 0.018, low),
        at(gap + 0.018, low),
        at(gap + 0.018, high),
        at(gap - 0.018, high),
        BRONZE,
      );
  }
}

/** A stone balustrade: a row of turned posts. */
export function stoneRail(b: PlaceBuilder, p: Spot, q: Spot, low: number): void {
  const { long, at } = onWall(p, q);
  const count = Math.round(long / 0.42);
  for (let i = 0; i < count; i += 1) {
    const [x, , z] = at(((i + 0.5) * long) / count, 0);
    b.tin(x, low + 0.12, z, 0.07, 0.12, 0.26, UPPER, { sides: 5, top: null });
    b.tin(x, low + 0.38, z, 0.12, 0.05, 0.36, UPPER, { sides: 5, top: null });
  }
  for (const [y, tall, half] of [
    [low, 0.12, 0.16],
    [low + 0.74, 0.14, 0.19],
  ] as const) {
    eachPair(cutsOf(0, long, 2.4), (u0, u1) => {
      b.quad(
        at(u0, y, half),
        at(u1, y, half),
        at(u1, y + tall, half),
        at(u0, y + tall, half),
        MOULDING,
      );
      b.quad(
        at(u1, y, -half),
        at(u0, y, -half),
        at(u0, y + tall, -half),
        at(u1, y + tall, -half),
        MOULDING,
      );
      b.quad(
        at(u0, y + tall, half),
        at(u1, y + tall, half),
        at(u1, y + tall, -half),
        at(u0, y + tall, -half),
        MOULDING,
      );
      b.quad(at(u0, y, -half), at(u1, y, -half), at(u1, y, half), at(u0, y, half), MOULDING);
    });
  }
}

/**
 * One sunken square of a coffered vault. `at` maps the unit square, seen from inside, and how far a
 * point is let into the stone, to the hall.
 */
export function coffer(
  b: PlaceBuilder,
  at: (u: number, v: number, deep: number) => Point,
  deep = 0.3,
  rose: Paint | null = UPPER,
): void {
  const ring = (inset: number, into: number): readonly Point[] => [
    at(inset, inset, into),
    at(1 - inset, inset, into),
    at(1 - inset, 1 - inset, into),
    at(inset, 1 - inset, into),
  ];
  const rings = [
    ring(0, 0),
    ring(0.13, 0),
    ring(0.2, deep * 0.6),
    ring(0.27, deep * 0.6),
    ring(0.32, deep),
  ];
  const paints = [MOULDING, RECESS, UPPER, RECESS];
  eachPair(rings, (outer, inner) => {
    const paint = paints[rings.indexOf(outer)] ?? UPPER;
    for (let i = 0; i < 4; i += 1) {
      const next = (i + 1) % 4;
      b.quad(
        outer[i] as Point,
        outer[next] as Point,
        inner[next] as Point,
        inner[i] as Point,
        paint,
      );
    }
  });
  const [p, q, r, s] = [
    at(0.32, 0.32, deep),
    at(0.68, 0.32, deep),
    at(0.68, 0.68, deep),
    at(0.32, 0.68, deep),
  ];
  b.quad(p, q, r, s, UPPER);
  if (rose === null) return;
  const middle = at(0.5, 0.5, deep * 0.35);
  const petals = PETALS.map(([u, v]) => at(0.5 + u, 0.5 + v, deep * 0.96));
  eachPair(petals, (from, to) => {
    b.triangle(middle, from, to, rose);
  });
}
