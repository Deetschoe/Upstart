/** A rod and what may be on the end of it: wait, see the float go under, and pull before it is up. */

export type Catch = 'trout' | 'ball' | 'keys' | 'shoe';

const ODDS: readonly (readonly [Catch, number])[] = Object.freeze([
  ['trout', 0.58],
  ['ball', 0.18],
  ['shoe', 0.13],
  ['keys', 0.11],
]);
/** How long the float is under. */
export const BITE_S = 1.1;

export interface Rod {
  readonly state: 'idle' | 'waiting' | 'bite';
  /** The longest trout so far, in centimetres. */
  readonly bestCm: number;
  cast(): void;
  stow(): void;
  /** What happens to the float: it goes under, or comes up again with nothing on it. */
  step(deltaS: number): 'bite' | 'away' | null;
  /** `null` when there was nothing to pull at. */
  pull(): { readonly what: Catch; readonly cm: number; readonly isBest: boolean } | null;
}

export function createRod(roll: () => number): Rod {
  let state: Rod['state'] = 'idle';
  let leftS = 0;
  let bestCm = 0;
  const wait = (): void => {
    state = 'waiting';
    leftS = 2.5 + roll() * 6;
  };
  return {
    get state() {
      return state;
    },
    get bestCm() {
      return bestCm;
    },
    cast: wait,
    stow(): void {
      state = 'idle';
    },
    step(deltaS) {
      if (state === 'idle') return null;
      leftS -= deltaS;
      if (leftS > 0) return null;
      if (state === 'bite') {
        wait();
        return 'away';
      }
      state = 'bite';
      leftS = BITE_S;
      return 'bite';
    },
    pull() {
      const isOn = state === 'bite';
      wait();
      if (!isOn) return null;
      let left = roll();
      const what = ODDS.find(([, share]) => (left -= share) < 0)?.[0] ?? 'trout';
      if (what !== 'trout') return { what, cm: 0, isBest: false };
      const cm = Math.round(21 + roll() ** 2 * 48);
      const isBest = cm > bestCm;
      if (isBest) bestCm = cm;
      return { what, cm, isBest };
    },
  };
}
