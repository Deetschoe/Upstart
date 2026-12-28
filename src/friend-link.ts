/**
 * The link friends come by, and where the rooms are.
 *
 * The link is all there is: no list of rooms, no names to look for, nobody to ask. Whoever has it
 * is a friend, and whoever has not learns nothing.
 */

import { createRoomCode, parseRoomCode } from '@upstart/shared';

const SESSION_KEY = 'upstart.room.session';

/**
 * The address of the rooms, or `null` where this build has none and nobody can be invited.
 *
 * Its own setting, because a game on a static host has no relay of its own for the Mission and may
 * still have rooms somewhere else.
 */
export function roomsUrlFrom(
  rooms: unknown,
  relay: unknown,
  where: Pick<Location, 'protocol' | 'host'>,
): string | null {
  for (const configured of [rooms, relay]) {
    if (configured === 'off') return null;
    if (typeof configured === 'string' && configured !== '') return configured;
  }
  return `${where.protocol === 'https:' ? 'wss:' : 'ws:'}//${where.host}/ws`;
}

export function roomsUrl(): string | null {
  // Written out both times: the bundler looks for these very words and puts the values there.
  return roomsUrlFrom(
    import.meta.env['VITE_ROOMS_URL'],
    import.meta.env['VITE_RELAY_URL'],
    window.location,
  );
}

/** The room a link leads to, or `null` for a link that leads to none. */
export function roomInLink(search: string): string | null {
  return parseRoomCode(new URLSearchParams(search).get('room'))?.code ?? null;
}

export function linkTo(room: string, where: Pick<Location, 'origin' | 'pathname'>): string {
  return `${where.origin}${where.pathname}?mode=free&room=${room}`;
}

/** The address with this room in it, or with none. Everything else in it stays. */
export function searchWith(search: string, room: string | null): string {
  const params = new URLSearchParams(search);
  params.set('mode', 'free');
  if (room === null) params.delete('room');
  else params.set('room', room);
  return `?${params.toString()}`;
}

const fill = (bytes: Uint8Array<ArrayBuffer>): unknown => crypto.getRandomValues(bytes);

export function newRoom(): string {
  return createRoomCode(fill).code;
}

/**
 * What tells the room that a page which was reloaded is the same friend and not a ninth one. For
 * as long as the tab is open, and worth nothing to anybody without the link.
 */
export function sessionOf(storage: Pick<Storage, 'getItem' | 'setItem'> | null): string {
  try {
    const kept = storage?.getItem(SESSION_KEY) ?? null;
    if (kept !== null && parseRoomCode(kept + kept) !== null) return kept;
    const { id } = createRoomCode(fill);
    storage?.setItem(SESSION_KEY, id);
    return id;
  } catch {
    // Blocked storage: a reload is then somebody new, and the old one goes when it falls silent.
    return createRoomCode(fill).id;
  }
}

/**
 * Has to be called while the press that asked for it is still being handled. What to copy may
 * come later: that is what a `ClipboardItem` takes a promise for.
 */
export async function copyText(text: string | Promise<string>): Promise<boolean> {
  try {
    if (typeof text === 'string') {
      await navigator.clipboard.writeText(text);
    } else {
      const blob = text.then((late) => new Blob([late], { type: 'text/plain' }));
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
    }
    return true;
  } catch {
    return false;
  }
}
