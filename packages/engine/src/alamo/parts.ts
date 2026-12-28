/**
 * The parts a painted house is put together from: its shell, bays, sashes, porch, stairs, cornices
 * and gables. Which of them a house has, and in what colours, is up to `styles.ts`.
 */

import type { Flat, Kit, Paint, Spot } from './kit.js';
import { paint, rgb } from './kit.js';
import { CHEEK_M, CHEEK_UP_M, type Entry, SETBACK_M } from './entry.js';
import { groundOf, type Plot } from './plots.js';

/** The colours of a house, sRGB. */
export interface Scheme {
  readonly body: number;
  readonly trim: number;
  /** Panels, friezes and the odd shingle. */
  readonly accent: number;
  /** The door and the garage. */
  readonly door: number;
  readonly roof: number;
  /** The foot of the house and the walls of its stairs. */
  readonly foot: number;
}

export interface House {
  readonly kit: Kit;
  readonly plot: Plot;
  readonly scheme: Scheme;
  readonly entry: Entry;
  /** 0 to 1, the same for a house every time and different from its neighbour's. */
  readonly pick: (nth: number) => number;
}

export function picker(index: number): (nth: number) => number {
  return (nth) => {
    const x = Math.sin((index + 1) * 12.9898 + nth * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
}

export const WALL_W = -SETBACK_M;
/** What a shell keeps of a square front before it follows the outline the city has. */
const BLOCK_M = 2.3;
const DECK = 0x6f6a66;

/** The part of a ring behind a line, or all of it. */
export function behind(ring: readonly Flat[], w: number): Flat[] {
  const kept: Flat[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length] ?? a;
    if (a[1] <= w) kept.push(a);
    if (a[1] <= w !== b[1] <= w) {
      kept.push([a[0] + ((b[0] - a[0]) * (w - a[1])) / (b[1] - a[1]), w]);
    }
  });
  return kept;
}

/** Cut into triangles. Outlines have a dozen corners, so the plain way of doing it will do. */
export function cut(ring: readonly Flat[]): [Flat, Flat, Flat][] {
  const left = ring.filter((p, i) => {
    const q = ring[(i + 1) % ring.length] ?? p;
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02;
  });
  const turn = (a: Flat, b: Flat, c: Flat): number =>
    -((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const out: [Flat, Flat, Flat][] = [];
  let tries = left.length;
  for (let i = 0; left.length > 2 && tries > 0;) {
    const n = left.length;
    const [a, b, c] = [left[i % n], left[(i + 1) % n], left[(i + 2) % n]];
    if (a === undefined || b === undefined || c === undefined) break;
    const isEar =
      turn(a, b, c) > 0 &&
      left.every(
        (p) =>
          p === a ||
          p === b ||
          p === c ||
          turn(a, b, p) < 0 ||
          turn(b, c, p) < 0 ||
          turn(c, a, p) < 0,
      );
    if (isEar) {
      out.push([a, b, c]);
      left.splice((i + 1) % n, 1);
      tries = left.length;
    } else {
      i += 1;
      tries -= 1;
    }
  }
  return out;
}

/** The body behind the front: as the city's model has it, but for the front itself. */
export function shell(house: House, roofY: number, deck = true): void {
  const { kit, plot, scheme, pick } = house;
  const { widthM: wide, foot, ring } = plot;
  const sides = paint('storeys', scheme.body, pick(1) * 255);
  const back = WALL_W - BLOCK_M;
  kit.wall([wide, WALL_W], [wide, back], foot, roofY, sides);
  kit.wall([0, back], [0, WALL_W], foot, roofY, sides);
  const rest = behind(ring, back);
  rest.forEach((a, i) => {
    const b = rest[(i + 1) % rest.length] ?? a;
    if (Math.abs(a[1] - back) < 1e-6 && Math.abs(b[1] - back) < 1e-6) {
      // Where the body goes on into the front there is no wall to be seen, only to either side.
      if (b[0] <= a[0]) return;
      const [left, right] = [Math.min(b[0], 0), Math.max(a[0], wide)];
      if (left - a[0] > 0.05) kit.wall(a, [left, back], foot, roofY, sides);
      if (b[0] - right > 0.05) kit.wall([right, back], b, foot, roofY, sides);
      return;
    }
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05) kit.wall(a, b, foot, roofY, sides);
  });
  if (!deck) return;
  const tar = paint('deck', DECK, pick(2) * 255);
  kit.level(
    [
      [0, WALL_W],
      [wide, WALL_W],
      [wide, back],
      [0, back],
    ],
    roofY,
    tar,
  );
  for (const triangle of cut(rest)) kit.level(triangle, roofY, tar);
}

/** How far back the house is as wide as its front: as far as a ridged roof can go. */
export function depthOf(plot: Plot): number {
  let w = -1.5;
  while (w > -24) {
    const us = behind(plot.ring, w)
      .filter(([, at]) => Math.abs(at - w) < 1e-6)
      .map(([u]) => u);
    if (us.length < 2 || Math.max(...us) - Math.min(...us) < plot.widthM * 0.86) break;
    w -= 0.5;
  }
  return -w - 0.5;
}

/** The flat front, with a hole in it for the porch. */
export function front(house: House, topY: number, porchTopY: number, look: Paint): void {
  const { kit, plot, entry } = house;
  const { widthM: wide, foot } = plot;
  const [a, b] = [entry.u0 - CHEEK_M, entry.u1 + CHEEK_M];
  const base = paint('stone', house.scheme.foot);
  kit.wall([0, WALL_W], [wide, WALL_W], foot, entry.floorY, base);
  const line = (u0: number, u1: number, y0: number): void => {
    if (u1 - u0 > 0.02)
      kit.wall([u0, WALL_W], [u1, WALL_W], y0, topY, look, y0 - foot, topY - foot);
  };
  line(0, a, entry.floorY);
  line(b, wide, entry.floorY);
  line(a, b, porchTopY);
  // In the porch it is always a little dark.
  const inside = paint('boards', rgb(house.scheme.body, 0.62));
  kit.walls(
    [
      [a, WALL_W],
      [a, entry.doorW],
      [b, entry.doorW],
      [b, WALL_W],
    ],
    entry.floorY,
    porchTopY,
    inside,
  );
  kit.level(
    [
      [a, WALL_W],
      [b, WALL_W],
      [b, entry.doorW],
      [a, entry.doorW],
    ],
    porchTopY,
    inside,
    true,
  );
}

export interface Sash {
  readonly arched?: boolean;
  /** What it wears on top: nothing, a moulding, a small gable, or a rounded head. */
  readonly hood?: 'none' | 'flat' | 'gable';
  readonly stained?: number;
}

/** A window, on whichever wall the kit is working against. */
export function sash(
  house: House,
  middle: number,
  wide: number,
  y: number,
  high: number,
  { arched = false, hood = 'flat', stained }: Sash = {},
): void {
  const { kit, scheme, pick } = house;
  const seed = pick(middle * 3.1 + y) * 255;
  const [a, b] = [middle - wide / 2, middle + wide / 2];
  const proud = 0.05;
  if (arched) {
    const look = paint('arched', scheme.trim, seed);
    const r = wide / 2;
    const spots: Spot[] = [
      [a, y, proud],
      [b, y, proud],
    ];
    const bends = kit.isFine ? 6 : 3;
    for (let i = 0; i <= bends; i += 1) {
      const turn = (Math.PI * i) / bends;
      spots.push([middle + Math.cos(turn) * r, y + high - r + Math.sin(turn) * r, proud]);
    }
    kit.piece(spots, look);
  } else {
    const look =
      stained === undefined
        ? paint('sash', scheme.trim, seed)
        : paint('stained', scheme.trim, seed, stained);
    kit.wall([a, proud], [b, proud], y, y + high, look);
  }
  if (!kit.isFine) return;
  const trim = paint('paint', scheme.trim);
  kit.box([a - 0.09, b + 0.09], [y - 0.1, y + 0.02], [0, 0.17], trim, 'all');
  if (hood === 'none' || arched) return;
  kit.box([a - 0.1, b + 0.1], [y + high, y + high + 0.13], [0, 0.2], trim, 'all');
  if (hood === 'gable') {
    const up = y + high + 0.13;
    kit.piece(
      [
        [a - 0.1, up, 0.16],
        [b + 0.1, up, 0.16],
        [middle, up + 0.34, 0.16],
      ],
      paint('sunburst', scheme.accent),
    );
    kit.piece(
      [
        [a - 0.14, up, 0],
        [a - 0.14, up, 0.22],
        [middle, up + 0.42, 0.22],
        [middle, up + 0.42, 0],
      ],
      trim,
    );
    kit.piece(
      [
        [b + 0.14, up, 0.22],
        [b + 0.14, up, 0],
        [middle, up + 0.42, 0],
        [middle, up + 0.42, 0.22],
      ],
      trim,
    );
  }
}

/** The line a bay stands on. `slant` is how much of its width each side takes. */
export function bayLine([u0, u1]: Flat, slant: number, from = WALL_W, out = 0): Flat[] {
  return [
    [u0, from],
    [u0 + slant, out],
    [u1 - slant, out],
    [u1, from],
  ];
}

export interface Bay {
  readonly line: readonly Flat[];
  readonly y0: number;
  readonly y1: number;
  /** The floors that have windows in it, and how high their storeys are. */
  readonly floors: readonly number[];
  readonly storeyM: number;
  readonly sash?: Sash;
  /** Between the floors: painted panels, a carved frieze or shingles. */
  readonly between?: 'panels' | 'frieze' | 'scales' | 'boards';
  /** Whether it hangs over the pavement, with a moulding under it. */
  readonly hangs?: boolean;
}

/** A bay window over one floor or several. */
export function bay(house: House, plan: Bay): void {
  const { kit, scheme, pick } = house;
  const { line, y0, y1, floors, storeyM, between = 'panels', hangs = false } = plan;
  const body = paint('boards', scheme.body, pick(3) * 255);
  const trim = paint('paint', scheme.trim);
  kit.walls(line, y0, y1, body);
  if (hangs) {
    kit.level(line, y0, trim, true);
    kit.moulding(
      line,
      y0 - 0.02,
      [
        [0.02, 0],
        [0.13, 0.1],
        [0.13, 0.24],
        [0.02, 0.32],
      ],
      trim,
    );
  }
  for (const floor of floors) {
    const sill = floor + 0.72;
    const high = Math.min(2.05, storeyM - 1.25);
    line.forEach((to, i) => {
      const from = line[i - 1];
      if (from === undefined) return;
      kit.against(from, to, (long) => {
        if (long < 0.62) return;
        const count = long > 1.75 ? 2 : 1;
        const each = Math.min(1.25, (long - 0.16) / count);
        for (let n = 0; n < count; n += 1) {
          sash(house, long / 2 + (n - (count - 1) / 2) * each, each - 0.06, sill, high, plan.sash);
        }
        if (between === 'boards' || !kit.isFine) return;
        const look =
          between === 'frieze'
            ? paint('frieze', scheme.accent)
            : paint(between === 'scales' ? 'scales' : 'paint', scheme.accent);
        kit.wall([0.12, 0.03], [long - 0.12, 0.03], floor + 0.1, floor + 0.52, look);
      });
    });
    if (floor !== floors[0]) {
      kit.moulding(
        line,
        floor - 0.14,
        [
          [0.02, 0],
          [0.12, 0.08],
          [0.12, 0.2],
          [0.02, 0.24],
        ],
        trim,
      );
    }
  }
}

/** A frieze of brackets with a projecting cornice over it. The line is the wall it runs along. */
export function cornice(
  house: House,
  line: readonly Flat[],
  topY: number,
  highM: number,
  outM: number,
): void {
  const { kit, scheme } = house;
  const trim = paint('paint', scheme.trim);
  const shelf = Math.min(0.42, highM * 0.5);
  const dy = topY - shelf;
  const brackets = paint('rail', scheme.trim, 3);
  const mitred: Flat[] = [
    [0.06, 0],
    [0.12, highM - shelf],
  ];
  kit.moulding(line, topY - highM, mitred, brackets);
  kit.moulding(
    line,
    dy,
    [
      [0.1, 0],
      [outM, shelf * 0.35],
      [outM, shelf * 0.62],
      [outM + 0.1, shelf],
      [0, shelf + 0.02],
    ],
    trim,
  );
  if (!kit.isFine) return;
  kit.moulding(
    line,
    topY - highM - 0.1,
    [
      [0, 0],
      [0.12, 0.05],
      [0.06, 0.1],
    ],
    trim,
  );
  // The big ones stand at the corners, and gold is what the owners could not resist.
  for (const [u, w] of line) {
    kit.box(
      [u - 0.09, u + 0.09],
      [topY - highM - 0.25, dy + 0.1],
      [w - 0.05, w + outM * 0.72],
      paint('paint', scheme.accent),
    );
  }
}

export interface Gable {
  readonly u0: number;
  readonly u1: number;
  readonly eaveY: number;
  readonly ridgeY: number;
  /** Where its face is, and where the roof behind it ends. */
  readonly faceW: number;
  readonly backW: number;
  readonly face: Paint;
  readonly roof: Paint;
  readonly overM?: number;
  readonly finial?: boolean;
}

/** A steep roof with its end to the street, boards along the rake and a turned spike on top. */
export function gable(house: House, plan: Gable): void {
  const { kit, scheme } = house;
  const { u0, u1, eaveY, ridgeY, faceW, backW, face, roof, overM = 0.38 } = plan;
  const middle = (u0 + u1) / 2;
  const trim = paint('paint', scheme.trim);
  const fall = (ridgeY - eaveY) / (middle - u0);
  const side = 0.24;
  const w = faceW + overM;
  const low = eaveY - side * fall;
  const [a, b] = [u0 - side, u1 + side];
  kit.piece(
    [
      [u0, eaveY, faceW],
      [u1, eaveY, faceW],
      [middle, ridgeY, faceW],
    ],
    face,
  );
  kit.piece(
    [
      [u1, eaveY, backW],
      [u0, eaveY, backW],
      [middle, ridgeY, backW],
    ],
    paint('boards', scheme.body),
  );
  kit.piece(
    [
      [a, low, backW],
      [a, low, w],
      [middle, ridgeY, w],
      [middle, ridgeY, backW],
    ],
    roof,
  );
  kit.piece(
    [
      [b, low, w],
      [b, low, backW],
      [middle, ridgeY, backW],
      [middle, ridgeY, w],
    ],
    roof,
  );
  // Its underside, which is all that is seen of it from the pavement.
  kit.piece(
    [
      [a, low, w],
      [a, low, faceW],
      [middle, ridgeY, faceW],
      [middle, ridgeY, w],
    ],
    trim,
  );
  kit.piece(
    [
      [b, low, faceW],
      [b, low, w],
      [middle, ridgeY, w],
      [middle, ridgeY, faceW],
    ],
    trim,
  );
  const deep = 0.36;
  const drop = deep * Math.hypot(1, fall);
  kit.piece(
    [
      [a, low - drop * 0.4, w + 0.02],
      [middle, ridgeY - drop, w + 0.02],
      [middle, ridgeY + 0.04, w + 0.02],
      [a, low + 0.06, w + 0.02],
    ],
    trim,
  );
  kit.piece(
    [
      [middle, ridgeY - drop, w + 0.02],
      [b, low - drop * 0.4, w + 0.02],
      [b, low + 0.06, w + 0.02],
      [middle, ridgeY + 0.04, w + 0.02],
    ],
    trim,
  );
  if (plan.finial !== true || !kit.isFine) return;
  spike(kit, [middle, w - 0.04], ridgeY - 0.1, 1.05, trim);
}

/** A turned spike, for the top of a gable or a tower. */
export function spike(kit: Kit, at: Flat, y: number, high: number, look: Paint): void {
  kit.turned(
    at,
    [
      [0.07, y],
      [0.05, y + high * 0.42],
      [0.13, y + high * 0.52],
      [0.05, y + high * 0.64],
      [0, y + high],
    ],
    5,
    look,
  );
}

/** A turned post with a foot and a head. */
export function post(
  kit: Kit,
  at: Flat,
  y0: number,
  y1: number,
  r: number,
  look: Paint,
  head = look,
): void {
  if (!kit.isFine) {
    kit.box([at[0] - r, at[0] + r], [y0, y1], [at[1] - r, at[1] + r], look, 'front and sides');
    return;
  }
  const high = y1 - y0;
  kit.turned(
    at,
    [
      [r * 1.35, y0],
      [r * 1.35, y0 + 0.16],
      [r, y0 + 0.2],
      [r * 0.86, y0 + high * 0.86],
    ],
    6,
    look,
  );
  kit.turned(
    at,
    [
      [r * 0.86, y0 + high * 0.86],
      [r * 1.5, y1 - 0.06],
      [r * 1.5, y1],
    ],
    6,
    head,
  );
}

/** An arch cut out of a flat board, between two posts or two walls. */
export function archBoard(
  kit: Kit,
  [u0, u1]: Flat,
  springY: number,
  topY: number,
  w: number,
  look: Paint,
): void {
  const middle = (u0 + u1) / 2;
  const r = (u1 - u0) / 2;
  const rise = Math.min(r, topY - springY - 0.12);
  const bends = kit.isFine ? 8 : 4;
  const at = (i: number): Spot => {
    const turn = Math.PI * (1 - i / bends);
    return [middle + Math.cos(turn) * r, springY + Math.sin(turn) * rise, w];
  };
  for (let i = 0; i < bends; i += 1) {
    const [a, b] = [at(i), at(i + 1)];
    kit.piece([a, b, [b[0], topY, w], [a[0], topY, w]], look);
    if (kit.isFine) kit.piece([[a[0], a[1], w - 0.16], [b[0], b[1], w - 0.16], b, a], look);
  }
}

/** The stairs up to the door, with a low wall either side. */
export function stairs(house: House): void {
  const { kit, plot, entry, scheme } = house;
  const { u0, u1, floorY, headW, footW, steps, doorW } = entry;
  const tread = paint('steps', rgb(0x9c958c));
  const cheek = paint('paint', scheme.foot);
  const cap = paint('paint', scheme.trim);
  const foot = groundOf(plot, (u0 + u1) / 2, footW);
  kit.level(
    [
      [u0, headW],
      [u1, headW],
      [u1, doorW],
      [u0, doorW],
    ],
    floorY,
    tread,
  );
  const rise = (floorY - foot) / (steps + 1);
  const run = (footW - headW) / steps;
  if (kit.isFine) {
    for (let i = 0; i <= steps; i += 1) {
      const w = headW + i * run;
      const y = floorY - i * rise;
      kit.wall([u0, w], [u1, w], y - rise - (i === steps ? 0.2 : 0), y, tread);
      if (i < steps)
        kit.level(
          [
            [u0, w + run],
            [u1, w + run],
            [u1, w],
            [u0, w],
          ],
          y - rise,
          tread,
        );
    }
  } else {
    kit.piece(
      [
        [u0, foot, footW],
        [u1, foot, footW],
        [u1, floorY, headW],
        [u0, floorY, headW],
      ],
      tread,
    );
  }
  const low = Math.min(plot.foot, foot) - 0.2;
  const headTop = floorY + CHEEK_UP_M;
  const footTop = foot + rise + CHEEK_UP_M;
  for (const [a, b] of [
    [u0 - CHEEK_M, u0],
    [u1, u1 + CHEEK_M],
  ] as const) {
    kit.piece(
      [
        [a, low, WALL_W],
        [a, low, footW],
        [a, footTop, footW],
        [a, headTop, headW],
        [a, headTop, WALL_W],
      ],
      cheek,
    );
    kit.piece(
      [
        [b, low, footW],
        [b, low, WALL_W],
        [b, headTop, WALL_W],
        [b, headTop, headW],
        [b, footTop, footW],
      ],
      cheek,
    );
    kit.wall([a, footW], [b, footW], low, footTop, cheek);
    kit.piece(
      [
        [a - 0.03, footTop, footW + 0.03],
        [b + 0.03, footTop, footW + 0.03],
        [b + 0.03, headTop, headW],
        [a - 0.03, headTop, headW],
      ],
      cap,
    );
    kit.level(
      [
        [a - 0.03, headW],
        [b + 0.03, headW],
        [b + 0.03, WALL_W],
        [a - 0.03, WALL_W],
      ],
      headTop,
      cap,
    );
    if (kit.isFine && steps > 3) {
      const [c, d] = [a - 0.05, b + 0.05];
      kit.box(
        [c, d],
        [foot - 0.1, footTop + 0.2],
        [footW - 0.12, footW + 0.14],
        cheek,
        'nothing under',
      );
      kit.turned(
        [(c + d) / 2, footW],
        [
          [0.05, footTop + 0.2],
          [0.15, footTop + 0.32],
          [0.1, footTop + 0.44],
          [0, footTop + 0.5],
        ],
        6,
        cap,
      );
    }
  }
}

/** The door at the back of the porch, and the lamp by it. */
export function door(house: House, highM: number, wide = 1.15): void {
  const { kit, entry, scheme, pick } = house;
  const middle = (entry.u0 + entry.u1) / 2;
  const w = entry.doorW + 0.04;
  kit.wall(
    [middle - wide / 2 - 0.12, w],
    [middle + wide / 2 + 0.12, w],
    entry.floorY,
    entry.floorY + highM + 0.12,
    paint('paint', scheme.trim),
  );
  kit.wall(
    [middle - wide / 2, w + 0.03],
    [middle + wide / 2, w + 0.03],
    entry.floorY,
    entry.floorY + highM,
    paint('door', scheme.door, pick(5) * 255),
  );
  if (kit.isFine) {
    kit.box(
      [entry.u1 - 0.24, entry.u1 - 0.06],
      [entry.floorY + 1.85, entry.floorY + 2.12],
      [w, w + 0.18],
      paint('lamp', 0xffd9a0),
      'all',
    );
  }
}

/** A garage in the foot of the house, as wide as there is room for and as high as the hill leaves. */
export function garage(house: House, [u0, u1]: Flat, w: number): void {
  const { kit, plot, entry, scheme, pick } = house;
  const middle = (u0 + u1) / 2;
  const half = Math.min(1.35, (u1 - u0) / 2 - 0.12);
  const ground = Math.min(groundOf(plot, middle - half, w), groundOf(plot, middle + half, w));
  const high = Math.min(2.25, entry.floorY - ground - 0.14);
  if (half < 0.85) return;
  if (high < 1.45) {
    // Too low for a car: a window for the cellar.
    if (high > 0.75) sash(house, middle, 1.1, ground + high * 0.45, high * 0.5, { hood: 'none' });
    return;
  }
  const look = paint('garage', scheme.door, pick(6) > 0.5 ? 255 : 0);
  kit.wall(
    [middle - half - 0.1, w + 0.03],
    [middle + half + 0.1, w + 0.03],
    ground - 0.4,
    ground + high + 0.1,
    paint('paint', scheme.trim),
  );
  kit.wall([middle - half, w + 0.06], [middle + half, w + 0.06], ground - 0.4, ground + high, look);
}

const PLANTS = [0x4c6b35, 0x5b7a3a, 0x3f5e3b, 0x6c7f45] as const;
const BLOOMS = [0xd8486a, 0xe8a33a, 0xb67ad8, 0xf0e6d8, 0xe06a3c] as const;

/** From the house to the pavement: slabs, and a bed of flowers where nothing else is. */
export function forecourt(house: House, free: Flat): void {
  const { kit, plot, scheme, pick } = house;
  const { widthM: wide } = plot;
  const flat = (u: number, w: number): number => groundOf(plot, u, w) + 0.03;
  const lies = (u: number, w: number): number => flat(u, w) + plot.bulgeM;
  // Under the walls of the house and a little under the pavement, so that no seam is left open.
  const [from, to] = [WALL_W - 0.3, Math.max(0.4, plot.pathM + 0.3)];
  const grey = paint('slabs', 0xa39c92);
  if (to < 1.5) kit.slab([0, wide], [from, to], flat, grey);
  else {
    // Long enough for the lawn to come up through it: over that, and down to the pavement again.
    const [near, end] = [0.05, plot.pathM - 0.35];
    kit.slab([0, wide], [from, near], lies, grey);
    kit.slab([0, wide], [near, end], lies, grey);
    kit.slab([0, wide], [end, to], (u, w) => (w > end ? flat(u, w) : lies(u, w)), grey);
  }
  const [a, b] = free;
  if (b - a < 0.7 || !kit.isFine) return;
  const y = Math.min(flat(a, 0), flat(b, 0));
  const bed = Math.min(0.75, Math.max(0, plot.roadM - 3.2));
  if (bed < 0.35) return;
  const green = PLANTS[Math.floor(pick(7) * PLANTS.length)] ?? PLANTS[0];
  const bloom = BLOOMS[Math.floor(pick(8) * BLOOMS.length)] ?? BLOOMS[0];
  kit.box([a, b], [y - 0.4, y + 0.38], [0, bed], paint('stone', scheme.foot), 'front and sides');
  const high = 0.62 + 0.35 * pick(9);
  kit.box(
    [a + 0.06, b - 0.06],
    [y + 0.3, y + high],
    [0, bed - 0.07],
    paint(pick(10) > 0.45 ? 'flowers' : 'leaves', pick(10) > 0.45 ? bloom : green),
    'nothing under',
  );
}
