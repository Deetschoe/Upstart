/** The arrival boards over the platform: where they hang and what is on them at a moment. */

import { AIRPORT, arrivals, type Way } from './line.js';
import { LETTER_WIDE, type Line } from './look.js';
import { PLATFORM_Y } from './plan.js';
import { ceilOf } from './numbers.js'; // prettier-ignore

const LETTERS = 24;
const HIGH_M = 0.2;
const WIDE_M = LETTERS * HIGH_M * LETTER_WIDE;
/** Two on either side, each to be read from both ends. */
export const BOARDS = Object.freeze(
  [-12, 12].flatMap((z) =>
    [-1, 1].map((side) => ({ x: side * 3, y: PLATFORM_Y + 2.75, z, side: side as -1 | 1 })),
  ),
);
export const BOARD = Object.freeze({ wide: WIDE_M + 0.3, high: 0.66, deep: 0.18 });
const ROWS = 2;

/** Two rows to a face, the first train over the second. */
export const BOARD_LINES: readonly Line[] = Object.freeze(
  BOARDS.flatMap(({ x, y, z }) =>
    [1, -1].flatMap((face) =>
      Array.from({ length: ROWS }, (_, row): Line => ({
        x: x - (face * WIDE_M) / 2,
        y: y + 0.38 - row * 0.29,
        z: z + face * (BOARD.deep / 2 + 0.006),
        dx: face,
        dz: 0,
        high: HIGH_M,
        count: LETTERS,
      })),
    ),
  ),
);

function between(name: string, when: string): string {
  const room = LETTERS - when.length;
  const fits = name.length < room ? name : (name.split('/')[0] ?? '');
  return `${fits.slice(0, room - 1).padEnd(room)}${when}`;
}

/** What the two rows for one way say. */
export function boardRows(station: number, way: Way, nowS: number): readonly [string, string] {
  // At the other end the board still promises the East Bay. The trains do not.
  if (station === AIRPORT && way === 'south') return ['LAST STOP', 'NO PASSENGERS, PLEASE'];
  const rows = arrivals(station, way, nowS, ROWS).map(({ route, inS }) => {
    const when =
      inS <= 0 ? 'BOARDING' : inS < 6 ? 'ARRIVING' : `${String(ceilOf(inS / 5) * 5)} SEC`;
    return between(route.name, when);
  });
  return [rows[0] ?? '', rows[1] ?? ''];
}

/** All the lines of {@link BOARD_LINES}, in their order. */
export function boardTexts(station: number, nowS: number): readonly string[] {
  const south = boardRows(station, 'south', nowS);
  const north = boardRows(station, 'north', nowS);
  return BOARDS.flatMap(({ side }) => {
    const rows = side < 0 ? south : north;
    return [...rows, ...rows];
  });
}
