import { describe, expect, it } from 'vitest';

import type { Blocker } from '../world/blockers.js';
import {
  armInHall,
  DESK,
  GALLERY_M,
  hallBlockers,
  hallFloorAt,
  isOpenAir,
  LAMPS,
  MIDDLE_M,
  RISE_M,
} from './hall-plan.js';
import { COUPLE } from './hall-people.js';

const BODY_M = 0.3;
const STEP_M = 0.9;

/** Whether somebody whose feet are at `y` is inside something there. */
function isStopped(x: number, z: number, y: number): boolean {
  return hallBlockers(y).some(({ minX, maxX, minZ, maxZ, maxY, outline }: Blocker) => {
    if (outline !== undefined || maxY < y + 0.3) return false;
    return x > minX - BODY_M && x < maxX + BODY_M && z > minZ - BODY_M && z < maxZ + BODY_M;
  });
}

/** Walks from place to place as feet do, and says how high they are at the end. */
function walk(places: readonly (readonly [number, number])[], startY = 0): number {
  let y = startY;
  let [x, z] = places[0] ?? [0, 0];
  for (const [toX, toZ] of places.slice(1)) {
    const steps = Math.ceil(Math.hypot(toX - x, toZ - z) / 0.1);
    const [fromX, fromZ] = [x, z];
    for (let step = 1; step <= steps; step += 1) {
      x = fromX + ((toX - fromX) * step) / steps;
      z = fromZ + ((toZ - fromZ) * step) / steps;
      const floor = hallFloorAt(x, z, y);
      expect(floor, `floor at ${x.toFixed(1)}, ${z.toFixed(1)}`).not.toBeNull();
      expect(Math.abs((floor ?? 0) - y)).toBeLessThan(STEP_M);
      expect(isStopped(x, z, floor ?? 0), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(false);
      y = floor ?? 0;
    }
  }
  return y;
}

describe('the floor of the hall', () => {
  it('goes from the door up the stairs and round the gallery to over the door', () => {
    const top = walk([
      [0, 1.1],
      [0, MIDDLE_M],
      [0, MIDDLE_M + 16.5],
      [17, MIDDLE_M + 17],
      [17, MIDDLE_M],
      [17, MIDDLE_M - 17],
      [0, MIDDLE_M - 16],
    ]);
    expect(top).toBeCloseTo(GALLERY_M);
  });

  it('is the marble under the gallery and the gallery on it, over the same spot', () => {
    expect(hallFloorAt(0, 3, 0)).toBe(0);
    expect(hallFloorAt(0, 3, GALLERY_M)).toBe(GALLERY_M);
  });

  it('never climbs more than two steps at once going up', () => {
    for (let z = 8; z < 34; z += 0.05) {
      const rise = (hallFloorAt(0, z + 0.05, 0) ?? 0) - (hallFloorAt(0, z, 0) ?? 0);
      expect(rise).toBeLessThan(RISE_M * 2 + 1e-9);
    }
  });

  it('ends at the walls', () => {
    for (const [x, z] of [
      [0, -1],
      [20, MIDDLE_M],
      [12, MIDDLE_M + 12],
    ] as const) {
      const isFloor = hallFloorAt(x, z, 0) !== null;
      if (x === 12) expect(isFloor).toBe(true);
      else expect(isFloor).toBe(false);
    }
  });

  it('leaves room to walk round the couple, the desk and the lamps', () => {
    expect(isStopped(COUPLE.x, MIDDLE_M + COUPLE.z - 2, 0)).toBe(false);
    expect(isStopped(DESK.x - 1.2, MIDDLE_M, 0)).toBe(false);
    for (const { x, z } of LAMPS)
      expect(isStopped(x - Math.sign(x) * 1.2, MIDDLE_M + z, 0)).toBe(false);
  });
});

describe('the camera in the hall', () => {
  it('is never left in stone, wherever somebody stands and looks', () => {
    const spots = [
      [0, 1.2, 0],
      [7, 4, 0],
      [0, MIDDLE_M, 0],
      [11, MIDDLE_M + 6, 0],
      [0, MIDDLE_M + 10, 0],
      [17, MIDDLE_M, GALLERY_M],
      [16.8, MIDDLE_M + 16.8, GALLERY_M],
      [0, 3, GALLERY_M],
    ] as const;
    for (const [x, z, feet] of spots) {
      const y = (hallFloorAt(x, z, feet) ?? 0) + 1.5;
      expect(isOpenAir(x, y, z), `${String(x)}, ${String(z)}`).toBe(true);
      for (let turn = 0; turn < 24; turn += 1) {
        const rad = (turn * Math.PI) / 12;
        const to = { x: x + Math.sin(rad) * 4.5, y: y + 1.2, z: z + Math.cos(rad) * 4.5 };
        const share = armInHall({ x, y, z }, to);
        const at = [
          x + (to.x - x) * share,
          y + (to.y - y) * share,
          z + (to.z - z) * share,
        ] as const;
        // In the doorway it may wait outside, as at every other door.
        if (at[2] > 0.35)
          expect(isOpenAir(...at), `${String(x)}, ${String(z)}, ${String(turn)}`).toBe(true);
      }
    }
  });
});
