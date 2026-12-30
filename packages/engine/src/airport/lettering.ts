/**
 * Letters made of strokes, for everything that has to be read from a moving car: road signs,
 * the hillside, the departures board, the side of an aeroplane.
 *
 * Geometry rather than a texture. The bundle has no room for a sheet of signs, and a stroke is
 * as sharp at three metres as at three hundred.
 */

/**
 * Each glyph is a list of strokes on a grid 4 wide and 6 high, written as column and row digits
 * from the bottom left. `-` starts a new stroke.
 */
const GLYPHS: Readonly<Record<string, string>> = Object.freeze({
  A: '0004264440-0242',
  B: '0006364534330333-3342413000',
  C: '4536160501103041',
  D: '00062644422000',
  E: '46060040-0333',
  F: '460600-0333',
  G: '45361605011030414323',
  H: '0006-4046-0343',
  I: '2026-1030-1636',
  J: '4641301001',
  K: '0006-4603-1340',
  L: '060040',
  M: '0006234640',
  N: '00064046',
  O: '100105163645413010',
  P: '00063645443303',
  Q: '100105163645413010-2240',
  R: '00063645443303-2340',
  S: '4536160504133342413010',
  T: '0646-2620',
  U: '060110304146',
  V: '062046',
  W: '0610233046',
  X: '0046-0640',
  Y: '062346-2320',
  Z: '06460040',
  0: '100105163645413010-0145',
  1: '052620-1030',
  2: '05163645440040',
  3: '051636453413344241301001',
  4: '30360242',
  5: '460603334241301001',
  6: '4536160501103041423303',
  7: '064620',
  8: '13040516364544331302011030414233',
  9: '0110304145361605041343',
  '.': '2021',
  ',': '2110',
  ':': '2122-2425',
  "'": '2624',
  '-': '1333',
  '/': '0046',
  '?': '05163645442322-2120',
  '!': '2622-2120',
  '&': '40051626350201103042',
  $: '4536160504133342413010-2026',
  '>': '014305',
  '<': '410345',
  '^': '042644-2620',
});

export const GLYPH_WIDE = 4;
export const GLYPH_HIGH = 6;
/** From the start of one letter to the start of the next. */
export const GLYPH_PITCH = 5.8;

type Point = readonly [number, number];
type Line = readonly Point[];

const parsed = new Map<string, readonly Line[]>();

function glyph(letter: string): readonly Line[] {
  let lines = parsed.get(letter);
  if (lines === undefined) {
    lines = (GLYPHS[letter] ?? '').split('-').map((text) => {
      const line: Point[] = [];
      for (let n = 0; n + 1 < text.length; n += 2) {
        line.push([Number(text[n]), Number(text[n + 1])]);
      }
      return line;
    });
    parsed.set(letter, lines);
  }
  return lines;
}

const unit = (from: Point, to: Point): Point => {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  return [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
};

/** Sharper corners than this are cut short, or an N would grow spikes. */
const MITRE_MAX = 1.9;

/**
 * How far to step sideways from a corner so that the strokes either side of it share an edge.
 *  */
function mitre(before: Point, after: Point, half: number): Point {
  const x = -before[1] - after[1];
  const y = before[0] + after[0];
  const long = Math.hypot(x, y);
  if (long < 1e-6) return [-after[1] * half, after[0] * half];
  const reach = Math.min(MITRE_MAX, 2 / long) * half;
  return [(x / long) * reach, (y / long) * reach];
}

/** How wide a line comes out, in units of its letter height. */
export function lineWidth(text: string): number {
  return text.length === 0
    ? 0
    : (text.length * GLYPH_PITCH - (GLYPH_PITCH - GLYPH_WIDE)) / GLYPH_HIGH;
}

/**
 * Hands over every stroke of a line as four corners, in units of the letter height: u along the
 * line from its start, v up from its foot. Anticlockwise.
 */
export function strokeText(
  text: string,
  weight: number,
  emit: (corners: readonly (readonly [number, number])[]) => void,
): void {
  const half = weight / 2;
  for (let n = 0; n < text.length; n += 1) {
    const from = n * GLYPH_PITCH;
    for (const line of glyph(text[n]?.toUpperCase() ?? ' ')) {
      const last = line.length - 1;
      const start = line[0];
      const end = line[last];
      if (start === undefined || end === undefined) continue;
      const closed = last > 1 && start[0] === end[0] && start[1] === end[1];
      const way = (k: number): Point => unit(line[k] ?? start, line[k + 1] ?? end);
      const corner = (k: number, side: 1 | -1): readonly [number, number] => {
        const at = line[k] ?? start;
        const first = k === 0 && !closed;
        const final = k === last && !closed;
        const before = k === 0 ? (closed ? way(last - 1) : way(0)) : way(k - 1);
        const after = k === last ? (closed ? way(0) : before) : way(k);
        const step = mitre(before, after, half);
        // Loose ends run on by half the weight, which squares them off.
        const cap = (first ? -half : 0) + (final ? half : 0);
        return [
          (from + at[0] + side * step[0] + cap * after[0]) / GLYPH_HIGH,
          (at[1] + side * step[1] + cap * after[1]) / GLYPH_HIGH,
        ];
      };
      for (let k = 0; k < last; k += 1) {
        emit([corner(k, -1), corner(k + 1, -1), corner(k + 1, 1), corner(k, 1)]);
      }
    }
  }
}
