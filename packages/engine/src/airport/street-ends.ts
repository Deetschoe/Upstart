/**
 * Where the real streets reach the line that the open data stops at, `FOOT_Z`, west to east.
 *
 * The lattice of `town.ts` does not line up with them, so without these every street of the city
 * ended in a lawn one block short of the next. Read off `content/sf/outer/lanes.txt`; the test
 * beside this one does it again, so a new bake that moves a street says so.
 */
export interface StreetEnd {
  readonly x: number;
  /** How far east it goes for every metre south. */
  readonly turn: number;
  /** Kerb to kerb, across the road. */
  readonly widthM: number;
}

// prettier-ignore
export const STREET_ENDS: readonly StreetEnd[] = Object.freeze(
  (
    [
      [-2811.9, 0.75, 8.2], [-2682, -0.34, 5.6], [-2520.2, -0.11, 6.8], [-2265.2, 0.11, 8.2],
      [-2130.1, -0.76, 8.2], [-1668.5, 0.07, 8], [-1476, 0.07, 8.2], [-1279.6, 0.09, 8.2],
      [-1082, 0.07, 8.2], [-886.6, 0.08, 8.2], [-691.6, 0.07, 8.2], [-92.7, 0.06, 8.2],
      [34.1, -0.51, 9.8], [491, 0.08, 8.2], [682.7, 0.08, 8.2], [760.6, -0.43, 8.2],
      [872.8, 0.52, 8], [1021.7, -1.79, 8.2], [1105.4, 1.28, 8], [2027.2, 0.78, 9.3],
    ] as const
  ).map(([x, turn, widthM]) => Object.freeze({ x, turn, widthM })),
);
