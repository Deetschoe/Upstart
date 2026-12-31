/** What a place on the plain ground does: no floor of its own unless it says so. */

import type { SquareLife } from '../squares/near-squares.js';

const NOWHERE = Object.freeze({ solids: [], fromY: Infinity });

export const lively = (life: Partial<SquareLife>): SquareLife => {
  const all: SquareLife = {
    above: NOWHERE,
    inSeat: false,
    landAt: () => null,
    step: () => undefined,
    offer: () => null,
    leave: () => undefined,
  };
  // A seat is asked for again and again, so what is handed in keeps its getters.
  return Object.defineProperties(all, Object.getOwnPropertyDescriptors(life));
};

/** A point of a line, and which way it goes there, so many metres along. */
export function alongLine(
  line: readonly (readonly [x: number, z: number])[],
  isClosed: boolean,
): { readonly long: number; at(s: number, out: { x: number; z: number; yaw: number }): void } {
  const points = isClosed ? [...line, line[0]!] : line;
  const far = [0];
  for (let i = 1; i < points.length; i += 1)
    far.push(
      far[i - 1]! +
        Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]),
    );
  const long = far[far.length - 1]!;
  return {
    long,
    at(s, out): void {
      const on = isClosed ? ((s % long) + long) % long : Math.min(long, Math.max(0, s));
      let i = 0;
      while (i + 2 < far.length && far[i + 1]! < on) i += 1;
      const [p, q] = [points[i]!, points[i + 1]!];
      const t = (on - far[i]!) / (far[i + 1]! - far[i]! || 1);
      out.x = p[0] + (q[0] - p[0]) * t;
      out.z = p[1] + (q[1] - p[1]) * t;
      out.yaw = Math.atan2(q[0] - p[0], q[1] - p[1]);
    },
  };
}
