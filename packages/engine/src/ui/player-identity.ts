/**
 * Who the player is: a name, a body, and how they look. Kept in this browser.
 *
 * The name and the colours are what the relay is told. The rest of the look, and above all any
 * picture on the shirt, stays here.
 */

import type { AvatarAppearance, AvatarId } from '@grandfun/shared';
import { isAvatarAppearance, sanitisePlayerName } from '@grandfun/shared';

import {
  appearanceFromLook,
  lookFromAppearance,
  parseCharacterLook,
  type CharacterLook,
} from '../character/look.js';
import { asPicture } from './text-print.js';

const IDENTITY_STORAGE_KEY = 'grandfun.identity';
/** The multiplayer overlay's old key, kept as a name prefill so nobody retypes theirs. */
const LEGACY_NAME_KEY = 'grandfun.playerName';

/** Two short lists rather than one long one: 256 names for the price of 32 words. */
const NAME_FIRST: readonly string[] = Object.freeze(
  'Foggy Sunny Salty Sleepy Rusty Lucky Dizzy Breezy Mellow Speedy Golden Velvet Cosmic Electric Quiet Bouncy'.split(
    ' ',
  ),
);
const NAME_LAST: readonly string[] = Object.freeze(
  'Pelican Burrito Sea-Lion Parrot Trolley Raccoon Pigeon Sourdough Otter Skater Coyote Crab Mural Palm Heron Taco'.split(
    ' ',
  ),
);

/** A name for a player who would rather not type one. @param random `0`–`1`, as `Math.random`. */
export function randomPlayerName(random: () => number = Math.random): string {
  const pick = (words: readonly string[]): string =>
    words[Math.min(words.length - 1, Math.floor(random() * words.length))] ?? '';
  return `${pick(NAME_FIRST)} ${pick(NAME_LAST)}`;
}

export interface PlayerIdentity {
  readonly name: string;
  readonly appearance: AvatarAppearance;
  /** Missing from an identity saved before there was a creator. See {@link figureOf}. */
  readonly look?: CharacterLook;
}

/** Which body, and everything about how it looks. */
export interface Figure {
  readonly avatarId: AvatarId;
  readonly look: CharacterLook;
}

/** What to draw for a player. An old identity keeps its colours and gets the rest plain. */
export function figureOf(identity: PlayerIdentity | null): Figure {
  if (identity === null) {
    return { avatarId: 'male', look: parseCharacterLook(null) };
  }
  const { appearance, look } = identity;
  return { avatarId: appearance.avatarId, look: look ?? lookFromAppearance(appearance) };
}

/** Every layer as a picture, which is the one kind the editor and the store know. */
export function withPictures(look: CharacterLook): CharacterLook {
  return look.prints.some(({ kind }) => kind === 'text')
    ? { ...look, prints: look.prints.map(asPicture) }
    : look;
}

/** The pictures a look needs before it can be drawn. */
export function picturesIn(look: CharacterLook): readonly string[] {
  return look.prints.flatMap(({ imageId }) => (imageId === undefined ? [] : [imageId]));
}

export function identityOf(name: string, figure: Figure): PlayerIdentity {
  return {
    name,
    appearance: appearanceFromLook(figure.look, figure.avatarId),
    look: figure.look,
  };
}

/**
 * A player the sign-in provider vouches for. The engine never learns who the provider is
 * (Sojo, in the shell); it only needs a display handle to put where the typed name goes.
 * `handle` is a label, not a key — the shell keys the player on the provider's stable id.
 */
export interface SignedInPlayer {
  readonly handle: string;
}

/**
 * The shell's sign-in, handed to the creator so the button is drawn in the one screen a
 * player sees before the world — and so `signIn()` runs from the click that popups and
 * cross-origin frames require. `current` is what the provider already knows; `signIn`
 * resolves null when the player closes the sheet without finishing.
 */
export interface SignInProvider {
  readonly current: SignedInPlayer | null;
  signIn(): Promise<SignedInPlayer | null>;
}

/**
 * The name a signed-in player wears in the street: the handle with its `@`, so a name
 * that was proven reads differently from one that was typed, and no typed name can
 * imitate it — `sanitisePlayerName` keeps the `@`, and the shell refuses a typed name
 * that starts with one.
 */
export function handleDisplayName(player: SignedInPlayer): string | null {
  const bare = player.handle.replace(/^@/, '');
  if (bare.trim().length === 0) return null;
  return sanitisePlayerName('@' + bare);
}

/**
 * A typed name may not begin with `@`: that prefix is what {@link handleDisplayName}
 * gives a signed-in player, and a guest typing `@someone` would wear a proof they do not
 * have. `signedIn` is the read-only field, whose value came from the provider.
 */
export function acceptableName(raw: string, signedIn: boolean): string | null {
  const name = sanitisePlayerName(raw);
  if (name === null) return null;
  if (!signedIn && name.startsWith('@')) return null;
  return name;
}

/**
 * Saved from the build where everybody has a backpack. Before it, a character came with nothing on
 * their back and nobody was asked, so an old save without one is not somebody who took it off.
 */
const HAS_BACKPACKS_KEY = 'hasBackpacks';

function readLook(record: Record<string, unknown>, appearance: AvatarAppearance): CharacterLook {
  const look = parseCharacterLook(record['look'], lookFromAppearance(appearance));
  return look.extra === 'none' && record[HAS_BACKPACKS_KEY] !== true
    ? { ...look, extra: 'backpack' }
    : look;
}

export function readStoredIdentity(): PlayerIdentity | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(IDENTITY_STORAGE_KEY) ?? 'null');
    if (typeof raw === 'object' && raw !== null) {
      const record = raw as Record<string, unknown>;
      const name = sanitisePlayerName(record['name']);
      const appearance = record['appearance'];
      if (name !== null && isAvatarAppearance(appearance)) {
        const look = record['look'];
        return typeof look === 'object' && look !== null
          ? { name, appearance, look: readLook(record, appearance) }
          : { name, appearance };
      }
    }
    // A name stored by the pre-picker overlay still skips the screen — the second visit
    // must not cost a returning player their auto-join, and `?select=1` reopens it.
    const legacy = sanitisePlayerName(localStorage.getItem(LEGACY_NAME_KEY));
    if (legacy !== null) {
      return {
        name: legacy,
        appearance: { avatarId: 'male', tints: [null, null, null, null, null] },
      };
    }
    return null;
  } catch {
    return null;
  }
}

/** @returns Whether it will be there next time. */
export function writeStoredIdentity(identity: PlayerIdentity): boolean {
  try {
    localStorage.setItem(
      IDENTITY_STORAGE_KEY,
      JSON.stringify({ ...identity, [HAS_BACKPACKS_KEY]: true }),
    );
    localStorage.setItem(LEGACY_NAME_KEY, identity.name);
    return true;
  } catch {
    // Private mode: the player types again next time, which is fine.
    return false;
  }
}
