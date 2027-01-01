/**
 * Lays the San Francisco model's streets flat.
 *
 * The export draws every street and pavement as a solid bar under a metre wide and nearly three
 * tall, always leaning the same way whatever the direction of the street. From the air that is a
 * dark line. From the ground it is a wall down the middle of the road, taller than the player,
 * and too thin for the height grid to notice, so it hides everything and stops nothing.
 *
 * So the bars are thrown away, and a ribbon goes on the ground instead along every line that
 * OpenStreetMap has for a street or a path (`sf-ways.ts`), as wide as `sf-streets.ts` finds room
 * for between the houses.
 */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

import {
  CORNER_M,
  planStreets,
  type MapPoint,
  type Street,
  type StreetPlan,
} from './sf-streets.js';
import type { Way } from './sf-ways.js';

const CLEARANCE_CELL_M = 1;
/**
 * The model has the sea as land with no height, and the Bay Bridge would lie on it like a pier.
 * With land this near it is only a creek, and the street over it stays.
 */
const SEA_M = 0.05;
const CREEK_M = 45;
const COMPASS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;
/** Rises less than this from end to end, and an edge of a wall is its foot or its top. */
const LEVEL_M = 0.25;
/** Streets lie over pavements, so that a crossing is asphalt. */
const ROAD_LIFT_M = 0.14;
const PATH_LIFT_M = 0.07;
/** How far a pavement runs in under its road, so that no ground shows between them. */
const TUCK_M = 0.3;
/** Neighbouring streets are this much apart in height, so that where they cross one of them wins. */
const LAYER_M = 0.008;
const LAYERS = 4;
/** Past the ragged edge of the land there is nothing to cut a ribbon by, only a height to ask. */
const STATION_M = 8;
/** Of a triangle's own area. Less than this off the land is rounding. */
const WHOLE = 0.999;
/** Of a square metre: scraps smaller than this are not worth a triangle. */
const SCRAP_M2 = 1e-4;
/** On the inside of a bend the distance along a street may be out by this and no more. */
const STRAY_M = 0.3;
/** Sharper than this, the outside of a bend would run off to a point. */
const MIN_MITRE = 0.6;
/** Straight pieces on one line are one piece. */
const STRAIGHT_COSINE = 0.99995;
const CORNER_STEPS = 4;
/** Stands in for a half width at a corner, which has none. */
const CORNER_HALF_M = 4;
/** From the edge of a street to the inside of its gutter. */
const GUTTER_M = 0.7;
/**
 * How much further a covering reaches than what it covers. It lies a few centimetres above, and
 * seen from standing height across a street the kerb would show under its edge.
 */
const SEAM_LAP_M = 0.6;
/** And how far above the highest tar, which has to outlast the rounding of `city.bin`. */
const SEAM_LIFT_M = 0.03;
/** And a corner over the two streets it lies between, or their edges show as a line round it. */
const CORNER_LAP_M = 0.03;
/** Looked at this often, to see whether a kerb has run out into another street. */
const SEAM_M = 1;
const TAR_CELL_M = 16;

/**
 * What the ribbons carry in `facade`, whole centimetres in 16 bits each: across from the middle,
 * how far the last junction is behind and the next one ahead, and the half width with
 * {@link ROAD_FLAG} above it. The shader draws kerbs, lanes and crossings from these alone.
 */
const ACROSS_ZERO_M = 100;
/** Where a junction's mouth is in those distances. */
export const MOUTH_ZERO_M = 60;
/** Reads as "no junction this way". */
const NO_MOUTH_M = 240;
/** A dash of paint and the gap after it. Everything that restarts does so a whole number of them on. */
const DASH_M = 12;
const SECTION_M = 360;
export const FLAG_CM = 1024;
/** In the bits above the half width. On a pavement or footpath only the first two are used. */
export const ROAD_FLAG = Object.freeze({
  /** Traffic goes one way, so there is no yellow line down the middle. */
  divided: 1,
  kerbside: 2,
  /** The kerb turns the corner at this end on this side, and stops short of the junction. */
  startLeft: 4,
  startRight: 8,
  endLeft: 16,
  endRight: 32,
  /** A bit that tar and pavements have no other use for: see `outer/freeways.ts`. */
  freeway: 2,
  freewaySide: 4,
});

const GROUND_CELLS = 128;
/** Of one of those cells, about 2 m: the slab leans, so its top stops short of its box. */
const EDGE_SHARE = 0.03;

export interface SfRibbons {
  /** What was drawn, for whoever drives on it. In metres, `x` east and `y` north. */
  readonly plan: StreetPlan;
  readonly roads: BufferGeometry;
  readonly paths: BufferGeometry;
}

interface Ground {
  /** Height at a point, and the slope there written to `normal`. */
  at(x: number, y: number, normal: Vector3): number;
  /** Cuts a convex, anticlockwise outline wherever the land under it bends. */
  cut(outline: readonly MapPoint[]): readonly Piece[];
}

/** A flat bit of land, and its slope. Its outline is convex and runs anticlockwise. */
interface Piece {
  readonly outline: readonly MapPoint[];
  readonly normal: Vector3;
  heightAt(x: number, y: number): number;
}

/** A corner of a ribbon, before it is laid on the ground. */
interface Corner extends MapPoint {
  readonly mark: RibbonMark;
}

/**
 * Builds the ribbons, in the same space as the geometry passed in, whose `z` is up.
 *
 * @param horizontalScale What `x` and `y` are multiplied by to be metres. `z` already is.
 * @param isSea Where the water is, in metres, for a land whose heights no longer say.
 */
export function layRoads(
  ways: readonly Way[],
  terrain: BufferGeometry,
  buildings: readonly BufferGeometry[],
  horizontalScale: number,
  isSea?: (x: number, y: number) => boolean,
): SfRibbons {
  const ground = groundOf(terrain);
  terrain.computeBoundingBox();
  const clearanceM = clearanceOf(buildings, terrain.boundingBox!, horizontalScale);
  const normal = new Vector3();
  const isWet =
    isSea ??
    ((x: number, y: number): boolean =>
      Math.abs(ground.at(x / horizontalScale, y / horizontalScale, normal)) < SEA_M);
  const plan = planStreets(ways, (x, y) =>
    isWet(x, y) && COMPASS.every(([east, north]) => isWet(x + east * CREEK_M, y + north * CREEK_M))
      ? 0
      : clearanceM(x / horizontalScale, y / horizontalScale),
  );
  return { plan, ...ribbonsOf(plan, ground, horizontalScale) };
}

/**
 * Lays a plan that has been worked out already, on as much of the land as is passed in. What runs
 * past its edge is cut off there, so a plan can be laid a piece of land at a time.
 *
 * @param isNear Which streets to bother with. The rest still count for how high the others lie.
 */
export function layPlan(
  plan: StreetPlan,
  terrain: BufferGeometry,
  horizontalScale: number,
  isNear: (street: Street) => boolean = () => true,
): Omit<SfRibbons, 'plan'> {
  return ribbonsOf(plan, groundOf(terrain), horizontalScale, isNear);
}

function ribbonsOf(
  plan: StreetPlan,
  ground: Ground,
  horizontalScale: number,
  isNear: (street: Street) => boolean = () => true,
): Omit<SfRibbons, 'plan'> {
  const surface: Ground = {
    at: (x, y, into) => ground.at(x / horizontalScale, y / horizontalScale, into),
    cut: (outer) => {
      const shrunk = outer.map(({ x, y }) => ({ x: x / horizontalScale, y: y / horizontalScale }));
      return ground.cut(shrunk).map((piece) => ({
        outline: piece.outline.map(({ x, y }) => ({
          x: x * horizontalScale,
          y: y * horizontalScale,
        })),
        normal: piece.normal,
        heightAt: (x, y) => piece.heightAt(x / horizontalScale, y / horizontalScale),
      }));
    },
  };
  const roads = new Ribbon(horizontalScale);
  const paths = new Ribbon(horizontalScale);

  plan.streets.forEach((street, order) => {
    if (!isNear(street)) {
      return;
    }
    const layer = (order % LAYERS) * LAYER_M;
    const line = centreLine(street);
    if (street.footpath) {
      const strip = {
        rightM: -street.halfM,
        leftM: street.halfM,
        kerbM: street.halfM,
        liftM: PATH_LIFT_M + layer,
      };
      line.forEach((section) => layStrip(paths, surface, section, { ...strip, flags: 0 }));
      return;
    }
    const flags =
      (street.oneWay ? ROAD_FLAG.divided : 0) +
      (street.start?.turnsLeft === true ? ROAD_FLAG.startLeft : 0) +
      (street.start?.turnsRight === true ? ROAD_FLAG.startRight : 0) +
      (street.end?.turnsLeft === true ? ROAD_FLAG.endLeft : 0) +
      (street.end?.turnsRight === true ? ROAD_FLAG.endRight : 0);
    const tar = {
      rightM: -street.halfM,
      leftM: street.halfM,
      kerbM: street.halfM,
      liftM: ROAD_LIFT_M + layer,
      flags,
    };
    // One each side. A single strip under the whole street has half the triangles, but across a
    // hill it stands proud of the ground, and of any other street it meets there.
    const pavement = {
      kerbM: street.halfM,
      liftM: PATH_LIFT_M + layer,
      flags: ROAD_FLAG.kerbside,
    };
    for (const section of line) {
      layStrip(roads, surface, section, tar);
      const inner = street.halfM - TUCK_M;
      const outer = street.halfM + street.pavementM;
      if (street.pavementM === 0) {
        continue;
      }
      layStrip(paths, surface, section, { ...pavement, rightM: inner, leftM: outer });
      layStrip(paths, surface, section, { ...pavement, rightM: -outer, leftM: -inner });
    }
  });

  // Where two streets fork, or an alley comes out, the kerb of one runs on across the other. There
  // it is covered over, as the city would.
  const isDrivenOn = tarOf(plan.streets);
  const seam: RibbonMark = {
    acrossM: CORNER_HALF_M / 2,
    behindM: NO_MOUTH_M,
    aheadM: NO_MOUTH_M,
    kerbM: CORNER_HALF_M,
    flags: ROAD_FLAG.divided,
  };
  for (const street of plan.streets) {
    if (street.footpath || !isNear(street)) {
      continue;
    }
    for (const section of centreLine(street)) {
      for (const { from, to } of buriedKerbs(street, section, isDrivenOn)) {
        roads.begin();
        const [near, far, farIn, nearIn] = [from.edge, to.edge, to.gutter, from.gutter].map(
          ({ x, y }): Corner => ({ x, y, mark: seam }),
        );
        const lift = ROAD_LIFT_M + LAYERS * LAYER_M + SEAM_LIFT_M;
        drape(roads, surface, [near!, far!, farIn!], lift);
        drape(roads, surface, [near!, farIn!, nearIn!], lift);
      }
    }
  }

  // The tar between a square corner and the curve its kerb really takes.
  for (const { corner, from, to } of plan.corners) {
    const cut = Math.hypot(from.x + to.x - corner.x * 2, from.y + to.y - corner.y * 2) / 4;
    const lap = CORNER_LAP_M / CORNER_M;
    const [alongX, alongY] = [(from.x - corner.x) * lap, (from.y - corner.y) * lap];
    const [upX, upY] = [(to.x - corner.x) * lap, (to.y - corner.y) * lap];
    const lift = ROAD_LIFT_M + LAYERS * LAYER_M;
    const add = (x: number, y: number, acrossM: number): Corner => ({
      x,
      y,
      mark: {
        acrossM,
        behindM: NO_MOUTH_M,
        aheadM: NO_MOUTH_M,
        kerbM: CORNER_HALF_M,
        flags: 0,
      },
    });
    roads.begin();
    const middle = add(corner.x - alongX - upX, corner.y - alongY - upY, CORNER_HALF_M - cut);
    let last: Corner | undefined;
    for (let step = 0; step <= CORNER_STEPS; step += 1) {
      const t = step / CORNER_STEPS;
      const near = (1 - t) ** 2;
      const far = t ** 2;
      // The two ends slide out over the tar, and all between stays where the kerb is.
      const [isFirst, isLast] = [step === 0 ? 1 : 0, step === CORNER_STEPS ? 1 : 0];
      const here = add(
        corner.x + (from.x - corner.x) * near + (to.x - corner.x) * far - upX * isFirst - alongX * isLast, // prettier-ignore
        corner.y + (from.y - corner.y) * near + (to.y - corner.y) * far - upY * isFirst - alongY * isLast, // prettier-ignore
        CORNER_HALF_M,
      );
      if (last !== undefined) {
        drape(roads, surface, [middle, last, here], lift);
      }
      last = here;
    }
  }
  return { roads: roads.build(), paths: paths.build() };
}

/** Says how far inside the tar of any street but one a point is, or less than 0. */
type Tar = (x: number, y: number, but: Street) => number;

function tarOf(streets: readonly Street[]): Tar {
  interface Piece {
    readonly street: Street;
    readonly from: MapPoint;
    readonly length: number;
    readonly ux: number;
    readonly uy: number;
    readonly before: number;
    readonly after: number;
  }
  const table = new Map<string, Piece[]>();
  for (const street of streets) {
    const { points, halfM } = street;
    points.slice(1).forEach((to, index) => {
      const from = points[index]!;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (street.footpath || length === 0) {
        return;
      }
      const piece: Piece = {
        street,
        from,
        length,
        ux: (to.x - from.x) / length,
        uy: (to.y - from.y) / length,
        before: index === 0 ? (street.start?.overrunM ?? 0) : 0,
        after: index === points.length - 2 ? (street.end?.overrunM ?? 0) : 0,
      };
      const cellOf = (value: number): number => Math.floor(value / TAR_CELL_M);
      const toX = cellOf(Math.max(from.x, to.x) + halfM);
      const toY = cellOf(Math.max(from.y, to.y) + halfM);
      for (let cx = cellOf(Math.min(from.x, to.x) - halfM); cx <= toX; cx += 1) {
        for (let cy = cellOf(Math.min(from.y, to.y) - halfM); cy <= toY; cy += 1) {
          const key = `${cx},${cy}`;
          const cell = table.get(key);
          if (cell === undefined) {
            table.set(key, [piece]);
          } else {
            cell.push(piece);
          }
        }
      }
    });
  }
  return (x, y, but) => {
    let most = -Infinity;
    const key = `${Math.floor(x / TAR_CELL_M)},${Math.floor(y / TAR_CELL_M)}`;
    for (const { street, from, length, ux, uy, before, after } of table.get(key) ?? []) {
      const along = (x - from.x) * ux + (y - from.y) * uy;
      if (street !== but && along > -before && along < length + after) {
        const across = Math.abs((y - from.y) * ux - (x - from.x) * uy);
        most = Math.max(most, street.halfM - across);
      }
    }
    return most;
  };
}

interface KerbEnd {
  readonly kerb: MapPoint;
  readonly edge: MapPoint;
  readonly gutter: MapPoint;
}

/** The runs of a street's two kerbs that lie on the tar of another. Each is wound anticlockwise. */
function buriedKerbs(
  street: Street,
  line: readonly Station[],
  tar: Tar,
): readonly { readonly from: KerbEnd; readonly to: KerbEnd }[] {
  const runs: { from: KerbEnd; to: KerbEnd }[] = [];
  const { start, end, halfM } = street;
  for (const side of [1, -1]) {
    const [startTurns, endTurns] =
      side > 0
        ? [start?.turnsLeft === true, end?.turnsLeft === true]
        : [start?.turnsRight === true, end?.turnsRight === true];
    line.slice(1).forEach((to, index) => {
      const from = line[index]!;
      const at = (t: number): KerbEnd => {
        const on = (acrossM: number): MapPoint => ({
          x: from.x + (to.x - from.x) * t + (from.leftX + (to.leftX - from.leftX) * t) * acrossM,
          y: from.y + (to.y - from.y) * t + (from.leftY + (to.leftY - from.leftY) * t) * acrossM,
        });
        return {
          kerb: on(side * halfM),
          edge: on(side * (halfM + SEAM_LAP_M)),
          gutter: on(side * (halfM - GUTTER_M - SEAM_LAP_M)),
        };
      };
      const isBuried = (t: number): boolean => {
        const behindM = from.behindM + (to.behindM - from.behindM) * t - MOUTH_ZERO_M;
        const aheadM = from.aheadM + (to.aheadM - from.aheadM) * t - MOUTH_ZERO_M;
        // It has turned the corner here, and there is no kerb to cover.
        if ((startTurns && behindM < CORNER_M) || (endTurns && aheadM < CORNER_M)) {
          return false;
        }
        const { kerb } = at(t);
        return tar(kerb.x, kerb.y, street) > GUTTER_M;
      };
      const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / SEAM_M));
      let since = -1;
      for (let step = 0; step <= steps; step += 1) {
        const buried = step < steps && isBuried((step + 0.5) / steps);
        if (buried && since < 0) {
          since = step;
        } else if (!buried && since >= 0) {
          const [near, far] = [at(since / steps), at(step / steps)];
          runs.push(side > 0 ? { from: far, to: near } : { from: near, to: far });
          since = -1;
        }
      }
    });
  }
  return runs;
}

/** A point along a street: where it is, which way is left, and how far each junction is. */
interface Station {
  readonly x: number;
  readonly y: number;
  /** A metre to the left, or more on the outside of a bend. */
  readonly leftX: number;
  readonly leftY: number;
  readonly behindM: number;
  readonly aheadM: number;
}

/**
 * The bends of a street, in sections short enough for their distances to fit 16 bits.
 *
 * Away from a junction only the dashes need the distance, so a section starts it over at the same
 * point of a dash.
 */
function centreLine(street: Street): readonly (readonly Station[])[] {
  const points = withoutStraights(street.points);
  const startOf = street.start === null ? NO_MOUTH_M : MOUTH_ZERO_M - street.start.reachM;
  const endOf = street.end === null ? NO_MOUTH_M : MOUTH_ZERO_M - street.end.reachM;
  const segments = points.slice(1).map((to, index) => {
    const from = points[index]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    return { from, length, ux: (to.x - from.x) / length, uy: (to.y - from.y) / length };
  });
  const total = segments.reduce((sum, segment) => sum + segment.length, 0);

  const sections: Station[][] = [[]];
  let sectionFrom = 0;
  const put = (x: number, y: number, leftX: number, leftY: number, along: number): void => {
    const first = sections.length === 1;
    const last = sectionFrom + SECTION_M >= total;
    sections[sections.length - 1]!.push({
      x,
      y,
      leftX,
      leftY,
      behindM: first
        ? startOf + along
        : NO_MOUTH_M + ((startOf + sectionFrom) % DASH_M) + along - sectionFrom,
      aheadM: last ? endOf + total - along : NO_MOUTH_M + sectionFrom + SECTION_M - along,
    });
  };

  let along = 0;
  segments.forEach(({ from, length, ux, uy }, index) => {
    const before = segments[index - 1];
    if (before === undefined) {
      const overrun = street.start?.overrunM ?? 0;
      put(from.x - ux * overrun, from.y - uy * overrun, -uy, ux, -overrun);
    } else {
      const mx = -(uy + before.uy);
      const my = ux + before.ux;
      const size = Math.max(1e-6, Math.hypot(mx, my));
      const mitre = Math.max(MIN_MITRE, (-uy * mx + ux * my) / size) * size;
      put(from.x, from.y, mx / mitre, my / mitre, along);
    }
    while (sectionFrom + SECTION_M < along + length) {
      const cut = sectionFrom + SECTION_M;
      const x = from.x + ux * (cut - along);
      const y = from.y + uy * (cut - along);
      put(x, y, -uy, ux, cut);
      sections.push([]);
      sectionFrom = cut;
      put(x, y, -uy, ux, cut);
    }
    along += length;
    if (index === segments.length - 1) {
      const overrun = street.end?.overrunM ?? 0;
      const end = length + overrun;
      put(from.x + ux * end, from.y + uy * end, -uy, ux, along + overrun);
    }
  });
  return sections;
}

function withoutStraights(points: readonly MapPoint[]): readonly MapPoint[] {
  return points.filter((point, index) => {
    const before = points[index - 1];
    const after = points[index + 1];
    if (before === undefined || after === undefined) {
      return true;
    }
    const ax = point.x - before.x;
    const ay = point.y - before.y;
    const bx = after.x - point.x;
    const by = after.y - point.y;
    return ax * bx + ay * by < STRAIGHT_COSINE * Math.hypot(ax, ay) * Math.hypot(bx, by);
  });
}

interface Strip {
  /** Its two edges, from the middle of the street. Left is positive. */
  readonly rightM: number;
  readonly leftM: number;
  /** Where the kerb is, which on a pavement is inside that. */
  readonly kerbM: number;
  readonly liftM: number;
  readonly flags: number;
}

function layStrip(ribbon: Ribbon, ground: Ground, line: readonly Station[], strip: Strip): void {
  const cornerAt = (at: Station, acrossM: number): Corner => ({
    x: at.x + at.leftX * acrossM,
    y: at.y + at.leftY * acrossM,
    mark: {
      acrossM,
      behindM: at.behindM,
      aheadM: at.aheadM,
      kerbM: strip.kerbM,
      flags: strip.flags,
    },
  });
  ribbon.begin();
  line.slice(1).forEach((to, index) => {
    const from = line[index]!;
    const right = cornerAt(from, strip.rightM);
    const left = cornerAt(from, strip.leftM);
    const farRight = cornerAt(to, strip.rightM);
    const farLeft = cornerAt(to, strip.leftM);
    const near: Triangle = [right, farRight, farLeft];
    const far: Triangle = [right, farLeft, left];
    // Both halves in one go saves the cut between them, which most straights do not need.
    const isWhole =
      turnOf(...near) > SCRAP_M2 &&
      turnOf(...far) > SCRAP_M2 &&
      turnOf(farRight, farLeft, left) > SCRAP_M2 &&
      turnOf(left, right, farRight) > SCRAP_M2 &&
      Math.abs(markOf(near, left.x, left.y).behindM - from.behindM) < STRAY_M;
    if (!isWhole || !lay(ribbon, ground, [right, farRight, farLeft, left], near, strip.liftM)) {
      drape(ribbon, ground, near, strip.liftM);
      drape(ribbon, ground, far, strip.liftM);
    }
  });
}

/** Twice the area, and positive if they run anticlockwise. */
function turnOf(a: MapPoint, b: MapPoint, c: MapPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
}

type Triangle = readonly [Corner, Corner, Corner];

/** What the three corners make of a point beside them. */
function markOf([a, b, c]: Triangle, x: number, y: number): RibbonMark {
  const area = turnOf(a, b, c);
  const wb = turnOf(a, { x, y }, c) / area;
  const wc = turnOf(a, b, { x, y }) / area;
  const mix = (of: 'acrossM' | 'behindM' | 'aheadM'): number =>
    a.mark[of] + (b.mark[of] - a.mark[of]) * wb + (c.mark[of] - a.mark[of]) * wc;
  return { ...a.mark, acrossM: mix('acrossM'), behindM: mix('behindM'), aheadM: mix('aheadM') };
}

/**
 * Lays an outline on the ground, if all of it is on land.
 *
 * The land is made of flat triangles tens of metres wide, so cutting the ribbon along their edges
 * is exact and nearly free. Asking for the height every few metres instead left ridges standing
 * up through the tar wherever one crossed a street at an angle.
 */
function lay(
  ribbon: Ribbon,
  ground: Ground,
  outer: readonly Corner[],
  marks: Triangle,
  liftM: number,
): boolean {
  const areaOf = (outline: readonly MapPoint[]): number =>
    outline
      .slice(2)
      .reduce((sum, point, i) => sum + turnOf(outline[0]!, outline[i + 1]!, point), 0);
  const pieces = ground.cut(outer);
  if (pieces.reduce((sum, { outline }) => sum + areaOf(outline), 0) < areaOf(outer) * WHOLE) {
    return false;
  }
  for (const { outline, normal, heightAt } of pieces) {
    if (areaOf(outline) < SCRAP_M2) {
      continue;
    }
    const around = outline.map(({ x, y }) =>
      ribbon.vertex(x, y, heightAt(x, y) + liftM, normal, markOf(marks, x, y)),
    );
    for (let i = 2; i < around.length; i += 1) {
      if (turnOf(outline[0]!, outline[i - 1]!, outline[i]!) > SCRAP_M2) {
        ribbon.triangle(around[0]!, around[i - 1]!, around[i]!);
      }
    }
  }
  return true;
}

/** Lays one triangle, halving it at the edge of the land until what is over it is small. */
function drape(ribbon: Ribbon, ground: Ground, corners: Triangle, liftM: number): void {
  const area = turnOf(...corners);
  if (Math.abs(area) < SCRAP_M2) {
    return;
  }
  const [a, b, c] = area > 0 ? corners : ([corners[0], corners[2], corners[1]] as const);
  if (lay(ribbon, ground, [a, b, c], [a, b, c], liftM)) {
    return;
  }
  const sides = [
    [a, b, c],
    [b, c, a],
    [c, a, b],
  ] as const;
  const sideM = (side: Triangle): number =>
    Math.hypot(side[1].x - side[0].x, side[1].y - side[0].y);
  const longest = sides.reduce((best, side) => (sideM(side) > sideM(best) ? side : best));
  if (sideM(longest) > STATION_M) {
    const [from, to, other] = longest;
    const x = (from.x + to.x) / 2;
    const y = (from.y + to.y) / 2;
    const half: Corner = { x, y, mark: markOf([a, b, c], x, y) };
    drape(ribbon, ground, [from, half, other], liftM);
    drape(ribbon, ground, [half, to, other], liftM);
    return;
  }
  const normal = new Vector3();
  const [one, two, three] = [a, b, c].map(({ x, y, mark }) => {
    const height = ground.at(x, y, normal);
    return ribbon.vertex(x, y, height + liftM, normal, mark);
  });
  ribbon.triangle(one!, two!, three!);
}

/**
 * Turns a mesh the other way out.
 *
 * The land in this model faces down. Its own material was two-sided and hid that; drawn with a
 * one-sided one, the hills vanish and what shows through is the floor of the slab they stand on,
 * eighty metres below the player's feet.
 */
export function turnOver(geometry: BufferGeometry): void {
  const index = geometry.getIndex();
  if (index === null) {
    return;
  }
  for (let i = 0; i + 2 < index.count; i += 3) {
    const second = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, second);
  }
  const normal = geometry.getAttribute('normal');
  for (let vertex = 0; vertex < normal.count; vertex += 1) {
    normal.setXYZ(vertex, -normal.getX(vertex), -normal.getY(vertex), -normal.getZ(vertex));
  }
}

/** What the shader is told of a vertex. */
interface RibbonMark {
  readonly acrossM: number;
  readonly behindM: number;
  readonly aheadM: number;
  readonly kerbM: number;
  readonly flags: number;
}

const CM = 100;

/** Gathers the streets into one buffer, turning metres back into the model's units. */
class Ribbon {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly marks: number[] = [];
  private readonly indices: number[] = [];
  /** The corners of the strip in hand, by where they are. */
  private readonly shared = new Map<string, number>();

  constructor(private readonly horizontalScale: number) {}

  /** Starts a strip that shares no corners with the one before. */
  begin(): void {
    this.shared.clear();
  }

  /** Where two pieces of land meet, the strip has one corner that leans half way between them. */
  vertex(x: number, y: number, z: number, normal: Vector3, mark: RibbonMark): number {
    const key = `${Math.round(x * CM)},${Math.round(y * CM)}`;
    const known = this.shared.get(key);
    if (known !== undefined) {
      const { normals } = this;
      const at = known * 3;
      normals[at] = normals[at]! + normal.x;
      normals[at + 1] = normals[at + 1]! + normal.y;
      normals[at + 2] = normals[at + 2]! + normal.z;
      return known;
    }
    this.positions.push(x / this.horizontalScale, y / this.horizontalScale, z);
    this.normals.push(normal.x, normal.y, normal.z);
    this.marks.push(
      Math.round((mark.acrossM + ACROSS_ZERO_M) * CM),
      Math.round(mark.behindM * CM),
      Math.round(mark.aheadM * CM),
      Math.round(mark.kerbM * CM) + mark.flags * FLAG_CM,
    );
    const vertex = this.positions.length / 3 - 1;
    this.shared.set(key, vertex);
    return vertex;
  }

  triangle(a: number, b: number, c: number): void {
    if (a !== b && b !== c && c !== a) {
      this.indices.push(a, b, c);
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute('facade', new BufferAttribute(new Uint16Array(this.marks), 4));
    geometry.setIndex(new BufferAttribute(new Uint32Array(this.indices), 1));
    geometry.normalizeNormals();
    return geometry;
  }
}

/** The land is a few thousand large triangles, so a coarse table of them finds the right one. */
function groundOf(terrain: BufferGeometry): Ground {
  const position = terrain.getAttribute('position');
  const index = terrain.getIndex();
  const count = index === null ? position.count : index.count;
  terrain.computeBoundingBox();
  const { min, max } = terrain.boundingBox!;
  const cellX = (max.x - min.x) / GROUND_CELLS || 1;
  const cellY = (max.y - min.y) / GROUND_CELLS || 1;
  const cell = (value: number): number =>
    Math.min(GROUND_CELLS - 1, Math.max(0, Math.floor(value)));
  const table: number[][] = Array.from({ length: GROUND_CELLS * GROUND_CELLS }, () => []);
  // Three corners and a unit normal to each triangle.
  const faces: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const up = new Vector3();
  const side = new Vector3();
  for (let i = 0; i + 2 < count; i += 3) {
    a.fromBufferAttribute(position, index === null ? i : index.getX(i));
    b.fromBufferAttribute(position, index === null ? i + 1 : index.getX(i + 1));
    c.fromBufferAttribute(position, index === null ? i + 2 : index.getX(i + 2));
    up.subVectors(b, a).cross(side.subVectors(c, a)).normalize();
    // The land is a slab: its sides say nothing, and its underside is far below.
    if (!(up.z > 0.1)) {
      continue;
    }
    const at = faces.length;
    faces.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, up.x, up.y, up.z);
    const toX = cell((Math.max(a.x, b.x, c.x) - min.x) / cellX);
    const toY = cell((Math.max(a.y, b.y, c.y) - min.y) / cellY);
    for (let cy = cell((Math.min(a.y, b.y, c.y) - min.y) / cellY); cy <= toY; cy += 1) {
      for (let cx = cell((Math.min(a.x, b.x, c.x) - min.x) / cellX); cx <= toX; cx += 1) {
        table[cy * GROUND_CELLS + cx]!.push(at);
      }
    }
  }
  const flat = new Float64Array(faces);
  const edge = cellX * EDGE_SHARE;

  return {
    cut(corners) {
      const xs = corners.map(({ x }) => x);
      const ys = corners.map(({ y }) => y);
      const under = new Set<number>();
      const toX = cell((Math.max(...xs) - min.x) / cellX);
      const toY = cell((Math.max(...ys) - min.y) / cellY);
      for (let cy = cell((Math.min(...ys) - min.y) / cellY); cy <= toY; cy += 1) {
        for (let cx = cell((Math.min(...xs) - min.x) / cellX); cx <= toX; cx += 1) {
          table[cy * GROUND_CELLS + cx]!.forEach((at) => under.add(at));
        }
      }
      return [...under].flatMap((at): Piece[] => {
        let outline: readonly MapPoint[] = corners;
        for (let side = 0; side < 9 && outline.length > 2; side += 3) {
          const next = (side + 3) % 9;
          outline = leftOf(
            outline,
            { x: flat[at + side]!, y: flat[at + side + 1]! },
            { x: flat[at + next]!, y: flat[at + next + 1]! },
          );
        }
        if (outline.length < 3) {
          return [];
        }
        const [ax, ay, az] = [flat[at]!, flat[at + 1]!, flat[at + 2]!];
        const up = new Vector3(flat[at + 9]!, flat[at + 10]!, flat[at + 11]!);
        return [
          {
            outline,
            normal: up,
            heightAt: (x, y) => az - (up.x * (x - ax) + up.y * (y - ay)) / up.z,
          },
        ];
      });
    },
    at(anyX, anyY, normal) {
      // A street that runs off the edge of the land ends a little past it, level with the edge.
      const x = Math.min(max.x - edge, Math.max(min.x + edge, anyX));
      const y = Math.min(max.y - edge, Math.max(min.y + edge, anyY));
      const here = table[cell((y - min.y) / cellY) * GROUND_CELLS + cell((x - min.x) / cellX)]!;
      let highest = -Infinity;
      normal.set(0, 0, 1);
      for (const at of here) {
        const ax = flat[at]!;
        const ay = flat[at + 1]!;
        const bx = flat[at + 3]! - ax;
        const by = flat[at + 4]! - ay;
        const cx = flat[at + 6]! - ax;
        const cy = flat[at + 7]! - ay;
        const area = bx * cy - cx * by;
        const wb = ((x - ax) * cy - cx * (y - ay)) / area;
        const wc = (bx * (y - ay) - (x - ax) * by) / area;
        if (wb < -1e-6 || wc < -1e-6 || wb + wc > 1 + 1e-6) {
          continue;
        }
        const az = flat[at + 2]!;
        const z = az + wb * (flat[at + 5]! - az) + wc * (flat[at + 8]! - az);
        if (z > highest) {
          highest = z;
          normal.set(flat[at + 9]!, flat[at + 10]!, flat[at + 11]!);
        }
      }
      if (highest > -Infinity || here.length === 0) {
        return Math.max(min.z, highest);
      }
      // The edge of the land is ragged, and a street can end in one of its nicks.
      let nearest = Infinity;
      for (const at of here) {
        for (let corner = at; corner < at + 9; corner += 3) {
          const away = Math.hypot(flat[corner]! - x, flat[corner + 1]! - y);
          if (away < nearest) {
            nearest = away;
            highest = flat[corner + 2]!;
          }
        }
      }
      return highest;
    },
  };
}

/** The part of a convex outline on the left of a line. */
function leftOf(outline: readonly MapPoint[], from: MapPoint, to: MapPoint): readonly MapPoint[] {
  const kept: MapPoint[] = [];
  outline.forEach((point, i) => {
    const next = outline[(i + 1) % outline.length]!;
    const here = turnOf(from, to, point);
    const there = turnOf(from, to, next);
    if (here >= 0) {
      kept.push(point);
    }
    if ((here > 0 && there < 0) || (here < 0 && there > 0)) {
      const share = here / (here - there);
      kept.push({
        x: point.x + (next.x - point.x) * share,
        y: point.y + (next.y - point.y) * share,
      });
    }
  });
  return kept;
}

/** How far a point is from the nearest building, or 0 inside one and off the edge of the land. */
export function clearanceOf(
  buildings: readonly BufferGeometry[],
  { min, max }: { readonly min: MapPoint; readonly max: MapPoint },
  horizontalScale: number,
): (x: number, y: number) => number {
  const cell = CLEARANCE_CELL_M / horizontalScale;
  const cols = Math.ceil((max.x - min.x) / cell) + 1;
  const rows = Math.ceil((max.y - min.y) / cell) + 1;
  // Tenths of a cell. Nothing past `FAR` matters: a street is as wide as it gets long before.
  const FAR = 250;
  const away = new Uint8Array(cols * rows).fill(FAR);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (const building of buildings) {
    const position = building.getAttribute('position');
    const index = building.getIndex();
    const count = index === null ? position.count : index.count;
    // A roof covers everything its walls stand round, which from the walls alone looks like a yard.
    for (let i = 0; i + 2 < count; i += 3) {
      a.fromBufferAttribute(position, index === null ? i : index.getX(i));
      b.fromBufferAttribute(position, index === null ? i + 1 : index.getX(i + 1));
      c.fromBufferAttribute(position, index === null ? i + 2 : index.getX(i + 2));
      const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      if (Math.abs(area) < 1e-6) {
        continue;
      }
      const colTo = Math.min(cols - 1, Math.floor((Math.max(a.x, b.x, c.x) - min.x) / cell));
      const rowTo = Math.min(rows - 1, Math.floor((Math.max(a.y, b.y, c.y) - min.y) / cell));
      const colFrom = Math.max(0, Math.floor((Math.min(a.x, b.x, c.x) - min.x) / cell));
      const rowFrom = Math.max(0, Math.floor((Math.min(a.y, b.y, c.y) - min.y) / cell));
      for (let row = rowFrom; row <= rowTo; row += 1) {
        for (let col = colFrom; col <= colTo; col += 1) {
          const dx = min.x + (col + 0.5) * cell - a.x;
          const dy = min.y + (row + 0.5) * cell - a.y;
          const wb = (dx * (c.y - a.y) - (c.x - a.x) * dy) / area;
          const wc = ((b.x - a.x) * dy - dx * (b.y - a.y)) / area;
          if (wb >= 0 && wc >= 0 && wb + wc <= 1) {
            away[row * cols + col] = 0;
          }
        }
      }
    }
    for (let i = 0; i < count; i += 1) {
      const next = i % 3 === 2 ? i - 2 : i + 1;
      const from = index === null ? i : index.getX(i);
      const to = index === null ? next : index.getX(next);
      const x = position.getX(from);
      const y = position.getY(from);
      const runX = position.getX(to) - x;
      const runY = position.getY(to) - y;
      // A wall's slants and uprights cover the same ground as the level line along its foot.
      if (Math.abs(position.getZ(to) - position.getZ(from)) > LEVEL_M) {
        continue;
      }
      const steps = Math.ceil(Math.max(Math.abs(runX), Math.abs(runY)) / cell);
      for (let step = 0; step <= steps; step += 1) {
        const share = steps === 0 ? 0 : step / steps;
        const col = Math.floor((x + runX * share - min.x) / cell);
        const row = Math.floor((y + runY * share - min.y) / cell);
        if (col >= 0 && col < cols && row >= 0 && row < rows) {
          away[row * cols + col] = 0;
        }
      }
    }
  }
  const relax = (at: number, straight: number, up: number): void => {
    away[at] = Math.min(
      away[at]!,
      away[at + straight]! + 10,
      away[at + up]! + 10,
      away[at + up - 1]! + 14,
      away[at + up + 1]! + 14,
    );
  };
  for (let row = 1; row < rows - 1; row += 1) {
    for (let col = 1; col < cols - 1; col += 1) {
      relax(row * cols + col, -1, -cols);
    }
  }
  for (let row = rows - 2; row > 0; row -= 1) {
    for (let col = cols - 2; col > 0; col -= 1) {
      relax(row * cols + col, 1, cols);
    }
  }
  return (x, y) => {
    const col = Math.floor((x - min.x) / cell);
    const row = Math.floor((y - min.y) / cell);
    return col < 0 || col >= cols || row < 0 || row >= rows
      ? 0
      : (away[row * cols + col]! / 10) * CLEARANCE_CELL_M;
  };
}
