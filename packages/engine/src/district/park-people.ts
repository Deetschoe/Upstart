/** Who is in Dolores Park of an afternoon, and where: on blankets, in tents, on benches, at work. */

import type { Seat } from '../wharf/sitters.js';
import { HELD_S, ROUND_S } from './park-game.js';
import { BENCHES, BLANKETS, TENTS, THROWERS, VENDORS, VIEW_TURN } from './park-plan.js';
import type { Place } from './place.js';
import { toWorld, TURN_RAD } from './plan.js';

const GRASS_M = 0.1;
const BENCH_M = 0.49;

export function parkSeats(place: Place): readonly Seat[] {
  const seats: Seat[] = [];
  const put = (
    { u, v, turn }: Readonly<{ u: number; v: number; turn: number }>,
    a: number,
    b: number,
    twist: number,
    is: Pick<Seat, 'doing' | 'beat' | 'seatM'>,
  ): void => {
    const [cx, cz] = toWorld(u, v);
    if (!place.isHere(cx, cz)) return;
    const heading = turn + TURN_RAD;
    const [c, s] = [Math.cos(heading), Math.sin(heading)];
    const [x, z] = [cx + a * c + b * s, cz - a * s + b * c];
    seats.push({ x, z, y: place.groundAt(x, z), yaw: heading + twist, ...is });
  };

  for (const blanket of BLANKETS) {
    const n = Math.floor(blanket.seed * 9973);
    const facing = VIEW_TURN + (blanket.seed - 0.5) * 0.9;
    const people = 1 + (n % 3);
    for (let k = 0; k < people; k += 1) {
      const aside = k - (people - 1) / 2;
      const is = { doing: 'lounge', beat: (n + k * 3.7) % 20, seatM: GRASS_M } as const;
      put({ ...blanket, turn: facing }, aside * 0.78, -0.25, aside * -0.35, is);
    }
  }
  for (const { u, v, seed } of TENTS) {
    const n = Math.floor(seed * 7919);
    const turn = VIEW_TURN + (seed - 0.5) * 0.5;
    const is = { doing: 'lounge', beat: n % 20, seatM: GRASS_M } as const;
    put({ u, v, turn }, n % 2 === 0 ? 0.3 : -0.35, 0.75, 0, is);
  }
  THROWERS.forEach(([u, v], n) => {
    const [ou, ov] = THROWERS[1 - n] ?? [u, v];
    // The arm goes out when the disc does. See `park-game.ts`.
    const beat = -HELD_S - (n * ROUND_S) / 2 + 0.2;
    put({ u, v, turn: Math.atan2(ou - u, ov - v) }, 0, 0, 0, { doing: 'throw', beat });
  });
  for (const bench of BENCHES) {
    if (bench.seed >= 0.45) continue;
    put(bench, 0.3, -0.04, 0, { doing: 'sit', beat: bench.seed * 40, seatM: BENCH_M });
  }
  VENDORS.forEach((cart, n) => {
    put(cart, 0, -0.9, 0, { doing: 'serve', beat: n * 2.3 });
  });
  return seats;
}
