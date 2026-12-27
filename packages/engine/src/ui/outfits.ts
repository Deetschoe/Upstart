/**
 * Saved outfits: up to six whole looks, kept in this browser, and written to and read from a
 * file so they can be moved to another one.
 *
 * The file carries its pictures inside it as raw pixels, for the reason in picture-store.ts.
 * Read back, each is checked for its size and its length: pixels can hold nothing worse.
 */

import { AVATAR_IDS } from '@grandfun/shared';

import { parseCharacterLook } from '../character/look.js';
import { picturesIn, withPictures, type Figure } from './player-identity.js';
import {
  MAX_PICTURE_PX,
  MAX_PICTURES,
  PictureError,
  isStoredPictureId,
  readPixels,
  type PicturePixels,
  type PictureStore,
} from './picture-store.js';

export const MAX_OUTFITS = 6;
const STORAGE_KEY = 'grandfun.outfits';
const FILE_FORMAT = 'grandfun-outfits';
/** The length of the largest picture once written as base64, four letters for three bytes. */
const MAX_PIXEL_TEXT = Math.ceil((MAX_PICTURE_PX * MAX_PICTURE_PX * 4) / 3) * 4;
/** Six outfits with every picture the store may hold, at its largest, fit in this. */
export const MAX_OUTFIT_FILE_BYTES = MAX_PICTURES * MAX_PIXEL_TEXT + 1_000_000;

export interface Outfit {
  readonly id: string;
  readonly name: string;
  readonly figure: Figure;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whatever was in storage or in a file, as outfits that can be worn. */
export function parseOutfits(value: unknown): readonly Outfit[] {
  const outfits: Outfit[] = [];
  for (const entry of Array.isArray(value) ? value.slice(0, MAX_OUTFITS) : []) {
    if (!isRecord(entry) || !isRecord(entry['look'])) {
      continue;
    }
    const avatarId = AVATAR_IDS.find((id) => id === entry['avatarId']);
    if (avatarId === undefined) {
      continue;
    }
    const name = typeof entry['name'] === 'string' ? entry['name'].trim().slice(0, 24) : '';
    const number = String(outfits.length + 1);
    outfits.push({
      // Ours to number: two with one id could not be told apart.
      id: `outfit-${number}`,
      name: name === '' ? `Outfit ${number}` : name,
      figure: { avatarId, look: withPictures(parseCharacterLook(entry['look'])) },
    });
  }
  return outfits;
}

function packed(outfits: readonly Outfit[]): unknown {
  return outfits.map(({ name, figure }) => ({
    name,
    avatarId: figure.avatarId,
    look: figure.look,
  }));
}

export function readOutfits(): readonly Outfit[] {
  try {
    return parseOutfits(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return [];
  }
}

/** @returns Whether they will be there next time. */
export function writeOutfits(outfits: readonly Outfit[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(packed(outfits)));
    return true;
  } catch {
    return false;
  }
}

/** The lowest number not taken, so removing one and saving again does not make two of a name. */
export function nextOutfitName(outfits: readonly Outfit[]): string {
  let number = 1;
  while (outfits.some(({ name }) => name === `Outfit ${String(number)}`)) {
    number += 1;
  }
  return `Outfit ${String(number)}`;
}

function toBase64(all: Uint8ClampedArray): string {
  let text = '';
  // In pieces: a whole picture as one call's arguments overflows the stack.
  for (let from = 0; from < all.length; from += 0x8000) {
    text += String.fromCharCode(...all.subarray(from, from + 0x8000));
  }
  return btoa(text);
}

function fromBase64(text: string): Uint8ClampedArray<ArrayBuffer> {
  const raw = atob(text);
  const bytes = new Uint8ClampedArray(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return bytes;
}

/** One picture out of a file, or `null` for anything that is not one. */
function unpackPicture(value: unknown): PicturePixels | null {
  if (!isRecord(value)) {
    return null;
  }
  const { width, height, rgba } = value as Partial<Record<'width' | 'height' | 'rgba', unknown>>;
  if (typeof rgba !== 'string' || rgba.length > MAX_PIXEL_TEXT) {
    return null;
  }
  try {
    return readPixels(width, height, fromBase64(rgba));
  } catch {
    // Not base64, so not ours.
    return null;
  }
}

export async function exportOutfits(
  outfits: readonly Outfit[],
  pictures: Pick<PictureStore, 'pixels'>,
): Promise<Blob> {
  const packedPictures: Record<string, unknown> = {};
  for (const id of new Set(outfits.flatMap(({ figure }) => picturesIn(figure.look)))) {
    const pixels = await pictures.pixels(id);
    if (pixels !== null) {
      const { width, height, data } = pixels;
      packedPictures[id] = { width, height, rgba: toBase64(data) };
    }
  }
  return new Blob(
    [
      JSON.stringify({
        format: FILE_FORMAT,
        version: 1,
        outfits: packed(outfits),
        pictures: packedPictures,
      }),
    ],
    { type: 'application/json' },
  );
}

/**
 * Reads a file written by {@link exportOutfits}, keeping at most `room` of what is in it.
 *
 * @throws {PictureError} With words to show the player.
 */
export async function importOutfits(
  file: Blob,
  pictures: Pick<PictureStore, 'addPixels'>,
  room: number,
): Promise<{ readonly outfits: readonly Outfit[]; readonly found: number }> {
  if (file.size > MAX_OUTFIT_FILE_BYTES) {
    throw new PictureError('That file is too large to be saved outfits.');
  }
  let raw: unknown = null;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    // Said below: not being JSON is one more way of not being ours.
  }
  if (!isRecord(raw) || raw['format'] !== FILE_FORMAT) {
    throw new PictureError('That file does not hold any GrandFun outfits.');
  }
  const all = parseOutfits(raw['outfits']);
  if (all.length === 0) {
    throw new PictureError('There are no outfits in that file.');
  }
  const taken = all.slice(0, room);
  const packedPictures = isRecord(raw['pictures']) ? raw['pictures'] : {};
  const renamed = new Map<string, string>();
  for (const id of new Set(taken.flatMap(({ figure }) => picturesIn(figure.look)))) {
    const pixels = isStoredPictureId(id) ? unpackPicture(packedPictures[id]) : null;
    if (pixels !== null) {
      renamed.set(id, await pictures.addPixels(pixels));
    }
  }
  return {
    found: all.length,
    outfits: taken.map((outfit) => ({
      ...outfit,
      figure: {
        ...outfit.figure,
        look: {
          ...outfit.figure.look,
          prints: outfit.figure.look.prints.flatMap((layer) => {
            const { imageId } = layer;
            if (imageId === undefined || !isStoredPictureId(imageId)) {
              return [layer];
            }
            // A picture the file promised and did not carry leaves no hole on the shirt.
            const next = renamed.get(imageId);
            return next === undefined ? [] : [{ ...layer, imageId: next }];
          }),
        },
      },
    })),
  };
}
