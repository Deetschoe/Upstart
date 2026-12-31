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
      [-6963.1, -0.09, 9.3], [-6944.3, -0.1, 9.3], [-5861.7, 2.33, 8.2], [-4601.2, -0.18, 5.6],
      [-4591, -0.1, 8], [-4564.9, -0.04, 8], [-4376.5, 0.94, 8.2], [-4362.9, -0.8, 8],
      [-4215.3, -0.64, 8.2], [-4175.3, -0.02, 5.2], [-4098.5, -0.01, 5.2], [-4022, 0.01, 5.6],
      [-3786, -0.86, 8], [-3690.6, 1.19, 8], [-3568.3, 1.17, 8], [-3523, -0.84, 12.4],
      [-3445.5, 1.18, 8], [-3330.4, 1.09, 8], [-3202.3, 1.19, 8], [-2940.9, -2.42, 8],
      [-2914.4, 0.41, 8], [-2754.7, -2.36, 8.2], [-2689.8, 0.42, 8], [-2503.1, -2.58, 8],
      [-2464, 0.43, 8.2], [-2383.1, -2.23, 8], [-2237.9, 0.43, 8.2], [-2011.5, 0.42, 8.2],
      [-1996.3, -2.31, 8], [-1888.1, -0.46, 8.2], [-1855.7, 2.06, 8.2], [-1742.7, -0.47, 7.2],
      [-1679.9, 2.12, 8], [-1484.8, 1.02, 7.6], [-1392.6, -0.47, 8], [-1362.6, -3.69, 8.2],
      [-1297.5, 1.72, 8.2], [-1168.7, -0.48, 5.2], [-1155.3, -0.51, 5.2], [-1091.1, -1.16, 8],
      [-884.8, 0.81, 8], [-822.5, -0.55, 8], [-415.4, -0.36, 8.2], [-18.2, 2.78, 12.4],
      [77.2, -0.35, 8], [160.8, -0.32, 8], [247.9, -0.33, 8], [336.7, -0.35, 8],
      [420.5, -0.35, 8], [555.6, 2.8, 8.2], [589.1, -0.35, 8.2], [1196.3, -0.38, 8.2],
      [1216.3, -0.39, 8], [1569.2, 0.06, 8.2], [2019.7, 0.07, 12.4], [2227.3, -0.98, 9.3],
    ] as const
  ).map(([x, turn, widthM]) => Object.freeze({ x, turn, widthM })),
);
