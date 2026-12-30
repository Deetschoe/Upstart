/** Everything on the way to the airport that can be read, and where along the freeway it is. */

import { GLYPH_HIGH, lineWidth, strokeText } from './lettering.js';
import { SKIN, type Shape } from './shape.js';

/** Over the lanes. `z` picks the place on the freeway. */
export interface Gantry {
  readonly z: number;
  /** Read by drivers going this way. */
  readonly bound: 'south' | 'north';
  readonly lines: readonly string[];
}

export const GANTRIES: readonly Gantry[] = Object.freeze([
  { z: 5240, bound: 'south', lines: ['101 SOUTH', 'SFO AIRPORT 8 MI'] },
  { z: 5700, bound: 'south', lines: ['ALEMANY MAZE', 'YOU MADE IT'] },
  { z: 6260, bound: 'south', lines: ['CANDLESTICK', 'HOLD ON TO YOUR HAT'] },
  { z: 8200, bound: 'south', lines: ['OYSTER POINT', 'BIOTECH NEXT 9 EXITS'] },
  { z: 10900, bound: 'south', lines: ['GRAND AVE', 'THE INDUSTRIAL CITY'] },
  { z: 14300, bound: 'south', lines: ['SFO AIRPORT', '2 MI. 3 IN FOG'] },
  { z: 16380, bound: 'south', lines: ['AIRPORT KEEP LEFT', '101 SOUTH CLOSED: FOG'] },
  { z: 16000, bound: 'north', lines: ['101 NORTH', 'SAN FRANCISCO 9 MI'] },
  { z: 12100, bound: 'north', lines: ['GRAND AVE', 'SALAMI NEXT RIGHT'] },
  { z: 7600, bound: 'north', lines: ['CANDLESTICK', 'NO STADIUM. STILL WINDY'] },
  { z: 5480, bound: 'north', lines: ['ALEMANY MAZE', 'STAY IN SOME LANE'] },
  { z: 6000, bound: 'north', lines: ['SAN FRANCISCO', 'WELCOME HOME'] },
]);

/** Beside the road, for the people who pay to be seen from it. */
export interface Billboard {
  readonly z: number;
  readonly side: 'west' | 'east';
  readonly lines: readonly string[];
  readonly board: number;
  readonly ink: number;
}

export const BILLBOARDS: readonly Billboard[] = Object.freeze([
  {
    z: 5560,
    side: 'west',
    lines: ['AGI IN 6 MONTHS', 'SINCE 2023'],
    board: 0x14161c,
    ink: 0xf4f1e8,
  },
  { z: 5820, side: 'east', lines: ['OUR AGENT', 'WROTE THIS'], board: 0xf2efe6, ink: 0x1d2b4a },
  { z: 6480, side: 'west', lines: ['SOC 2', 'BY LUNCH'], board: 0x2d5bd0, ink: 0xffffff },
  {
    z: 6000,
    side: 'west',
    lines: ['STEALTH STARTUP', 'ASK US NOTHING'],
    board: 0x101010,
    ink: 0x9fe870,
  },
  {
    z: 6900,
    side: 'east',
    lines: ['HIRING', '996 OPTIONAL. WINK'],
    board: 0xffd166,
    ink: 0x1a1a1a,
  },
  { z: 8700, side: 'west', lines: ['PEPTIDES?', 'ASK A FRIEND'], board: 0xf7d9e3, ink: 0x7a1f3d },
  {
    z: 9500,
    side: 'east',
    lines: ['RUNWAY: 3 WEEKS', 'NOT THE AIRPORT KIND'],
    board: 0xf4f1e8,
    ink: 0xc0392b,
  },
  {
    z: 11500,
    side: 'west',
    lines: ['BURRITO DELIVERY', 'NOW WITH EQUITY'],
    board: 0x2f7d4f,
    ink: 0xfff4d6,
  },
  {
    z: 13200,
    side: 'west',
    lines: ['YOU LOOK TIRED', 'SHIP ANYWAY'],
    board: 0x5b2a86,
    ink: 0xffffff,
  },
  {
    z: 15300,
    side: 'west',
    lines: ['REDWOOD AIR', 'SEATTLE FROM $69'],
    board: 0xdfe6ec,
    ink: 0x25425c,
  },
]);

const GREEN = 0x0b6b43;
const PAINT = 0xf4f6f2;
const STEEL = 0x8c9196;

/**
 * Writes a line on an upright plane, centred, facing a heading.
 *
 * @param high Letter height in metres.
 */
export function writeOn(
  shape: Shape,
  text: string,
  x: number,
  y: number,
  z: number,
  high: number,
  facing: number,
  hex: number,
  skin: number = SKIN.sign,
  weight = 0.85,
): void {
  // prettier-ignore
  const c = Math.cos(facing);
  const s = Math.sin(facing);
  const start = -(lineWidth(text) * high) / 2;
  strokeText(text, weight, (corners) => {
    const [p, q, r, t] = corners.map(([u, v]) => {
      const along = start + u * high;
      return [x + along * c, y + v * high, z - along * s] as const;
    });
    if (p !== undefined && q !== undefined && r !== undefined && t !== undefined) {
      shape.quad(p, q, r, t, hex, skin);
    }
  });
}

/** A panel with its lines on it, all sized to fit. Returns nothing: it is decoration. */
export function panel(
  shape: Shape,
  lines: readonly string[],
  x: number,
  y: number,
  z: number,
  wide: number,
  high: number,
  facing: number,
  board: number,
  ink: number,
  deep = 0.25,
): void {
  // prettier-ignore
  shape.box(x, y, z, wide, high, deep, board, SKIN.sign, facing, true);
  const row = high / lines.length;
  const longest = Math.max(...lines.map(lineWidth));
  const size = Math.min(row * 0.58, (wide * 0.9) / longest);
  const outX = Math.sin(facing) * (deep / 2 + 0.05);
  const outZ = Math.cos(facing) * (deep / 2 + 0.05);
  lines.forEach((line, n) => {
    const foot = y + high - row * (n + 0.5) - size / 2;
    writeOn(shape, line, x + outX, foot, z + outZ, size, facing, ink, SKIN.sign, GLYPH_HIGH * 0.14);
  });
}

/** A green sign over one side of the freeway. `heading` is the way its readers drive. */
export function gantry(
  shape: Shape,
  x: number,
  y: number,
  z: number,
  heading: number,
  half: number,
  lines: readonly string[],
): void {
  // prettier-ignore
  const facing = heading + Math.PI;
  // Their right-hand side, seen from the middle of the road.
  const rx = -Math.cos(heading);
  const rz = Math.sin(heading);
  const post = half + 1.4;
  for (const at of [0, post]) {
    shape.box(x + rx * at, y, z + rz * at, 0.4, 8.6, 0.4, STEEL, SKIN.plain, heading);
  }
  const mid = post / 2;
  shape.box(x + rx * mid, y + 8.2, z + rz * mid, post, 0.4, 0.4, STEEL, SKIN.plain, heading, true);
  const panelAt = half / 2 + 0.4;
  // Hung on the readers' side of the beam, so the beam never crosses the words.
  const outX = Math.sin(facing) * 0.45;
  const outZ = Math.cos(facing) * 0.45;
  panel(
    shape,
    lines,
    x + rx * panelAt + outX,
    y + 5.7,
    z + rz * panelAt + outZ,
    12.4,
    3.4,
    facing,
    GREEN,
    PAINT,
  );
}

export function billboard(
  shape: Shape,
  x: number,
  y: number,
  z: number,
  facing: number,
  sign: Billboard,
): void {
  // prettier-ignore
  shape.box(x, y - 1, z, 0.9, 8.5, 0.9, STEEL, SKIN.plain, facing);
  panel(shape, sign.lines, x, y + 7, z, 17, 6.4, facing, sign.board, sign.ink, 0.6);
}
