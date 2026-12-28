/**
 * A place in a line of the chat: its name and where it is, `Dolores Park @-512,340`.
 *
 * It goes through the chat there is, as text, so a room needs to know nothing about places and
 * somebody without this version still reads the name. Metres of the city, as everything is.
 */

import type { MapPin } from '../ui/map-pins.js';

const MOST_LETTERS = 60;
const PLACE = /^(.{1,60}) @(-?\d{1,5}),(-?\d{1,5})$/u;

export interface SaidPlace {
  readonly name: string;
  readonly x: number;
  readonly z: number;
}

export function placeText({ name, x, z }: SaidPlace): string {
  const short = [...name.replace(/\s+/gu, ' ').trim()].slice(0, MOST_LETTERS).join('').trim();
  // Never "-0", which another reader of it might not take for a number.
  const [across, down] = [Math.round(x) + 0, Math.round(z) + 0];
  return `${short || 'Here'} @${String(across)},${String(down)}`;
}

/** `null` for anything else that somebody may have said. */
export function readPlaceText(text: string): SaidPlace | null {
  const [, name, x, z] = PLACE.exec(text) ?? [];
  if (name === undefined || x === undefined || z === undefined) return null;
  return { name: name.trim(), x: Number(x), z: Number(z) };
}

/** What stands there on the map, or a bare point with the name it was given. */
export function pinOfPlace(place: SaidPlace, pins: readonly MapPin[], reachM: number): MapPin {
  const near = pins.find(
    ({ name, x, z }) => name === place.name && Math.hypot(x - place.x, z - place.z) <= reachM,
  );
  const { name, x, z } = place;
  return near ?? { id: `spot ${x.toFixed(1)} ${z.toFixed(1)}`, name, kind: 'spot', x, z };
}
