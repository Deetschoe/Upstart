/**
 * Tanks and silos, which the survey of the houses has among the houses. Left alone they would be
 * round ones with bay windows and a front door each.
 */
import type { BufferAttribute } from 'three';
import type { Box } from './ground.js';

/** East, south and how far round the middle, in metres. McLaren Park's are `eastside/`'s own. */
const TANKS: readonly (readonly [x: number, z: number, r: number])[] = [
  // The sewage works in the Bayview.
  [2323, 4473, 16], [2350, 4382, 16], [2384, 4390, 16], [2326, 4416, 16],
  [2290, 4466, 16], [2285, 4432, 16], [2385, 4332, 16], [2403, 4361, 16],
  // The grain silos on the pier, two rows of five.
  [3382, 3683, 7], [3383, 3697, 7], [3384, 3711, 7], [3385, 3725, 7], [3386, 3739, 7],
  [3367, 3685, 7], [3368, 3698, 7], [3370, 3712, 7], [3371, 3726, 7], [3371, 3741, 7],
  // Water, on two hills in the west.
  [-4229, 3408, 7], [-4241, 3398, 7], [-3012, 3411, 7], [-2998, 3416, 7],
  // What is left of the power station.
  [3186, 2394, 24], [3025, 2400, 26], [3113, 2400, 22],
]; // prettier-ignore

/** The last kinds of face that are a house's. */
const SIDE = 1;
const ROOF = 4;
/** A wall so short that the painter leaves it plain, whatever it is. In centimetres. */
const PLAIN_CM = 100;
/** One that makes neither a shed nor clapboard of it: see `cityWall`. */
const SEED = 66;
const PAINT = [0.4, 0.41, 0.37] as const;

type Attribute = Pick<BufferAttribute, 'count' | 'getX' | 'setX' | 'setY' | 'setXYZ'>;

/** Paints the tanks of a square plain. `facade` has four numbers to a corner. */
export function paintTanks(
  { minX, maxX, minZ, maxZ }: Box,
  surface: Attribute,
  colour: Attribute,
  facade: Uint16Array,
  placeOf: (corner: number) => readonly [x: number, z: number],
): void {
  const here = TANKS.filter(([x, z]) => x > minX && x < maxX && z > minZ && z < maxZ);
  if (here.length === 0) return;
  for (let corner = 0; corner < surface.count; corner += 1) {
    const kind = surface.getX(corner);
    if (kind > ROOF) continue;
    const [x, z] = placeOf(corner);
    if (!here.some(([atX, atZ, r]) => Math.hypot(x - atX, z - atZ) < r + 1)) continue;
    colour.setXYZ(corner, ...PAINT);
    surface.setY(corner, SEED);
    if (kind === ROOF) continue;
    surface.setX(corner, SIDE);
    facade[corner * 4 + 1] = PLAIN_CM;
  }
}
