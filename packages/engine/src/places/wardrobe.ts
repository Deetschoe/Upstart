/**
 * What the player has paid for in the thrift shop, and what they came in with.
 *
 * What is worn is the player's own look, kept with the rest of who they are. This only remembers
 * that a thing was bought, so that it is free the next time, and the first top, so that buying a
 * hoodie never costs somebody the shirt they drew themselves.
 */

import { parseCharacterLook, type CharacterLook } from '../character/look.js';
import { figureOf, readStoredIdentity, writeStoredIdentity } from '../ui/player-identity.js';
import { GARMENTS, isWorn, type Garment } from './catalogue.js';

export const WARDROBE_KEY = 'grandfun.wardrobe';

type WardrobeStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface Wardrobe {
  look(): CharacterLook;
  /** Puts it on the player and remembers it. */
  wear(look: CharacterLook): void;
  /** Paid for before: trying it on again is free. */
  owns(garment: Garment): boolean;
  keep(garment: Garment): void;
  /** The top they arrived in, once they have bought another. */
  readonly own: Garment | null;
}

export interface WardrobeOptions {
  /** Dresses the body that is on the screen. */
  readonly dress: (look: CharacterLook) => void;
  readonly storage?: WardrobeStorage | null;
}

function browserStorage(): WardrobeStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Blocked storage throws on the property itself. The clothes then last one visit.
    return null;
  }
}

const isTop = (garment: Garment): boolean => garment.part === 'top';

function asGarment(look: Pick<CharacterLook, 'top' | 'topColour' | 'prints'>): Garment {
  const { top, topColour, prints } = look;
  return {
    id: 'own-top',
    name: 'What you came in with',
    line: 'Still yours. We did not sell it.',
    price: 0,
    part: 'top',
    swatch: topColour,
    wear: { top, topColour, prints },
  };
}

export function createWardrobe(options: WardrobeOptions): Wardrobe {
  const storage = options.storage === undefined ? browserStorage() : options.storage;
  const owned = new Set<string>();
  let own: Garment | null = null;
  /** For somebody who never made a character, and so has nowhere to keep one. */
  let session: CharacterLook | null = null;

  try {
    const saved: unknown = JSON.parse(storage?.getItem(WARDROBE_KEY) ?? 'null');
    if (typeof saved === 'object' && saved !== null) {
      const { owned: ids, top } = saved as Record<string, unknown>;
      for (const id of Array.isArray(ids) ? ids : []) {
        if (GARMENTS.some((garment) => garment.id === id)) owned.add(String(id));
      }
      if (typeof top === 'object' && top !== null) own = asGarment(parseCharacterLook(top));
    }
  } catch {
    // Unreadable is the same as new.
  }

  const save = (): void => {
    try {
      storage?.setItem(WARDROBE_KEY, JSON.stringify({ owned: [...owned], top: own?.wear ?? null }));
    } catch {
      // Full or blocked. It is still theirs until they leave.
    }
  };

  const look = (): CharacterLook => {
    const identity = readStoredIdentity();
    return identity === null && session !== null ? session : figureOf(identity).look;
  };

  return {
    look,
    wear(next): void {
      const before = look();
      // Anything that did not come from this rail is theirs, however lately they drew it.
      const fromHere = GARMENTS.some((garment) => isTop(garment) && isWorn(before, garment));
      const theirs = asGarment(before);
      if (!fromHere && !isWorn(next, theirs)) {
        own = theirs;
        save();
      }
      const identity = readStoredIdentity();
      if (identity === null) session = next;
      else writeStoredIdentity({ ...identity, look: next });
      options.dress(next);
    },
    owns: (garment) => garment.id === own?.id || owned.has(garment.id),
    keep(garment): void {
      owned.add(garment.id);
      save();
    },
    get own(): Garment | null {
      return own;
    },
  };
}
