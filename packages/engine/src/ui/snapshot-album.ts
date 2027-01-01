/**
 * The last pictures taken with the phone, kept in this browser and nowhere else.
 *
 * Twelve of them, as plain pixels: no picture of the game is ever turned into a file here, for the
 * reason `face/face-privacy.test.ts` gives. That is 30 MB of disk at the very most. The small ones
 * are held drawn, and a large one is read when somebody opens it.
 */

import { keptOpen } from './kept-open.js';

export const SNAPSHOT_WIDTH = 960;
export const SNAPSHOT_HEIGHT = 640;
export const MOST_SNAPSHOTS = 12;
const THUMB_WIDTH = 324;
const THUMB_HEIGHT = 216;

const DATABASE = 'upstart-snapshots';
const TABLE = 'snapshots';
/** A database another tab is holding open must not hold up the phone. */
const OPEN_PATIENCE_MS = 1500;
const MOST_MARKS = 4;

export interface Snapshot {
  /** When it was taken, in real milliseconds, which also puts them in order. */
  readonly id: number;
  /** The time and the day it was in the game. */
  readonly when: string;
  /** What is on it, the largest first. */
  readonly marks: readonly string[];
  readonly pixels: Uint8ClampedArray<ArrayBuffer>;
}

/** Where they sleep. Two of these exist: the browser's database, and a `Map`. */
export interface SnapshotShelf {
  ids(): Promise<readonly number[]>;
  read(id: number): Promise<Snapshot | null>;
  write(snapshot: Snapshot): Promise<void>;
  remove(id: number): Promise<void>;
}

export interface AlbumPicture extends Omit<Snapshot, 'pixels'> {
  readonly thumb: HTMLCanvasElement;
}

export interface SnapshotAlbum {
  /** Newest first. Replaced when it changes, never edited. */
  readonly pictures: readonly AlbumPicture[];
  add(snapshot: Snapshot): void;
  /** At full size, on a canvas of its own. `null` when it is gone. */
  open(id: number): Promise<HTMLCanvasElement | null>;
  remove(id: number): void;
}

/** What came out of a database, or `null` if it is not a picture this could have put there. */
export function readSnapshot(value: unknown): Snapshot | null {
  if (typeof value !== 'object' || value === null) return null;
  const { id, when, marks, pixels } = value as Partial<Record<keyof Snapshot, unknown>>;
  if (typeof id !== 'number' || typeof when !== 'string') return null;
  if (!(pixels instanceof Uint8ClampedArray)) return null;
  if (pixels.length !== SNAPSHOT_WIDTH * SNAPSHOT_HEIGHT * 4) return null;
  const names = Array.isArray(marks)
    ? marks.filter((mark): mark is string => typeof mark === 'string')
    : [];
  return {
    id,
    when,
    marks: names.slice(0, MOST_MARKS),
    pixels: pixels as Uint8ClampedArray<ArrayBuffer>,
  };
}

export function memorySnapshots(): SnapshotShelf {
  const kept = new Map<number, Snapshot>();
  return {
    ids: () => Promise.resolve([...kept.keys()]),
    read: (id) => Promise.resolve(kept.get(id) ?? null),
    write: (snapshot) => {
      kept.set(snapshot.id, snapshot);
      return Promise.resolve();
    },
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

async function openTable(): Promise<IDBDatabase> {
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => {
    opening.result.createObjectStore(TABLE, { keyPath: 'id' });
  };
  const database = await answered(opening);
  // Lets another tab with a newer version of the game go ahead.
  database.onversionchange = () => {
    database.close();
  };
  return database;
}

async function databaseSnapshots(): Promise<SnapshotShelf> {
  const withDatabase = await keptOpen(openTable);
  const ask = <T>(
    mode: IDBTransactionMode,
    request: (table: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> =>
    withDatabase(async (database) =>
      answered(request(database.transaction(TABLE, mode).objectStore(TABLE))),
    );
  return {
    ids: async () => (await ask('readonly', (table) => table.getAllKeys())).map(Number),
    read: async (id) => readSnapshot(await ask<unknown>('readonly', (table) => table.get(id))),
    async write(snapshot) {
      await ask('readwrite', (table) => table.put(snapshot));
    },
    async remove(id) {
      await ask('readwrite', (table) => table.delete(id));
    },
  };
}

/** The browser's own database, or memory where there is none, as in some private windows. */
export async function openSnapshots(): Promise<SnapshotShelf> {
  if (typeof indexedDB === 'undefined') return memorySnapshots();
  try {
    return await Promise.race([
      databaseSnapshots(),
      new Promise<never>((_resolve, reject) => {
        setTimeout(() => {
          reject(new Error('The snapshots did not open in time.'));
        }, OPEN_PATIENCE_MS);
      }),
    ]);
  } catch (error: unknown) {
    console.warn('Snapshots will only last until this tab closes.', error);
    return memorySnapshots();
  }
}

/** Which of these have to go for there to be room, the oldest first. */
export function tooMany(ids: readonly number[], most = MOST_SNAPSHOTS): readonly number[] {
  return [...ids].sort((a, b) => b - a).slice(most);
}

function painted({ pixels }: Snapshot): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT];
  canvas
    .getContext('2d')
    ?.putImageData(new ImageData(pixels, SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT), 0, 0);
  return canvas;
}

function pictureOf(snapshot: Snapshot): AlbumPicture {
  const thumb = document.createElement('canvas');
  [thumb.width, thumb.height] = [THUMB_WIDTH, THUMB_HEIGHT];
  const pen = thumb.getContext('2d');
  if (pen !== null) {
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(painted(snapshot), 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
  }
  const { id, when, marks } = snapshot;
  return { id, when, marks, thumb };
}

/** `opening` may still be opening: a picture taken meanwhile waits for it. */
export function createSnapshotAlbum(opening: Promise<SnapshotShelf>): SnapshotAlbum {
  let pictures: readonly AlbumPicture[] = [];
  const settle = (work: Promise<unknown>): void => {
    // A full disk loses a holiday snap. It must not lose anything else.
    work.catch((error: unknown) => {
      console.warn('A snapshot could not be kept.', error);
    });
  };
  const show = (list: readonly AlbumPicture[]): void => {
    pictures = [...list].sort((a, b) => b.id - a.id).slice(0, MOST_SNAPSHOTS);
  };
  const shelf = opening.then(async (found) => {
    // One at a time: together they are 30 MB in one frame.
    for (const id of [...(await found.ids())].sort((a, b) => b - a).slice(0, MOST_SNAPSHOTS)) {
      const snapshot = await found.read(id);
      if (snapshot === null) await found.remove(id);
      else show([...pictures, pictureOf(snapshot)]);
    }
    return found;
  });
  settle(shelf);

  return {
    get pictures() {
      return pictures;
    },
    add(snapshot): void {
      show([...pictures, pictureOf(snapshot)]);
      settle(
        shelf.then(async (found) => {
          await found.write(snapshot);
          for (const id of tooMany(await found.ids())) await found.remove(id);
        }),
      );
    },
    async open(id): Promise<HTMLCanvasElement | null> {
      const snapshot = await (await shelf).read(id);
      return snapshot === null ? null : painted(snapshot);
    },
    remove(id): void {
      show(pictures.filter((picture) => picture.id !== id));
      settle(shelf.then((found) => found.remove(id)));
    },
  };
}
