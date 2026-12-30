/**
 * Takes out the houses of the model that nobody was meant to see.
 *
 * The map draws some houses twice, once whole and once for a part of them, and the model stands a
 * block on both. The lower of the two is inside the other: at best it costs triangles, and where
 * they share a wall the two paints fight over it and flicker. The map also has sheds, porches and
 * strips of wall for buildings, and the model makes everything it knows no height of twenty metres
 * tall: a needle, or a sheet of plaster, six floors high in the middle of a lawn. And where the model
 * was cut out of the world, the houses on the cut kept some walls and lost their roofs.
 */
import type { BufferGeometry } from 'three';

/** A house with this much of it under the roof of another is a part of that one. */
const INSIDE = 0.85;
/** How far over the other its roof may be and still count as the same, metres. */
const LEVEL_M = 0.02;
/** Narrower than this and over {@link NEEDLE_M} tall is no house, whatever it leans on. */
const NARROW_M = 2.2;
const NEEDLE_M = 6;
/** Up to this wide and this big, one this many times as tall as wide is a house only in a row. */
const SLIM_M = 5.5;
const SMALL_M2 = 100;
const SLENDER = 4;
/** Nearer to a neighbour than this is in a row. */
const ROW_M = 1.5;
/** Faces with less than this to them, seen from above, are walls. In square metres. */
const WALL_M2 = 1e-3;
const CELL_M = 25;
/** How far in from its corners a roof is looked at, so that a shared wall is not a doubt. */
const INSET = 0.02;

type Face = readonly [number, number, number, number, number, number];

export interface Roof {
  readonly building: BufferGeometry;
  readonly top: number;
  readonly faces: Face[];
  area: number;
  /** The lowest its walls go. */
  foot: number;
}

export interface Tidied {
  readonly hidden: number;
  readonly needles: number;
  /** Sheets of wall, of any number of sides, that never had a roof on them. */
  readonly roofless: number;
}

/** Removes them from the geometry it is given, and says how many there were. */
export function tidyHouses(buildings: readonly BufferGeometry[], horizontalScale: number): Tidied {
  const roofs = roofsOf(buildings, horizontalScale);
  const table = new Map<string, Set<Roof>>();
  for (const roof of roofs) {
    for (const [ax, ay, bx, by, cx, cy] of roof.faces) {
      for (let col = cell(Math.min(ax, bx, cx)); col <= cell(Math.max(ax, bx, cx)); col += 1) {
        for (let row = cell(Math.min(ay, by, cy)); row <= cell(Math.max(ay, by, cy)); row += 1) {
          const key = `${String(col)},${String(row)}`;
          const here = table.get(key);
          if (here === undefined) table.set(key, new Set([roof]));
          else here.add(roof);
        }
      }
    }
  }

  const roofsAt = (x: number, y: number): Iterable<Roof> =>
    table.get(`${String(cell(x))},${String(cell(y))}`) ?? [];

  const spent = new Set<Roof>();
  let hidden = 0;
  // The smallest first, so that of two that are the same one stays.
  for (const roof of [...roofs].sort((a, b) => a.area - b.area)) {
    const [first] = roof.faces;
    if (first === undefined) continue;
    for (const other of roofsAt(first[0], first[1])) {
      if (other === roof || spent.has(other) || other.top < roof.top - LEVEL_M) continue;
      if (shareInside(roof, other) < INSIDE) continue;
      spent.add(roof);
      hidden += 1;
      break;
    }
  }
  let needles = 0;
  for (const roof of roofs) {
    const tallM = roof.top - roof.foot;
    const wideM = widthOf(roof);
    if (spent.has(roof) || tallM < NEEDLE_M || tallM < wideM * SLENDER) continue;
    const isSlim = wideM < SLIM_M && roof.area < SMALL_M2 && !isInRow(roof, roofsAt);
    if (wideM >= NARROW_M && !isSlim) continue;
    spent.add(roof);
    needles += 1;
  }
  const roofless = clearRoofless(buildings, horizontalScale);
  remove(buildings, horizontalScale, roofs, spent);
  return { hidden, needles, roofless };
}

/**
 * Removes the houses that stand where something else is put up: `share` of their roof or more is where
 * `isGone` says. Places are in metres of the model, east and north. Says how many there were.
 */
export function clearHouses(
  buildings: readonly BufferGeometry[],
  horizontalScale: number,
  isGone: (x: number, y: number) => boolean,
  share: number,
): number {
  const roofs = roofsOf(buildings, horizontalScale);
  const spent = new Set(
    roofs.filter((roof) => {
      let gone = 0;
      for (const face of roof.faces) {
        const spots = spotsOf(face);
        const there = spots.filter(([x = 0, y = 0]) => isGone(x, y));
        gone += (twiceArea(face) / 2) * (there.length / spots.length);
      }
      return gone / roof.area >= share;
    }),
  );
  remove(buildings, horizontalScale, roofs, spent);
  return spent.size;
}

function cell(metres: number): number {
  return Math.floor(metres / CELL_M);
}

/**
 * One entry for every run of level triangles of one height, with how far down its walls go. The
 * model has roofs and walls apart, by their paint, so a wall is looked up by the edge it hangs from.
 */
export function roofsOf(buildings: readonly BufferGeometry[], scale: number): Roof[] {
  const roofs: Roof[] = [];
  const holding = new Map<string, Roof>();
  for (const building of buildings) {
    let roof: Roof | undefined;
    eachFace(building, scale, (face, top, _low, edges) => {
      const area = twiceArea(face) / 2;
      if (area <= WALL_M2) return;
      if (roof?.top !== top || !touches(roof, face)) {
        roof = { building, top, faces: [], area: 0, foot: top };
        roofs.push(roof);
      }
      roof.faces.push(face);
      roof.area += area;
      for (const edge of edges) holding.set(edge, roof);
    });
  }
  for (const building of buildings) {
    eachFace(building, scale, (face, _top, low, edges) => {
      if (twiceArea(face) / 2 > WALL_M2) return;
      for (const edge of edges) {
        const roof = holding.get(edge);
        if (roof !== undefined) roof.foot = Math.min(roof.foot, low);
      }
    });
  }
  return roofs;
}

/** Two houses of one height in a row are two houses. The triangles of a roof share corners. */
function touches({ faces }: Roof, face: Face): boolean {
  return faces.some((other) => {
    let shared = 0;
    for (let a = 0; a < 6; a += 2) {
      for (let b = 0; b < 6; b += 2) {
        if (other[a] === face[b] && other[a + 1] === face[b + 1]) shared += 1;
      }
    }
    return shared >= 1;
  });
}

export function remove(
  buildings: readonly BufferGeometry[],
  scale: number,
  roofs: readonly Roof[],
  spent: ReadonlySet<Roof>,
): void {
  const lids = new Map<BufferGeometry, Set<string>>();
  const gone = new Set<string>();
  const kept = new Set<string>();
  for (const roof of roofs) {
    const edges = spent.has(roof) ? gone : kept;
    for (const face of roof.faces) {
      for (const edge of edgesOf(face, roof.top)) edges.add(edge);
      if (!spent.has(roof)) continue;
      const own = lids.get(roof.building) ?? new Set();
      lids.set(roof.building, own.add(`${String(roof.top)}|${face.join()}`));
    }
  }
  for (const building of buildings) {
    const index = building.getIndex();
    if (index === null) continue;
    const left: number[] = [];
    let at = 0;
    eachFace(building, scale, (face, top, _low, edges) => {
      const isSpent =
        twiceArea(face) / 2 > WALL_M2
          ? lids.get(building)?.has(`${String(top)}|${face.join()}`) === true
          : edges.some((edge) => gone.has(edge) && !kept.has(edge));
      if (!isSpent) left.push(index.getX(at), index.getX(at + 1), index.getX(at + 2));
      at += 3;
    });
    if (left.length < index.count) building.setIndex(left);
  }
}

/** Takes away the walls that stand together and at no corner meet a roof of their height. */
function clearRoofless(buildings: readonly BufferGeometry[], scale: number): number {
  const joined = new Map<string, string>();
  const find = (corner: string): string => {
    let root = corner;
    for (let up = joined.get(root); up !== undefined && up !== root; up = joined.get(root)) {
      root = up;
    }
    joined.set(corner, root);
    return root;
  };
  const roofed = new Set<string>();
  const sizes = new Map<string, number>();
  const walls: string[] = [];
  for (const building of buildings) {
    eachFace(building, scale, (face, _top, _low, edges) => {
      const corners = edges.flatMap(endsOf);
      if (twiceArea(face) / 2 > WALL_M2) {
        for (const corner of corners) roofed.add(corner);
        return;
      }
      const [first] = corners;
      if (first === undefined) return;
      walls.push(first);
      const root = find(first);
      for (const corner of corners) joined.set(find(corner), root);
    });
  }
  for (const corner of [...joined.keys()]) if (roofed.has(corner)) roofed.add(find(corner));
  for (const wall of walls) sizes.set(find(wall), (sizes.get(find(wall)) ?? 0) + 1);
  // One triangle alone is half a wall of a house that has its corners a hair elsewhere.
  const isRoofless = (corner: string): boolean =>
    !roofed.has(find(corner)) && (sizes.get(find(corner)) ?? 0) > 1;
  const gone = new Set(walls.filter(isRoofless).map(find));
  if (gone.size === 0) return 0;
  for (const building of buildings) {
    const index = building.getIndex();
    if (index === null) continue;
    const left: number[] = [];
    let at = 0;
    eachFace(building, scale, (face, _top, _low, edges) => {
      const [first] = edges.flatMap(endsOf);
      const isWall = twiceArea(face) / 2 <= WALL_M2;
      if (!isWall || first === undefined || !gone.has(find(first))) {
        left.push(index.getX(at), index.getX(at + 1), index.getX(at + 2));
      }
      at += 3;
    });
    if (left.length < index.count) building.setIndex(left);
  }
  return gone.size;
}

/** The two corners an edge of {@link edgesOf} runs between, each with its height. */
function endsOf(edge: string): string[] {
  const [top = '', ends = ''] = edge.split('|');
  return ends.split('>').map((end) => `${top}|${end}`);
}

export function eachFace(
  building: BufferGeometry,
  scale: number,
  visit: (face: Face, top: number, low: number, edges: readonly string[]) => void,
): void {
  const position = building.getAttribute('position');
  const index = building.getIndex();
  for (let at = 0; index !== null && at + 2 < index.count; at += 3) {
    const [a, b, c] = [index.getX(at), index.getX(at + 1), index.getX(at + 2)];
    const x = (corner: number): number => position.getX(corner) * scale;
    const y = (corner: number): number => position.getY(corner) * scale;
    const face: Face = [x(a), y(a), x(b), y(b), x(c), y(c)];
    const [az, bz, cz] = [position.getZ(a), position.getZ(b), position.getZ(c)];
    const top = Math.max(az, bz, cz);
    visit(face, top, Math.min(az, bz, cz), edgesOf(face, top));
  }
}

/** The sides of a face seen from above, whichever way round. A wall has one, and it twice over. */
function edgesOf([ax, ay, bx, by, cx, cy]: Face, top: number): string[] {
  const place = (x: number, y: number): string => `${x.toFixed(2)},${y.toFixed(2)}`;
  const [a, b, c] = [place(ax, ay), place(bx, by), place(cx, cy)];
  return [
    [a, b],
    [b, c],
    [c, a],
  ].flatMap(([from = '', to = '']) => {
    if (from === to) return [];
    return [`${top.toFixed(2)}|${from < to ? `${from}>${to}` : `${to}>${from}`}`];
  });
}

/** The middle of a face, and close to its corners and the middles of its sides. */
function spotsOf([ax, ay, bx, by, cx, cy]: Face): number[][] {
  const [mx, my] = [(ax + bx + cx) / 3, (ay + by + cy) / 3];
  const spots = [[mx, my]];
  for (const [x, y] of [
    [ax, ay],
    [bx, by],
    [cx, cy],
    [(ax + bx) / 2, (ay + by) / 2],
    [(bx + cx) / 2, (by + cy) / 2],
    [(cx + ax) / 2, (cy + ay) / 2],
  ] as const) {
    spots.push([x + (mx - x) * INSET, y + (my - y) * INSET]);
  }
  return spots;
}

/** How much of one roof is under the other, by its area. */
function shareInside(roof: Roof, other: Roof): number {
  let inside = 0;
  for (const face of roof.faces) {
    const spots = spotsOf(face);
    const under = spots.filter(([x = 0, y = 0]) => other.faces.some((lid) => isOver(lid, x, y)));
    inside += (Math.abs(twiceArea(face)) / 2) * (under.length / spots.length);
  }
  return inside / roof.area;
}

/** Whether another house stands against this one: a step out from a corner of it is under a roof. */
export function isInRow(roof: Roof, roofsAt: (x: number, y: number) => Iterable<Roof>): boolean {
  const corners = roof.faces.flatMap(([ax, ay, bx, by, cx, cy]) => [
    [ax, ay],
    [bx, by],
    [cx, cy],
  ]);
  return corners.some(([x = 0, y = 0]) =>
    [-ROW_M, 0, ROW_M].some((dx) =>
      [-ROW_M, 0, ROW_M].some((dy) => {
        for (const other of roofsAt(x + dx, y + dy)) {
          if (other !== roof && other.faces.some((lid) => isOver(lid, x + dx, y + dy))) return true;
        }
        return false;
      }),
    ),
  );
}

/** How wide a house would be if it were a box as long as it is. */
function widthOf({ faces, area }: Roof): number {
  let long = 0;
  const corners = faces.flatMap(([ax, ay, bx, by, cx, cy]) => [
    [ax, ay],
    [bx, by],
    [cx, cy],
  ]);
  for (const [x = 0, y = 0] of corners) {
    for (const [u = 0, v = 0] of corners) long = Math.max(long, Math.hypot(x - u, y - v));
  }
  return area / long;
}

function twiceArea([ax, ay, bx, by, cx, cy]: Face): number {
  return (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
}

export function isOver(face: Face, x: number, y: number): boolean {
  const [ax, ay, bx, by, cx, cy] = face;
  const area = twiceArea(face);
  const wb = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
  const wc = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
  return wb >= -1e-6 && wc >= -1e-6 && wb + wc <= 1 + 1e-6;
}
