/**
 * One plan of every street round the model, joined to the streets that are there already.
 *
 * Planned whole, because a street's width and where it lies come from all it runs past, and then
 * laid a block of squares at a time: see `block.ts`.
 */
import type { BufferGeometry } from 'three';

import type { LandShape } from '../../world/sf-land-use.js';
import { clearanceOf } from '../../world/sf-roads.js';
import { openWater } from '../../world/sf-source.js';
import {
  planStreets,
  type MapPoint,
  type Street,
  type StreetPlan,
} from '../../world/sf-streets.js';
import type { Way } from '../../world/sf-ways.js';
import { isAtArea } from '../areas/index.js';
import { DISTRICT_BOX, isInBox, MODEL_BOX, OUTER_BOX, type Box } from '../ground.js';
import type { Outline } from './clip.js';
import { grown, type Frame } from './frame.js';

/** Where a street of the model or the quarter leaves off, from `content/osm/outer-seams.json`. */
export interface Anchor {
  readonly x: number;
  readonly z: number;
  /** The way it runs there. */
  readonly ux: number;
  readonly uz: number;
  readonly halfM: number;
  readonly pavementM: number;
  readonly footpath: boolean;
  /** It stops here, short of the edge, and what is between is ours to lay. */
  readonly isEnd?: boolean;
}

/** A straight bit of a street of the model near its edge: from, to, and half its width. */
export type Driven = readonly [number, number, number, number, number];

/** A bit of street over the edge of the model, up to where the model's own begins. */
export interface Apron {
  readonly street: Street;
  readonly within: Outline;
  /** Where it comes over the edge. */
  readonly from: Spot;
}

export interface OuterPlan extends StreetPlan {
  readonly aprons: readonly Apron[];
  /** How many of the anchors have a street of ours to them. */
  readonly joined: number;
}

/** Ways are followed this far into what is not ours, to find the junctions there. */
const INWARDS_M = 130;
const REACH_M = 11;
/** How far from an anchor our streets are bent towards it. */
const BEND_M = 75;
const HOLD_M = 6;
const STEP_M = 9;
/** Ours may be made this much wider than the houses would have it, to match its neighbour. */
const WIDEN_M = 0.9;
const SEA_CELL_M = 4;
/** A street is led this far into the model to find another, a step at a time. */
export const LED_M = 80;
const WALK_M = 0.5;
const BY_EDGE_M = 25;
/** And one of the model's this far out of it. */
const ON_M = 24;
/** One that is beside the edge for less than this only crosses it. */
const ALONG_M = 20;

/** A path has got somewhere when it ends this near a street, a door or the edge of the ground. */
const MEET_M = 2.5;
const DOOR_M = 4;
const EDGE_M = 40;
const SHORE = Object.freeze([
  [12, 0],
  [-12, 0],
  [0, 12],
  [0, -12],
] as const);
/** Longer than this it is a trail, and was worth the walk. The map draws many a one in pieces. */
const TRAIL_M = 160;
const STRAY_CELL_M = 32;

const lengthOf = (x: number, y: number): number => Math.hypot(x, y);

export function planOuter(
  ways: readonly Way[],
  shapes: readonly LandShape[],
  roofs: BufferGeometry,
  anchors: readonly Anchor[],
  frame: Frame,
  driven: readonly Driven[],
): OuterPlan {
  const { horizontalScale } = frame.placement;
  const near = grown(OUTER_BOX, 24);
  const mine = ways.flatMap((way) => cutTo(way, near, frame)).filter((way) => isOurs(way, frame));
  const isSea = openWater(mine, seaOf(shapes, frame));
  const box = outlineOf(grown(OUTER_BOX, 40), frame, 1 / horizontalScale);
  const clearanceM = clearanceOf(
    [roofs],
    { min: { x: box.minX, y: box.minY }, max: { x: box.maxX, y: box.maxY } },
    horizontalScale,
  );
  const plan = planStreets(mine, (x, y) =>
    isSea(x, y) ? 0 : clearanceM(x / horizontalScale, y / horizontalScale),
  );
  const isDone = (at: MapPoint): boolean => {
    const place = frame.toWorld(at);
    return (
      isAtArea(place.x, place.z) ||
      !isInBox(grown(OUTER_BOX, -EDGE_M), place.x, place.z) ||
      [MODEL_BOX, DISTRICT_BOX].some((box) => isInBox(grown(box, EDGE_M), place.x, place.z)) ||
      clearanceM(at.x / horizontalScale, at.y / horizontalScale) < DOOR_M ||
      SHORE.some(([x, y]) => isSea(at.x + x, at.y + y))
    );
  };
  const streets = withoutStrays(plan.streets, isDone);
  const whole = joined({ ...plan, streets }, anchors, frame);
  return {
    ...whole,
    aprons: [
      ...whole.aprons,
      ...reaching(whole, frame, driven),
      ...carriedOn(whole, anchors, frame, driven),
      ...beside(whole, frame, driven),
    ],
  };
}

/**
 * Drops the bits of path that lead nowhere: what is left of one where a house or a street was in
 * its way. A long one may end where it likes, at a view for one.
 *
 * @param isDone Whether a path has somewhere to end at a point, other than another path or street.
 */
export function withoutStrays(
  streets: readonly Street[],
  isDone: (at: MapPoint) => boolean,
): readonly Street[] {
  let kept = streets;
  for (;;) {
    const cells = new Map<string, { from: MapPoint; to: MapPoint; street: Street }[]>();
    const cellOf = (value: number): number => Math.floor(value / STRAY_CELL_M);
    for (const street of kept) {
      const reach = street.halfM + street.pavementM + MEET_M;
      street.points.slice(1).forEach((to, index) => {
        const from = street.points[index]!;
        for (
          let col = cellOf(Math.min(from.x, to.x) - reach);
          col <= cellOf(Math.max(from.x, to.x) + reach);
          col += 1
        ) {
          // prettier-ignore
          for (let row = cellOf(Math.min(from.y, to.y) - reach); row <= cellOf(Math.max(from.y, to.y) + reach); row += 1) { // prettier-ignore
            const key = `${String(col)},${String(row)}`;
            const cell = cells.get(key) ?? [];
            cell.push({ from, to, street });
            cells.set(key, cell);
          }
        }
      });
    }
    const metAt = (at: MapPoint, own: Street): ReadonlySet<Street> =>
      new Set(
        (cells.get(`${String(cellOf(at.x))},${String(cellOf(at.y))}`) ?? [])
          .filter(
            ({ from, to, street }) =>
              street !== own && awayFrom(at, from, to) < street.halfM + street.pavementM + MEET_M,
          )
          .map(({ street }) => street),
      );
    const isMet = (at: MapPoint, own: Street): boolean => metAt(at, own).size > 0;
    /** How far one can go on from a path that goes on as another, and that as the next. */
    const goneOnM = (street: Street): number => {
      const walked = new Set([street]);
      let allM = lengthM(street);
      for (const end of endsOf(street)) {
        let [own, at] = [street, end];
        while (allM <= TRAIL_M) {
          const [next, ...others] = [...metAt(at, own)].filter((it) => !walked.has(it));
          if (next?.footpath !== true || others.length > 0) break;
          const [first, last] = endsOf(next);
          const [near, far] = isBy(at, first) ? [first, last] : [last, first];
          if (!isBy(at, near)) break;
          walked.add(next);
          allM += lengthM(next);
          [own, at] = [next, far];
        }
      }
      return allM;
    };
    const left = kept.filter((street) => {
      if (!street.footpath) return true;
      return (
        endsOf(street).every((at) => isDone(at) || isMet(at, street)) || goneOnM(street) > TRAIL_M
      );
    });
    if (left.length === kept.length) {
      return kept;
    }
    kept = left;
  }
}

const endsOf = ({ points }: Street): readonly [MapPoint, MapPoint] => [points[0]!, points.at(-1)!];
const isBy = (at: MapPoint, end: MapPoint): boolean =>
  lengthOf(at.x - end.x, at.y - end.y) < MEET_M * 2;
const lengthM = ({ points }: Street): number =>
  points.slice(1).reduce((sum, to, n) => sum + lengthOf(to.x - points[n]!.x, to.y - points[n]!.y), 0); // prettier-ignore

function awayFrom(at: MapPoint, from: MapPoint, to: MapPoint): number {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const along = ((at.x - from.x) * dx + (at.y - from.y) * dy) / (dx * dx + dy * dy || 1);
  const share = Math.min(1, Math.max(0, along));
  return lengthOf(from.x + dx * share - at.x, from.y + dy * share - at.y);
}

/** A box of the game in the planner's metres, or in the model's units with a scale. */
export function outlineOf(box: Box, frame: Frame, scale = 1): Outline {
  const from = frame.toMap({ x: box.minX, z: box.maxZ });
  const to = frame.toMap({ x: box.maxX, z: box.minZ });
  return {
    minX: from.x * scale,
    maxX: to.x * scale,
    minY: from.y * scale,
    maxY: to.y * scale,
  };
}

const isWithin = ({ minX, maxX, minY, maxY }: Outline, { x, y }: MapPoint): boolean =>
  x >= minX && x <= maxX && y >= minY && y <= maxY;

/** The stretches of a way that are inside a box, ended on its edge. */
function cutTo(way: Way, box: Box, frame: Frame): readonly Way[] {
  const outline = outlineOf(box, frame);
  if (way.points.every((point) => isWithin(outline, point))) {
    return [way];
  }
  const runs: MapPoint[][] = [];
  let run: MapPoint[] = [];
  way.points.forEach((to, at) => {
    const from = way.points[at - 1];
    if (from !== undefined) {
      let [start, end] = [0, 1];
      for (const [d, off] of [
        [to.x - from.x, from.x - outline.minX],
        [from.x - to.x, outline.maxX - from.x],
        [to.y - from.y, from.y - outline.minY],
        [from.y - to.y, outline.maxY - from.y],
      ] as const) {
        if (d === 0 ? off < 0 : false) {
          end = -1;
        } else if (d > 0) {
          start = Math.max(start, -off / d);
        } else if (d < 0) {
          end = Math.min(end, off / -d);
        }
      }
      const at2 = (share: number): MapPoint => ({
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share,
      });
      if (start < end) {
        if (run.length === 0) {
          run.push(start === 0 ? from : at2(start));
        }
        run.push(end === 1 ? to : at2(end));
      }
      if (end < 1 && run.length > 0) {
        runs.push(run);
        run = [];
      }
    }
  });
  if (run.length > 1) {
    runs.push(run);
  }
  return runs.filter((points) => points.length > 1).map((points) => ({ ...way, points }));
}

/** Any of it on our ground, or near enough to it to matter there. */
function isOurs({ points }: Way, frame: Frame): boolean {
  const others = [MODEL_BOX, DISTRICT_BOX].map((box) => outlineOf(grown(box, -INWARDS_M), frame));
  return !others.some((box) => points.every((point) => isWithin(box, point)));
}

/** The sea and the lakes, less the piers that stand in them, on a raster. */
function seaOf(shapes: readonly LandShape[], frame: Frame): (x: number, y: number) => boolean {
  const { minX, maxX, minY, maxY } = outlineOf(grown(OUTER_BOX, 60), frame);
  const cols = Math.ceil((maxX - minX) / SEA_CELL_M);
  const rows = Math.ceil((maxY - minY) / SEA_CELL_M);
  const wet = new Uint8Array(cols * rows);
  for (const [kind, value] of [
    ['water', 1],
    ['pier', 0],
  ] as const) {
    for (const shape of shapes) {
      if (shape.kind === kind) {
        for (let row = 0; row < rows; row += 1) {
          const y = minY + (row + 0.5) * SEA_CELL_M;
          const hits: number[] = [];
          for (const ring of shape.rings) {
            ring.forEach((to, at) => {
              const from = ring.at(at - 1)!;
              if (from.y > y !== to.y > y) {
                hits.push(from.x + ((y - from.y) / (to.y - from.y)) * (to.x - from.x));
              }
            });
          }
          hits.sort((a, b) => a - b);
          for (let n = 0; n + 1 < hits.length; n += 2) {
            const first = Math.max(0, Math.ceil((hits[n]! - minX) / SEA_CELL_M - 0.5));
            const last = Math.min(cols - 1, Math.floor((hits[n + 1]! - minX) / SEA_CELL_M - 0.5));
            wet.fill(value, row * cols + first, row * cols + Math.max(first, last + 1));
          }
        }
      }
    }
  }
  return (x, y) => {
    const col = Math.floor((x - minX) / SEA_CELL_M);
    const row = Math.floor((y - minY) / SEA_CELL_M);
    return col < 0 || col >= cols || row < 0 || row >= rows || wet[row * cols + col] === 1;
  };
}

interface Pull {
  readonly at: MapPoint;
  readonly by: MapPoint;
}

/** Moves the ends of our streets onto the ends of theirs, and all that meets there with them. */
function joined(plan: StreetPlan, anchors: readonly Anchor[], frame: Frame): OuterPlan {
  const pulls: Pull[] = [];
  const widths = new Map<Street, Anchor>();
  const ends: { readonly street: Street; readonly anchor: Anchor }[] = [];
  // One that never leaves the model is the model's to draw, and leads nowhere here.
  const leaving = plan.streets.filter(({ points }) =>
    points.some((point) => {
      const { x, z } = frame.toWorld(point);
      return !isInBox(MODEL_BOX, x, z);
    }),
  );
  for (const anchor of anchors) {
    const at = frame.toMap(anchor);
    let best: { street: Street; to: MapPoint; away: number } | null = null;
    for (const street of leaving) {
      if (street.footpath !== anchor.footpath) {
        continue;
      }
      street.points.slice(1).forEach((to, index) => {
        const from = street.points[index]!;
        const [dx, dy] = [to.x - from.x, to.y - from.y];
        const long = lengthOf(dx, dy) || 1;
        if (Math.abs((dx * anchor.ux - dy * anchor.uz) / long) < 0.86) {
          return;
        }
        const along = ((at.x - from.x) * dx + (at.y - from.y) * dy) / (long * long);
        const share = Math.min(1, Math.max(0, along));
        const there = { x: from.x + dx * share, y: from.y + dy * share };
        const away = lengthOf(there.x - at.x, there.y - at.y);
        if (away < (best?.away ?? REACH_M)) {
          best = { street, to: there, away };
        }
      });
    }
    const found = best as { street: Street; to: MapPoint } | null;
    if (found === null) {
      continue;
    }
    pulls.push({ at: found.to, by: { x: at.x - found.to.x, y: at.y - found.to.y } });
    if (!widths.has(found.street)) {
      widths.set(found.street, anchor);
    }
    if (anchor.isEnd === true) {
      ends.push({ street: found.street, anchor });
    }
  }

  const bent = (point: MapPoint): MapPoint => {
    let [x, y, all] = [0, 0, 0];
    for (const { at, by } of pulls) {
      const away = lengthOf(point.x - at.x, point.y - at.y);
      if (away < BEND_M) {
        const t = Math.min(1, Math.max(0, (away - HOLD_M) / (BEND_M - HOLD_M)));
        const share = 1 - t * t * (3 - 2 * t);
        x += by.x * share;
        y += by.y * share;
        all += share;
      }
    }
    const most = Math.max(1, all);
    return all === 0 ? point : { ...point, x: point.x + x / most, y: point.y + y / most };
  };
  const isPulled = (from: MapPoint, to: MapPoint): boolean => {
    const long = lengthOf(to.x - from.x, to.y - from.y);
    return pulls.some(
      ({ at }) =>
        lengthOf(at.x - from.x, at.y - from.y) + lengthOf(at.x - to.x, at.y - to.y) <
        long + BEND_M * 2,
    );
  };
  const bend = (points: readonly MapPoint[]): readonly MapPoint[] =>
    points.flatMap((to, index) => {
      const from = points[index - 1];
      if (from === undefined || !isPulled(from, to)) {
        return [bent(to)];
      }
      const steps = Math.ceil(lengthOf(to.x - from.x, to.y - from.y) / STEP_M);
      return Array.from({ length: steps }, (_, step) =>
        bent({
          x: from.x + ((to.x - from.x) * (step + 1)) / steps,
          y: from.y + ((to.y - from.y) * (step + 1)) / steps,
        }),
      );
    });
  const moved = new Map<Street, Street>();
  for (const street of plan.streets) {
    const wide = widths.get(street);
    const halfM = wide === undefined ? street.halfM : Math.min(wide.halfM, street.halfM + WIDEN_M);
    const room = street.halfM + street.pavementM + 0.4;
    const pavementM =
      wide === undefined || street.pavementM === 0
        ? street.pavementM
        : Math.max(1.2, Math.min(wide.pavementM, room - halfM));
    moved.set(street, { ...street, points: bend(street.points), halfM, pavementM });
  }
  return {
    streets: plan.streets.map((street) => moved.get(street)!),
    corners: plan.corners.map(({ corner, from, to }) => ({
      corner: bent(corner),
      from: bent(from),
      to: bent(to),
    })),
    aprons: ends.map(({ street, anchor }) => ({
      street: moved.get(street)!,
      within: outlineOf(apronOf(anchor), frame),
      from: anchor,
    })),
    joined: pulls.length,
  };
}

/** Whether a spot is on the tar of one of these, which begin and end square. */
function isOnTar(driven: readonly Driven[], { x, z }: Spot): boolean {
  return driven.some(([ax, az, bx, bz, halfM]) => {
    const [dx, dz] = [bx - ax, bz - az];
    const share = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
    return (
      share >= 0 && share <= 1 && lengthOf(ax + dx * share - x, az + dz * share - z) < halfM - 1
    );
  });
}

/** Whether a street this wide that ends at a spot touches one of these. */
function isBesideTar(driven: readonly Driven[], { x, z }: Spot, halfM: number): boolean {
  return driven.some(([ax, az, bx, bz, otherM]) => {
    const away = awayFrom({ x, y: z }, { x: ax, y: az }, { x: bx, y: bz });
    return away < halfM + otherM;
  });
}

/**
 * A street of the model that stops short of another, inside the edge, where we have none to meet it:
 * the bit between is laid straight on. The one it was cut off from is ours, or the model's own.
 */
function carriedOn(
  plan: OuterPlan,
  anchors: readonly Anchor[],
  frame: Frame,
  driven: readonly Driven[],
): readonly Apron[] {
  const ours = plan.streets
    .filter(({ footpath }) => !footpath)
    .flatMap(({ points, halfM }) => {
      const line = points.map((point) => frame.toWorld(point));
      return line.slice(1).map((to, n): Driven => [line[n]!.x, line[n]!.z, to.x, to.z, halfM]);
    });
  const template = plan.streets.find(({ footpath, pavementM }) => !footpath && pavementM > 0)!;
  return anchors.flatMap((anchor) => {
    const { x, z, ux, uz, halfM, pavementM } = anchor;
    if (anchor.isEnd !== true || anchor.footpath) return [];
    const on = (byM: number): Spot => ({ x: x + ux * byM, z: z + uz * byM });
    const isMet = (byM: number): boolean => isOnTar(ours, on(byM)) || isOnTar(driven, on(byM));
    if (isMet(1)) return [];
    const met = Array.from({ length: 2 * ON_M }, (_, n) => 1 + n * WALK_M).find(isMet);
    if (met === undefined) return [];
    const [from, to] = [on(-1), on(met + 1)];
    const street: Street = {
      ...template,
      points: [frame.toMap(from), frame.toMap(to)],
      halfM,
      pavementM,
      oneWay: false,
      traffic: null,
      start: null,
      end: null,
    };
    const wide = halfM + pavementM + 1;
    const box = {
      minX: Math.min(from.x, to.x) - wide,
      maxX: Math.max(from.x, to.x) + wide,
      minZ: Math.min(from.z, to.z) - wide,
      maxZ: Math.max(from.z, to.z) + wide,
    };
    return [{ street, within: outlineOf(box, frame), from: anchor }];
  });
}

/**
 * Where a street of ours comes to the model and there is none to meet it, it goes on along its own
 * line up to the first that is there. The model leaves out many a last block.
 */
function reaching(plan: OuterPlan, frame: Frame, driven: readonly Driven[]): readonly Apron[] {
  const isDriven = (spot: Spot): boolean => isOnTar(driven, spot);
  return plan.streets.flatMap((street) => {
    if (street.footpath) {
      return [];
    }
    const laid = plan.aprons.filter((apron) => apron.street === street);
    const line = street.points.map((point) => frame.toWorld(point));
    return [line, [...line].reverse()].flatMap((points) => {
      const way = inwards(points);
      const crossed = way.findIndex(isDriven);
      // Theirs may lie a little to the side of where ours ends, and the two touch all the same.
      const last = way.length * WALK_M < LED_M ? way.at(-1) : undefined;
      const isBeside = last !== undefined && isBesideTar(driven, last, street.halfM);
      const met = crossed < 0 && isBeside ? way.length - 1 : crossed;
      // One that is there at the edge already needs no help, and one that is nowhere is a dead end.
      if (met * WALK_M < 2 || laid.some(({ within }) => isWithin(within, frame.toMap(way[0]!)))) {
        return [];
      }
      const strip = way.slice(0, met + 1);
      const wide = street.halfM + street.pavementM + 1;
      const [xs, zs] = [strip.map(({ x }) => x), strip.map(({ z }) => z)];
      const box = {
        minX: Math.max(MODEL_BOX.minX, Math.min(...xs) - wide),
        maxX: Math.min(MODEL_BOX.maxX, Math.max(...xs) + wide),
        minZ: Math.max(MODEL_BOX.minZ, Math.min(...zs) - wide),
        maxZ: Math.min(MODEL_BOX.maxZ, Math.max(...zs) + wide),
      };
      const end = strip.at(-1)!;
      const before = strip.at(-2)!;
      // Not over what it leads to: it ends across the way it is mostly going.
      if (Math.abs(end.x - before.x) > Math.abs(end.z - before.z)) {
        Object.assign(box, end.x > before.x ? { maxX: end.x } : { minX: end.x });
      } else {
        Object.assign(box, end.z > before.z ? { maxZ: end.z } : { minZ: end.z });
      }
      return [{ street, within: outlineOf(box, frame), from: strip[0]! }];
    });
  });
}

/**
 * A street of ours that runs along the edge has its far kerb, or half its tar, on the other side of
 * it, where the model knows nothing of it.
 */
function beside(plan: OuterPlan, frame: Frame, driven: readonly Driven[]): readonly Apron[] {
  return plan.streets.flatMap((street) => {
    if (street.footpath) {
      return [];
    }
    const wide = street.halfM + street.pavementM;
    const line = street.points.map((point) => frame.toWorld(point));
    const runs: Spot[][] = [];
    line.slice(1).forEach((to, index) => {
      const from = line[index]!;
      const edge = alongEdge(from, to, wide);
      const at = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
      if (!edge || isOnTar(driven, at)) {
        return;
      }
      if (runs.at(-1)?.at(-1) === from) {
        runs.at(-1)!.push(to);
      } else {
        runs.push([from, to]);
      }
    });
    return runs.flatMap((run) => {
      const [xs, zs] = [run.map(({ x }) => x), run.map(({ z }) => z)];
      const box = {
        minX: Math.max(MODEL_BOX.minX, Math.min(...xs) - wide),
        maxX: Math.min(MODEL_BOX.maxX, Math.max(...xs) + wide),
        minZ: Math.max(MODEL_BOX.minZ, Math.min(...zs) - wide),
        maxZ: Math.min(MODEL_BOX.maxZ, Math.max(...zs) + wide),
      };
      const longM = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
      return longM < ALONG_M ? [] : [{ street, within: outlineOf(box, frame), from: run[0]! }];
    });
  });
}

/** Whether a bit of street goes along an edge of the model, near enough to lie over it. */
function alongEdge(from: Spot, to: Spot, wide: number): boolean {
  const long = lengthOf(to.x - from.x, to.z - from.z) || 1;
  const isNear = (a: number, b: number, edges: readonly number[]): boolean =>
    Math.abs(b - a) / long < 0.5 &&
    edges.some((edge) => Math.abs(a - edge) < wide && Math.abs(b - edge) < wide);
  return (
    insideM(from) > -wide &&
    insideM(to) > -wide &&
    (isNear(from.x, to.x, [MODEL_BOX.minX, MODEL_BOX.maxX]) ||
      isNear(from.z, to.z, [MODEL_BOX.minZ, MODEL_BOX.maxZ]))
  );
}

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** How far inside the model something is. */
const insideM = ({ x, z }: Spot): number =>
  Math.min(x - MODEL_BOX.minX, MODEL_BOX.maxX - x, z - MODEL_BOX.minZ, MODEL_BOX.maxZ - z);

/**
 * A line from where it first comes into the model, a step at a time, for as far as is looked. One
 * that begins just inside starts from a junction with a street along the edge.
 */
function inwards(points: readonly Spot[]): readonly Spot[] {
  const found: Spot[] = [];
  const isFromEdge = insideM(points[0]!) < BY_EDGE_M;
  let isIn = false;
  for (const [index, to] of points.slice(1).entries()) {
    const from = points[index]!;
    const long = lengthOf(to.x - from.x, to.z - from.z);
    const steps = Math.max(1, Math.round(long / WALK_M));
    for (let step = 0; step < steps; step += 1) {
      const share = step / steps;
      const at = { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
      const wasIn = isIn;
      isIn = isInBox(MODEL_BOX, at.x, at.z);
      if (isIn && (wasIn ? found.length > 0 : index + step > 0 || isFromEdge)) {
        found.push(at);
      }
      if ((wasIn && !isIn && found.length > 0) || found.length * WALK_M > LED_M) {
        return found;
      }
    }
  }
  return found;
}

/** From where a street of the model stops to the nearest edge that it was going to. */
function apronOf({ x, z, ux, uz, halfM, pavementM }: Anchor): Box {
  const wide = halfM + pavementM + 5;
  const sides = [
    { off: x - MODEL_BOX.minX, towards: -ux, box: { minX: MODEL_BOX.minX, maxX: x + 1 } },
    { off: MODEL_BOX.maxX - x, towards: ux, box: { minX: x - 1, maxX: MODEL_BOX.maxX } },
    { off: z - MODEL_BOX.minZ, towards: -uz, box: { minZ: MODEL_BOX.minZ, maxZ: z + 1 } },
    { off: MODEL_BOX.maxZ - z, towards: uz, box: { minZ: z - 1, maxZ: MODEL_BOX.maxZ } },
  ].filter(({ off, towards }) => off >= 0 && towards > 0.3);
  const { box, off } = sides.sort((a, b) => a.off / a.towards - b.off / b.towards)[0]!;
  // It leans, and is as much farther along the edge by the time it is there.
  const lean = wide + off;
  return { minX: x - lean, maxX: x + lean, minZ: z - lean, maxZ: z + lean, ...box };
}
