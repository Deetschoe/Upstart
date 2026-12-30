/**
 * Works out what the ground between the streets is where the map has no word for it.
 *
 * A block of San Francisco is a wall of houses right round it, with paving in front from the kerb
 * to the doors and a square of gardens inside that nobody sees from the street. So the paving goes
 * as far as the house that is there, a gap between two houses is shut a step behind their fronts,
 * and what is left inside a block is one thing: gardens in rows of lots, or tar where the
 * buildings are sheds.
 *
 * Works on the grid of `world/sf-land-map.ts`, before `world/sf-cut.ts` turns it into triangles.
 */
import {
  FORECOURT,
  LOTS,
  YARDS,
  type Fences,
  type Frame,
  type LandMap,
} from '../../world/sf-land-map.js';
import type { MapPoint, Street } from '../../world/sf-streets.js';
import type { HouseUse } from '../districts.js';

/** What has to be known of a building, on the planner's map. */
export interface Plot {
  readonly use: HouseUse;
  readonly rings: readonly (readonly MapPoint[])[];
}

/** How the middle of a block with next to nothing on it is left. */
export type Wild = 'grass' | 'lots';

/** Along a pavement the houses are looked for this often, and this far back. */
const STEP_M = 0.4;
const FRONT_M = 12;
/** The paving goes in under the front of a house, so that no far copy shows a strip of lawn. */
const UNDER_M = 2.5;
/** A gap belongs to the houses this close on either side. */
const BESIDE_M = 5;
/** A house this much further back than those beside it has a garden in front, not a forecourt. */
const RECESS_M = 5;
/** Where there is no house, only so much is paved. */
const OPEN_M = 2.5;
/** On either side of an alley or a path. */
const VERGE_M = 1;
/** From this big on a building is a hall or a works, whatever is in it. */
const HALL_M2 = 1500;
/** A street that stops short of the next one goes on to it as open hillside, if it is this near. */
const ONWARDS_M = 45;
/** That is, if so much of its width gets there. */
const THROUGH_SHARE = 0.4;
/** Less than this inside a block is paved as well. */
const LEAST_M2 = 14;
/** A block with less than this of it built on is open land, with yards only near the houses. */
const OPEN_SHARE = 0.2;
const GARDEN_M = 20;
/** A row of lots is about as deep as this. Two fill most blocks. */
const ROW_M = 37;
/** What fits in the numbers of a corner, see `sf-cut.ts`. */
const FRAME_MOST_M = 120;

const HOME = 1;
const HALL = 2;

/**
 * @param wildAt What open land is at a place, by its slope and its part of town.
 */
export function layYards(
  map: LandMap,
  streets: readonly Street[],
  plots: readonly Plot[],
  wildAt: (place: MapPoint) => Wild,
): Fences {
  const { cells, regions, width, height } = map;
  const built = new Uint8Array(cells.length);
  for (const { use, rings } of plots) {
    const what = use === 'shed' || areaOf(rings[0]!) > HALL_M2 ? HALL : HOME;
    map.cover(rings, (cell) => {
      built[cell] = what;
    });
  }
  const forecourt = regions.findIndex(
    ({ kind, detail }) => kind === 'paving' && detail === FORECOURT,
  );

  const wilds: Partial<Record<Wild, number>> = {};

  // Where streets and their pavements lie, whatever is under them.
  const street = new Uint8Array(cells.length);
  for (const { points, halfM, pavementM } of streets) {
    const isPaved = pavementM > 0;
    // Cars go down an alley, so nothing may stand right at its edge.
    const reach = halfM + (isPaved ? pavementM : VERGE_M);
    points.slice(1).forEach((to, at) => {
      const ring = corridor(points[at]!, to, reach);
      map.cover([ring], (cell) => {
        if (isPaved) street[cell] = 1;
        if (cells[cell] === 0) cells[cell] = forecourt;
      });
    });
  }
  for (const { points, halfM, pavementM } of streets) {
    if (pavementM > 0) {
      for (const side of [1, -1]) {
        paveFront(points, halfM + pavementM, side);
      }
    }
  }
  openEnds();
  fillBlocks();
  return {
    between: (label, other) => {
      const [here, there] = [regions[label]!, regions[other]!];
      return here.kind === null && here.detail === YARDS && there !== here;
    },
    isHidden: (label, other) => {
      const isStone = (at: number): boolean => at === forecourt;
      const isInside = (at: number): boolean => regions[at]!.kind === null;
      return (isStone(label) && isInside(other)) || (isStone(other) && isInside(label));
    },
    isBuilt: (cell) => built[cell] !== 0,
  };

  /** Paves from the back of a pavement to the houses along it. */
  function paveFront(line: readonly MapPoint[], fromM: number, side: number): void {
    const looks = looksAlong(line);
    const depths = looks.map(({ x, y, outX, outY }) => {
      for (let away = 0; away <= FRONT_M; away += STEP_M) {
        const reach = (fromM + 0.2 + away) * side;
        const cell = map.cellAt(x + outX * reach, y + outY * reach);
        if (cell < 0 || street[cell] === 1) {
          // At a corner this is the next street, and across a gap the other half of this one.
          return away;
        }
        if (built[cell] !== 0) {
          return away;
        }
      }
      return null;
    });
    const span = Math.round(BESIDE_M / STEP_M);
    looks.forEach(({ x, y, outX, outY }, at) => {
      const beside = depths
        .slice(Math.max(0, at - span), at + span + 1)
        .filter((depth) => depth !== null)
        .sort((a, b) => a - b);
      const usual = beside[Math.floor(beside.length / 2)];
      const own = depths[at] ?? Infinity;
      const depth =
        usual === undefined ? OPEN_M : (own <= usual + RECESS_M ? own : usual) + UNDER_M;
      for (let away = 0; away <= depth; away += STEP_M) {
        const reach = (fromM + 0.2 + away) * side;
        const cell = map.cellAt(x + outX * reach, y + outY * reach);
        if (cell >= 0 && cells[cell] === 0) {
          cells[cell] = forecourt;
        }
      }
    });
  }

  /**
   * Leaves what lies between the end of a street and the next one open. The hill was too steep to
   * lay the street, but the ground is still the city's: it is planted, or has stairs, and nobody's
   * yard is there to be fenced.
   */
  function openEnds(): void {
    for (const { points, halfM, pavementM, footpath, start, end } of streets) {
      if (footpath || pavementM === 0) continue;
      for (const [mouth, at, before] of [
        [start, points[0]!, points[1]!],
        [end, points.at(-1)!, points.at(-2)!],
      ] as const) {
        if (mouth !== null) continue;
        const long = Math.hypot(at.x - before.x, at.y - before.y);
        const [ux, uy] = [(at.x - before.x) / long, (at.y - before.y) / long];
        const reach = halfM + pavementM;
        const lanes: number[][] = [];
        let count = 0;
        for (let across = -reach; across <= reach; across += STEP_M) {
          count += 1;
          const lane: number[] = [];
          for (let away = reach + STEP_M; away <= ONWARDS_M; away += STEP_M) {
            const cell = map.cellAt(at.x + ux * away - uy * across, at.y + uy * away + ux * across);
            if (cell < 0 || built[cell] !== 0) break;
            if (street[cell] === 1) {
              lanes.push(lane);
              break;
            }
            lane.push(cell);
          }
        }
        if (lanes.length < count * THROUGH_SHARE) continue;
        const open = lanes.flat().filter((cell) => cells[cell] === 0);
        if (open.length === 0) continue;
        const label = wildOf(wildAt(map.placeOf(open[Math.floor(open.length / 2)]!)));
        for (const cell of open) cells[cell] = label;
      }
    }
  }

  /** The number of open land of one kind or the other. */
  function wildOf(wild: Wild): number {
    wilds[wild] ??= map.add(
      wild === 'grass'
        ? { kind: 'grass', detail: 0, frame: null }
        : { kind: null, detail: LOTS, frame: null },
    );
    return wilds[wild];
  }

  /** Says of each patch that is left what it is. */
  function fillBlocks(): void {
    const seen = new Uint8Array(cells.length);
    const near = nearHomes();
    const cellM2 = areaOfCell();
    for (let start = 0; start < cells.length; start += 1) {
      if (cells[start] !== 0 || seen[start] === 1) {
        continue;
      }
      const patch = [start];
      seen[start] = 1;
      let [homes, halls, open] = [0, 0, 0];
      for (let at = 0; at < patch.length; at += 1) {
        const cell = patch[at]!;
        const what = built[cell];
        homes += what === HOME ? 1 : 0;
        halls += what === HALL ? 1 : 0;
        open += what === 0 ? 1 : 0;
        const col = cell % width;
        for (const next of [
          col > 0 ? cell - 1 : -1,
          col < width - 1 ? cell + 1 : -1,
          cell - width,
          cell + width < width * height ? cell + width : -1,
        ]) {
          if (next >= 0 && cells[next] === 0 && seen[next] === 0) {
            seen[next] = 1;
            patch.push(next);
          }
        }
      }
      if (open * cellM2 < LEAST_M2) {
        for (const cell of patch) cells[cell] = forecourt;
        continue;
      }
      const isOpen = homes + halls < OPEN_SHARE * patch.length;
      const gardens = isOpen
        ? patch.filter((cell) => near[cell]! <= GARDEN_M)
        : homes >= halls
          ? patch
          : [];
      if (gardens.length < patch.length) {
        const wild = isOpen ? wildAt(map.placeOf(patch[Math.floor(patch.length / 2)]!)) : 'lots';
        const label = wildOf(wild);
        for (const cell of patch) cells[cell] = label;
      }
      if (gardens.length * cellM2 >= LEAST_M2) {
        const yards = map.add({ kind: null, detail: YARDS, frame: rowsOf(gardens) });
        for (const cell of gardens) cells[cell] = yards;
      }
    }
  }

  /** How far each cell is from the next home, roughly, and nothing over the reach of a garden. */
  function nearHomes(): Float32Array {
    const far = new Float32Array(cells.length).fill(GARDEN_M * 2);
    const { x: stepX, y: stepY } = cellSize();
    const slant = Math.hypot(stepX, stepY);
    const take = (cell: number, other: number, away: number): void => {
      if (other >= 0 && other < far.length) far[cell] = Math.min(far[cell]!, far[other]! + away);
    };
    for (let cell = 0; cell < cells.length; cell += 1) {
      if (built[cell] === HOME) far[cell] = 0;
      take(cell, cell % width > 0 ? cell - 1 : -1, stepX);
      take(cell, cell - width, stepY);
      take(cell, cell - width - 1, slant);
      take(cell, cell - width + 1, slant);
    }
    for (let cell = cells.length - 1; cell >= 0; cell -= 1) {
      take(cell, cell % width < width - 1 ? cell + 1 : -1, stepX);
      take(cell, cell + width, stepY);
      take(cell, cell + width + 1, slant);
      take(cell, cell + width - 1, slant);
    }
    return far;
  }

  function cellSize(): MapPoint {
    const [first, beside, above] = [map.placeOf(0), map.placeOf(1), map.placeOf(width)];
    return { x: beside.x - first.x, y: above.y - first.y };
  }

  function areaOfCell(): number {
    const { x, y } = cellSize();
    return x * y;
  }

  /** The box round a patch the way its houses stand, as wide as one row of lots is deep. */
  function rowsOf(patch: readonly number[]): Frame {
    const inPatch = new Set(patch);
    let [sin, cos] = [0, 0];
    for (const { rings } of plots) {
      const ring = rings[0]!;
      if (!ring.some(({ x, y }) => inPatch.has(map.cellAt(x, y)))) continue;
      ring.forEach((from, at) => {
        const to = ring[(at + 1) % ring.length]!;
        const long = Math.hypot(to.x - from.x, to.y - from.y);
        // Four times the angle, so that all four sides of a house say the same.
        const angle = Math.atan2(to.y - from.y, to.x - from.x) * 4;
        sin += Math.sin(angle) * long;
        cos += Math.cos(angle) * long;
      });
    }
    const angle = Math.atan2(sin, cos) / 4;
    const boxes = [angle, angle + Math.PI / 2].map((way) => boxAlong(patch, way));
    const box = boxes[0]!.longM >= boxes[1]!.longM ? boxes[0]! : boxes[1]!;
    const rows = Math.max(1, Math.round(box.wideM / ROW_M));
    return { ...box, wideM: Math.min(FRAME_MOST_M, box.wideM / rows) };
  }

  function boxAlong(patch: readonly number[], way: number): Frame {
    const [ux, uy] = [Math.cos(way), Math.sin(way)];
    let [fromU, toU, fromV, toV] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const cell of patch) {
      const { x, y } = map.placeOf(cell);
      const [u, v] = [x * ux + y * uy, y * ux - x * uy];
      fromU = Math.min(fromU, u);
      toU = Math.max(toU, u);
      fromV = Math.min(fromV, v);
      toV = Math.max(toV, v);
    }
    return {
      x: fromU * ux - fromV * uy,
      y: fromU * uy + fromV * ux,
      ux,
      uy,
      longM: toU - fromU,
      wideM: toV - fromV,
    };
  }
}

function areaOf(ring: readonly MapPoint[]): number {
  return Math.abs(
    ring.reduce((sum, { x, y }, at) => {
      const next = ring[(at + 1) % ring.length]!;
      return sum + (x * next.y - next.x * y) / 2;
    }, 0),
  );
}

/** A stretch of street, and half a width past either end so that no wedge is left at a bend. */
function corridor(from: MapPoint, to: MapPoint, halfM: number): readonly MapPoint[] {
  const long = Math.max(1e-6, Math.hypot(to.x - from.x, to.y - from.y));
  const [ux, uy] = [((to.x - from.x) / long) * halfM, ((to.y - from.y) / long) * halfM];
  return [
    { x: from.x - ux + uy, y: from.y - uy - ux },
    { x: to.x + ux + uy, y: to.y + uy - ux },
    { x: to.x + ux - uy, y: to.y + uy + ux },
    { x: from.x - ux - uy, y: from.y - uy + ux },
  ];
}

interface Look extends MapPoint {
  readonly outX: number;
  readonly outY: number;
}

function looksAlong(line: readonly MapPoint[]): readonly Look[] {
  return line.slice(1).flatMap((to, at) => {
    const from = line[at]!;
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    const count = Math.ceil(long / STEP_M);
    return Array.from({ length: count }, (_, n) => ({
      x: from.x + ((to.x - from.x) * (n + 0.5)) / count,
      y: from.y + ((to.y - from.y) * (n + 0.5)) / count,
      outX: -(to.y - from.y) / long,
      outY: (to.x - from.x) / long,
    }));
  });
}
