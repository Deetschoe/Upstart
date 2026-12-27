/**
 * The San Francisco model's houses with fewer corners.
 *
 * Every house in it is a footprint pushed straight up: a level roof, and a wall under each of
 * its edges. A mesh simplifier does not know that and spends its effort leaning walls over. So
 * the footprints are read back out of the roofs, drawn again with the bays and light wells left
 * out, and pushed up again: closed, upright, and exactly as tall as they were, which matters
 * because `paintLayer` picks a house's colour from the height of its roof.
 *
 * Offline only, for `sf-chunks.ts`. Everything is in model axes, where up is `z`, and metres.
 */
import { ShapeUtils, Vector2 } from 'three';

/** Points closer than this are one point. */
const SAME_M = 0.02;
/** Above this a face is a roof. The model has nothing between upright and level. */
const LEVEL = 0.7;

export interface SfPrisms {
  readonly positions: readonly number[];
  readonly normals: readonly number[];
  readonly indices: readonly number[];
}

interface Corner {
  readonly x: number;
  readonly y: number;
}

/** Douglas and Peucker's, around a ring. Nothing it leaves out was further off than `errorM`. */
export function simplifyRing<T extends Corner>(ring: readonly T[], errorM: number): T[] {
  const [first] = ring;
  if (first === undefined || ring.length < 4) {
    return [...ring];
  }
  // Split at the corner farthest from the centre and the one farthest from that, both of which
  // are certain to be on the outline that is left.
  const centre = {
    x: ring.reduce((sum, { x }) => sum + x, 0) / ring.length,
    y: ring.reduce((sum, { y }) => sum + y, 0) / ring.length,
  };
  const farthest = (from: Corner): number => {
    let best = 0;
    let bestM = -1;
    ring.forEach(({ x, y }, index) => {
      const awayM = Math.hypot(x - from.x, y - from.y);
      if (awayM > bestM) {
        best = index;
        bestM = awayM;
      }
    });
    return best;
  };
  const start = farthest(centre);
  const middle = farthest(ring[start] ?? first);
  const kept = new Set([start, middle]);
  const walk = (from: number, count: number): void => {
    const a = ring[from];
    const b = ring[(from + count) % ring.length];
    if (a === undefined || b === undefined) {
      return;
    }
    let worst = 0;
    let worstM = errorM;
    for (let step = 1; step < count; step++) {
      const awayM = distanceToRun(ring[(from + step) % ring.length] ?? a, a, b);
      if (awayM > worstM) {
        worst = step;
        worstM = awayM;
      }
    }
    if (worst > 0) {
      kept.add((from + worst) % ring.length);
      walk(from, worst);
      walk((from + worst) % ring.length, count - worst);
    }
  };
  const half = (middle - start + ring.length) % ring.length;
  walk(start, half);
  walk(middle, ring.length - half);
  return ring.filter((_, index) => kept.has(index));
}

function distanceToRun(point: Corner, a: Corner, b: Corner): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const squared = dx * dx + dy * dy;
  const share =
    squared === 0
      ? 0
      : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / squared));
  return Math.hypot(point.x - a.x - dx * share, point.y - a.y - dy * share);
}

interface RoofCorner extends Corner {
  readonly top: number;
  /** The lowest the walls under this corner reach. */
  readonly foot: number;
}

/** Reads the houses out of a pile of triangles and pushes simpler ones up in their place. */
export function simplifyHouses(
  indices: ArrayLike<number>,
  local: ArrayLike<number>,
  errorM: number,
  leastAreaM2: number,
): SfPrisms {
  const at = (vertex: number, axis: number): number => local[vertex * 3 + axis] ?? 0;
  const ids = new Map<string, number>();
  const corners: { x: number; y: number; top: number; foot: number }[] = [];
  const cornerOf = (x: number, y: number, top: number): number => {
    const key = [x, y, top].map((value) => Math.round(value / SAME_M)).join();
    let id = ids.get(key);
    if (id === undefined) {
      id = corners.length;
      ids.set(key, id);
      corners.push({ x, y, top, foot: top });
    }
    return id;
  };

  const roofs: [number, number, number][] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] ?? 0, indices[i + 1] ?? 0, indices[i + 2] ?? 0];
    const u = [0, 1, 2].map((axis) => at(b, axis) - at(a, axis)) as [number, number, number];
    const v = [0, 1, 2].map((axis) => at(c, axis) - at(a, axis)) as [number, number, number];
    const nx = u[1] * v[2] - u[2] * v[1];
    const ny = u[2] * v[0] - u[0] * v[2];
    const nz = u[0] * v[1] - u[1] * v[0];
    if (nz > LEVEL * Math.hypot(nx, ny, nz)) {
      roofs.push(
        [a, b, c].map((vertex) => cornerOf(at(vertex, 0), at(vertex, 1), at(vertex, 2))) as [
          number,
          number,
          number,
        ],
      );
      continue;
    }
    // Every wall triangle has a corner on the roof line and says how far down it goes there.
    const top = Math.max(at(a, 2), at(b, 2), at(c, 2));
    for (const vertex of [a, b, c]) {
      const corner = corners[cornerOf(at(vertex, 0), at(vertex, 1), top)];
      if (corner !== undefined) {
        corner.foot = Math.min(corner.foot, at(vertex, 2));
      }
    }
  }

  const out = { positions: [] as number[], normals: [] as number[], indices: [] as number[] };
  const put = (x: number, y: number, z: number, normal: readonly number[]): number => {
    out.positions.push(x, y, z);
    out.normals.push(...normal);
    return out.positions.length / 3 - 1;
  };

  for (const roof of roofIslands(roofs)) {
    const rings = ringsOf(roof).map((ring) =>
      simplifyRing(
        ring.flatMap((id) => corners[id] ?? []),
        errorM,
      ),
    );
    const areas = rings.map((ring) => ShapeUtils.area(ring.map(({ x, y }) => new Vector2(x, y))));
    const outer = areas.indexOf(Math.max(...areas));
    const outline = rings[outer];
    if (outline === undefined || outline.length < 3 || (areas[outer] ?? 0) < leastAreaM2) {
      continue;
    }
    const holes = rings.filter(
      (ring, index) => index !== outer && ring.length >= 3 && -(areas[index] ?? 0) >= leastAreaM2,
    );
    const flat = (ring: readonly RoofCorner[]): Vector2[] =>
      ring.map(({ x, y }) => new Vector2(x, y));
    const lid = [...outline, ...holes.flat()];
    const base = lid.map(({ x, y, top }) => put(x, y, top, [0, 0, 1]));
    for (const face of ShapeUtils.triangulateShape(flat(outline), holes.map(flat))) {
      out.indices.push(...face.map((corner) => base[corner] ?? 0));
    }
    // Anticlockwise around the outline and clockwise around a hole, so the wall is always on
    // the right-hand side of the run from one corner to the next.
    for (const ring of [outline, ...holes]) {
      ring.forEach((from, index) => {
        const to = ring[(index + 1) % ring.length] ?? from;
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        const normal = [(to.y - from.y) / length, -(to.x - from.x) / length, 0];
        const [a, b, c, d] = [
          put(from.x, from.y, from.foot, normal),
          put(to.x, to.y, to.foot, normal),
          put(to.x, to.y, to.top, normal),
          put(from.x, from.y, from.top, normal),
        ];
        out.indices.push(a, b, c, a, c, d);
      });
    }
  }
  return out;
}

/** Roof triangles that share an edge are one roof. */
function roofIslands(roofs: readonly [number, number, number][]): [number, number, number][][] {
  const byEdge = new Map<string, number>();
  const parent = roofs.map((_, index) => index);
  const find = (index: number): number => {
    let root = index;
    while (parent[root] !== root) {
      root = parent[root] ?? root;
    }
    parent[index] = root;
    return root;
  };
  roofs.forEach((roof, index) => {
    for (let side = 0; side < 3; side++) {
      const [a, b] = [roof[side] ?? 0, roof[(side + 1) % 3] ?? 0];
      // Only an edge run the other way joins: two roofs lying one on the other stay two.
      const other = byEdge.get(`${String(b)}>${String(a)}`);
      if (other !== undefined) {
        parent[find(index)] = find(other);
      }
      byEdge.set(`${String(a)}>${String(b)}`, index);
    }
  });
  const islands = new Map<number, [number, number, number][]>();
  roofs.forEach((roof, index) => {
    const root = find(index);
    islands.set(root, [...(islands.get(root) ?? []), roof]);
  });
  return [...islands.values()];
}

/** The outlines of a patch of triangles: the edges only one of them has, joined end to end. */
function ringsOf(roof: readonly (readonly [number, number, number])[]): number[][] {
  const edges = new Set<string>();
  for (const [a, b, c] of roof) {
    for (const [from, to] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      if (!edges.delete(`${String(to)}>${String(from)}`)) {
        edges.add(`${String(from)}>${String(to)}`);
      }
    }
  }
  const next = new Map<number, number[]>();
  for (const edge of edges) {
    const [from = 0, to = 0] = edge.split('>').map(Number);
    next.set(from, [...(next.get(from) ?? []), to]);
  }
  const rings: number[][] = [];
  for (const start of next.keys()) {
    while ((next.get(start)?.length ?? 0) > 0) {
      const ring: number[] = [];
      let here: number | undefined = start;
      while (here !== undefined) {
        const seen = ring.indexOf(here);
        if (seen !== -1) {
          // Two parts of an outline that touch at a corner are two outlines.
          rings.push(ring.splice(seen));
        }
        ring.push(here);
        here = next.get(here)?.pop();
      }
    }
  }
  return rings.filter((ring) => ring.length >= 3);
}
