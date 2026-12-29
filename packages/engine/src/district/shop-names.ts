/** What is painted over the shops nobody has looked up. Invented, every one. */

import { isTaken } from '../valencia/fronts.js';

import { lotsOf, type Lot } from './plan.js';

/** Short enough to be read from a car. */
export const NAMES: readonly string[] = Object.freeze([
  'FOG & SONS', 'TWO PLUMS', 'EL PATO AZUL', 'MOTH BOOKS', 'NIGHT BREAD', 'LUCKY SOCK', 'CASA LIMON',
  'VINYL HOUR', 'THE SLOW CUP', 'PAPER FOX', 'HILL & HULL', 'TACO COMET', 'SOFT SERVE', 'OLD KEYS',
  'BIKE ODDITY', 'FERN HOUSE', 'KARL WASH', 'LA PALOMA', 'SECOND LAMP', 'PIE COUNTRY', 'DR. CACTUS',
  'GOOD CHAIR', 'MARIPOSA', 'TINY OVEN',
]); // prettier-ignore
/** Two of a name closer together than this could be read from the same spot. */
export const APART_M = 100;

const seedOf = ({ seed }: Lot): number => Math.floor(seed * 7919);

function painted(): ReadonlyMap<Lot, string> {
  const names = new Map<Lot, string>();
  /** Where each name hangs already. */
  const hung = NAMES.map((): (readonly [number, number])[] => []);
  for (const lot of lotsOf()) {
    if (lot.use !== 'shop' || lot.landmark !== undefined || isTaken(lot)) continue;
    const n = seedOf(lot);
    const [a, b] = lot.corners;
    if (n % 5 >= 3 || a === undefined || b === undefined) continue;
    const at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
    const nearest = (places: readonly (readonly [number, number])[]): number =>
      Math.min(Infinity, ...places.map(([u, v]) => Math.hypot(u - at[0], v - at[1])));
    // The first from its own number on that is not on a neighbour, or else the one furthest away.
    let best = -1;
    let away = -1;
    for (let k = 0; k < NAMES.length && away < APART_M; k += 1) {
      const next = (Math.floor(n / 3) + lot.slot + k) % NAMES.length;
      const metres = nearest(hung[next] ?? []);
      if (metres > away) [best, away] = [next, metres];
    }
    hung[best]?.push(at);
    names.set(lot, NAMES[best] ?? '');
  }
  return names;
}

let all: ReadonlyMap<Lot, string> | null = null;
/** The name on a house, or `null` where nobody has put one up. */
export const nameOver = (lot: Lot): string | null => (all ??= painted()).get(lot) ?? null;
