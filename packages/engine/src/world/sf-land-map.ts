/**
 * What every bit of the San Francisco model's ground is, as a fine grid of numbers.
 *
 * The shapes in `sf-land-use.ts` overlap as shapes on a map do: a pitch lies in a park, a pier on
 * the water, and two parks share a strip. Painted one over the other on a grid that is settled, and
 * no two of them can disagree about whose a point is. `sf-cut.ts` then turns the grid back into
 * lines. The grid divides the squares of the survey evenly, so the lines of the land are lines of
 * the grid too.
 */
import type { Survey } from './sf-land.js';
import { SF_SPORT, type LandKind, type LandShape } from './sf-land-use.js';
import type { MapPoint } from './sf-streets.js';

/** About this wide a cell. The line of a shape ends up within half of one of where it was. */
const CELL_M = 0.7;
/** Scraps smaller than this go to whatever is round them. */
const LEAST_M2 = 30;
/**
 * Where the lines of a pitch or a car park run: a corner of the box round it, and its size. For
 * baseball the corner is home.
 */
export interface Frame {
  readonly x: number;
  readonly y: number;
  /** The way of its long side. */
  readonly ux: number;
  readonly uy: number;
  readonly longM: number;
  readonly wideM: number;
}

export interface Region {
  /** Null is what the map has nothing to say of: yards, mostly. */
  readonly kind: LandKind | null;
  readonly detail: number;
  readonly frame: Frame | null;
}

export interface Fences {
  /** Whether one stands where the first of these ends and the second begins. */
  between(label: number, other: number): boolean;
  /** Whether the line between the two runs under the houses, where a metre more or less is nothing. */
  isHidden(label: number, other: number): boolean;
  /** Whether a cell has a house on it, which is fence enough. */
  isBuilt(cell: number): boolean;
}

export interface LandMap {
  /** Cells to a square of the survey, each way. */
  readonly perCol: number;
  readonly perRow: number;
  readonly width: number;
  readonly height: number;
  /** Row by row from the south, an index into `regions`. */
  readonly cells: Uint16Array;
  readonly regions: readonly Region[];
  /** What a wooden fence is put up round, or null. */
  readonly fences: Fences | null;
  /** The cell a point, in metres, is in, or -1 off the map. */
  cellAt(x: number, y: number): number;
  /** The middle of a cell, in metres. */
  placeOf(cell: number): MapPoint;
  /** Visits every cell inside an odd number of the rings, which are in metres. */
  cover(rings: readonly (readonly MapPoint[])[], visit: (cell: number) => void): void;
  /** Makes room for one more thing the ground can be, and says its number. */
  add(region: Region): number;
  /** Whether a point, in metres, is in the sea. */
  isSea(x: number, y: number): boolean;
  /** Puts a deck in the water under a street. */
  bridge(line: readonly MapPoint[], halfM: number): void;
  /** Makes a forecourt along a street of what nothing is known of, up to `halfM` from its middle. */
  pave(line: readonly MapPoint[], halfM: number): void;
}

/** The `detail` of paving that is only the pavement going on to the house. */
export const FORECOURT = 1;
/**
 * And the `detail` of what the map has nothing to say of, where `outer/bake/yards.ts` has worked
 * it out: a block's back yards, with a frame round the block as wide as two rows of lots, or tar
 * and concrete with no garden. 0 is for the shader to guess, as it does all over the model.
 */
export const YARDS = 1;
export const LOTS = 2;

const PLAIN: Region = Object.freeze({ kind: null, detail: 0, frame: null });

/** @param horizontalScale What the survey's `x` and `y` are multiplied by to be metres. */
export function mapLand(
  survey: Survey,
  shapes: readonly LandShape[],
  horizontalScale: number,
): LandMap {
  const perCol = Math.max(1, Math.round((survey.stepX * horizontalScale) / CELL_M));
  const perRow = Math.max(1, Math.round((survey.stepY * horizontalScale) / CELL_M));
  const width = (survey.cols - 1) * perCol;
  const height = (survey.rows - 1) * perRow;
  const cells = new Uint16Array(width * height);
  const cellX = (survey.stepX * horizontalScale) / perCol;
  const cellY = (survey.stepY * horizontalScale) / perRow;
  const colOf = (x: number): number => (x - survey.minX * horizontalScale) / cellX;
  const rowOf = (y: number): number => (y - survey.minY * horizontalScale) / cellY;

  const regions: Region[] = [PLAIN];
  const byKind = new Map<LandKind, number>();
  const regionOf = ({ kind, detail, rings }: LandShape): number => {
    // Only what has lines of its own has to be told apart from the next of its kind.
    const hasLines = kind === 'parking' || (kind === 'pitch' && detail !== SF_SPORT.other);
    const known = byKind.get(kind);
    if (!hasLines && known !== undefined && kind !== 'pitch') {
      return known;
    }
    const lay = kind === 'pitch' && detail === SF_SPORT.baseball ? homeOf : frameOf;
    regions.push({ kind, detail, frame: hasLines ? lay(rings[0] ?? []) : null });
    if (!hasLines) {
      byKind.set(kind, regions.length - 1);
    }
    return regions.length - 1;
  };
  const isWet = (cell: number): boolean => regions[cells[cell]!]!.kind === 'water';

  const holes = new Set<number>();
  for (const shape of shapes) {
    const label = regionOf(shape);
    const rings = shape.rings.map((ring) => ring.map(({ x, y }) => ({ x: colOf(x), y: rowOf(y) })));
    fill(rings, width, height, (cell) => {
      // A pier is only a pier over the water. Its landward end is as much of the quay as the rest.
      if (shape.kind !== 'pier' || isWet(cell)) {
        cells[cell] = label;
      }
    });
    // What is cut out of a plaza is a bed or a flight of steps that somebody forgot to map. Where
    // nothing else says what it is, it is paved like the rest: it would be bare tar otherwise.
    if (shape.kind !== 'paving') continue;
    for (const hole of rings.slice(1)) {
      fill([hole], width, height, (cell) => {
        if (cells[cell] === 0) holes.add(cell);
      });
    }
  }
  const paving = byKind.get('paving');
  if (paving !== undefined) for (const cell of holes) if (cells[cell] === 0) cells[cell] = paving;
  sweep(cells, width, height, LEAST_M2 / (cellX * cellY));

  /** Visits every cell within `halfM` of a line, and a bit past its ends. */
  const along = (line: readonly MapPoint[], halfM: number, visit: (cell: number) => void): void => {
    line.slice(1).forEach((to, index) => {
      const from = line[index]!;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length === 0) {
        return;
      }
      // Half a width past either end, so that no wedge is left out at a bend.
      const [ux, uy] = [((to.x - from.x) / length) * halfM, ((to.y - from.y) / length) * halfM];
      const ring = [
        { x: colOf(from.x - ux + uy), y: rowOf(from.y - uy - ux) },
        { x: colOf(to.x + ux + uy), y: rowOf(to.y + uy - ux) },
        { x: colOf(to.x + ux - uy), y: rowOf(to.y + uy + ux) },
        { x: colOf(from.x - ux - uy), y: rowOf(from.y - uy + ux) },
      ];
      fill([ring], width, height, visit);
    });
  };
  const cellAt = (x: number, y: number): number => {
    const col = Math.floor(colOf(x));
    const row = Math.floor(rowOf(y));
    return col >= 0 && col < width && row >= 0 && row < height ? row * width + col : -1;
  };
  const deck = regionOf({ kind: 'pier', detail: 0, rings: [] });
  const forecourt = regions.push({ kind: 'paving', detail: FORECOURT, frame: null }) - 1;
  return {
    perCol,
    perRow,
    width,
    height,
    cells,
    regions,
    fences: null,
    cellAt,
    placeOf: (cell) => ({
      x: survey.minX * horizontalScale + ((cell % width) + 0.5) * cellX,
      y: survey.minY * horizontalScale + (Math.floor(cell / width) + 0.5) * cellY,
    }),
    cover: (rings, visit) => {
      const inCells = rings.map((ring) => ring.map(({ x, y }) => ({ x: colOf(x), y: rowOf(y) })));
      fill(inCells, width, height, visit);
    },
    add: (region) => regions.push(region) - 1,
    isSea(x, y) {
      const cell = cellAt(x, y);
      return cell >= 0 && isWet(cell);
    },
    bridge(line, halfM) {
      along(line, halfM, (cell) => {
        if (isWet(cell)) cells[cell] = deck;
      });
    },
    pave(line, halfM) {
      along(line, halfM, (cell) => {
        if (cells[cell] === 0) cells[cell] = forecourt;
      });
    },
  };
}

/** Visits every cell whose middle is inside an odd number of the rings. */
function fill(
  rings: readonly (readonly MapPoint[])[],
  width: number,
  height: number,
  visit: (cell: number) => void,
): void {
  const crossings = new Map<number, number[]>();
  for (const ring of rings) {
    ring.forEach((from, index) => {
      const to = ring[(index + 1) % ring.length]!;
      const [low, high] = from.y < to.y ? [from, to] : [to, from];
      const first = Math.max(0, Math.ceil(low.y - 0.5));
      const last = Math.min(height - 1, Math.ceil(high.y - 0.5) - 1);
      for (let row = first; row <= last; row += 1) {
        const x = low.x + ((high.x - low.x) * (row + 0.5 - low.y)) / (high.y - low.y);
        const known = crossings.get(row);
        if (known === undefined) {
          crossings.set(row, [x]);
        } else {
          known.push(x);
        }
      }
    });
  }
  for (const [row, xs] of crossings) {
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const last = Math.min(width - 1, Math.ceil(xs[i + 1]! - 0.5) - 1);
      for (let col = Math.max(0, Math.ceil(xs[i]! - 0.5)); col <= last; col += 1) {
        visit(row * width + col);
      }
    }
  }
}

const SEEN = 1;
const SETTLED = 2;

/** Gives every patch of fewer cells than `least` to the neighbour it shares most of its edge with. */
function sweep(cells: Uint16Array, width: number, height: number, least: number): void {
  const state = new Uint8Array(cells.length);
  const besides = (cell: number): readonly number[] => {
    const col = cell % width;
    const near: number[] = [];
    if (col > 0) near.push(cell - 1);
    if (col < width - 1) near.push(cell + 1);
    if (cell >= width) near.push(cell - width);
    if (cell < width * (height - 1)) near.push(cell + width);
    return near;
  };
  for (let start = 0; start < cells.length; start += 1) {
    if (state[start] !== 0) {
      continue;
    }
    const label = cells[start]!;
    const patch = [start];
    const around = new Map<number, number>();
    state[start] = SEEN;
    // Most cells lie beside one that is known to be in a big patch, and are done at once.
    let isBig = false;
    for (let at = 0; at < patch.length && !isBig; at += 1) {
      for (const other of besides(patch[at]!)) {
        if (cells[other] !== label) {
          around.set(cells[other]!, (around.get(cells[other]!) ?? 0) + 1);
        } else if (state[other] === SETTLED) {
          isBig = true;
        } else if (state[other] === 0) {
          state[other] = SEEN;
          patch.push(other);
        }
      }
      isBig ||= patch.length >= least;
    }
    const [[most] = [label]] = [...around].sort(([, a], [, b]) => b - a);
    for (const cell of patch) {
      state[cell] = SETTLED;
      if (!isBig) {
        cells[cell] = most;
      }
    }
  }
}

/** The smallest box round a ring, which for a pitch or a car park is the pitch or the car park. */
export function frameOf(ring: readonly MapPoint[]): Frame | null {
  let best: Frame | null = null;
  ring.forEach((from, index) => {
    const to = ring[(index + 1) % ring.length]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length === 0) {
      return;
    }
    const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
    const along = ring.map(({ x, y }) => x * ux + y * uy);
    const across = ring.map(({ x, y }) => y * ux - x * uy);
    const [fromU, toU] = [Math.min(...along), Math.max(...along)];
    const [fromV, toV] = [Math.min(...across), Math.max(...across)];
    const [sizeU, sizeV] = [toU - fromU, toV - fromV];
    if (best !== null && sizeU * sizeV >= best.longM * best.wideM * 0.999) {
      return;
    }
    best =
      sizeU >= sizeV
        ? {
            x: fromU * ux - fromV * uy,
            y: fromU * uy + fromV * ux,
            ux,
            uy,
            longM: sizeU,
            wideM: sizeV,
          }
        : // Turned a quarter, so that along is still along.
          {
            x: toU * ux - fromV * uy,
            y: toU * uy + fromV * ux,
            ux: -uy,
            uy: ux,
            longM: sizeV,
            wideM: sizeU,
          };
  });
  return best;
}

/** What still counts as the right angle that home stands in, as a cosine. */
const SQUARE = 0.35;
const FOUL_LINE_M = 30;
const ROUNDED_M = 4;

/** Home and the line to first base: the squarest corner between two long straight sides. */
export function homeOf(outline: readonly MapPoint[]): Frame | null {
  const ring = withoutRounding(outline);
  let best: Frame | null = null;
  ring.forEach((home, index) => {
    const sides = [ring[(index + 1) % ring.length]!, ring.at(index - 1)!].map(({ x, y }) => {
      const length = Math.hypot(x - home.x, y - home.y);
      return { x: (x - home.x) / length, y: (y - home.y) / length, length };
    });
    const [a, b] = sides as [(typeof sides)[number], (typeof sides)[number]];
    if (
      Math.abs(a.x * b.x + a.y * b.y) > SQUARE ||
      Math.min(a.length, b.length) < Math.max(FOUL_LINE_M, best?.wideM ?? 0)
    ) {
      return;
    }
    const [first, third] = a.x * b.y - a.y * b.x > 0 ? [a, b] : [b, a];
    // A reflex corner is a dent in the field.
    const inwards = { x: home.x + a.x + b.x, y: home.y + a.y + b.y };
    if (!isIn(ring, inwards)) {
      return;
    }
    const size = Math.min(first.length, third.length);
    best = { x: home.x, y: home.y, ux: first.x, uy: first.y, longM: size, wideM: size };
  });
  return best;
}

/** Straight sides that meet, where the map has the corner between them rounded off. */
function withoutRounding(outline: readonly MapPoint[]): readonly MapPoint[] {
  const ring = [...outline];
  while (ring.length > 4) {
    const away = ring.map(({ x, y }, index) => {
      const from = ring.at(index - 1)!;
      const to = ring[(index + 1) % ring.length]!;
      const area = (to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x);
      return Math.abs(area) / Math.max(1e-6, Math.hypot(to.x - from.x, to.y - from.y));
    });
    const least = Math.min(...away);
    if (least > ROUNDED_M) {
      break;
    }
    ring.splice(away.indexOf(least), 1);
  }
  return ring;
}

function isIn(ring: readonly MapPoint[], { x, y }: MapPoint): boolean {
  return ring.reduce((odd, from, index) => {
    const to = ring[(index + 1) % ring.length]!;
    const crosses =
      from.y > y !== to.y > y && x < from.x + ((to.x - from.x) * (y - from.y)) / (to.y - from.y);
    return crosses ? !odd : odd;
  }, false);
}
