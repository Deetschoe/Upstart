/**
 * Everything the sushi shop makes, as low, bright shapes: for the case, for the board it is
 * served on, and for between the chopsticks. About twice life size, or nobody would see a grain
 * of it from behind a player's shoulder.
 */

import { limb } from '../cafe-limb.js';
import type { Paint, PlaceBuilder, Point } from '../place-builder.js';
import { ball } from '../../sights/shapes.js';
import type { SushiKind } from './kinds.js';

const RICE: Paint = { hex: 0xfbf6e9 };
const NORI: Paint = { hex: 0x1f3029 };
const SALMON: Paint = { hex: 0xff8a4c };
const SALMON_FAT: Paint = { hex: 0xffd2ae };
const TUNA: Paint = { hex: 0xd63a4c };
const TUNA_FAT: Paint = { hex: 0xf07d84 };
const EGG: Paint = { hex: 0xffcf4a };
const EGG_LINE: Paint = { hex: 0xeda52e };
const UNI: Paint = { hex: 0xf59a23 };
const AVOCADO: Paint = { hex: 0x9ccb4c };
const AVOCADO_DARK: Paint = { hex: 0x5c9a3c };
const CUCUMBER: Paint = { hex: 0x7fc56b };
const EEL: Paint = { hex: 0x7a3f22 };
const ROE: Paint = { hex: 0xff6a2a };
const GINGER: Paint = { hex: 0xf7b3b8 };
const WASABI: Paint = { hex: 0x9cc75a };
const SOY: Paint = { hex: 0x2b1712 };
const HINOKI: Paint = { hex: 0xe8bf86 };
const HINOKI_DARK: Paint = { hex: 0xb9814a };
const LACQUER: Paint = { hex: 0xb92f2a };

/** Top of the board, from its underside. */
export const BOARD_TOP_M = 0.045;

type Put = (b: PlaceBuilder, x: number, y: number, z: number) => void;

/** Something laid over a pillow of rice: thick in the middle, hanging over both ends. */
function slab(
  b: PlaceBuilder,
  long: number,
  wide: number,
  low: number,
  high: number,
  paint: Paint,
  line: Paint,
): void {
  const cuts = [-1, -0.74, -0.66, -0.36, -0.28, 0.02, 0.1, 0.4, 0.48, 0.76, 0.84, 1];
  const at = (s: number): readonly [x: number, y: number, half: number] => [
    (s * long) / 2,
    low + (high - low) * (1 - 0.62 * s * s),
    (wide / 2) * (1 - 0.22 * s * s),
  ];
  for (let i = 0; i + 1 < cuts.length; i += 1) {
    const [x0, y0, w0] = at(cuts[i] ?? 0);
    const [x1, y1, w1] = at(cuts[i + 1] ?? 0);
    const colour = i % 2 === 0 ? paint : line;
    // The lines run slanted across it, the way the fat does.
    const lean = 0.008;
    b.quad([x0 - lean, y0, w0], [x1 - lean, y1, w1], [x1, y1 + 0.004, 0], [x0, y0 + 0.004, 0], {
      ...colour,
    });
    b.quad([x0, y0 + 0.004, 0], [x1, y1 + 0.004, 0], [x1 - lean, y1, -w1], [x0 - lean, y0, -w0], {
      ...colour,
    });
    for (const side of [1, -1]) {
      const [a, c]: [Point, Point] = [
        [x0 - lean, y0, side * w0],
        [x1 - lean, y1, side * w1],
      ];
      const [d, e]: [Point, Point] = [
        [x1 - lean, y1 - 0.02, side * (w1 + 0.002)],
        [x0 - lean, y0 - 0.02, side * (w0 + 0.002)],
      ];
      if (side > 0) b.quad(e, d, c, a, colour);
      else b.quad(d, e, a, c, colour);
    }
  }
  for (const s of [1, -1]) {
    const [x, y, w] = at(s);
    const from: Point = [x - 0.008, y - 0.02, s * w];
    const to: Point = [x - 0.008, y - 0.02, -s * w];
    b.quad(from, to, [x - 0.008, y, -s * w], [x - 0.008, y, s * w], paint);
  }
}

const pillow: Put = (b, x, y, z) => {
  ball(b, x, y + 0.024, z, [0.058, 0.026, 0.031], RICE, 9, 5);
};

const nigiri =
  (paint: Paint, line: Paint): Put =>
  (b, x, y, z) => {
    pillow(b, x, y, z);
    b.at(x, y, z, 0, () => {
      slab(b, 0.142, 0.068, 0.034, 0.063, paint, line);
    });
  };

const tamago: Put = (b, x, y, z) => {
  pillow(b, x, y, z);
  b.box(x, y + 0.04, z, 0.126, 0.03, 0.062, EGG);
  for (const up of [0.047, 0.056]) b.box(x, y + up, z, 0.1275, 0.002, 0.0635, EGG_LINE);
  b.box(x, y + 0.004, z, 0.026, 0.0685, 0.067, NORI);
};

/** Standing up in a wall of seaweed, round at both ends. */
function boat(b: PlaceBuilder, x: number, y: number, z: number): void {
  const sides = 12;
  const ring = (i: number, up: number, grow = 1): Point => {
    const turn = (i / sides) * Math.PI * 2;
    return [x + Math.sin(turn) * 0.056 * grow, y + up, z + Math.cos(turn) * 0.036 * grow];
  };
  for (let i = 0; i < sides; i += 1) {
    b.quad(ring(i, 0), ring(i + 1, 0), ring(i + 1, 0.056), ring(i, 0.056), NORI);
    b.triangle([x, y + 0.048, z], ring(i, 0.05), ring(i + 1, 0.05), RICE);
  }
}

const uni: Put = (b, x, y, z) => {
  boat(b, x, y, z);
  for (const [dx, dz, up] of [
    [-0.03, 0.008, 0.058],
    [-0.008, -0.01, 0.062],
    [0.012, 0.01, 0.064],
    [0.032, -0.004, 0.058],
  ] as const) {
    ball(b, x + dx, y + up, z + dz, [0.013, 0.012, 0.022], UNI, 6, 4);
  }
};

const roe: Put = (b, x, y, z) => {
  boat(b, x, y, z);
  for (let i = 0; i < 11; i += 1) {
    const [turn, out] = [i * 2.4, Math.sqrt(i / 11)];
    ball(
      b,
      x + Math.sin(turn) * out * 0.044,
      y + 0.057 + (1 - out) * 0.008,
      z + Math.cos(turn) * out * 0.027,
      [0.0105, 0.0105, 0.0105],
      ROE,
      5,
      3,
    );
  }
};

/** A thin roll cut across, seaweed outside, standing on its end. */
const maki =
  (heart: Paint): Put =>
  (b, x, y, z) => {
    b.tin(x, y, z, 0.034, 0.034, 0.044, NORI, { sides: 10, top: null });
    b.tin(x, y + 0.04, z, 0.033, 0.032, 0.004, RICE, { sides: 10 });
    b.tin(x, y + 0.043, z, 0.016, 0.015, 0.003, heart, { sides: 7 });
  };

/** One cut of a fat roll with the rice outside, lying on its side, `over` laid on top of it. */
function cut(
  b: PlaceBuilder,
  long: number,
  over: Paint,
  line: Paint,
  hearts: readonly Paint[],
): void {
  const sides = 12;
  const r = 0.045;
  const point = (i: number, x: number, grow = 1): Point => {
    const turn = (i / sides) * Math.PI * 2;
    return [x, r + Math.cos(turn) * r * grow, Math.sin(turn) * r * grow];
  };
  const half = long / 2;
  const isOver = (i: number): boolean => i < 3 || i >= sides - 3;
  for (let i = 0; i < sides; i += 1) {
    const grow = isOver(i) ? 1.12 : 1;
    const paint = !isOver(i) ? RICE : i % 2 === 0 ? over : line;
    b.quad(
      point(i, half, grow),
      point(i + 1, half, grow),
      point(i + 1, -half, grow),
      point(i, -half, grow),
      {
        ...paint,
      },
    );
    for (const side of [1, -1]) {
      const x = side * half;
      const [a, c] = side > 0 ? [i + 1, i] : [i, i + 1];
      const middle: Point = [x, r, 0];
      b.triangle(middle, point(a, x, grow), point(c, x, grow), isOver(i) ? over : RICE);
      // Rice first, then the seaweed, then whatever it was all for.
      const [n, m]: [Point, Point] = [
        [x + side * 0.001, r, 0],
        [x + side * 0.002, r, 0],
      ];
      b.triangle(n, point(a, n[0], 0.94), point(c, n[0], 0.94), RICE);
      b.triangle(m, point(a, m[0], 0.62), point(c, m[0], 0.62), NORI);
      const heart = hearts[Math.floor((i / sides) * hearts.length)] ?? RICE;
      const h: Point = [x + side * 0.003, r, 0];
      b.triangle(h, point(a, h[0], 0.52), point(c, h[0], 0.52), heart);
    }
  }
}

const RAINBOW: readonly (readonly [Paint, Paint])[] = Object.freeze([
  [TUNA, TUNA_FAT],
  [SALMON, SALMON_FAT],
  [{ hex: 0xffd75e }, { hex: 0xffe79a }],
  [AVOCADO, AVOCADO_DARK],
  [{ hex: 0xf7e8df }, { hex: 0xf2a79f }],
  [TUNA, TUNA_FAT],
]);

const rainbowPiece =
  (i: number): Put =>
  (b, x, y, z) => {
    const [over, line] = RAINBOW[i % RAINBOW.length] ?? [SALMON, SALMON_FAT];
    b.at(x, y, z, 0, () => {
      cut(b, 0.047, over, line, [CUCUMBER, { hex: 0xff9d8a }, AVOCADO]);
    });
  };

const dragonPiece =
  (yaw: number): Put =>
  (b, x, y, z) => {
    b.at(x, y, z, yaw, () => {
      cut(b, 0.047, AVOCADO, AVOCADO_DARK, [EEL, CUCUMBER, EEL]);
      // The sauce, in drops along the spine.
      b.tin(0, 0.094, 0, 0.009, 0.006, 0.004, EEL, { sides: 6 });
      b.box(0, 0.076, 0.034, 0.047, 0.006, 0.006, ROE);
    });
  };

/** A cone of seaweed with a salad looking out of the top of it. */
function cone(b: PlaceBuilder, x: number, y: number, z: number): void {
  const foot: Point = [x - 0.03, y + 0.004, z];
  const mouth: Point = [x + 0.03, y + 0.15, z];
  limb(b, foot, mouth, [0.004, 0.05], NORI, 11);
  ball(b, mouth[0], mouth[1], mouth[2], [0.045, 0.02, 0.045], RICE, 9, 4);
  for (const [dx, dz, up, paint] of [
    [-0.018, 0.012, 0.03, SALMON],
    [0.016, 0.018, 0.034, TUNA],
    [0.012, -0.02, 0.03, AVOCADO],
  ] as const) {
    ball(b, mouth[0] + dx, mouth[1] + 0.014, mouth[2] + dz, [0.017, up, 0.014], paint, 6, 4);
  }
  for (const dz of [-0.008, 0.004]) {
    const top: Point = [mouth[0] - 0.03 + dz, mouth[1] + 0.075, mouth[2] + dz * 2];
    limb(b, [mouth[0] - 0.01, mouth[1], mouth[2] + dz], top, [0.006, 0.005], CUCUMBER, 5);
  }
}

/** Something on a board: where it is, and how to draw one of it. */
interface Bite {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly put: Put;
}

const two = (put: Put): readonly Bite[] =>
  [-0.052, 0.052].map((z) => ({ x: -0.035, y: BOARD_TOP_M, z, put }));

const DECK_M = 0.105;
const onDeck = (x: number, z: number, put: Put): Bite => ({ x, y: DECK_M, z, put });

const SERVED: Readonly<Record<SushiKind, readonly Bite[]>> = Object.freeze({
  'salmon-nigiri': two(nigiri(SALMON, SALMON_FAT)),
  'tuna-nigiri': two(nigiri(TUNA, TUNA_FAT)),
  tamago: two(tamago),
  uni: two(uni),
  'hand-roll': [{ x: -0.03, y: BOARD_TOP_M, z: 0, put: cone }],
  'rainbow-roll': RAINBOW.map((_, i) => ({
    x: -0.17 + i * 0.053,
    y: BOARD_TOP_M,
    z: 0,
    put: rainbowPiece(i),
  })),
  // It is on its way somewhere: head first, and never in a straight line.
  'dragon-roll': Array.from({ length: 7 }, (_, i) => ({
    x: -0.175 + i * 0.05,
    y: BOARD_TOP_M,
    z: Math.sin(i * 1.05) * 0.028,
    put: dragonPiece(-Math.cos(i * 1.05) * 0.42),
  })),
  'sushi-boat': [
    onDeck(-0.19, 0.045, nigiri(SALMON, SALMON_FAT)),
    onDeck(-0.19, -0.045, nigiri(TUNA, TUNA_FAT)),
    onDeck(-0.045, 0.05, tamago),
    onDeck(-0.045, -0.05, nigiri(SALMON, SALMON_FAT)),
    onDeck(0.075, 0.045, roe),
    onDeck(0.075, -0.045, uni),
    onDeck(0.18, 0.04, maki(TUNA)),
    onDeck(0.18, -0.04, maki(CUCUMBER)),
  ],
});

/** Where the chopsticks have it, from its underside. */
const BITE_MIDDLE_M = 0.035;

export const piecesOf = (kind: SushiKind): number => SERVED[kind].length;

/** A plank on two feet, with the ginger and the green stuff at the end of it. */
function plank(b: PlaceBuilder, long: number): void {
  const wide = 0.24;
  b.box(0, 0.027, 0, long, BOARD_TOP_M - 0.027, wide, HINOKI);
  for (const x of [-long / 2 + 0.06, long / 2 - 0.06]) {
    b.box(x, 0, 0, 0.03, 0.028, wide - 0.02, HINOKI_DARK);
  }
  const x = long / 2 - 0.045;
  for (const [dx, dz] of [
    [0, 0.07],
    [0.012, 0.052],
    [-0.014, 0.056],
  ] as const) {
    ball(b, x + dx, BOARD_TOP_M + 0.01, dz, [0.02, 0.012, 0.016], GINGER, 6, 3);
  }
  ball(b, x, BOARD_TOP_M + 0.01, 0.005, [0.017, 0.017, 0.017], WASABI, 6, 4);
  b.tin(x, BOARD_TOP_M, -0.066, 0.026, 0.036, 0.018, { hex: 0x2f4470 }, { sides: 9, top: SOY });
}

/** The one to share. It has a bow, a stern and a sail, and nobody can finish it. */
function hull(b: PlaceBuilder): void {
  const steps = 10;
  const side = (i: number): readonly [x: number, half: number, up: number] => {
    const t = (i / steps) * 2 - 1;
    return [t * 0.36, 0.125 * (1 - Math.abs(t) ** 3.2) + 0.006, 0.12 + 0.075 * Math.abs(t) ** 2.4];
  };
  for (let i = 0; i < steps; i += 1) {
    const [x0, w0, y0] = side(i);
    const [x1, w1, y1] = side(i + 1);
    const [f0, f1] = [w0 * 0.55, w1 * 0.55];
    b.quad([x0, 0.02, f0], [x1, 0.02, f1], [x1, y1, w1], [x0, y0, w0], HINOKI);
    b.quad([x1, 0.02, -f1], [x0, 0.02, -f0], [x0, y0, -w0], [x1, y1, -w1], HINOKI);
    // The same planks from inside, and a red line along the rail.
    b.quad([x1, 0.09, w1 * 0.9], [x0, 0.09, w0 * 0.9], [x0, y0, w0], [x1, y1, w1], HINOKI_DARK);
    b.quad([x0, 0.09, -w0 * 0.9], [x1, 0.09, -w1 * 0.9], [x1, y1, -w1], [x0, y0, -w0], HINOKI_DARK);
    const [a, c]: [Point, Point] = [
      [x0, y0, w0],
      [x1, y1, w1],
    ];
    limb(b, a, c, [0.006, 0.006], LACQUER, 4);
    limb(b, [x0, y0, -w0], [x1, y1, -w1], [0.006, 0.006], LACQUER, 4);
    b.quad(
      [x0, DECK_M, w0 * 0.93],
      [x1, DECK_M, w1 * 0.93],
      [x1, DECK_M, -w1 * 0.93],
      [x0, DECK_M, -w0 * 0.93],
      {
        hex: 0xf0d09c,
      },
    );
  }
  for (const x of [-0.2, 0.2]) b.box(x, 0, 0, 0.05, 0.03, 0.2, HINOKI_DARK);
  // A mast with a square sail, and the ginger in the bow where the anchor would be.
  limb(b, [0.25, DECK_M, 0], [0.25, 0.42, 0], [0.007, 0.005], HINOKI_DARK, 6);
  b.box(0.25, 0.4, 0, 0.008, 0.008, 0.18, HINOKI_DARK);
  for (const s of [1, -1]) {
    const sail: readonly Point[] = [
      [0.25 + s * 0.002, 0.24, s * 0.085],
      [0.25 + s * 0.002, 0.24, -s * 0.085],
      [0.25 + s * 0.002, 0.4, -s * 0.085],
      [0.25 + s * 0.002, 0.4, s * 0.085],
    ];
    const [p, q, r, t] = sail;
    if (p === undefined || q === undefined || r === undefined || t === undefined) continue;
    b.quad(p, q, r, t, { hex: 0xfaf3e2 });
    b.at(0.25 + s * 0.005, 0.32, 0, (s * Math.PI) / 2, () => {
      disc(b, 0.04, LACQUER);
    });
  }
  ball(b, 0.285, DECK_M + 0.014, 0.028, [0.024, 0.016, 0.02], GINGER, 7, 3);
  ball(b, 0.285, DECK_M + 0.012, -0.028, [0.017, 0.017, 0.017], WASABI, 6, 4);
}

/** Round, flat and facing local +z. */
function disc(b: PlaceBuilder, r: number, paint: Paint): void {
  for (let i = 0; i < 14; i += 1) {
    const [a, c] = [(i / 14) * Math.PI * 2, ((i + 1) / 14) * Math.PI * 2];
    b.triangle(
      [0, 0, 0],
      [Math.cos(a) * r, Math.sin(a) * r, 0],
      [Math.cos(c) * r, Math.sin(c) * r, 0],
      paint,
    );
  }
}

/**
 * The board as it is served. What is eaten first is drawn last, so that the board with less on it
 * is the same shape cut off earlier.
 *
 * @param left Told how many pieces are on it by now, before the first and after each.
 */
export function served(b: PlaceBuilder, kind: SushiKind, left?: (pieces: number) => void): void {
  const bites = SERVED[kind];
  if (kind === 'sushi-boat') hull(b);
  else {
    plank(b, bites.length > 2 ? 0.46 : 0.33);
    if (kind === 'hand-roll') {
      // It cannot lie down, so it is given something to lean in.
      b.box(-0.055, BOARD_TOP_M, 0, 0.012, 0.075, 0.1, HINOKI_DARK);
      b.box(0.02, BOARD_TOP_M, 0, 0.012, 0.075, 0.1, HINOKI_DARK);
    }
  }
  left?.(0);
  for (let i = bites.length - 1; i >= 0; i -= 1) {
    const bite = bites[i];
    bite?.put(b, bite.x, bite.y, bite.z);
    if (i === 0 && kind === 'dragon-roll') dragonHead(b);
    left?.(bites.length - i);
  }
}

/** Two prawn tails for horns, roe for eyes. */
function dragonHead(b: PlaceBuilder): void {
  const x = -0.2;
  for (const s of [1, -1]) {
    limb(
      b,
      [x, BOARD_TOP_M + 0.05, s * 0.012],
      [x - 0.05, BOARD_TOP_M + 0.105, s * 0.045],
      [0.01, 0.003],
      { hex: 0xff7d5a },
      6,
    );
    ball(b, x - 0.004, BOARD_TOP_M + 0.07, s * 0.022, [0.009, 0.009, 0.009], ROE, 6, 4);
  }
}

/** The next piece to go, by itself and round its own middle, for the chopsticks. */
export function biteOf(b: PlaceBuilder, kind: SushiKind, index: number): Point {
  const bite = SERVED[kind][index];
  if (bite === undefined) return [0, 0, 0];
  bite.put(b, 0, -BITE_MIDDLE_M, 0);
  return [bite.x, bite.y + BITE_MIDDLE_M, bite.z];
}

/** Two of them, closing on the origin from above. */
export function chopsticks(b: PlaceBuilder): void {
  for (const s of [1, -1]) {
    const paint = { hex: 0xb92f2a };
    limb(b, [0.004, -0.008, s * 0.036], [0.2, 0.2, s * 0.055], [0.004, 0.008], paint, 5);
    limb(
      b,
      [0.2, 0.2, s * 0.055],
      [0.235, 0.237, s * 0.058],
      [0.0085, 0.009],
      { hex: 0xe8c46a },
      5,
    );
  }
}

/** A row of one thing on ice, for the case. */
export function rowOf(b: PlaceBuilder, kind: SushiKind, count: number, stepM: number): void {
  const put = SERVED[kind][0]?.put;
  for (let i = 0; i < count; i += 1) put?.(b, 0, 0, (i - (count - 1) / 2) * stepM);
}
