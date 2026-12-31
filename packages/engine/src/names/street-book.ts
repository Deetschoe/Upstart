/**
 * Every street of San Francisco by name: where it runs, what it crosses, and which park is which.
 *
 * Two small files, `content/sf/street-names.txt` and that of the far south, written by `scripts/sf-addresses.mjs` from the
 * city's own lists. The sign on the screen, the signs on the corners and the names on the map all
 * read this, so they never disagree. It knows the names only: it works just as well where nobody
 * has built the street.
 */

/** How wide a street is, as the city counts it: 1 a freeway, 2 the widest, 6 an alley. */
export type StreetSize = 1 | 2 | 3 | 4 | 5 | 6;

export interface Street {
  /** "Mission St", or the number alone for a freeway. */
  readonly name: string;
  readonly isFreeway: boolean;
  /** Of its widest part. */
  readonly size: StreetSize;
  /** The two sides of a divided street are lines of their own. */
  readonly lines: readonly StreetLine[];
}

export interface StreetLine {
  readonly size: StreetSize;
  /** x and z in turn, whole metres. */
  readonly points: Float32Array;
}

/** A street that passes near a point, where it comes closest. */
export interface StreetNear {
  readonly street: Street;
  readonly size: StreetSize;
  readonly distanceM: number;
  /** Unit vector along it. Which of the two ways is not said. */
  readonly dirX: number;
  readonly dirZ: number;
}

export interface CornerArm {
  readonly street: Street;
  readonly size: StreetSize;
  readonly dirX: number;
  readonly dirZ: number;
}

/** Where streets of different names meet. */
export interface Corner {
  readonly x: number;
  readonly z: number;
  /** One for each name, the widest street first. */
  readonly arms: readonly CornerArm[];
}

export interface Place {
  readonly name: string;
  /** Closed without saying the first point twice. */
  readonly outlines: readonly Float32Array[];
}

export interface StreetBook {
  readonly streets: readonly Street[];
  readonly places: readonly Place[];
  readonly corners: readonly Corner[];
  /** The streets within reach, each once, the closest first. */
  near(x: number, z: number, reachM: number): readonly StreetNear[];
  cornersNear(x: number, z: number, reachM: number): readonly Corner[];
  /** The park a point is in. */
  placeAt(x: number, z: number): string | null;
}

const CELL_M = 64;
/** A street that ends on another stops at its middle, give or take what the outline was thinned. */
const END_SLACK_M = 6;
/** Two halves of a divided street make one corner with each street they cross. */
const SAME_CORNER_M = 26;
/** Straighter than this it is one street that changes its name, not a corner. */
const LEAST_CROSS = 0.17;

const key = (x: number, z: number): number =>
  (Math.floor(x / CELL_M) + 2048) * 4096 + Math.floor(z / CELL_M) + 2048;

interface Segment {
  readonly street: Street;
  readonly size: StreetSize;
  readonly ax: number;
  readonly az: number;
  readonly dirX: number;
  readonly dirZ: number;
  readonly lengthM: number;
  /** How far a crossing may lie before the start and after the end. */
  readonly before: number;
  readonly after: number;
}

function sizeOf(size: number): StreetSize | 0 {
  if (size === 0 || size === 1 || size === 2 || size === 3 || size === 4 || size === 5) return size;
  return 6;
}

/** Where somebody has built a street further than the city's list goes. */
export type MoreLines = Pick<Street, 'name' | 'lines'>;

interface Draft {
  readonly name: string;
  readonly kind: 'street' | 'freeway' | 'place';
  readonly lines: StreetLine[];
  readonly outlines: Float32Array[];
}

/** A line as the file has it to be small, see `scripts/sf-addresses.mjs`: "d 2z-1k-4 9". */
const PACKED = /^[a-g](?=[ -])/;

/** The size and the steps of a line, in the short form of the file or in plain numbers. */
function numbersOf(line: string): readonly number[] {
  if (!PACKED.test(line)) return line.split(' ').map(Number);
  const steps = line.slice(1).match(/-?[0-9a-z]+/g) ?? [];
  return [line.charCodeAt(0) - 97, ...steps.map((step) => Number.parseInt(step, 36))];
}

/** Two files may have a part of the same street each. */
function read(text: string): Draft[] {
  const drafts = new Map<string, Draft>();
  let draft: Draft | null = null;
  for (const line of text.split('\n')) {
    if (line === '' || line.startsWith('# ')) continue;
    if (!PACKED.test(line) && (/[A-Za-z]/.test(line) || line.startsWith('#'))) {
      const kind = line.startsWith('#') ? 'freeway' : line.startsWith('~') ? 'place' : 'street';
      const name = kind === 'street' ? line : line.slice(1);
      draft = drafts.get(line) ?? { name, kind, lines: [], outlines: [] };
      drafts.set(line, draft);
      continue;
    }
    if (draft === null) continue;
    const [first = 0, ...steps] = numbersOf(line);
    const points = new Float32Array(steps.length - (steps.length % 2));
    let x = 0;
    let z = 0;
    for (let i = 0; i < points.length; i += 2) {
      x += steps[i] ?? 0;
      z += steps[i + 1] ?? 0;
      points[i] = x;
      points[i + 1] = z;
    }
    const size = sizeOf(first);
    if (size === 0) draft.outlines.push(points);
    else draft.lines.push({ size, points });
  }
  return [...drafts.values()];
}

export function isInside(outline: Float32Array, x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 2; i < outline.length; j = i, i += 2) {
    const az = outline[i + 1] ?? 0;
    const bz = outline[j + 1] ?? 0;
    if (az > z === bz > z) continue;
    const ax = outline[i] ?? 0;
    if (x < (((outline[j] ?? 0) - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

/** Puts something into every square that a stretch passes. */
function spread<T>(cells: Map<number, T[]>, seg: Segment, item: T, marginM: number): void {
  const steps = Math.ceil((seg.lengthM + 2 * marginM) / (CELL_M / 2));
  let last = -1;
  for (let i = 0; i <= steps; i += 1) {
    const s = -marginM + ((seg.lengthM + 2 * marginM) * i) / steps;
    const at = key(seg.ax + seg.dirX * s, seg.az + seg.dirZ * s);
    if (at === last) continue;
    last = at;
    const cell = cells.get(at);
    if (cell === undefined) cells.set(at, [item]);
    else if (!cell.includes(item)) cell.push(item);
  }
}

function segmentsOf(street: Street): Segment[] {
  const segments: Segment[] = [];
  for (const { size, points } of street.lines) {
    for (let i = 0; i + 3 < points.length; i += 2) {
      const ax = points[i] ?? 0;
      const az = points[i + 1] ?? 0;
      const dx = (points[i + 2] ?? 0) - ax;
      const dz = (points[i + 3] ?? 0) - az;
      const lengthM = Math.hypot(dx, dz);
      if (lengthM === 0) continue;
      segments.push({
        street,
        size,
        ax,
        az,
        dirX: dx / lengthM,
        dirZ: dz / lengthM,
        lengthM,
        before: i === 0 ? END_SLACK_M : 0.5,
        after: i + 5 >= points.length ? END_SLACK_M : 0.5,
      });
    }
  }
  return segments;
}

/** A corner while it is being put together. */
interface Meeting {
  x: number;
  z: number;
  count: number;
  readonly arms: CornerArm[];
}

function meet(meetings: Map<number, Meeting[]>, x: number, z: number, arms: CornerArm[]): void {
  let found: Meeting | null = null;
  for (let i = -1; i <= 1 && found === null; i += 1) {
    for (let j = -1; j <= 1 && found === null; j += 1) {
      for (const other of meetings.get(key(x + i * CELL_M, z + j * CELL_M)) ?? []) {
        const shares = other.arms.some((arm) => arms.some(({ street }) => street === arm.street));
        if (
          shares &&
          Math.hypot(other.x / other.count - x, other.z / other.count - z) < SAME_CORNER_M
        )
          found = other;
      }
    }
  }
  if (found === null) {
    const at = key(x, z);
    const fresh: Meeting = { x, z, count: 1, arms };
    const cell = meetings.get(at);
    if (cell === undefined) meetings.set(at, [fresh]);
    else cell.push(fresh);
    return;
  }
  found.x += x;
  found.z += z;
  found.count += 1;
  for (const arm of arms) {
    if (!found.arms.some(({ street }) => street === arm.street)) found.arms.push(arm);
  }
}

function findCorners(cells: ReadonlyMap<number, readonly Segment[]>): Corner[] {
  const meetings = new Map<number, Meeting[]>();
  for (const [at, cell] of cells) {
    for (let i = 0; i < cell.length; i += 1) {
      const a = cell[i];
      if (a === undefined || a.street.isFreeway) continue;
      for (let j = i + 1; j < cell.length; j += 1) {
        const b = cell[j];
        if (b === undefined || b.street === a.street || b.street.isFreeway) continue;
        const cross = a.dirX * b.dirZ - a.dirZ * b.dirX;
        if (Math.abs(cross) < LEAST_CROSS) continue;
        const dx = b.ax - a.ax;
        const dz = b.az - a.az;
        const s = (dx * b.dirZ - dz * b.dirX) / cross;
        const t = (dx * a.dirZ - dz * a.dirX) / cross;
        if (s < -a.before || s > a.lengthM + a.after) continue;
        if (t < -b.before || t > b.lengthM + b.after) continue;
        const x = a.ax + a.dirX * s;
        const z = a.az + a.dirZ * s;
        // Both are in the next square too. Counted only in the one it lies in.
        if (key(x, z) !== at) continue;
        meet(meetings, x, z, [
          { street: a.street, size: a.size, dirX: a.dirX, dirZ: a.dirZ },
          { street: b.street, size: b.size, dirX: b.dirX, dirZ: b.dirZ },
        ]);
      }
    }
  }
  return [...meetings.values()].flat().map(({ x, z, count, arms }) =>
    Object.freeze({
      x: x / count,
      z: z / count,
      arms: arms.sort((a, b) => a.size - b.size || a.street.name.localeCompare(b.street.name)),
    }),
  );
}

export function createStreetBook(text: string, more: readonly MoreLines[] = []): StreetBook {
  const drafts = read(text);
  const streets: Street[] = drafts
    .filter(({ kind }) => kind !== 'place')
    .map(({ name, kind, lines }) => {
      const extra = more.find((other) => other.name === name)?.lines ?? [];
      return Object.freeze({
        name,
        isFreeway: kind === 'freeway',
        size: lines.reduce<StreetSize>((least, { size }) => (size < least ? size : least), 6),
        lines: [...lines, ...extra],
      });
    });
  const places: Place[] = drafts
    .filter(({ kind }) => kind === 'place')
    .map(({ name, outlines }) => Object.freeze({ name, outlines }));

  const cells = new Map<number, Segment[]>();
  for (const street of streets) {
    for (const segment of segmentsOf(street)) spread(cells, segment, segment, END_SLACK_M);
  }
  const corners = findCorners(cells);
  const cornerCells = new Map<number, Corner[]>();
  for (const corner of corners) {
    const at = key(corner.x, corner.z);
    const cell = cornerCells.get(at);
    if (cell === undefined) cornerCells.set(at, [corner]);
    else cell.push(corner);
  }

  return {
    streets,
    places,
    corners,
    near(x, z, reachM): readonly StreetNear[] {
      const found = new Map<Street, StreetNear>();
      const reach = Math.ceil(reachM / CELL_M);
      for (let i = -reach; i <= reach; i += 1) {
        for (let j = -reach; j <= reach; j += 1) {
          for (const seg of cells.get(key(x + i * CELL_M, z + j * CELL_M)) ?? []) {
            const { street, size, dirX, dirZ } = seg;
            const along = (x - seg.ax) * dirX + (z - seg.az) * dirZ;
            const s = Math.min(seg.lengthM, Math.max(0, along));
            const distanceM = Math.hypot(x - seg.ax - dirX * s, z - seg.az - dirZ * s);
            if (distanceM > reachM || distanceM >= (found.get(street)?.distanceM ?? Infinity))
              continue;
            found.set(street, { street, size, distanceM, dirX, dirZ });
          }
        }
      }
      return [...found.values()].sort((a, b) => a.distanceM - b.distanceM);
    },
    cornersNear(x, z, reachM): readonly Corner[] {
      const found: Corner[] = [];
      const reach = Math.ceil(reachM / CELL_M);
      for (let i = -reach; i <= reach; i += 1) {
        for (let j = -reach; j <= reach; j += 1) {
          for (const corner of cornerCells.get(key(x + i * CELL_M, z + j * CELL_M)) ?? []) {
            if (Math.hypot(corner.x - x, corner.z - z) <= reachM) found.push(corner);
          }
        }
      }
      return found;
    },
    placeAt(x, z): string | null {
      for (const { name, outlines } of places) {
        if (outlines.some((outline) => isInside(outline, x, z))) return name;
      }
      return null;
    },
  };
}
