/**
 * How drunk the player is, 0..1, and for how long.
 *
 * A drink sets how strong it is; the clock is separate. Whatever was drunk, and however much of
 * it, is over 20 to 30 seconds after the last one. Strength used to decide the length as well, so
 * one drink was over in half a minute and three took nearly three, which is a long time to walk
 * at a quarter of the usual speed.
 */

export const DRUNK_PER_DRINK = 0.34;

/** Twenty five seconds, give or take five, so that nobody can count it down. */
export const DRUNK_MIN_S = 20;
export const DRUNK_MAX_S = 30;

/**
 * HP per second at full strength. The level falls in a straight line, so a single drink costs
 * about 6 HP of the 10 it healed, and three at once about 18.
 */
export const DRUNK_DAMAGE_PER_S = 1.4;

export interface Drunkenness {
  readonly level: number;
  /** One more: stronger, and the clock starts again. */
  drink(): void;
  /** Half as strong, and over in half the time. */
  coffee(): void;
  /** Lets time pass, and returns the HP it cost. */
  update(deltaS: number): number;
  sober(): void;
}

/** @param random `0`–`1`, drawn once for each drink. */
export function createDrunkenness(random: () => number): Drunkenness {
  let level = 0;
  let fallPerS = 0;
  return {
    get level() {
      return level;
    },
    drink() {
      level = Math.min(1, level + DRUNK_PER_DRINK);
      fallPerS = level / (DRUNK_MIN_S + (DRUNK_MAX_S - DRUNK_MIN_S) * random());
    },
    coffee() {
      level *= 0.5;
    },
    update(deltaS) {
      if (level === 0) return 0;
      level = Math.max(0, level - fallPerS * deltaS);
      return DRUNK_DAMAGE_PER_S * level * deltaS;
    },
    sober() {
      level = 0;
    },
  };
}
