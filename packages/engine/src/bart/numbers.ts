/** The sums this folder does all the time, by short names: half of a station is arithmetic. */

export const {
  PI, abs, min, max, hypot, atan2, exp, sqrt,
  sin: sinOf, cos: cosOf, sign: signOf, floor: floorOf, round: roundOf, ceil: ceilOf,
} = Math; // prettier-ignore

export const clamp = (value: number, low = 0, high = 1): number => min(high, max(low, value));
