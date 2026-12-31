/**
 * The places round the model that somebody builds by hand, and what each wants cleared for it.
 *
 * An area has a file of its own here. What it lists is left out of the bake, so after a change
 * `node scripts/outer/bake.mjs --area NAME` has to run, which redoes only the squares it touches.
 */
import type { LandShape } from '../../world/sf-land-use.js';
import type { Survey } from '../../world/sf-land.js';
import type { SfPlacement } from '../../world/sf-source.js';
import type { Way } from '../../world/sf-ways.js';
import type { Footprint } from '../bake/houses.js';
import { squareAt, squareName } from '../ground.js';
import type { Corners, CoveredGround, OuterArea } from './area.js';
import { BRIDGE } from './bridge.js';
import { COAST } from './coast.js';
import { EAST } from './east.js';
import { FORTMASON } from './fortmason.js';
import { GROVE } from './grove.js';
import { PARK } from './park.js';
import { PIER } from './pier.js';
import { QUARTERS } from './quarters.js';
import { SOUTH } from './south.js';
import { STATION_YARDS } from './stations.js';

export const AREAS: Readonly<Record<string, OuterArea>> = Object.freeze({
  pier: PIER,
  fortmason: FORTMASON,
  bridge: BRIDGE,
  park: PARK,
  coast: COAST,
  south: SOUTH,
  east: EAST,
  grove: GROVE,
  quarters: QUARTERS,
  stations: STATION_YARDS,
});

export function isInside(corners: Corners, x: number, z: number): boolean {
  let inside = false;
  corners.forEach(([ax, az], n) => {
    const [bx, bz] = corners.at(n - 1)!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) {
      inside = !inside;
    }
  });
  return inside;
}

/** How far outside an outline a place is; 0 inside it. */
export function awayFrom(corners: Corners, x: number, z: number): number {
  if (isInside(corners, x, z)) {
    return 0;
  }
  return Math.min(
    ...corners.map(([ax, az], n) => {
      const [bx, bz] = corners.at(n - 1)!;
      const [dx, dz] = [bx - ax, bz - az];
      const along = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
      const share = Math.min(1, Math.max(0, along));
      return Math.hypot(x - ax - dx * share, z - az - dz * share);
    }),
  );
}

const listed = (
  what: 'houses' | 'streets' | 'furniture' | 'treeless' | 'piers' | 'sheds',
): readonly Corners[] => Object.values(AREAS).flatMap((area) => area[what]);

/** Whether trees, lamps and the like are to stay away from here. */
export function isKeptBare(x: number, z: number): boolean {
  return listed('furniture').some((corners) => isInside(corners, x, z));
}

/** Whether the land is open here: benches and lamps may stand, and trees not. */
export function isTreeless(x: number, z: number): boolean {
  return listed('treeless').some((corners) => isInside(corners, x, z));
}

/** Whether a way that ends here ends at something an area has built, which carries it on. */
export function isAtArea(x: number, z: number): boolean {
  return listed('streets').some((corners) => awayFrom(corners, x, z) < AT_M);
}

/** The names of the squares an area has something to say about, with a hand's breadth round it. */
export function squaresOf({
  houses,
  streets,
  piers,
  level,
  sheds,
  ground,
}: OuterArea): readonly string[] {
  const names = new Set<string>();
  const outlines = [
    ...[...houses, ...streets, ...piers, ...sheds].map((corners) => ({ corners, by: 40 })),
    ...ground.map(({ within }) => ({ corners: within, by: 40 })),
    ...level.map(({ within, fadeM }) => ({ corners: within, by: fadeM + 40 })),
  ];
  for (const { corners, by } of outlines) {
    const xs = corners.map(([x]) => x);
    const zs = corners.map(([, z]) => z);
    const from = squareAt(Math.min(...xs) - by, Math.min(...zs) - by);
    const to = squareAt(Math.max(...xs) + by, Math.max(...zs) + by);
    for (let col = from.col; col <= to.col; col += 1) {
      for (let row = from.row; row <= to.row; row += 1) {
        names.add(squareName({ col, row }));
      }
    }
  }
  return [...names];
}

export interface OpenData {
  readonly survey: Survey;
  readonly houses: readonly Footprint[];
  readonly shapes: readonly LandShape[];
  readonly ways: readonly Way[];
  readonly placement: SfPlacement;
}

/** The open data, less what the areas want out of the way. */
export function withAreas(data: OpenData): OpenData {
  const { offsetX, offsetZ, horizontalScale } = data.placement;
  const isClear = (outlines: readonly Corners[], x: number, z: number): boolean =>
    !outlines.some((corners) => isInside(corners, x, z));
  const cleared = listed('houses');
  const unpaved = listed('streets');
  const works = listed('sheds');
  const floating = listed('piers');
  const isLaid = ({ kind, rings }: LandShape): boolean => {
    const [outline = []] = rings;
    if (kind !== 'pier' || floating.length === 0) return true;
    const xs = outline.map(({ x }) => x + offsetX);
    const zs = outline.map(({ y }) => offsetZ - y);
    const middle = (all: readonly number[]): number => (Math.min(...all) + Math.max(...all)) / 2;
    return isClear(floating, middle(xs), middle(zs));
  };

  const ways = data.ways.flatMap((way) => {
    const runs: { x: number; y: number }[][] = [[]];
    const line = densely(way.points, unpaved.length > 0);
    const isOut = ({ x, y }: { readonly x: number; readonly y: number }): boolean =>
      isClear(unpaved, x + offsetX, offsetZ - y);
    line.forEach((point, n) => {
      const before = line[n - 1];
      if (isOut(point)) {
        if (runs.at(-1)!.length === 0 && before !== undefined) {
          runs.at(-1)!.push(edgeBetween(point, before, isOut));
        }
        runs.at(-1)!.push(point);
      } else if (runs.at(-1)!.length > 0) {
        runs.at(-1)!.push(edgeBetween(before!, point, isOut));
        runs.push([]);
      }
    });
    // One that begins inside is a single run as well, and one that never comes out an empty one.
    return runs[0]?.length === line.length
      ? [way]
      : runs.filter((run) => run.length > 1).map((points) => ({ ...way, points }));
  });

  const { cols, minX, minY, stepX, stepY } = data.survey;
  const heights = data.survey.heights.slice();
  for (const { within, y, fadeM } of Object.values(AREAS).flatMap(({ level }) => level)) {
    heights.forEach((old, at) => {
      const col = at % cols;
      const x = (minX + col * stepX) * horizontalScale + offsetX;
      const z = offsetZ - (minY + ((at - col) / cols) * stepY) * horizontalScale;
      const away = Math.max(0, awayFrom(within, x, z) - POINT_M) / Math.max(1, fadeM);
      if (away < 1) {
        heights[at] = y + (old - y) * away * away * (3 - 2 * away);
      }
    });
  }
  const covers = (order: CoveredGround['over']): LandShape[] =>
    Object.values(AREAS).flatMap(({ ground }) =>
      ground
        .filter(({ over }) => over === order)
        .map(({ within, kind, detail = 0 }) => ({
          kind,
          detail,
          rings: [within.map(([x, z]) => ({ x: x - offsetX, y: offsetZ - z }))],
        })),
    );
  const laid = data.shapes.filter(isLaid);
  const firstLines = laid.findIndex(({ kind }) => !UNDER.has(kind));
  const soft = firstLines < 0 ? laid.length : firstLines;
  return {
    ...data,
    ways,
    houses: data.houses
      .filter(({ centre: { x, z } }) => isClear(cleared, x, z))
      .map((house) =>
        house.use === 'home' && !isClear(works, house.centre.x, house.centre.z)
          ? { ...house, use: 'shed' }
          : house,
      ),
    shapes: [
      ...covers(undefined),
      ...laid.slice(0, soft),
      ...covers('growth'),
      ...laid.slice(soft),
      ...covers('all'),
    ],
    survey: { ...data.survey, heights },
  };
}

/** What the map says first, being only what grows or lies there: all else it says is on top. */
const UNDER: ReadonlySet<LandShape['kind']> = new Set(['grass', 'wood', 'sand', 'dirt', 'paving']);
/** Half the distance between points of the ground: those just outside a flat bit are part of it. */
const POINT_M = 16;
const STEP_M = 4;
/** What a path that is laid next to an outline may still fall short of it. */
const AT_M = 3;

/** The last place on the way from one that is out of an outline to one in it, to a hand's breadth. */
function edgeBetween(
  out: { readonly x: number; readonly y: number },
  within: { readonly x: number; readonly y: number },
  isOut: (at: { readonly x: number; readonly y: number }) => boolean,
): { x: number; y: number } {
  let [from, to] = [0, 1];
  const at = (share: number): { x: number; y: number } => ({
    x: out.x + (within.x - out.x) * share,
    y: out.y + (within.y - out.y) * share,
  });
  while (to - from > 0.02) {
    const middle = (from + to) / 2;
    if (isOut(at(middle))) from = middle;
    else to = middle;
  }
  return at(from);
}

/** Points close enough together for a line to be cut where it has to be. */
function densely(
  points: Way['points'],
  isWanted: boolean,
): readonly { readonly x: number; readonly y: number }[] {
  if (!isWanted) {
    return points;
  }
  return points.flatMap((to, n) => {
    const from = points[n - 1];
    if (from === undefined) {
      return [to];
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP_M));
    return Array.from({ length: steps }, (_, step) =>
      step === steps - 1
        ? to
        : {
            x: from.x + ((to.x - from.x) * (step + 1)) / steps,
            y: from.y + ((to.y - from.y) * (step + 1)) / steps,
          },
    );
  });
}
