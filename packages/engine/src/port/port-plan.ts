/**
 * Where the things of the port stand, from Pier 80 to Pier 96. Numbers only. Each yard is drawn on
 * axes of its own, along its quay and with the water towards +z, and laid into the game's metres.
 */

export interface Yard {
  readonly x: number;
  readonly z: number;
  readonly yawRad: number;
}

/** On the edge of the quay of Pier 80, in the middle of it. */
export const PIER_80: Yard = Object.freeze({ x: 3600, z: 3373, yawRad: 0.07 });
/** The lawn behind Pier 90, by Amador Street. */
export const PIER_90: Yard = Object.freeze({ x: 2975, z: 3606, yawRad: 0.06 });
/** The empty land of Pier 94 and 96. */
export const PIER_96: Yard = Object.freeze({ x: 3715, z: 3610, yawRad: 0.06 });

/** A container of forty feet, and what is left between two of them. */
export const BOX = Object.freeze({ longM: 12.2, wideM: 2.44, highM: 2.6, gapM: 0.4, sideM: 0.16 });
export const BLOCK = Object.freeze({ long: 5, wide: 6 });
export const BLOCK_M = Object.freeze({
  long: BLOCK.long * (BOX.longM + BOX.gapM),
  wide: BLOCK.wide * (BOX.wideM + BOX.sideM),
});

/** The middle of a block of containers, and how high the ground is at its two ends. */
export type Block = readonly [x: number, z: number, westY: number, eastY: number];

// prettier-ignore
export const BLOCKS_80 = Object.freeze([
  [-126, -58, 3.12, 2.11], [-46, -58, 1.65, 1.05], [34, -58, 0.94, 0.56], 
  [-126, -90, 2.85, 2.35], [-46, -90, 2.09, 1.5], [34, -90, 1.32, 0.69], 
  [-126, -122, 2.98, 2.71], [34, -122, 1.71, 1.03], [-126, -166, 3.53, 3.23], 
  [-46, -166, 3.06, 2.36], [34, -166, 2.19, 1.53], [-126, -198, 3.87, 3.57], 
  [-46, -198, 3.38, 2.64],
]) as readonly Block[];
// prettier-ignore
export const BLOCKS_90 = Object.freeze([
  [-6, -34, 2.97, 3.07], [-6, -10, 2.81, 2.92],
]) as readonly Block[];

/** Roofs in every square of ground that a yard lies on, `[x, z, how high]`. */
type Known = readonly (readonly [number, number, number])[];
export const KNOWN_80: Known = Object.freeze([[3350, 3350, 16.37], [3600, 3040, 14.81]]); // prettier-ignore
export const KNOWN_90: Known = Object.freeze([[2950, 3780, 13.22], [3090, 3610, 33.78]]); // prettier-ignore
export const KNOWN_96: Known = Object.freeze([[3666, 3677, 7.12]]);
export const KNOWN_RAIL: Known = Object.freeze([[3180, 3990, 11.94], [3200, 4010, 11.94]]); // prettier-ignore

/** What is paved over the lawns, `[west, north, east, south]` on the axes of the yard. */
export const SLAB_90 = Object.freeze([-58, -50, 54, 42]) as readonly [number, number, number, number]; // prettier-ignore
export const SLAB_96 = Object.freeze([-100, -58, 52, 64]) as readonly [number, number, number, number]; // prettier-ignore

/** Along the quay, how far in, and whether its boom is up. */
export const CRANES = Object.freeze([
  [-38, -14, false],
  [42, -14, false],
  [112, -14, true],
]) as readonly (readonly [x: number, z: number, isUp: boolean])[];
export const QUAY_Y = 0.6;

/** The ship at Pier 80: where its middle lies, how long and how wide it is. */
export const SHIP = Object.freeze({ x: -16, z: 17, longM: 168, wideM: 25 });

/** Lorries in Pier 80, `[x, z, turn, colour]`: turned by nought they drive towards +z. */
// prettier-ignore
export const TRUCKS_80 = Object.freeze([
  [-86, -36, 1.57, 0], [-14, -36, 1.57, 2], [76, -74, 0.1, 1], [82, -90, 0.1, 3], [-160, -145, -1.57, 4], [-60, -145, -1.57, 1],
]) as readonly (readonly [number, number, number, number])[];
// prettier-ignore
export const TRUCKS_90 = Object.freeze([
  [-10, 14, 1.63, 3], [22, 22, 1.63, 0],
]) as readonly (readonly [number, number, number, number])[];

// prettier-ignore
export const TRUCKS_96 = Object.freeze([[-14, 4, 1.57, 4], [36, -6, 1.57, 1]]) as readonly (readonly [number, number, number, number])[];

/** The box somebody lives in, on the open square between the blocks, its door to the west. */
export const HOME = Object.freeze({ x: -34, z: -124 });

/** From the big shed to the small one, with a gate where Cesar Chavez Street ends. In the world. */
type Line = readonly (readonly [number, number])[];
const SOUTH_FENCE: Line = [[3396, 3296], [3411, 3290], [3411, 3193]]; // prettier-ignore
const NORTH_FENCE: Line = [[3411, 3173], [3411, 3100], [3459, 3074]]; // prettier-ignore
const BOOTH: readonly [number, number] = [3416, 3196];
export const FENCE = Object.freeze({ south: SOUTH_FENCE, north: NORTH_FENCE, booth: BOOTH });

/** High lamps over Pier 80. */
export const MASTS = Object.freeze([
  [-86, -74], [-6, -74], [-86, -182], [-6, -182], [120, -60], [120, -160],
]) as readonly (readonly [number, number])[]; // prettier-ignore

/** Silos for cement behind Pier 90. */
export const SILOS = Object.freeze([[-48, 26], [-38, 26], [-28, 26]]) as readonly (readonly [number, number])[]; // prettier-ignore

/** Heaps of sand and gravel at Pier 94, `[x, z, how wide, colour]`. */
// prettier-ignore
export const HEAPS = Object.freeze([
  [-78, -30, 13, 0], [-50, -36, 16, 1], [-18, -30, 14, 2], [14, -36, 17, 0], [-66, 34, 12, 3], [-34, 44, 11, 1], [30, 26, 13, 2],
]) as readonly (readonly [number, number, number, number])[];

/** The cargo line beside Cargo Way, in the world, and which stretch of it the train stands on. */
export const RAILS = Object.freeze([
  [3108, 3782], [3190, 3845], [3290, 3920], [3400, 4004],
]) as readonly (readonly [number, number])[]; // prettier-ignore
export const TRAIN = Object.freeze({ fromM: 60, cars: 10, carM: 15.6 });

/** The point so many metres along a line, and which way it goes there. */
export function along(
  line: readonly (readonly [number, number])[],
  metres: number,
): { readonly x: number; readonly z: number; readonly yawRad: number } {
  let left = metres;
  for (let n = 1; n < line.length; n += 1) {
    const [[ax, az], [bx, bz]] = [line[n - 1]!, line[n]!];
    const long = Math.hypot(bx - ax, bz - az);
    if (left <= long || n === line.length - 1) {
      const t = left / long;
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, yawRad: Math.atan2(bx - ax, bz - az) };
    }
    left -= long;
  }
  return { x: 0, z: 0, yawRad: 0 };
}
export const lengthOf = (line: readonly (readonly [number, number])[]): number =>
  line.reduce((sum, [x, z], n) => {
    const [px, pz] = line[Math.max(0, n - 1)]!;
    return sum + Math.hypot(x - px, z - pz);
  }, 0);
