/**
 * Cuts the San Francisco model's land into lawns, squares, car parks, piers and the Bay.
 *
 * The land is squares of a survey about eighty metres wide, each two flat triangles. Every square
 * with more than one thing in it is taken apart along the lines between them and laid down again in
 * the same two planes, so the hills stay exactly as they were and nothing lies over anything else.
 * What is water goes down to the height of the sea, with a quay wall round it.
 *
 * Each piece carries what it is, and on a pitch or a car park where in it each corner lies.
 * `render/sf-ground-shader.ts` draws the rest from that.
 */
import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2, Vector3 } from 'three';

import { FENCE_MARK, FRAME_SPARE_M, LOTS_MARK, YARDS_MARK } from '../render/sf-ground-shader.js';
import { SF_SURFACE } from '../render/sf-shader.js';
import type { LandKind } from './sf-land-use.js';
import { FORECOURT, LOTS, YARDS, type LandMap, type Region } from './sf-land-map.js';
import { heightAt, pointOf, topOf, type Survey } from './sf-land.js';
import type { MapPoint } from './sf-streets.js';
import { LAND } from './sf-surface.js';

/**
 * The lowest any land is. A quay this high over the sea floor can still be climbed, by way of the
 * step `sf-sea.ts` puts at its foot.
 */
export const LAND_FLOOR_M = 0.6;
/** Where the foot of a quay is, which has to be under the water at every distance. */
const QUAY_FOOT_M = -0.5;
/** Of a cell. A line drawn on squares is a stair, and this takes the steps out of it. */
const SLACK = 1.05;
/** The same for the copy that is seen from a few streets away, where two metres are a pixel. */
export const FAR_SLACK = 3.5;
/** Where one ends and another begins behind a front door, under the house, hardly matters. */
const HIDDEN_SLACK = 2;
/** A square that is bent by less than this is flat. */
const BENT_M = 0.02;
/** A fence, and how much of it goes in behind the house it ends at. */
const FENCE_M = 1.8;
const FENCE_IN_M = 0.4;
/** A slit between two houses needs none: it is dark, and nobody fits through. */
const LEAST_FENCE_M = 1.2;
/** One that is only walked against has a post this often, for the grid of heights to find. */
const POST_M = 1.4;
const CM = 100;
const MAX_CM = 65_535;

const KIND: Readonly<Record<LandKind, readonly [kind: number, hex: number]>> = Object.freeze({
  grass: [SF_SURFACE.grass, 0x7c8a4e],
  wood: [SF_SURFACE.wood, 0x6d7446],
  sand: [SF_SURFACE.sand, 0xd2c19a],
  dirt: [SF_SURFACE.dirt, 0x9c8a6e],
  paving: [SF_SURFACE.paving, 0xb9b2a6],
  parking: [SF_SURFACE.parking, 0x6a6a6c],
  play: [SF_SURFACE.play, 0xa8674e],
  pitch: [SF_SURFACE.pitch, 0x74904c],
  water: [SF_SURFACE.ground, 0x4f6f80],
  pond: [SF_SURFACE.pond, 0x4f6f80],
  pier: [SF_SURFACE.pier, 0x9d9484],
});

interface Paint {
  readonly kind: number;
  readonly seed: number;
  readonly color: Color;
}

const PLAIN: Paint = Object.freeze({ kind: SF_SURFACE.ground, seed: 0, color: LAND });

const NOTHING: Region = Object.freeze({ kind: null, detail: 0, frame: null });

/** Gathers the pieces. Corners that are the same are shared later, when the city is cut up. */
class Sheet {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly surface: number[] = [];
  private readonly facade: number[] = [];

  constructor(private readonly horizontalScale: number) {}

  corner(x: number, y: number, z: number, normal: Vector3, paint: Paint, region: Region): void {
    const { frame } = region;
    this.positions.push(x, y, z);
    this.normals.push(normal.x, normal.y, normal.z);
    this.colors.push(
      Math.round(paint.color.r * 255),
      Math.round(paint.color.g * 255),
      Math.round(paint.color.b * 255),
    );
    this.surface.push(paint.kind, paint.seed, 0, 0);
    if (frame === null) {
      const isForecourt = region.kind === 'paving' && region.detail === FORECOURT;
      const isLots = region.kind === null && region.detail === LOTS;
      this.facade.push(0, 0, isForecourt ? 1 : isLots ? LOTS_MARK : 0, 0);
      return;
    }
    const awayX = x * this.horizontalScale - frame.x;
    const awayY = y * this.horizontalScale - frame.y;
    const isYard = region.kind === null && region.detail === YARDS;
    const measured = isYard ? tenths : centimetres;
    this.facade.push(
      measured(awayX * frame.ux + awayY * frame.uy + FRAME_SPARE_M),
      measured(awayY * frame.ux - awayX * frame.uy + FRAME_SPARE_M),
      isYard
        ? YARDS_MARK + halfMetres(frame.wideM)
        : halfMetres(frame.longM) * 256 + halfMetres(frame.wideM),
      0,
    );
  }

  /** A corner of a fence, by how far along it and how high up it is. */
  board(x: number, y: number, z: number, normal: Vector3, alongM: number, highM: number): void {
    this.corner(x, y, z, normal, PLAIN, NOTHING);
    this.facade.splice(-4, 4, tenths(alongM), tenths(highM), FENCE_MARK, 0);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    const count = this.positions.length / 3;
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('color', new BufferAttribute(new Uint8Array(this.colors), 3, true));
    geometry.setAttribute('surface', new BufferAttribute(new Uint8Array(this.surface), 4));
    geometry.setAttribute('facade', new BufferAttribute(new Uint16Array(this.facade), 4));
    geometry.setIndex(
      new BufferAttribute(
        Uint32Array.from({ length: count }, (_, at) => at),
        1,
      ),
    );
    return geometry;
  }
}

function centimetres(metres: number): number {
  return Math.min(MAX_CM, Math.max(0, Math.round(metres * CM)));
}

/** Centimetres again, to the nearest ten: enough for grass and boards, and shorter to write down. */
function tenths(metres: number): number {
  return centimetres(Math.round(metres * 10) / 10);
}

function halfMetres(metres: number): number {
  return Math.min(255, Math.round(metres * 2));
}

/**
 * The land again, in pieces and painted. Leaves the geometry it was given as it was.
 *
 * @param horizontalScale What `x` and `y` are multiplied by to be metres. `z` already is.
 * @param slack How many cells a line may move for the sake of a corner less.
 * @param isWalked For the ground that is measured, not drawn: fences get posts to run into.
 */
export function cutLand(
  terrain: BufferGeometry,
  survey: Survey,
  map: LandMap,
  horizontalScale: number,
  slack = SLACK,
  isWalked = false,
): BufferGeometry {
  const sheet = new Sheet(horizontalScale);
  const paints = map.regions.map(({ kind, detail }, label): Paint => {
    if (kind === null) {
      // Which yard has what in it is picked from the number, so that no two blocks are the same.
      return detail === YARDS ? { ...PLAIN, seed: (label * 37) % 251 } : PLAIN;
    }
    const [code, hex] = KIND[kind];
    return {
      kind: code,
      seed: kind === 'pitch' ? detail : kind === 'parking' ? (label * 37) % 256 : 0,
      color: new Color(hex),
    };
  });
  const isWet = (label: number): boolean => map.regions[label]?.kind === 'water';

  const position = terrain.getAttribute('position');
  const normal = terrain.getAttribute('normal');
  const index = terrain.getIndex()!;
  const topFrom = topOf(terrain);
  const lights: Vector3[] = [];
  const leaning = new Vector3();
  for (let i = 0; i + 2 < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const isTop = corners.map((vertex) => position.getZ(vertex) > topFrom);
    for (const [at, vertex] of corners.entries()) {
      if (isTop[at] === true) {
        const point = pointOf(survey, position.getX(vertex), position.getY(vertex));
        leaning.fromBufferAttribute(normal, vertex);
        if ((lights[point]?.z ?? 0) < leaning.z) {
          lights[point] = leaning.clone();
        }
      }
    }
    // The sides of the slab and its floor, which are all that is left of the old land.
    if (!isTop.every((top) => top)) {
      for (const vertex of corners) {
        leaning.fromBufferAttribute(normal, vertex);
        const at = [position.getX(vertex), position.getY(vertex), position.getZ(vertex)] as const;
        sheet.corner(...at, leaning, PLAIN, map.regions[0]!);
      }
    }
  }

  lightTheRim(lights, survey);

  const flat = new Vector3(0, 0, 1);
  for (let row = 0; row < survey.rows - 1; row += 1) {
    for (let col = 0; col < survey.cols - 1; col += 1) {
      const place = ({ x, y }: MapPoint): MapPoint => ({
        x: survey.minX + (col + x / map.perCol) * survey.stepX,
        y: survey.minY + (row + y / map.perRow) * survey.stepY,
      });
      const at = row * survey.cols + col;
      const [sw, se, nw, ne] = [at, at + 1, at + survey.cols, at + survey.cols + 1] as const;
      const lightAt = ({ x, y }: MapPoint): Vector3 => {
        const [east, north] = [x / map.perCol, y / map.perRow];
        const [side, first, last] = east > north ? [se, 1 - east, north] : [nw, 1 - north, east];
        return new Vector3()
          .addScaledVector(lights[sw] ?? flat, first)
          .addScaledVector(lights[side] ?? flat, 1 - first - last)
          .addScaledVector(lights[ne] ?? flat, last)
          .normalize();
      };
      const { heights } = survey;
      const isBent = Math.abs(heights[sw]! + heights[ne]! - heights[se]! - heights[nw]!) > BENT_M;
      const split = <T extends readonly MapPoint[]>(
        outline: T,
      ): readonly (readonly MapPoint[])[] =>
        isBent ? [side(outline, map, 1), side(outline, map, -1)] : [outline];

      const { pieces, quays, fences } = takeApart(
        squareOf(map, col, row),
        isWet,
        slack,
        (label, other) => map.fences?.between(label, other) ?? false,
        (label, other) => (map.fences?.isHidden(label, other) === true ? HIDDEN_SLACK : 1),
      );
      for (const { label, triangles } of pieces) {
        const wet = isWet(label);
        for (const triangle of triangles) {
          for (const outline of wet ? [triangle] : split(triangle)) {
            for (let i = 2; i < outline.length; i += 1) {
              for (const point of [outline[0]!, outline[i - 1]!, outline[i]!]) {
                const { x, y } = place(point);
                sheet.corner(
                  x,
                  y,
                  wet ? 0 : heightAt(survey, x, y),
                  wet ? flat : lightAt(point),
                  paints[label]!,
                  map.regions[label]!,
                );
              }
            }
          }
        }
      }
      for (const [from, to] of quays) {
        const ends = [place(from), place(to)] as const;
        const run = Math.hypot(ends[1].x - ends[0].x, ends[1].y - ends[0].y);
        // The land is on the left, so the wall looks to the right.
        const out = new Vector3((ends[1].y - ends[0].y) / run, (ends[0].x - ends[1].x) / run, 0);
        for (const [a, b] of bends(from, to, map, isBent)) {
          const [near, far] = [place(a), place(b)];
          const wall = [
            [near, QUAY_FOOT_M],
            [far, QUAY_FOOT_M],
            [far, heightAt(survey, far.x, far.y)],
            [near, heightAt(survey, near.x, near.y)],
          ] as const;
          for (const corner of [0, 1, 2, 0, 2, 3] as const) {
            const [{ x, y }, z] = wall[corner];
            sheet.corner(x, y, z, out, PLAIN, map.regions[0]!);
          }
        }
      }
      const isBuilt = ({ x, y }: MapPoint): boolean => {
        const [cellCol, cellRow] = [col * map.perCol + x, row * map.perRow + y].map(Math.floor);
        return map.fences?.isBuilt(cellRow! * map.width + cellCol!) ?? false;
      };
      for (const edge of fences) {
        for (const [from, to] of bends(...edge, map, isBent)) {
          const [near, far] = [place(from), place(to)];
          const long = Math.hypot(far.x - near.x, far.y - near.y);
          const longM = long * horizontalScale;
          const sides = [1, -1].map(
            (way) =>
              new Vector3(((far.y - near.y) / long) * way, ((near.x - far.x) / long) * way, 0),
          );
          for (const [first, last] of openParts([from, to], longM, isBuilt)) {
            const spans = isWalked ? Math.ceil(((last - first) * longM) / POST_M) : 1;
            const post = (n: number): { x: number; y: number; z: number; alongM: number } => {
              const share = first + ((last - first) * n) / spans;
              const x = near.x + (far.x - near.x) * share;
              const y = near.y + (far.y - near.y) * share;
              return { x, y, z: heightAt(survey, x, y), alongM: share * longM };
            };
            for (let n = 0; n < spans; n += 1) {
              const [a, b] = [post(n), post(n + 1)];
              const wall = [[a, 0], [b, 0], [b, FENCE_M], [a, FENCE_M]] as const; // prettier-ignore
              for (const [light, order] of [
                [sides[0]!, [0, 1, 2, 0, 2, 3]],
                [sides[1]!, [0, 2, 1, 0, 3, 2]],
              ] as const) {
                for (const corner of order) {
                  const [{ x, y, z, alongM }, high] = wall[corner]!;
                  sheet.board(x, y, z + high, light, alongM, high);
                }
              }
            }
          }
        }
      }
    }
  }
  return sheet.build();
}

/** The parts of an edge that no house stands on, as shares of it, a hand longer at either end. */
function openParts(
  [from, to]: readonly [MapPoint, MapPoint],
  longM: number,
  isBuilt: (point: MapPoint) => boolean,
): readonly (readonly [number, number])[] {
  const looks = Math.max(2, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 2));
  const parts: (readonly [number, number])[] = [];
  let begun: number | null = null;
  for (let look = 0; look <= looks; look += 1) {
    const share = (look + 0.5) / looks;
    const isOpen =
      look < looks &&
      !isBuilt({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share });
    if (isOpen) {
      begun ??= look / looks;
    } else if (begun !== null) {
      const end = look / looks;
      if ((end - begun) * longM >= LEAST_FENCE_M) {
        const more = FENCE_IN_M / longM;
        parts.push([Math.max(0, begun - more), Math.min(1, end + more)]);
      }
      begun = null;
    }
  }
  return parts;
}

/** How far a point is on the south east side of the line a square is folded along. */
function foldOf({ x, y }: MapPoint, { perCol, perRow }: LandMap): number {
  return x / perCol - y / perRow;
}

function crossing(a: MapPoint, b: MapPoint, map: LandMap): MapPoint {
  const share = foldOf(a, map) / (foldOf(a, map) - foldOf(b, map));
  return { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
}

/** What of a convex outline is on one side of the fold. */
function side(outline: readonly MapPoint[], map: LandMap, sign: number): readonly MapPoint[] {
  const kept: MapPoint[] = [];
  outline.forEach((point, i) => {
    const next = outline[(i + 1) % outline.length]!;
    const here = foldOf(point, map) * sign;
    const there = foldOf(next, map) * sign;
    if (here >= 0) {
      kept.push(point);
    }
    if (here * there < 0) {
      kept.push(crossing(point, next, map));
    }
  });
  // Touching the fold is not being on both sides of it.
  return kept.some((point) => foldOf(point, map) * sign > 1e-9) ? kept : [];
}

function bends(
  from: MapPoint,
  to: MapPoint,
  map: LandMap,
  isBent: boolean,
): readonly (readonly [MapPoint, MapPoint])[] {
  if (!isBent || foldOf(from, map) * foldOf(to, map) >= 0) {
    return [[from, to]];
  }
  const middle = crossing(from, to, map);
  return [
    [from, middle],
    [middle, to],
  ];
}

/** One square of the survey, in cells. Also answers for the cells just outside of it. */
export interface Square {
  readonly cols: number;
  readonly rows: number;
  /** What a cell is, or -1 off the map. */
  at(col: number, row: number): number;
}

function squareOf(map: LandMap, square: number, line: number): Square {
  const { perCol, perRow, width, height, cells } = map;
  return {
    cols: perCol,
    rows: perRow,
    at(col, row) {
      const x = square * perCol + col;
      const y = line * perRow + row;
      return x < 0 || x >= width || y < 0 || y >= height ? -1 : cells[y * width + x]!;
    },
  };
}

type Triangle = readonly [MapPoint, MapPoint, MapPoint];

export interface Pieces {
  readonly pieces: readonly { readonly label: number; readonly triangles: readonly Triangle[] }[];
  /** The edges with water on their right and land on their left. */
  readonly quays: readonly (readonly [MapPoint, MapPoint])[];
  /** The edges where a fence stands, with what it is round on their left. */
  readonly fences: readonly (readonly [MapPoint, MapPoint])[];
}

/** East, north, west, south: where the next corner is, and the cells on either hand. */
const WAYS = [
  { x: 1, y: 0, leftX: 0, leftY: 0, rightX: 0, rightY: -1 },
  { x: 0, y: 1, leftX: -1, leftY: 0, rightX: 0, rightY: 0 },
  { x: -1, y: 0, leftX: -1, leftY: -1, rightX: -1, rightY: 0 },
  { x: 0, y: -1, leftX: 0, leftY: -1, rightX: -1, rightY: -1 },
] as const;

interface Loop {
  readonly label: number;
  /** Every corner it passes, and the simplified line. */
  readonly raw: readonly MapPoint[];
  readonly line: readonly MapPoint[];
  readonly area: number;
  /** The middle of a cell just inside. */
  readonly inside: MapPoint;
}

/** Simplified as far as asked, then this much of it, until nothing is left out. */
const CAREFUL = [1, 0.5, 0.25, 0] as const;
/** Cells. Less than this amiss is a sliver along a line, and rounding. */
const HOLE_CELLS = 0.05;

/**
 * How many cells have no triangle over their middle, and how much the areas are out. A line that
 * lies on the wrong side of another leaves a hole here and covers as much twice over there, so the
 * area alone does not tell.
 */
function amiss({ pieces }: Pieces, { cols, rows, at }: Square): number {
  const isCovered = new Uint8Array(cols * rows);
  let area = 0;
  for (const { triangles } of pieces) {
    for (const [a, b, c] of triangles) {
      const twice = turnOf(a, b, c);
      area += twice / 2;
      const [minX, maxX] = [Math.min(a.x, b.x, c.x), Math.max(a.x, b.x, c.x)];
      const [minY, maxY] = [Math.min(a.y, b.y, c.y), Math.max(a.y, b.y, c.y)];
      for (let row = Math.max(0, Math.floor(minY)); row < Math.min(rows, maxY); row += 1) {
        for (let col = Math.max(0, Math.floor(minX)); col < Math.min(cols, maxX); col += 1) {
          const middle = { x: col + 0.5, y: row + 0.5 };
          const turns = [turnOf(a, b, middle), turnOf(b, c, middle), turnOf(c, a, middle)];
          if (turns.every((turn) => turn * Math.sign(twice) > -1e-6)) {
            isCovered[row * cols + col] = 1;
          }
        }
      }
    }
  }
  let whole = 0;
  let bare = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (at(col, row) < 0) {
        continue;
      }
      whole += 1;
      bare += 1 - isCovered[row * cols + col]!;
    }
  }
  return bare + Math.abs(area - whole);
}

/**
 * Turns the cells of a square into triangles, a set for each region, with no hole between them.
 *
 * A line that is made plainer can end up on the wrong side of another one that it runs beside. A
 * region with such an outline comes apart into fewer triangles than it should, or too many, and the
 * sea showed through the car parks of Mission Bay. The whole square is then taken more carefully, so
 * that its regions still share every corner.
 */
export function takeApart(
  square: Square,
  isWet: (label: number) => boolean,
  slack = SLACK,
  isFenced: (label: number, other: number) => boolean = () => false,
  /** How many times the slack a line between two regions has. The same whichever comes first. */
  looseness: (label: number, other: number) => number = () => 1,
): Pieces {
  let best: Pieces | null = null;
  let left = Infinity;
  for (const care of CAREFUL) {
    const pieces = takenApart(square, isWet, slack * care, isFenced, looseness);
    const missing = amiss(pieces, square);
    if (missing < left) {
      [best, left] = [pieces, missing];
    }
    if (left < HOLE_CELLS) {
      break;
    }
  }
  return best!;
}

/**
 * Follows the line round each region with the region on its left. Where three meet, or something
 * meets the edge of the square, is a fixed point; between those a line is simplified from the same
 * end whichever region asks, so that two neighbours share every corner. Changes along the edge of
 * the square on the other side of it are fixed points as well, for the same reason.
 */
function takenApart(
  square: Square,
  isWet: (label: number) => boolean,
  slack: number,
  isFenced: (label: number, other: number) => boolean,
  looseness: (label: number, other: number) => number,
): Pieces {
  const { cols, rows } = square;
  const inside = (col: number, row: number): number =>
    col < 0 || col >= cols || row < 0 || row >= rows ? -1 : square.at(col, row);
  const leftOf = (x: number, y: number, way: number): number => {
    const { leftX, leftY, rightX, rightY } = WAYS[way]!;
    const left = inside(x + leftX, y + leftY);
    return left === inside(x + rightX, y + rightY) ? -1 : left;
  };
  const isFixed = (x: number, y: number): boolean => {
    const onSide = x === 0 || x === cols;
    const onEnd = y === 0 || y === rows;
    if (onSide && onEnd) {
      return true;
    }
    if (onSide) {
      const out = x === 0 ? -1 : cols;
      const own = x === 0 ? 0 : cols - 1;
      return (
        square.at(out, y) !== square.at(out, y - 1) || square.at(own, y) !== square.at(own, y - 1)
      );
    }
    if (onEnd) {
      const out = y === 0 ? -1 : rows;
      const own = y === 0 ? 0 : rows - 1;
      return (
        square.at(x, out) !== square.at(x - 1, out) || square.at(x, own) !== square.at(x - 1, own)
      );
    }
    const [sw, se, nw, ne] = [
      square.at(x - 1, y - 1),
      square.at(x, y - 1),
      square.at(x - 1, y),
      square.at(x, y),
    ];
    const lines = [sw !== se, se !== ne, ne !== nw, nw !== sw];
    return lines.filter((line) => line).length > 2;
  };

  const loops: Loop[] = [];
  const quays: (readonly [MapPoint, MapPoint])[] = [];
  const fences: (readonly [MapPoint, MapPoint])[] = [];
  const used = new Uint8Array((cols + 1) * (rows + 1) * 4);
  for (let startY = 0; startY <= rows; startY += 1) {
    for (let startX = 0; startX <= cols; startX += 1) {
      for (let startWay = 0; startWay < 4; startWay += 1) {
        const label = leftOf(startX, startY, startWay);
        if (label < 0 || used[(startY * (cols + 1) + startX) * 4 + startWay] === 1) {
          continue;
        }
        const raw: MapPoint[] = [];
        const rights: number[] = [];
        let [x, y, way] = [startX, startY, startWay];
        do {
          const { x: dx, y: dy, rightX, rightY } = WAYS[way]!;
          used[(y * (cols + 1) + x) * 4 + way] = 1;
          raw.push({ x, y });
          rights.push(square.at(x + rightX, y + rightY));
          x += dx;
          y += dy;
          // Left first: two cells that only touch at a corner are two patches.
          way = [way + 1, way, way + 3]
            .map((to) => to % 4)
            .find((to) => leftOf(x, y, to) === label)!;
        } while (x !== startX || y !== startY || way !== startWay);

        // Where the region on the right changes is a fixed point, so there is one to every line.
        const line = simplified(raw, isFixed, ({ at }) => {
          const other = rights[at]!;
          return other < 0 ? slack : slack * looseness(label, other);
        });
        if (!isWet(label)) {
          line.forEach((from, i) => {
            const to = line[(i + 1) % line.length]!;
            const other = rights[from.at]!;
            if (isWet(other)) {
              quays.push([from, to]);
            } else if (other >= 0 && other !== label && isFenced(label, other)) {
              fences.push([from, to]);
            }
          });
        }
        const first = WAYS[startWay]!;
        loops.push({
          label,
          raw,
          line,
          area: areaOf(raw),
          inside: { x: startX + first.leftX + 0.5, y: startY + first.leftY + 0.5 },
        });
      }
    }
  }

  const pieces = loops
    .filter(({ area }) => area > 0)
    .map((outer) => ({ outer, holes: [] as Loop[] }));
  for (const hole of loops) {
    if (hole.area < 0) {
      const around = pieces
        .filter(({ outer }) => outer.label === hole.label && isInside(hole.inside, outer.raw))
        .sort((a, b) => a.outer.area - b.outer.area);
      around[0]?.holes.push(hole);
    }
  }
  return {
    pieces: pieces.map(({ outer, holes }) => ({
      label: outer.label,
      triangles: trianglesOf(
        outer.line,
        holes.map(({ line }) => line),
      ),
    })),
    quays,
    fences,
  };
}

/** A corner that stayed, and which of the raw ones it was. */
interface Kept extends MapPoint {
  readonly at: number;
}

function simplified(
  raw: readonly MapPoint[],
  isFixed: (x: number, y: number) => boolean,
  /** By the step a line starts with, seen from the region it goes round. */
  slackFrom: (step: Kept) => number,
): readonly Kept[] {
  const points = raw.map((point, at): Kept => ({ ...point, at }));
  let fixed = points.filter(({ x, y }) => isFixed(x, y));
  if (fixed.length < 2) {
    // An island: from its lowest corner, or the one that is fixed, to the one farthest from it.
    const from = fixed[0] ?? points.reduce((best, point) => (isBefore(point, best) ? point : best));
    const away = ({ x, y }: MapPoint): number => (x - from.x) ** 2 + (y - from.y) ** 2;
    const to = points.reduce((best, point) =>
      away(point) > away(best) || (away(point) === away(best) && isBefore(point, best))
        ? point
        : best,
    );
    fixed = [from, to].sort((a, b) => a.at - b.at);
  }
  return fixed.flatMap((from, i) => {
    const to = fixed[(i + 1) % fixed.length]!;
    const arc: Kept[] = [];
    for (let at = from.at; ; at = (at + 1) % points.length) {
      arc.push(points[at]!);
      if (at === to.at && arc.length > 1) {
        break;
      }
    }
    // Always from the same end, or the region on the other side would keep other corners.
    const isTurned = isBefore(to, from);
    const kept = plainer(isTurned ? [...arc].reverse() : arc, slackFrom(from));
    return (isTurned ? [...kept].reverse() : kept).slice(0, -1);
  });
}

function isBefore(a: MapPoint, b: MapPoint): boolean {
  return a.y < b.y || (a.y === b.y && a.x < b.x);
}

function plainer(line: readonly Kept[], slack: number): readonly Kept[] {
  const first = line[0]!;
  const last = line[line.length - 1]!;
  const length = Math.hypot(last.x - first.x, last.y - first.y);
  let worst = 0;
  let at = 0;
  line.forEach((point, i) => {
    const away =
      length === 0
        ? Math.hypot(point.x - first.x, point.y - first.y)
        : Math.abs(turnOf(first, last, point)) / length;
    if (away > worst) {
      worst = away;
      at = i;
    }
  });
  return worst <= slack
    ? [first, last]
    : [...plainer(line.slice(0, at + 1), slack).slice(0, -1), ...plainer(line.slice(at), slack)];
}

/** Twice the area, and positive if they run anticlockwise. */
function turnOf(a: MapPoint, b: MapPoint, c: MapPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
}

function areaOf(ring: readonly MapPoint[]): number {
  return ring.reduce((sum, { x, y }, i) => {
    const next = ring[(i + 1) % ring.length]!;
    return sum + (x * next.y - next.x * y) / 2;
  }, 0);
}

function isInside({ x, y }: MapPoint, ring: readonly MapPoint[]): boolean {
  let odd = false;
  ring.forEach((from, i) => {
    const to = ring[(i + 1) % ring.length]!;
    if (
      from.y > y !== to.y > y &&
      x < from.x + ((to.x - from.x) * (y - from.y)) / (to.y - from.y)
    ) {
      odd = !odd;
    }
  });
  return odd;
}

function trianglesOf(
  outer: readonly MapPoint[],
  holes: readonly (readonly MapPoint[])[],
): readonly Triangle[] {
  if (outer.length < 3) {
    return [];
  }
  const rings = [outer, ...holes.filter((hole) => hole.length > 2)];
  const [contour, ...inner] = rings.map((ring) => ring.map(({ x, y }) => new Vector2(x, y)));
  const points = rings.flat();
  return ShapeUtils.triangulateShape(contour!, inner).flatMap((corners) => {
    const [a, b, c] = corners.map((corner) => points[corner]!) as [MapPoint, MapPoint, MapPoint];
    const area = turnOf(a, b, c);
    return area === 0 ? [] : withCorners(area > 0 ? [a, b, c] : [a, c, b], points);
  });
}

/**
 * Cuts a triangle at every corner that lies on one of its edges.
 *
 * The triangulation leaves out what is on a straight line, but the piece across that line may have
 * a corner there, and after rounding a point of light shows between the two.
 */
function withCorners(triangle: Triangle, points: readonly MapPoint[]): readonly Triangle[] {
  for (const [from, to, other] of [
    triangle,
    [triangle[1], triangle[2], triangle[0]],
    [triangle[2], triangle[0], triangle[1]],
  ] as const) {
    const run = (to.x - from.x) ** 2 + (to.y - from.y) ** 2;
    const between = points.find((point) => {
      const along = (point.x - from.x) * (to.x - from.x) + (point.y - from.y) * (to.y - from.y);
      return along > 1e-6 && along < run - 1e-6 && turnOf(from, to, point) === 0;
    });
    if (between !== undefined) {
      return [
        ...withCorners([from, between, other], points),
        ...withCorners([between, to, other], points),
      ];
    }
  }
  return [triangle];
}

/** How far under the ground a wall ends, and how often along it the ground is asked for. */
const FOOTING_M = 0.4;
const ASKED_M = 3;

/**
 * Lets down to the ground the foot of every wall that ends over it. The model's houses are flat
 * underneath, and where the land was moved or falls away below one it stood in the air: people
 * looked through under the block at Fulton and Hyde.
 */
export function groundWalls(
  buildings: readonly BufferGeometry[],
  survey: Survey,
  horizontalScale: number,
): void {
  for (const building of buildings) {
    const position = building.getAttribute('position');
    const index = building.getIndex();
    if (index === null) continue;
    const nameOf = (vertex: number): string =>
      `${position.getX(vertex)},${position.getY(vertex)},${position.getZ(vertex)}`;
    const feet = new Map<string, number>();
    for (let i = 0; i + 2 < index.count; i += 3) {
      const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const;
      const top = Math.max(...corners.map((vertex) => position.getZ(vertex)));
      const [from, to] = corners.filter((vertex) => position.getZ(vertex) < top - 0.01);
      if (from === undefined || to === undefined) continue;
      const [x0, y0, z0] = [position.getX(from), position.getY(from), position.getZ(from)];
      const [dx, dy, dz] = [position.getX(to) - x0, position.getY(to) - y0, position.getZ(to) - z0];
      const looks = Math.max(1, Math.ceil((Math.hypot(dx, dy) * horizontalScale) / ASKED_M));
      let gap = 0;
      for (let look = 0; look <= looks; look += 1) {
        const share = look / looks;
        const land = heightAt(survey, x0 + dx * share, y0 + dy * share);
        gap = Math.max(gap, z0 + dz * share - land);
      }
      if (gap <= 0) continue;
      for (const vertex of [from, to]) {
        const foot = position.getZ(vertex) - gap - FOOTING_M;
        const name = nameOf(vertex);
        feet.set(name, Math.min(feet.get(name) ?? Infinity, foot));
      }
    }
    if (feet.size === 0) continue;
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      const foot = feet.get(nameOf(vertex));
      if (foot !== undefined) position.setZ(vertex, foot);
    }
  }
}

/** Lets down into the water the foot of every wall that stands in it. */
export function sinkWalls(
  buildings: readonly BufferGeometry[],
  map: LandMap,
  horizontalScale: number,
): void {
  for (const building of buildings) {
    const position = building.getAttribute('position');
    const index = building.getIndex();
    for (let i = 0; index !== null && i + 2 < index.count; i += 3) {
      const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      const top = Math.max(...corners.map((vertex) => position.getZ(vertex)));
      for (const vertex of corners) {
        const z = position.getZ(vertex);
        const isFoot = z < top - 0.01 && z > QUAY_FOOT_M;
        const [x, y] = [position.getX(vertex), position.getY(vertex)];
        if (isFoot && map.isSea(x * horizontalScale, y * horizontalScale)) {
          position.setZ(vertex, QUAY_FOOT_M);
        }
      }
    }
  }
}

/**
 * The points round the outside lean over the sides of the slab, and would draw a dark line of
 * shade round the model. They take the light of the point beside them instead.
 */
function lightTheRim(lights: Vector3[], { rows, cols }: Survey): void {
  const inside = (at: number, count: number): number => Math.min(Math.max(at, 1), count - 2);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const beside = inside(row, rows) * cols + inside(col, cols);
      const light = lights[beside];
      if (beside !== row * cols + col && light !== undefined) {
        lights[row * cols + col] = light.clone();
      }
    }
  }
}
