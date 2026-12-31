/** The one book of street names, for the sign on the screen, the signs on the corners and the map. */

import { mapArt } from '../airport/map-art.js';
import { BAY } from '../freeway/plan.js';
import { FOOT_Z } from '../outer/ground.js';

import { createStreetBook, type StreetBook } from './street-book.js';

export const STREET_NAMES_URL = '/content/sf/street-names.txt';
/** The same for what lies south of Glen Park, as far as the line of the county. */
export const FAR_SOUTH_NAMES_URL = '/content/sf/street-names-south.txt';

/** Every so many of the points that the freeway is drawn with. */
const FREEWAY_EVERY = 3;
/** Between the hills and the Bay, as its fence runs. */
const AIRPORT = '~San Francisco Airport\n0 2300 16900 1500 0 0 2700 -1500 0';

/** The city's list ends where the city does. The freeway goes on from there to the airport. */
function freewaySouth(): Float32Array {
  const points = (mapArt().roads[0]?.points ?? [])
    .filter(({ z }) => z > FOOT_Z)
    .filter((_, i, all) => i % FREEWAY_EVERY === 0 || i === all.length - 1);
  return new Float32Array(points.flatMap(({ x, z }) => [x, z]));
}

/** And over the bay, where the way home begins in a loop that no list of the city has. */
const islandLoop = (): Float32Array =>
  new Float32Array(BAY.loop.stations.flatMap(({ x, z }) => [x, z]));

async function textAt(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Street names: ${String(response.status)}`);
  return (await response.text()).trimEnd();
}

let shared: Promise<StreetBook> | null = null;
let ready: StreetBook | null = null;

/** Fetched once for the whole game. Asked again, it is the same one. */
export function loadStreetBook(): Promise<StreetBook> {
  shared ??= Promise.all([STREET_NAMES_URL, FAR_SOUTH_NAMES_URL].map(textAt))
    .then((texts) => {
      ready = createStreetBook([...texts, AIRPORT, ''].join('\n'), [
        { name: '101', lines: [{ size: 1, points: freewaySouth() }] },
        { name: '80', lines: [{ size: 1, points: islandLoop() }] },
      ]);
      return ready;
    })
    .catch((error: unknown) => {
      // So that the next one to ask tries again.
      shared = null;
      throw error;
    });
  return shared;
}

/** The book if it is there, for whoever draws and cannot wait. */
export const streetBook = (): StreetBook | null => ready;

let standingOn: string | null = null;
/** The street the player is on now, for the map to mark. */
export const currentStreet = (): string | null => standingOn;
export function setCurrentStreet(name: string | null): void {
  standingOn = name;
}
