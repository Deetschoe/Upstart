/** The two lines of gates: which lane is open, for whom, and who has gone over the top. */

import { GATE, GATES_Z, laneX, type Wall } from './plan.js';
import { abs, max, min, signOf } from './numbers.js'; // prettier-ignore

const LANES = GATE.lanes * 2;
/** Near enough for the card in the pocket to be read. */
const READ_M = 1.7;
const IN_LANE_M = 0.5;
/** Lower than it looks, or only somebody at a run would ever get over it. */
const LEAP_M = 0.5;
const OPEN_S = 3;
const AFTER_S = 0.45;
/** A lane that said no says it again after this long. */
const AGAIN_S = 2.2;
const SWING = 9;

export const laneZ = (lane: number): number => (lane < GATE.lanes ? -GATES_Z : GATES_Z);
/** Within the gates one has paid, or should have. */
export const isPaid = (z: number): boolean => abs(z) < GATES_Z;

export interface Gates {
  /** 0 shut, 1 out of the way. */
  open(lane: number): number;
  /** The leaves that are shut, as something to run into or jump. */
  readonly walls: readonly Wall[];
  /**
   * Somebody on foot at a place in the hall. `tap` is asked when they come up to a lane, with
   * whether they are on their way in, and says whether it opens. That must cost nothing: whoever
   * walks along the gates is read by one after the other. `passed` comes once, on the way through.
   */
  step(
    deltaS: number,
    x: number,
    z: number,
    tap: (lane: number, isIn: boolean) => boolean,
    passed: (lane: number, isIn: boolean) => void,
    jumped: (lane: number, isIn: boolean) => void,
  ): void;
  /** Forgets who stood where. The leaves shut by themselves. */
  forget(): void;
}

export function createGates(): Gates {
  const untilS = new Float32Array(LANES);
  const by = new Float32Array(LANES);
  const deafS = new Float32Array(LANES);
  let lastX = 0;
  let lastZ = 0;
  let isKnown = false;
  const leaf = Array.from({ length: LANES }, (_, lane): Wall => {
    const [x, z] = [laneX(lane % GATE.lanes), laneZ(lane)];
    const half = GATE.pitch / 2 - GATE.half;
    return { ax: x - half, az: z, bx: x + half, bz: z, low: 0, high: LEAP_M, half: 0.04 };
  });
  let walls: readonly Wall[] = leaf;

  return {
    open: (lane) => by[lane] ?? 0,
    get walls() {
      return walls;
    },
    step(deltaS, x, z, tap, passed, jumped): void {
      let isNew = false;
      for (let lane = 0; lane < LANES; lane += 1) {
        const at = laneZ(lane);
        untilS[lane] = max(0, (untilS[lane] ?? 0) - deltaS);
        deafS[lane] = max(0, (deafS[lane] ?? 0) - deltaS);
        const [was, is] = [lastZ - at, z - at];
        const isIn = at < 0 ? is > was : is < was;
        if (isKnown && abs(x - laneX(lane % GATE.lanes)) < IN_LANE_M) {
          const isOpen = (untilS[lane] ?? 0) > 0;
          if (was < 0 !== is < 0 && abs(was - is) < 2) {
            if (isOpen) passed(lane, isIn);
            else jumped(lane, isIn);
            untilS[lane] = isOpen ? AFTER_S : 0;
            deafS[lane] = AGAIN_S;
          } else if (
            !isOpen &&
            deafS[lane] === 0 &&
            abs(is) < READ_M &&
            abs(is) < abs(was) - 1e-4
          ) {
            // prettier-ignore
            deafS[lane] = AGAIN_S;
            if (tap(lane, isIn)) untilS[lane] = OPEN_S;
            // The next one along would only say the same.
            else deafS.fill(AGAIN_S);
          }
        }
        const before = by[lane] ?? 0;
        const to = (untilS[lane] ?? 0) > 0 ? 1 : 0;
        by[lane] = before + signOf(to - before) * min(abs(to - before), SWING * deltaS); // prettier-ignore
        if (before > 0.5 !== (by[lane] ?? 0) > 0.5) isNew = true;
      }
      if (isNew) walls = leaf.filter((_, lane) => (by[lane] ?? 0) <= 0.5);
      lastX = x;
      lastZ = z;
      isKnown = abs(lastX) < 9;
    },
    forget(): void {
      isKnown = false;
    },
  };
}
