/**
 * Player identity as it appears on screen: which base character, and what colours.
 *
 * ## Why two base characters and a tint set, not five VRMs
 *
 * `goals/avatars/01-character-select.md` specifies five curated VRM avatars. Its own
 * Step 2 makes clearing five third-party licences the gate for everything after it, and
 * that gate is a business decision — `ASSET_LICENCES` has no `"unknown"` by design, and
 * `original-work` means the submitter made it. Until five cleared VRMs exist, the base
 * characters are the two GLBs the repository already ships with full rights, and "make a
 * custom character" is a per-material recolour of one of them. The contract is written so
 * a VRM manifest can join later without changing shape: an id names a base model, an
 * appearance is an id plus colours.
 *
 * ## Why tints ride the roster and not the snapshot
 *
 * An appearance never changes during a session, so it is sent once in `join` and echoed
 * in every `roster` — paying bytes per snapshot for a constant would be the same mistake
 * the avatar-id decision record in goal 01 Step 10 rejects.
 */

import { isRecord } from './internal/guards.js';

/**
 * The base characters a player can pick from. Each id maps to a GLB the client already
 * ships; the resolution to a URL happens in the engine, not here, because the contract
 * must not know how assets are hosted.
 */
export const AVATAR_IDS = ['male', 'female'] as const;
export type AvatarId = (typeof AVATAR_IDS)[number];

export function isAvatarId(value: unknown): value is AvatarId {
  return typeof value === 'string' && (AVATAR_IDS as readonly string[]).includes(value);
}

/**
 * Both shipped character GLBs carry exactly five materials, in a stable order fixed by
 * the exporter. A tint slot addresses the n-th unique material encountered in traversal
 * order. Five slots is the whole surface; a sixth would silently do nothing.
 */
export const AVATAR_TINT_SLOTS = 5;

/** `#rrggbb`, lowercase, and nothing else — one canonical spelling per colour. */
const TINT_HEX = /^#[0-9a-f]{6}$/;

export function isTint(value: unknown): value is string {
  return typeof value === 'string' && TINT_HEX.test(value);
}

/**
 * Everything another client needs to draw this player's character.
 *
 * `tints[n]` recolours material slot `n`; `null` keeps the authored colour. A custom
 * character is a base id plus a full or partial tint set; a default character is the
 * same shape with every slot `null`, so there is exactly one code path for dressing an
 * avatar.
 */
export interface AvatarAppearance {
  readonly avatarId: AvatarId;
  readonly tints: readonly (string | null)[];
}

export const DEFAULT_AVATAR_APPEARANCE: AvatarAppearance = Object.freeze({
  avatarId: 'male',
  tints: Object.freeze([null, null, null, null, null]),
});

/**
 * An appearance arrives over a socket from another player, so this is a trust boundary:
 * a bad id must not become a fetch of an attacker-chosen URL, and a tint must be a colour
 * and never markup. The slot cap bounds the array an attacker can make every other client
 * iterate.
 */
export function isAvatarAppearance(value: unknown): value is AvatarAppearance {
  if (!isRecord(value)) return false;
  if (!isAvatarId(value['avatarId'])) return false;
  const tints = value['tints'];
  if (!Array.isArray(tints) || tints.length > AVATAR_TINT_SLOTS) return false;
  return tints.every((tint) => tint === null || isTint(tint));
}
