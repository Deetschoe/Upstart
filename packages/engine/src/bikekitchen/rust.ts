/**
 * How long a free bicycle lasts, and what goes first. Only riding wears it out: one that leans
 * on a wall is as good as it ever was.
 */

export type End = 'chain' | 'clunk' | 'egg';
const ENDS: readonly End[] = Object.freeze(['chain', 'clunk', 'egg']);

const SHORTEST_S = 180;
const LONGEST_S = 300;
/** From the first bad noise to the last one. */
export const WARNING_S = 15;
/** Slower than this is pushing it along. */
const RIDING_MPS = 0.6;

export interface Rust {
  readonly end: End;
  /** Seconds of riding left in it. */
  readonly leftS: number;
  /** 0 until it starts to go, 1 when it is gone. */
  readonly failing: number;
  readonly isDead: boolean;
  /** @returns What has just happened: it has started to go, or it has gone. */
  ride(deltaS: number, speedMps: number): 'going' | 'gone' | null;
}

export function createRust(random: () => number = Math.random): Rust {
  let leftS = SHORTEST_S + random() * (LONGEST_S - SHORTEST_S);
  const end = ENDS[Math.min(ENDS.length - 1, Math.floor(random() * ENDS.length))] ?? 'chain';
  return {
    end,
    get leftS() {
      return leftS;
    },
    get failing() {
      return Math.min(1, Math.max(0, 1 - leftS / WARNING_S));
    },
    get isDead() {
      return leftS <= 0;
    },
    ride(deltaS, speedMps) {
      if (leftS <= 0 || Math.abs(speedMps) < RIDING_MPS) return null;
      const was = leftS;
      leftS = Math.max(0, leftS - deltaS);
      if (leftS === 0) return 'gone';
      return was > WARNING_S && leftS <= WARNING_S ? 'going' : null;
    },
  };
}
