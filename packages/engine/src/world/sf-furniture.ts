/**
 * Where every tree, lamp, bench, bin, shelter and planter of San Francisco stands, as one file.
 *
 * `scripts/sf-furniture.mjs` works the places out once and this packs them: about a hundred
 * thousand of them in a few hundred kilobytes. They are kept by kind and then by square, so that
 * whoever draws them can ask for the squares round the player and skip the rest of the city. Which
 * way a tree is turned and how big it grew are not in the file. They come from where it stands.
 */

/** The trees come first: nothing about them but their place is stored. */
export const SF_FURNITURE = Object.freeze({
  /** Along a pavement. Smaller than its cousins, with its crown clear of heads. */
  streetTree: 0,
  parkTree: 1,
  /** Monterey cypress, which is what the hills and the Presidio are dark with. */
  cypress: 2,
  /** A Canary Island date palm, of which the Embarcadero has two rows. */
  palm: 3,
  lamp: 4,
  bench: 5,
  bin: 6,
  shelter: 7,
  planter: 8,
});

const KINDS = 9;
const FIRST_WITH_HEADING = SF_FURNITURE.lamp;

export interface FurnitureItem {
  readonly kind: number;
  readonly x: number;
  /** The ground under it. */
  readonly y: number;
  readonly z: number;
  /** Which way its front faces: a lamp's arm, whoever sits on a bench. As `WorldPose`. */
  readonly headingRad: number;
}

export interface SfFurniture {
  readonly squareM: number;
  readonly minX: number;
  readonly minZ: number;
  readonly cols: number;
  readonly rows: number;
  /** Those of a kind in a square are from `first[i]` up to `first[i + 1]`: see {@link slotOf}. */
  readonly first: Uint32Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly headingRad: Float32Array;
}

const SQUARE_M = 64;
/** 25 cm, so that a place in a square is a byte each way. */
const PLACE_M = SQUARE_M / 256;
const HEIGHT_M = 1 / 16;
const TURN = Math.PI * 2;
/** `SFT2`, so that a page of HTML, or a file from before the palms, is told apart from it. */
const MAGIC = 0x32544653;
/** magic, cols, rows, items, then minX, minZ, baseY as doubles. */
const HEADER_BYTES = 40;

export function slotOf(
  furniture: Pick<SfFurniture, 'cols' | 'rows'>,
  kind: number,
  col: number,
  row: number,
): number {
  return (kind * furniture.rows + row) * furniture.cols + col;
}

/** A number from 0 up to 1 that belongs to a place, and another for each `salt`. */
export function chanceAt(x: number, z: number, salt: number): number {
  let h = Math.imul(Math.round(x * 4), 0x27d4eb2d) ^ Math.imul(Math.round(z * 4), 0x165667b1);
  h = Math.imul(h ^ (h >>> 15) ^ Math.imul(salt + 1, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

function through(
  bytes: Uint8Array<ArrayBuffer>,
  via: GenericTransformStream,
): Promise<ArrayBuffer> {
  const flow = new Blob([bytes]).stream().pipeThrough(via);
  return new Response(flow as ReadableStream<Uint8Array<ArrayBuffer>>).arrayBuffer();
}

/** Packs them. The same items in another order give the same bytes. */
export async function encodeFurniture(
  items: readonly FurnitureItem[],
): Promise<Uint8Array<ArrayBuffer>> {
  if (items.length === 0) throw new Error('There is no furniture to store.');
  const low = (of: (item: FurnitureItem) => number): number =>
    items.reduce((least, item) => Math.min(least, of(item)), Infinity);
  const high = (of: (item: FurnitureItem) => number): number =>
    items.reduce((most, item) => Math.max(most, of(item)), -Infinity);
  const minX = Math.floor(low((item) => item.x) / SQUARE_M) * SQUARE_M;
  const minZ = Math.floor(low((item) => item.z) / SQUARE_M) * SQUARE_M;
  const cols = Math.floor((high((item) => item.x) + PLACE_M - minX) / SQUARE_M) + 1;
  const rows = Math.floor((high((item) => item.z) + PLACE_M - minZ) / SQUARE_M) + 1;
  const baseY = Math.floor(low((item) => item.y));

  const packed = items
    .map((item) => {
      const x = Math.round((item.x - minX) / PLACE_M);
      const z = Math.round((item.z - minZ) / PLACE_M);
      return {
        slot: slotOf({ cols, rows }, item.kind, x >> 8, z >> 8),
        kind: item.kind,
        x: x & 255,
        z: z & 255,
        y: Math.round((item.y - baseY) / HEIGHT_M),
        turn: Math.round((item.headingRad / TURN) * 256) & 255,
      };
    })
    .sort((a, b) => a.slot - b.slot || a.z - b.z || a.x - b.x || a.y - b.y);

  const slots = KINDS * cols * rows;
  const turned = packed.filter(({ kind }) => kind >= FIRST_WITH_HEADING).length;
  // Alike beside alike packs better, so each part has a stretch to itself.
  const plain = new Uint8Array(slots * 2 + packed.length * 4 + turned);
  const place = slots * 2;
  let before = { slot: -1, z: 0, y: 0 };
  let turns = place + packed.length * 4;
  packed.forEach((item, i) => {
    const counted = (plain[item.slot]! | (plain[slots + item.slot]! << 8)) + 1;
    plain[item.slot] = counted & 255;
    plain[slots + item.slot] = counted >> 8;
    const climb = item.y - before.y;
    const folded = (climb << 1) ^ (climb >> 31);
    plain[place + i] = item.x;
    plain[place + packed.length + i] = item.z - (before.slot === item.slot ? before.z : 0);
    plain[place + packed.length * 2 + i] = folded & 255;
    plain[place + packed.length * 3 + i] = folded >> 8;
    if (item.kind >= FIRST_WITH_HEADING) plain[turns++] = item.turn;
    before = item;
  });

  const body = await through(plain, new CompressionStream('deflate-raw'));
  const file = new Uint8Array(HEADER_BYTES + body.byteLength);
  const header = new DataView(file.buffer);
  [MAGIC, cols, rows, packed.length].forEach((value, i) => {
    header.setUint32(i * 4, value, true);
  });
  [minX, minZ, baseY].forEach((value, i) => {
    header.setFloat64(16 + i * 8, value, true);
  });
  file.set(new Uint8Array(body), HEADER_BYTES);
  return file;
}

/** Whether these bytes are a furniture file at all, rather than a 404 page. */
export function isSfFurniture(file: ArrayBuffer): boolean {
  return file.byteLength > HEADER_BYTES && new DataView(file).getUint32(0, true) === MAGIC;
}

export async function decodeFurniture(file: ArrayBuffer): Promise<SfFurniture> {
  const header = new DataView(file);
  const cols = header.getUint32(4, true);
  const rows = header.getUint32(8, true);
  const count = header.getUint32(12, true);
  const minX = header.getFloat64(16, true);
  const minZ = header.getFloat64(24, true);
  const baseY = header.getFloat64(32, true);
  const slots = KINDS * cols * rows;

  const plain = new Uint8Array(
    await through(new Uint8Array(file, HEADER_BYTES), new DecompressionStream('deflate-raw')),
  );
  const first = new Uint32Array(slots + 1);
  for (let slot = 0; slot < slots && plain.length >= slots * 2; slot += 1) {
    first[slot + 1] = first[slot]! + (plain[slot]! | (plain[slots + slot]! << 8));
  }
  const trees = first[slotOf({ cols, rows }, FIRST_WITH_HEADING, 0, 0)]!;
  if (first[slots] !== count || plain.length !== slots * 2 + count * 5 - trees) {
    throw new Error('The furniture file is cut short.');
  }

  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const z = new Float32Array(count);
  const headingRad = new Float32Array(count);
  const place = slots * 2;
  const turns = place + count * 4;
  let steps = 0;
  for (let slot = 0; slot < slots; slot += 1) {
    const col = slot % cols;
    const row = Math.floor(slot / cols) % rows;
    let down = 0;
    for (let i = first[slot]!; i < first[slot + 1]!; i += 1) {
      down += plain[place + count + i]!;
      const folded = plain[place + count * 2 + i]! | (plain[place + count * 3 + i]! << 8);
      steps += (folded >>> 1) ^ -(folded & 1);
      x[i] = minX + col * SQUARE_M + plain[place + i]! * PLACE_M;
      z[i] = minZ + row * SQUARE_M + down * PLACE_M;
      y[i] = baseY + steps * HEIGHT_M;
      const turn = i < trees ? chanceAt(x[i]!, z[i]!, 0) : plain[turns + i - trees]! / 256;
      headingRad[i] = turn * TURN;
    }
  }
  return { squareM: SQUARE_M, minX, minZ, cols, rows, first, x, y, z, headingRad };
}

/**
 * Two of them as one, so that nobody has to know the city came in two halves. Both have their
 * squares on the same lines, since every file starts on a multiple of a square.
 */
export function joinFurniture(a: SfFurniture, b: SfFurniture): SfFurniture {
  const minX = Math.min(a.minX, b.minX);
  const minZ = Math.min(a.minZ, b.minZ);
  const cols = Math.max(a.minX / SQUARE_M + a.cols, b.minX / SQUARE_M + b.cols) - minX / SQUARE_M;
  const rows = Math.max(a.minZ / SQUARE_M + a.rows, b.minZ / SQUARE_M + b.rows) - minZ / SQUARE_M;
  const count = a.x.length + b.x.length;
  const joined = {
    squareM: SQUARE_M,
    minX,
    minZ,
    cols,
    rows,
    first: new Uint32Array(KINDS * cols * rows + 1),
    x: new Float32Array(count),
    y: new Float32Array(count),
    z: new Float32Array(count),
    headingRad: new Float32Array(count),
  };
  let to = 0;
  for (let slot = 0; slot < KINDS * cols * rows; slot += 1) {
    const kind = Math.floor(slot / (cols * rows));
    for (const from of [a, b]) {
      const col = (slot % cols) - (from.minX - minX) / SQUARE_M;
      const row = (Math.floor(slot / cols) % rows) - (from.minZ - minZ) / SQUARE_M;
      if (col < 0 || row < 0 || col >= from.cols || row >= from.rows) continue;
      const start = from.first[slotOf(from, kind, col, row)]!;
      const end = from.first[slotOf(from, kind, col, row) + 1]!;
      for (const part of ['x', 'y', 'z', 'headingRad'] as const) {
        joined[part].set(from[part].subarray(start, end), to);
      }
      to += end - start;
    }
    joined.first[slot + 1] = to;
  }
  return joined;
}
