/**
 * The player's own pictures: checked, shrunk, and kept in this browser.
 *
 * Nothing here talks to a network. A picture arrives as a file or off the clipboard, is redrawn
 * onto a canvas at a size a shirt can use, and only that redrawn copy is kept. The redraw is
 * also the safety: whatever else was in the file, hidden data or a script inside an SVG, does
 * not survive being turned into pixels.
 *
 * What is kept is those raw pixels, not a compressed file. The game promises players who turn
 * on their camera that nothing in it can turn a picture into a file to send, and a test holds
 * it to that, so there is no encoder here to be borrowed. It costs a megabyte each at most.
 *
 * Drawing code needs a picture now, not a promise of one, so everything in use is held decoded
 * in memory and {@link PictureStore.source} answers straight away.
 */

import type { PictureSource } from '../character/look.js';
import { keptOpen } from './kept-open.js';
import type { PictureBox } from './print-geometry.js';
import { STICKER_PREFIX, STICKER_PX, stickerById, stickerUrl } from './stickers.js';
import { drawPrintText, printTextOf } from './text-print.js';

/** As big as a shirt can show. A phone photograph is 60 times this. */
export const MAX_PICTURE_PX = STICKER_PX;
/** Big enough for any photograph, small enough to decode without a pause. */
export const MAX_FILE_BYTES = 15_000_000;
/** Forty megabytes at the very most, and more pictures than anyone keeps track of. */
export const MAX_PICTURES = 40;
/** Decoding is what costs, and a tiny file can claim to be an enormous picture. */
const MAX_SOURCE_PIXELS = 80_000_000;

/** Lines of text held drawn. More than can be worn at once. */
const MAX_WRITTEN = 64;

const PICTURE_PREFIX = 'pic-';
const PICTURE_ID = /^pic-[0-9a-f]{16}$/;

const DATABASE = 'upstart-pictures';
/** Its name while the game was called GrandFun. Read once, never written to. */
const OLD_DATABASE = 'grandfun-pictures';
const TABLE = 'pictures';
/** A database another tab is holding open must not hold up the game. */
const OPEN_PATIENCE_MS = 1500;

export type PictureFormat = 'png' | 'jpeg' | 'webp' | 'gif' | 'svg';

const FORMAT_TYPES: Readonly<Record<PictureFormat, string>> = Object.freeze({
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
});

/** What went wrong, already in words to show the player. */
export class PictureError extends Error {
  override readonly name = 'PictureError';
}

function ascii(bytes: Uint8Array, from: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(from, from + length));
}

/** What a file is by its first bytes. Its name and its declared type are only claims. */
export function sniffPicture(bytes: Uint8Array): PictureFormat | null {
  if (bytes[0] === 0x89 && ascii(bytes, 1, 3) === 'PNG') {
    return 'png';
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    return 'webp';
  }
  if (/^GIF8[79]a$/.test(ascii(bytes, 0, 6))) {
    return 'gif';
  }
  const head = new TextDecoder().decode(bytes.subarray(0, 2048));
  return isSvgText(head) ? 'svg' : null;
}

/** Whether copied text is a drawing rather than words. */
export function isSvgText(text: string): boolean {
  return /^\uFEFF?\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE svg[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(
    text,
  );
}

/** The size a file claims, where it says so up front. Enough to refuse a decompression bomb. */
export function claimedPixels(bytes: Uint8Array, format: PictureFormat): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (format === 'png' && bytes.length >= 24) {
    return view.getUint32(16) * view.getUint32(20);
  }
  if (format === 'gif' && bytes.length >= 10) {
    return view.getUint16(6, true) * view.getUint16(8, true);
  }
  return null;
}

/** The longest side brought down to `limit`. Never enlarges. */
export function fitWithin(
  width: number,
  height: number,
  limit = MAX_PICTURE_PX,
): { readonly width: number; readonly height: number } {
  const shrink = Math.min(1, limit / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * shrink)),
    height: Math.max(1, Math.round(height * shrink)),
  };
}

/** Fainter than this is not artwork: the last trace of a shadow, or of a resize. */
const FAINT = 8;

/** The smallest rectangle holding everything that can be seen, or `null` if nothing can. */
export function visibleBounds(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
} | null {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((pixels[(y * width + x) * 4 + 3] ?? 0) > FAINT) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = y;
      }
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

type Rgb = readonly [number, number, number];

/** The colour round the edge, or `null` when there is no one colour there to call it. */
export function edgeColour(pixels: Uint8ClampedArray, width: number, height: number): Rgb | null {
  const samples: Rgb[] = [];
  let clear = 0;
  let looked = 0;
  const look = (x: number, y: number): void => {
    const at = (y * width + x) * 4;
    looked += 1;
    if ((pixels[at + 3] ?? 0) < 200) {
      clear += 1;
      return;
    }
    samples.push([pixels[at] ?? 0, pixels[at + 1] ?? 0, pixels[at + 2] ?? 0]);
  };
  for (let x = 0; x < width; x += 1) {
    look(x, 0);
    look(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    look(0, y);
    look(width - 1, y);
  }
  // Already cut out: there is no background left to take away.
  if (samples.length === 0 || clear > looked / 2) {
    return null;
  }
  const middle = (channel: 0 | 1 | 2): number => {
    const sorted = samples.map((sample) => sample[channel]).sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 0;
  };
  const colour: Rgb = [middle(0), middle(1), middle(2)];
  const near = samples.filter((sample) => distance(sample, colour) < SOFT_FROM * 2).length;
  return near / samples.length >= 0.6 ? colour : null;
}

const distance = (a: Rgb, b: Rgb): number =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

/** Closer than this is background. JPEG speckle round a white logo reaches about 14. */
const SOFT_FROM = 16;
/** Further than this is picture. Between the two is the soft edge of a letter. */
const SOFT_TO = 72;

/**
 * Makes one colour transparent, everywhere it appears, in place.
 *
 * Everywhere rather than only from the edge inwards, because this is for logos, and the inside
 * of an "O" is background too. Edge pixels are a mix of both colours, so the background's share
 * is taken out of them; left in, every letter wears a white halo on a dark shirt.
 */
export function clearColour(pixels: Uint8ClampedArray, colour: Rgb): void {
  for (let at = 0; at < pixels.length; at += 4) {
    const here: Rgb = [pixels[at] ?? 0, pixels[at + 1] ?? 0, pixels[at + 2] ?? 0];
    const keep = Math.min(
      1,
      Math.max(0, (distance(here, colour) - SOFT_FROM) / (SOFT_TO - SOFT_FROM)),
    );
    if (keep === 1) {
      continue;
    }
    if (keep > 0) {
      for (const channel of [0, 1, 2] as const) {
        pixels[at + channel] = (here[channel] - colour[channel] * (1 - keep)) / keep;
      }
    }
    pixels[at + 3] = (pixels[at + 3] ?? 0) * keep;
  }
}

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return PICTURE_PREFIX + [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function canvasOf(
  width: number,
  height: number,
): readonly [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (context === null) {
    throw new PictureError('This browser could not draw the picture.');
  }
  return [canvas, context];
}

/**
 * A picture without its see-through margins, and which part of the original that was. The box
 * round a print is what the player takes hold of, so it has to fit what they can see.
 */
function trimmed(canvas: HTMLCanvasElement): Trimmed | null {
  const [{ width, height }, pen] = [canvas, canvas.getContext('2d', { willReadFrequently: true })];
  if (pen === null) {
    throw new PictureError('This browser could not draw the picture.');
  }
  const seen = visibleBounds(pen.getImageData(0, 0, width, height).data, width, height);
  if (seen === null) {
    return null;
  }
  const box = {
    x: seen.x / width,
    y: seen.y / height,
    width: seen.width / width,
    height: seen.height / height,
  };
  if (seen.width === width && seen.height === height) {
    return { canvas, box };
  }
  const [cut, context] = canvasOf(seen.width, seen.height);
  context.drawImage(canvas, -seen.x, -seen.y);
  return { canvas: cut, box };
}

async function decodeImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  await image.decode();
  return image;
}

/** Draws any accepted file at shirt size. Animated files give their first frame. */
async function rasterise(blob: Blob, format: PictureFormat): Promise<HTMLCanvasElement> {
  // An image element, never an `object` or the page itself: inside one an SVG has no scripts,
  // no links and no network.
  const url = URL.createObjectURL(blob.slice(0, blob.size, FORMAT_TYPES[format]));
  try {
    const image = await decodeImage(url);
    // An SVG may have proportions and no size, which some browsers report as zero.
    const naturalWidth = image.naturalWidth || MAX_PICTURE_PX;
    const naturalHeight = image.naturalHeight || MAX_PICTURE_PX;
    if (naturalWidth * naturalHeight > MAX_SOURCE_PIXELS) {
      throw new PictureError('That picture is too large. Try one under 80 megapixels.');
    }
    const enlarge = format === 'svg' ? MAX_PICTURE_PX / Math.max(naturalWidth, naturalHeight) : 1;
    /** The whole drawing at `scale`, moved so that `left`, `top` is the corner of the canvas. */
    const draw = (scale: number, left: number, top: number, wide: number, high: number) => {
      const [canvas, context] = canvasOf(wide, high);
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, -left, -top, naturalWidth * scale, naturalHeight * scale);
      return canvas;
    };
    const whole = fitWithin(naturalWidth * enlarge, naturalHeight * enlarge);
    const scale = Math.max(whole.width / naturalWidth, whole.height / naturalHeight);
    // Reading the pixels also throws if the browser considers the drawing off limits.
    const first = trimmed(draw(scale, 0, 0, whole.width, whole.height));
    if (first === null) {
      throw new PictureError('That picture is completely see-through.');
    }
    // A small logo on a large clear sheet deserves the pixels its margins were taking.
    const { box } = first;
    const limit = format === 'svg' ? Infinity : 1;
    const closer = Math.min(
      limit,
      (scale * MAX_PICTURE_PX) / Math.max(first.canvas.width, first.canvas.height),
    );
    if (closer <= scale * 1.05) {
      return first.canvas;
    }
    const again = draw(
      closer,
      box.x * naturalWidth * closer,
      box.y * naturalHeight * closer,
      Math.min(MAX_PICTURE_PX, Math.ceil(box.width * naturalWidth * closer)),
      Math.min(MAX_PICTURE_PX, Math.ceil(box.height * naturalHeight * closer)),
    );
    return trimmed(again)?.canvas ?? first.canvas;
  } catch (error: unknown) {
    if (error instanceof PictureError) {
      throw error;
    }
    throw new PictureError('That picture could not be opened. The file may be damaged.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Checks a file and turns it into pixels, or throws a {@link PictureError} saying why not. */
export async function readPicture(file: Blob): Promise<HTMLCanvasElement> {
  if (file.size === 0) {
    throw new PictureError('That file is empty.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new PictureError(
      `That file is ${String(Math.ceil(file.size / 1_000_000))} MB. Pictures can be up to ${String(MAX_FILE_BYTES / 1_000_000)} MB.`,
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = sniffPicture(bytes);
  if (format === null) {
    throw new PictureError(
      'That is not a picture this can use. Try a PNG, JPEG, WebP, GIF or SVG.',
    );
  }
  if ((claimedPixels(bytes, format) ?? 0) > MAX_SOURCE_PIXELS) {
    throw new PictureError('That picture is too large. Try one under 80 megapixels.');
  }
  return rasterise(file, format);
}

/** A picture as the canvas holds it: red, green, blue and alpha, a byte of each. */
export interface PicturePixels {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;
}

/** Pixels from a database or a file, or `null` if they are not a picture this could have made. */
export function readPixels(width: unknown, height: unknown, data: unknown): PicturePixels | null {
  const side = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_PICTURE_PX;
  if (!side(width) || !side(height) || !(data instanceof Uint8ClampedArray)) {
    return null;
  }
  // Copied when it is a view of something else, so that nothing larger is kept along with it.
  return data.length === width * height * 4 ? { width, height, data: data.slice() } : null;
}

function paint({ width, height, data }: PicturePixels): HTMLCanvasElement {
  const [canvas, context] = canvasOf(width, height);
  context.putImageData(new ImageData(data, width, height), 0, 0);
  return canvas;
}

/** Where the pixels sleep between visits. Two of these exist: the browser's, and a `Map`. */
export interface PictureShelf {
  /** Whether what is put here is still here tomorrow. */
  readonly lasting: boolean;
  read(id: string): Promise<PicturePixels | null>;
  write(id: string, pixels: PicturePixels): Promise<void>;
  ids(): Promise<readonly string[]>;
  remove(id: string): Promise<void>;
}

export function memoryShelf(): PictureShelf {
  const kept = new Map<string, PicturePixels>();
  return {
    lasting: false,
    read: (id) => Promise.resolve(kept.get(id) ?? null),
    write: (id, pixels) => {
      kept.set(id, pixels);
      return Promise.resolve();
    },
    ids: () => Promise.resolve([...kept.keys()]),
    remove: (id) => {
      kept.delete(id);
      return Promise.resolve();
    },
  };
}

function answered<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('The browser refused the request.'));
    };
  });
}

/** Settled only when the write is really on disk; the request succeeds before that. */
function committed(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    const fail = (): void => {
      reject(transaction.error ?? new Error('The browser refused the write.'));
    };
    transaction.oncomplete = () => {
      resolve();
    };
    transaction.onerror = fail;
    transaction.onabort = fail;
  });
}

/** The database if it is there already, or `null` without leaving an empty one behind. */
async function openExisting(name: string): Promise<IDBDatabase | null> {
  const opening = indexedDB.open(name, 1);
  let isMissing = false;
  opening.onupgradeneeded = () => {
    isMissing = true;
    opening.transaction?.abort();
  };
  try {
    return await answered(opening);
  } catch (error: unknown) {
    if (isMissing) return null;
    throw error;
  }
}

/** Every picture saved under the old name, as pairs of id and pixels. */
async function oldPictures(): Promise<readonly (readonly [IDBValidKey, unknown])[]> {
  const database = await openExisting(OLD_DATABASE);
  if (database === null) return [];
  try {
    const store = database.transaction(TABLE, 'readonly').objectStore(TABLE);
    const [ids, pictures] = await Promise.all([
      answered(store.getAllKeys()),
      answered<unknown[]>(store.getAll()),
    ]);
    return ids.map((id, index) => [id, pictures[index]] as const);
  } finally {
    database.close();
  }
}

async function openDatabase(): Promise<IDBDatabase> {
  const existing = await openExisting(DATABASE);
  if (existing !== null) return existing;
  const old = await oldPictures();
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => {
    // In the one step that creates it, so there is never a new database without the old pictures.
    const store = opening.result.createObjectStore(TABLE);
    for (const [id, picture] of old) store.put(picture, id);
  };
  return answered(opening);
}

async function openShared(): Promise<IDBDatabase> {
  const database = await openDatabase();
  // Lets another tab with a newer version of the game go ahead.
  database.onversionchange = () => {
    database.close();
  };
  return database;
}

async function databaseShelf(): Promise<PictureShelf> {
  const withDatabase = await keptOpen(openShared);
  const ask = <T>(request: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
    withDatabase(async (database) =>
      answered(request(database.transaction(TABLE, 'readonly').objectStore(TABLE))),
    );
  const change = (write: (table: IDBObjectStore) => void): Promise<void> =>
    withDatabase(async (database) => {
      const store = database.transaction(TABLE, 'readwrite').objectStore(TABLE);
      write(store);
      await committed(store.transaction);
    });
  return {
    lasting: true,
    async read(id) {
      const found: unknown = await ask<unknown>((table) => table.get(id));
      if (typeof found !== 'object' || found === null) {
        return null;
      }
      const { width, height, data } = found as Partial<Record<keyof PicturePixels, unknown>>;
      return readPixels(width, height, data);
    },
    async write(id, pixels) {
      await change((table) => table.put(pixels, id));
    },
    async ids() {
      return (await ask((table) => table.getAllKeys())).map(String);
    },
    async remove(id) {
      await change((table) => {
        table.delete(id);
      });
    },
  };
}

/** The browser's own database, or memory where there is none, as in some private windows. */
export async function openPictureShelf(): Promise<PictureShelf> {
  if (typeof indexedDB === 'undefined') {
    return memoryShelf();
  }
  try {
    return await Promise.race([
      databaseShelf(),
      new Promise<never>((_resolve, reject) => {
        setTimeout(() => {
          reject(new Error('The picture database did not open in time.'));
        }, OPEN_PATIENCE_MS);
      }),
    ]);
  } catch (error: unknown) {
    console.warn('Pictures will only last until this tab closes.', error);
    return memoryShelf();
  }
}

interface Trimmed {
  readonly canvas: HTMLCanvasElement;
  readonly box: PictureBox;
}

export interface ClearedPicture {
  readonly id: string;
  /** The part of the old picture the new one shows: clearing a background leaves margins. */
  readonly box: PictureBox;
}

export interface PictureStore {
  /** Whether pictures are still here on the next visit. */
  readonly lasting: boolean;
  /** Hand this to anything that draws. `null` for a picture that is missing or not loaded. */
  readonly source: PictureSource;
  /** Checks, shrinks and keeps a file. @throws {PictureError} With words to show the player. */
  add(file: Blob): Promise<string>;
  /** Keeps pixels that came out of {@link pixels}, by way of a file. @throws {PictureError} */
  addPixels(pixels: PicturePixels): Promise<string>;
  /** Makes these drawable. Missing ones are skipped: a lost picture must not stop the game. */
  load(ids: Iterable<string>): Promise<void>;
  /** Width over height, or 1 for a picture that is not loaded. */
  aspect(id: string): number;
  /** A copy without its background colour, or `null` when it has none to remove. */
  withoutBackground(id: string): Promise<ClearedPicture | null>;
  /** The kept pixels, for writing into a file. */
  pixels(id: string): Promise<PicturePixels | null>;
  /** Forgets every picture that is not in `used`. */
  prune(used: Iterable<string>): Promise<void>;
}

export function isStoredPictureId(id: string): boolean {
  return PICTURE_ID.test(id);
}

export function createPictureStore(shelf: PictureShelf): PictureStore {
  const ready = new Map<string, HTMLCanvasElement>();
  /** Lines of text, drawn when first asked for. Every letter typed is a new one. */
  const written = new Map<string, HTMLCanvasElement>();

  const find = (id: string): HTMLCanvasElement | null => {
    const here = ready.get(id) ?? written.get(id);
    if (here !== undefined) {
      return here;
    }
    const text = printTextOf(id);
    if (text === null) {
      return null;
    }
    const oldest = written.keys().next().value;
    if (written.size >= MAX_WRITTEN && oldest !== undefined) {
      written.delete(oldest);
    }
    const drawn = drawPrintText(text);
    written.set(id, drawn);
    return drawn;
  };

  const keep = async (canvas: HTMLCanvasElement): Promise<string> => {
    // By what is on the shirt or in an outfit now, plus whatever this visit has tried on.
    if ((await shelf.ids()).length >= MAX_PICTURES) {
      throw new PictureError(
        `That is ${String(MAX_PICTURES)} pictures. Save your character to clear the unused ones.`,
      );
    }
    const id = newId();
    const { width, height } = canvas;
    const context = canvas.getContext('2d');
    if (context === null) {
      throw new PictureError('This browser could not save the picture.');
    }
    const { data } = context.getImageData(0, 0, width, height);
    try {
      await shelf.write(id, { width, height, data });
    } catch (error: unknown) {
      console.error('The picture could not be stored.', error);
      throw new PictureError('This browser has no room left to keep pictures.');
    }
    ready.set(id, canvas);
    return id;
  };

  const loadOne = async (id: string): Promise<void> => {
    if (ready.has(id)) {
      return;
    }
    if (id.startsWith(STICKER_PREFIX)) {
      const sticker = stickerById(id);
      if (sticker !== null) {
        const image = await decodeImage(stickerUrl(sticker));
        const [canvas, context] = canvasOf(STICKER_PX, STICKER_PX);
        context.drawImage(image, 0, 0, STICKER_PX, STICKER_PX);
        ready.set(id, trimmed(canvas)?.canvas ?? canvas);
      }
      return;
    }
    const pixels = isStoredPictureId(id) ? await shelf.read(id) : null;
    if (pixels !== null) {
      ready.set(id, paint(pixels));
    }
  };

  return {
    lasting: shelf.lasting,
    source: find,

    async add(file) {
      return keep(await readPicture(file));
    },

    addPixels: async (pixels) => keep(paint(pixels)),

    async load(ids) {
      await Promise.all(
        [...new Set(ids)].map(async (id) => {
          try {
            await loadOne(id);
          } catch (error: unknown) {
            console.warn(`Picture ${id} could not be loaded.`, error);
          }
        }),
      );
    },

    aspect(id) {
      const canvas = find(id);
      return canvas === null ? 1 : canvas.width / canvas.height;
    },

    async withoutBackground(id) {
      const from = ready.get(id);
      if (from === undefined) {
        return null;
      }
      const [canvas, context] = canvasOf(from.width, from.height);
      context.drawImage(from, 0, 0);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      const colour = edgeColour(image.data, canvas.width, canvas.height);
      if (colour === null) {
        return null;
      }
      clearColour(image.data, colour);
      context.putImageData(image, 0, 0);
      const left = trimmed(canvas);
      // One flat colour from edge to edge: taking it away would leave nothing at all.
      return left === null ? null : { id: await keep(left.canvas), box: left.box };
    },

    pixels: (id) => (isStoredPictureId(id) ? shelf.read(id) : Promise.resolve(null)),

    async prune(used) {
      const wanted = new Set(used);
      for (const id of await shelf.ids()) {
        if (!wanted.has(id)) {
          await shelf.remove(id);
          ready.delete(id);
        }
      }
    },
  };
}

/** The store the game uses. Never rejects: the worst case is one that forgets. */
export async function openPictureStore(): Promise<PictureStore> {
  return createPictureStore(await openPictureShelf());
}
