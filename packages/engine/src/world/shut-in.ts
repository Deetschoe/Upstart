/**
 * Whether somebody on foot is where there is no way out of: a light well, a yard with houses all
 * round it, a gap between two walls.
 *
 * The city is a scan, and nobody can promise that it has no such holes. Whoever falls into one is
 * not asked to find a button for it. They try to get out, as anybody would, and that is the sign.
 */

import { SF_STEP_M } from './sf-heightfield.js';
import type { LandingGround } from './sf-landing.js';

const CELL_M = 1;
/** Ground this wide is a park or a pier and not a hole, whatever stands round it. */
const WIDE_M = 60;
/** Up one step at the top of a jump. Down there is no limit: off a roof is a way out of it. */
export const CLIMB_M = SF_STEP_M + 0.9;

const NEXT: readonly (readonly [number, number])[] = Object.freeze([
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]);

export function isShutIn(ground: LandingGround, x: number, z: number): boolean {
  const reach = Math.ceil(WIDE_M / CELL_M);
  const side = 2 * reach + 1;
  const seen = new Uint8Array(side * side);
  const cells = [reach * side + reach];
  const heights = [ground.heightAt(x, z)];
  seen[cells[0]!] = 1;
  for (let at = 0; at < cells.length; at++) {
    const cell = cells[at]!;
    const y = heights[at]!;
    const col = cell % side;
    const row = (cell - col) / side;
    const surface = ground.surfaceAt(x + (col - reach) * CELL_M, z + (row - reach) * CELL_M);
    if (surface === 'road' || surface === 'pavement') return false;
    for (const [dCol, dRow] of NEXT) {
      const toCol = col + dCol;
      const toRow = row + dRow;
      if (toCol < 0 || toRow < 0 || toCol >= side || toRow >= side) return false;
      const to = toRow * side + toCol;
      if (seen[to] === 1) continue;
      const toX = x + (toCol - reach) * CELL_M;
      const toZ = z + (toRow - reach) * CELL_M;
      // Nobody is shut in who can wade off.
      if (ground.isSea(toX, toZ)) return false;
      const there = ground.heightAt(toX, toZ);
      if (there - y > CLIMB_M || ground.isBlocked(toX, toZ)) continue;
      seen[to] = 1;
      cells.push(to);
      heights.push(there);
    }
  }
  return true;
}

/** Walking about this long, and this much of it against something, is looking for a way out. */
const LOOKING_S = 8;
const BUMPED_S = 1.5;
/** Slower than this while pushing is a wall. */
const BUMP_MPS = 0.4;
/** Not again soon after the ground was asked and there was a way. */
const REST_S = 20;
/** Three ways tried and not a step made. */
const WEDGED_S = 5;
const WEDGED_M = 0.5;
const WEDGED_WAYS = 3;

export interface StuckWatch {
  /**
   * Every frame on foot.
   *
   * @param pushRad The way the player pushes, or `null` while they do not.
   * @returns `ask` when it is worth finding out whether there is a way, `wedged` when there is none.
   */
  step(deltaS: number, x: number, z: number, pushRad: number | null): 'fine' | 'ask' | 'wedged';
  /** They are somewhere else now, or doing something else. */
  reset(): void;
}

export function createStuckWatch(): StuckWatch {
  let lookingS = 0;
  let bumpedS = 0;
  let heldS = 0;
  let from: { x: number; z: number } | null = null;
  let before: { x: number; z: number } | null = null;
  const ways = new Set<number>();

  const reset = (): void => {
    lookingS = 0;
    bumpedS = 0;
    heldS = 0;
    from = null;
    before = null;
    ways.clear();
  };

  return {
    reset,
    step(deltaS, x, z, pushRad) {
      const movedM = before === null ? Infinity : Math.hypot(x - before.x, z - before.z);
      before = { x, z };
      if (from === null || Math.hypot(x - from.x, z - from.z) > WEDGED_M) {
        from = { x, z };
        heldS = 0;
        ways.clear();
      }
      if (pushRad === null) return 'fine';
      lookingS += deltaS;
      heldS += deltaS;
      if (movedM < BUMP_MPS * deltaS) bumpedS += deltaS;
      const turns = pushRad / (Math.PI * 2);
      ways.add(Math.round((turns - Math.floor(turns)) * 4) % 4);
      if (heldS >= WEDGED_S && ways.size >= WEDGED_WAYS) {
        reset();
        return 'wedged';
      }
      if (lookingS < LOOKING_S || bumpedS < BUMPED_S) return 'fine';
      reset();
      lookingS = LOOKING_S - REST_S;
      return 'ask';
    },
  };
}
