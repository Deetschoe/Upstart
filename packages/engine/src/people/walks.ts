/** Finding a way along the pavements. The pavements themselves are `mission-walks.ts`. */

import { isOpenBeside } from '../district/bake-edge.js';
import { besidePavements } from '../district/roads.js';

import { MISSION_WALK_LINKS, MISSION_WALK_POINTS } from './mission-walks.js';
import { ALLEY, PAVEMENT, STREET } from './walk-kinds.js';

export { ALLEY, PAVEMENT, STREET };

export interface WalkLink {
  readonly to: number;
  readonly kind: number;
  readonly lengthM: number;
}

export interface Walks {
  readonly count: number;
  x(point: number): number;
  z(point: number): number;
  links(point: number): readonly WalkLink[];
  /** Points within `radiusM`, written to `out`, which is emptied first. */
  near(x: number, z: number, radiusM: number, out: number[]): void;
  /** The closest point, or -1 for none within `radiusM`. */
  nearest(x: number, z: number, radiusM: number): number;
}

const CELL_M = 32;
/** A stretch of pavement with fewer corners than this is a traffic island. */
const SMALLEST_NETWORK = 8;

function cellOf(x: number, z: number): number {
  return Math.floor(x / CELL_M) * 4096 + Math.floor(z / CELL_M);
}

export function createWalks(points: readonly number[], links: readonly number[]): Walks {
  const count = points.length / 2;
  const at = (point: number, axis: number): number => points[point * 2 + axis] ?? 0;
  const out: WalkLink[][] = Array.from({ length: count }, () => []);
  for (let from = 0; from + 2 < links.length; from += 3) {
    const a = links[from] ?? 0;
    const b = links[from + 1] ?? 0;
    const kind = links[from + 2] ?? PAVEMENT;
    const lengthM = Math.hypot(at(a, 0) - at(b, 0), at(a, 1) - at(b, 1));
    out[a]?.push({ to: b, kind, lengthM });
    out[b]?.push({ to: a, kind, lengthM });
  }

  const seen = new Uint8Array(count);
  const cells = new Map<number, number[]>();
  for (let start = 0; start < count; start += 1) {
    if (seen[start] === 1) continue;
    const together = [start];
    seen[start] = 1;
    for (let next = 0; next < together.length; next += 1) {
      for (const { to } of out[together[next] ?? 0] ?? []) {
        if (seen[to] === 1) continue;
        seen[to] = 1;
        together.push(to);
      }
    }
    if (together.length < SMALLEST_NETWORK) continue;
    for (const point of together) {
      const cell = cellOf(at(point, 0), at(point, 1));
      const list = cells.get(cell);
      if (list === undefined) cells.set(cell, [point]);
      else list.push(point);
    }
  }

  const each = (x: number, z: number, radiusM: number, visit: (p: number, d: number) => void) => {
    for (
      let cx = Math.floor((x - radiusM) / CELL_M);
      cx <= Math.floor((x + radiusM) / CELL_M);
      cx += 1
    ) {
      for (
        let cz = Math.floor((z - radiusM) / CELL_M);
        cz <= Math.floor((z + radiusM) / CELL_M);
        cz += 1
      ) {
        for (const point of cells.get(cx * 4096 + cz) ?? []) {
          const distance = Math.hypot(at(point, 0) - x, at(point, 1) - z);
          if (distance <= radiusM) visit(point, distance);
        }
      }
    }
  };

  return {
    count,
    x: (point) => at(point, 0),
    z: (point) => at(point, 1),
    links: (point) => out[point] ?? [],
    near(x, z, radiusM, found) {
      found.length = 0;
      each(x, z, radiusM, (point) => found.push(point));
    },
    nearest(x, z, radiusM) {
      let best = -1;
      let bestM = Infinity;
      each(x, z, radiusM, (point, distance) => {
        if (distance >= bestM) return;
        best = point;
        bestM = distance;
      });
      return best;
    },
  };
}

export function createMissionWalks(): Walks {
  const beside = besidePavements(isOpenBeside);
  const first = MISSION_WALK_POINTS.length / 2;
  // A point is a number of its own and a link is two of them and a kind.
  const links = beside.links.map((value, n) => (n % 3 === 2 ? value : value + first));
  return createWalks([...MISSION_WALK_POINTS, ...beside.points], [...MISSION_WALK_LINKS, ...links]);
}

export interface Stroll {
  /** Where they came from, so they do not turn on their heel. -1 for nowhere yet. */
  readonly from: number;
  readonly homeX: number;
  readonly homeZ: number;
  readonly radiusM: number;
}

/**
 * Which way at a corner. Not back unless it is a dead end, over a street only now and then, and
 * homeward for anybody who has wandered out of their patch.
 */
export function chooseLink(
  walks: Walks,
  at: number,
  stroll: Stroll,
  random: () => number,
): WalkLink | null {
  const links = walks.links(at);
  const away = Math.hypot(walks.x(at) - stroll.homeX, walks.z(at) - stroll.homeZ);
  const strayed = away > stroll.radiusM;
  let total = 0;
  const weigh = (link: WalkLink): number => {
    if (link.to === stroll.from) return links.length === 1 ? 1 : 0.02;
    const toHome = Math.hypot(walks.x(link.to) - stroll.homeX, walks.z(link.to) - stroll.homeZ);
    if (strayed) return toHome < away ? 4 : 0.2;
    return link.kind === STREET ? 0.35 : 1;
  };
  for (const link of links) total += weigh(link);
  let left = random() * total;
  for (const link of links) {
    left -= weigh(link);
    if (left <= 0) return link;
  }
  return links[links.length - 1] ?? null;
}
