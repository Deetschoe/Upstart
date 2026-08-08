/**
 * Planar polygon maths, in the local ground plane.
 *
 * Everything here works in `(x, z)` — East and South — with `y` (Up) left out entirely.
 * The frame is right-handed (`x̂ × ŷ = ẑ`, since East × Up = South), which has one
 * consequence worth stating loudly because getting it wrong turns every roof black:
 *
 *     For a triangle (a, b, c), the upward component of (b−a) × (c−a) equals −2 × the
 *     shoelace area of (a, b, c) in the (x, z) plane.
 *
 * So an **upward-facing** face is one whose shoelace area is **negative**. That is the
 * opposite of the usual "counter-clockwise is up" intuition, purely because z points
 * South rather than North.
 */

export interface Point2 {
  readonly x: number;
  readonly z: number;
}

/** Twice the shoelace area. Negative for an upward-facing ring in this frame. */
export function doubleSignedArea(ring: readonly Point2[]): number {
  let total = 0;
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index];
    const next = ring[(index + 1) % ring.length];
    if (current === undefined || next === undefined) continue;
    total += current.x * next.z - next.x * current.z;
  }
  return total;
}

/** Unsigned planar area in square metres. */
export function ringArea(ring: readonly Point2[]): number {
  return Math.abs(doubleSignedArea(ring)) / 2;
}

/**
 * Area centroid. Falls back to the vertex mean for a degenerate ring, because a building
 * with zero area still has to be assigned to some tile before it is rejected.
 */
export function ringCentroid(ring: readonly Point2[]): Point2 {
  const doubleArea = doubleSignedArea(ring);
  if (Math.abs(doubleArea) < 1e-9) {
    let x = 0;
    let z = 0;
    for (const point of ring) {
      x += point.x;
      z += point.z;
    }
    const count = Math.max(1, ring.length);
    return { x: x / count, z: z / count };
  }
  let x = 0;
  let z = 0;
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index];
    const next = ring[(index + 1) % ring.length];
    if (current === undefined || next === undefined) continue;
    const cross = current.x * next.z - next.x * current.z;
    x += (current.x + next.x) * cross;
    z += (current.z + next.z) * cross;
  }
  return { x: x / (3 * doubleArea), z: z / (3 * doubleArea) };
}

/** Reverses the ring if needed so its faces point the requested way. */
export function orientRing(ring: readonly Point2[], upward: boolean): Point2[] {
  const isUpward = doubleSignedArea(ring) < 0;
  return isUpward === upward ? [...ring] : [...ring].reverse();
}

/**
 * Drops the repeated closing vertex and any consecutive duplicates.
 *
 * GeoJSON rings close explicitly and LiDAR-derived footprints are full of vertices a
 * millimetre apart. Both produce zero-length edges, which make the ear clipper emit
 * degenerate triangles and the wall builder emit zero-area quads.
 */
export function dedupeRing(ring: readonly Point2[], epsilonM = 0.02): Point2[] {
  const cleaned: Point2[] = [];
  for (const point of ring) {
    const previous = cleaned[cleaned.length - 1];
    if (
      previous !== undefined &&
      Math.hypot(point.x - previous.x, point.z - previous.z) < epsilonM
    ) {
      continue;
    }
    cleaned.push(point);
  }
  while (cleaned.length > 1) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (first === undefined || last === undefined) break;
    if (Math.hypot(first.x - last.x, first.z - last.z) >= epsilonM) break;
    cleaned.pop();
  }
  return cleaned;
}

/** Perpendicular distance from `point` to the infinite line through `a` and `b`. */
function perpendicularDistance(point: Point2, a: Point2, b: Point2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared < 1e-12) {
    return Math.hypot(point.x - a.x, point.z - a.z);
  }
  return Math.abs(dz * (point.x - a.x) - dx * (point.z - a.z)) / Math.sqrt(lengthSquared);
}

/** Douglas–Peucker on an open polyline. Endpoints are always kept. */
export function simplifyPolyline(points: readonly Point2[], toleranceM: number): Point2[] {
  if (points.length <= 2) return [...points];
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;

  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const span = stack.pop();
    if (span === undefined) break;
    const [start, end] = span;
    const a = points[start];
    const b = points[end];
    if (a === undefined || b === undefined) continue;
    let worstIndex = -1;
    let worstDistance = toleranceM;
    for (let index = start + 1; index < end; index += 1) {
      const point = points[index];
      if (point === undefined) continue;
      const distance = perpendicularDistance(point, a, b);
      if (distance > worstDistance) {
        worstDistance = distance;
        worstIndex = index;
      }
    }
    if (worstIndex >= 0) {
      keep[worstIndex] = 1;
      stack.push([start, worstIndex], [worstIndex, end]);
    }
  }

  const result: Point2[] = [];
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    if (keep[index] === 1 && point !== undefined) result.push(point);
  }
  return result;
}

/**
 * Douglas–Peucker on a closed ring.
 *
 * Split at the two vertices furthest apart before simplifying: running the open-polyline
 * algorithm on a ring anchored at its arbitrary first vertex lets that vertex survive
 * while a genuine corner two positions away is smoothed off, which visibly rotates the
 * building.
 */
export function simplifyRing(ring: readonly Point2[], toleranceM: number): Point2[] {
  if (ring.length <= 4) return [...ring];

  const first = ring[0];
  if (first === undefined) return [];
  let farthest = 0;
  let farthestDistance = -1;
  for (let index = 1; index < ring.length; index += 1) {
    const point = ring[index];
    if (point === undefined) continue;
    const distance = Math.hypot(point.x - first.x, point.z - first.z);
    if (distance > farthestDistance) {
      farthestDistance = distance;
      farthest = index;
    }
  }

  const front = simplifyPolyline(ring.slice(0, farthest + 1), toleranceM);
  const back = simplifyPolyline([...ring.slice(farthest), first], toleranceM);
  // `front` ends at the split vertex and `back` starts at it and ends at the anchor; drop
  // both repeats so the ring closes implicitly.
  return [...front, ...back.slice(1, -1)];
}

/**
 * Reduces a ring to at most `maxVertices` by repeatedly removing the vertex whose removal
 * changes the area least — Visvalingam–Whyatt, recomputed each pass.
 *
 * O(n²) with n ≤ 200, which for a thousand buildings is a few milliseconds and buys a
 * property the greedy single-pass version does not have: the result depends only on the
 * ring, never on the order vertices were considered in.
 */
export function limitRingVertices(ring: readonly Point2[], maxVertices: number): Point2[] {
  const points = [...ring];
  while (points.length > maxVertices && points.length > 3) {
    let victim = -1;
    let smallest = Number.POSITIVE_INFINITY;
    for (let index = 0; index < points.length; index += 1) {
      const previous = points[(index - 1 + points.length) % points.length];
      const current = points[index];
      const next = points[(index + 1) % points.length];
      if (previous === undefined || current === undefined || next === undefined) continue;
      const area = Math.abs(
        (current.x - previous.x) * (next.z - previous.z) -
          (next.x - previous.x) * (current.z - previous.z),
      );
      // Strict `<` so ties resolve to the lowest index, making the result reproducible.
      if (area < smallest) {
        smallest = area;
        victim = index;
      }
    }
    if (victim < 0) break;
    points.splice(victim, 1);
  }
  return points;
}

/** Even-odd point-in-polygon. Used to match a DataSF footprint to an OSM building way. */
export function pointInRing(point: Point2, ring: readonly Point2[]): boolean {
  let inside = false;
  for (
    let index = 0, previous = ring.length - 1;
    index < ring.length;
    previous = index, index += 1
  ) {
    const a = ring[index];
    const b = ring[previous];
    if (a === undefined || b === undefined) continue;
    const straddles = a.z > point.z !== b.z > point.z;
    if (!straddles) continue;
    const crossingX = ((b.x - a.x) * (point.z - a.z)) / (b.z - a.z) + a.x;
    if (point.x < crossingX) inside = !inside;
  }
  return inside;
}

export interface Rect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** Axis-aligned bounding box of a ring. */
export function ringBounds(ring: readonly Point2[]): Rect {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (const point of ring) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.z < minZ) minZ = point.z;
    if (point.z > maxZ) maxZ = point.z;
  }
  return { minX, maxX, minZ, maxZ };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minZ <= b.maxZ && a.maxZ >= b.minZ;
}
