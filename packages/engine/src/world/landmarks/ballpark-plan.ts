/** The ballpark on its own axes: along to the east and across to the north, metres from its middle. */

export const BALLPARK = Object.freeze({
  x: 2625,
  z: 45,
  turnDeg: 0,
  /** The ground its field is laid on. */
  footM: 9.07,
});

/** The way from home to first base, turned from the east. Second is off to the right of the Bay. */
export const INFIELD_RAD = -0.72;

/** Home plate, and the way to second base, engine metres east and north of the ballpark's middle. */
export const HOME: readonly [number, number] = [-49, -6.3];
/**
 * Round the ballpark from centre field by way of left field, home and right field: the outside
 * wall, the wall round the field, and how high the stand between them goes.
 */
export const STANDS: readonly (readonly [
  outAlong: number,
  outAcross: number,
  inAlong: number,
  inAcross: number,
  high: number,
])[] = [
  [132, 13, 91, 10, 9],
  [108, 39, 75, 19, 12],
  [83, 64, 65, 23, 13],
  [61, 86, 44, 43, 13],
  [40, 107, 24, 64, 14],
  [25, 121, 17, 67, 27],
  [3, 141, 10, 65, 33],
  [-25, 112, 3, 55, 36],
  [-55, 82, -13, 44, 36],
  [-83, 54, -29, 32, 36],
  [-111, 26, -45, 15, 36],
  [-137, -1, -58, 1, 36],
  [-143, -25, -64, -9, 36],
  [-141, -47, -63, -19, 36],
  [-125, -65, -57, -26, 36],
  [-103, -87, -43, -37, 36],
  [-75, -103, -27, -49, 36],
  [-45, -109, -10, -61, 34],
  [-19, -101, 5, -63, 24],
  [8, -88, 19, -73, 9],
  [35, -74, 36, -65, 8],
  [65, -60, 61, -49, 8],
  [95, -45, 73, -41, 8],
  [119, -33, 80, -33, 9],
  [123, -11, 91, -13, 9],
];
