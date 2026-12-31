/** A place at the side of the road for something with wheels, near somewhere. */

export interface Ground {
  isRoad(x: number, z: number): boolean | null;
  /** Whether something of this size would be in a wall or in another car there. */
  isTaken?(x: number, z: number, radiusM: number): boolean;
}

export interface KerbSpot {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  /** From the road to the pavement: where one stands who waits beside it. */
  readonly outX: number;
  readonly outZ: number;
}

const RINGS_M = Object.freeze([0, 6, 12, 18, 25, 33, 42, 52, 64, 78, 95]);
/** Further to the edge than this is a car park, or no edge at all. */
const WIDEST_M = 16;
const STEP_M = 0.5;
/** Nobody parks on the crossing: the kerb has to go on for as long in front and behind. */
const CLEAR_M = 9;

function runM(ground: Ground, x: number, z: number, dx: number, dz: number, most: number): number {
  let m = 0;
  while (m < most && ground.isRoad(x + dx * (m + STEP_M), z + dz * (m + STEP_M)) === true) {
    m += STEP_M;
  }
  return m;
}

/** Which way the road goes: the straight line that stays on it for longest. */
function roadAlong(ground: Ground, x: number, z: number): { rad: number; lengthM: number } {
  let best = { rad: 0, lengthM: 0 };
  for (let i = 0; i < 18; i += 1) {
    const rad = (i / 18) * Math.PI;
    const [dx, dz] = [Math.sin(rad), Math.cos(rad)];
    const lengthM = Math.min(runM(ground, x, z, dx, dz, 30), runM(ground, x, z, -dx, -dz, 30));
    if (lengthM > best.lengthM) best = { rad, lengthM };
  }
  return best;
}

/**
 * @param halfM Half the length of what is to stand there, and half its width.
 * @returns Away from a corner if there is such a place, and `null` where there is no road with an
 * edge near enough.
 */
export function kerbNear(
  ground: Ground,
  x: number,
  z: number,
  halfM: { readonly long: number; readonly wide: number },
): KerbSpot | null {
  let atCorner: KerbSpot | null = null;
  for (const ringM of RINGS_M) {
    const turns = ringM === 0 ? 1 : 8;
    for (let i = 0; i < turns; i += 1) {
      const a = (i / turns) * Math.PI * 2;
      const [fromX, fromZ] = [x + Math.sin(a) * ringM, z + Math.cos(a) * ringM];
      if (ground.isRoad(fromX, fromZ) !== true) continue;
      const { rad, lengthM } = roadAlong(ground, fromX, fromZ);
      if (lengthM < halfM.long + 3) continue;
      const [outX, outZ] = [Math.cos(rad), -Math.sin(rad)];
      // The right of the way it looks, as one parks here, and then the other way about.
      for (const side of [-1, 1]) {
        const edgeM = runM(ground, fromX, fromZ, outX * side, outZ * side, WIDEST_M);
        if (edgeM >= WIDEST_M) continue;
        const inM = edgeM - halfM.wide - 0.25;
        const spot = {
          x: fromX + outX * side * inM,
          z: fromZ + outZ * side * inM,
          headingRad: side < 0 ? rad : rad + Math.PI,
          outX: outX * side,
          outZ: outZ * side,
        };
        const [sin, cos] = [Math.sin(rad), Math.cos(rad)];
        const isFree = [-1, 0, 1].every((end) => {
          const [endX, endZ] = [spot.x + sin * halfM.long * end, spot.z + cos * halfM.long * end];
          return (
            ground.isRoad(endX, endZ) === true && ground.isTaken?.(endX, endZ, halfM.wide) !== true
          );
        });
        if (!isFree) continue;
        const goesOn = [-1, 1].every((end) => {
          const onM = (halfM.long + CLEAR_M) * end;
          const [onX, onZ] = [fromX + sin * onM, fromZ + cos * onM];
          return Math.abs(runM(ground, onX, onZ, spot.outX, spot.outZ, WIDEST_M) - edgeM) < 1.5;
        });
        if (goesOn) return spot;
        atCorner ??= spot;
      }
    }
  }
  return atCorner;
}
