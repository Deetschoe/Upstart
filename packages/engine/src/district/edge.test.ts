import { describe, expect, it } from 'vitest';

import { headingAt, on, onBridge, placeAt, ROAD_S, SPAN } from '../bridge/bridge-plan.js';
import { gateInsideAt } from '../bay/gate-fog.js';
import {
  bankAt,
  BANK_M,
  CITY_PARTS,
  insideM,
  keptInside,
  turnedBack,
  WORLD_PARTS,
} from './edge.js';

const HOUR_STEP = 1 / 30;

/** Somebody who only ever goes straight on. */
function walk(
  x: number,
  z: number,
  headingRad: number,
  mps: number,
  wheels: boolean,
  seconds: number,
) {
  let at = { x, z };
  let heading = headingRad;
  let least = Infinity;
  let deepS = 0;
  let longestS = 0;
  for (let t = 0; t < seconds; t += HOUR_STEP) {
    at = {
      x: at.x + Math.sin(heading) * mps * HOUR_STEP,
      z: at.z + Math.cos(heading) * mps * HOUR_STEP,
    };
    const turned = turnedBack(at.x, at.z, heading, HOUR_STEP, wheels);
    if (turned !== null) {
      at = { x: turned.x, z: turned.z };
      heading += turned.turnRad;
    }
    const inside = insideM(at.x, at.z);
    least = Math.min(least, inside);
    deepS = inside < 8 ? deepS + HOUR_STEP : 0;
    longestS = Math.max(longestS, deepS);
  }
  return { least, longestS };
}

describe('the edge of the Mission', () => {
  it('is clear air inside, and nothing at all to be seen at the end', () => {
    expect(bankAt(0, 1600)).toBe(0);
    expect(bankAt(-500, 2300)).toBe(0);
    expect(bankAt(247, 1600)).toBeGreaterThan(0.95);
    // Where the bake used to stop, the district goes on.
    expect(bankAt(-300, 1998)).toBe(0);
    let before = -1;
    for (let x = 248 - BANK_M; x <= 248; x += 4) {
      const now = bankAt(x, 1600);
      expect(now).toBeGreaterThanOrEqual(before);
      before = now;
    }
  });

  it('brings everybody round, whichever way and however fast they leave', () => {
    const ways = [[200, 1500, Math.PI / 2], [0, 1300, Math.PI], [-450, 1500, -Math.PI / 2],
      [-900, 2300, -Math.PI / 2], [-400, 2940, 0], [200, 1950, Math.PI / 4], [-80, 2500, Math.PI / 2],
    ] as const; // prettier-ignore
    for (const [x, z, heading] of ways) {
      for (const [mps, wheels] of [
        [1.5, false],
        [6, false],
        [22, false],
        [9, true],
        [16, true],
      ] as const) {
        for (const lean of [-0.4, 0, 0.4]) {
          const end = walk(x, z, heading + lean, mps, wheels, 90);
          expect(end.least).toBeGreaterThan(1.9);
          // Nobody is left walking about in it: a stroll out again is the slowest there is.
          expect(end.longestS).toBeLessThan(mps < 2 ? 14 : 5);
        }
      }
    }
  });

  it('leaves alone whoever is well inside or on the way in', () => {
    expect(turnedBack(0, 1600, 1, HOUR_STEP, true)).toBeNull();
    expect(turnedBack(240, 1600, -Math.PI / 2, HOUR_STEP, false)?.turnRad).toBe(0);
  });

  it('never lets anything past, not even something that was put there', () => {
    const { x, z } = keptInside({ x: 900, z: 1600 });
    expect(insideM(x, z)).toBeCloseTo(2, 5);
    for (const { minX, maxX, minZ, maxZ } of WORLD_PARTS) {
      expect(maxX - minX).toBeGreaterThan(700);
      expect(maxZ - minZ).toBeGreaterThan(700);
    }
  });
});

describe('the water round the city', () => {
  it('brings round whoever flies out over it, long before the painted shores', () => {
    const shores = [[-300, -5000], [4000, -3200], [7760, -3500], [0, 24_000]] as const; // prettier-ignore
    for (const [shoreX, shoreZ] of shores) {
      let at = { x: 1000, z: shoreZ > 9000 ? 20_000 : -1500 };
      let heading = Math.atan2(shoreX - at.x, shoreZ - at.z);
      const from = Math.hypot(shoreX - at.x, shoreZ - at.z);
      let nearest = from;
      for (let t = 0; t < 400; t += HOUR_STEP) {
        at = {
          x: at.x + Math.sin(heading) * 30 * HOUR_STEP,
          z: at.z + Math.cos(heading) * 30 * HOUR_STEP,
        };
        const turned = turnedBack(at.x, at.z, heading, HOUR_STEP, false, CITY_PARTS);
        if (turned !== null) {
          at = { x: turned.x, z: turned.z };
          heading += turned.turnRad;
        }
        nearest = Math.min(nearest, Math.hypot(shoreX - at.x, shoreZ - at.z));
      }
      expect(nearest).toBeGreaterThan(140);
      expect(nearest).toBeLessThan(from);
    }
  });
});

describe('the west of the city', () => {
  it('goes on to the ocean, and brings round whoever leaves the land there', () => {
    let at = { x: -2950, z: 300 };
    let heading = -Math.PI / 2;
    let least = Infinity;
    for (let t = 0; t < 300; t += HOUR_STEP) {
      at = {
        x: at.x + Math.sin(heading) * 30 * HOUR_STEP,
        z: at.z + Math.cos(heading) * 30 * HOUR_STEP,
      };
      const turned = turnedBack(at.x, at.z, heading, HOUR_STEP, false, CITY_PARTS);
      if (turned !== null) {
        at = { x: turned.x, z: turned.z };
        heading += turned.turnRad;
      }
      least = Math.min(least, at.x);
    }
    // Past the end of the land, which is at -8300, and not out of sight of it.
    expect(least).toBeLessThan(-8700);
    expect(least).toBeGreaterThan(-9250);
    // The freeway, the water front, the laid streets behind Dolores Park, the park and the piers.
    const free = [
      [1010, 9000],
      [3700, -900],
      [-900, 2900],
      [0, -2950],
      [-5000, 1100],
      [-7900, 900],
      [-8300, -200],
      [-5150, -3200],
      [400, -3400],
      [3000, 3300],
    ] as const;
    for (const [x, z] of free) {
      expect(turnedBack(x, z, 0, HOUR_STEP, false, CITY_PARTS)).toBeNull();
      expect(keptInside({ x, z }, CITY_PARTS)).toEqual({ x, z });
    } // prettier-ignore
  });
});

describe('the far end of the Golden Gate Bridge', () => {
  it('brings round whoever goes on into the fog, on foot and on wheels', () => {
    for (const [mps, wheels] of [[1.5, false], [6, false], [16, true], [30, true]] as const) {
      const [x, z] = placeAt(SPAN.north + 100, wheels ? 6 : 11.6);
      let at = { x, z };
      let heading = headingAt(SPAN.north);
      let most = 0;
      for (let t = 0; t < 400; t += HOUR_STEP) {
        at = {
          x: at.x + Math.sin(heading) * mps * HOUR_STEP,
          z: at.z + Math.cos(heading) * mps * HOUR_STEP,
        };
        const turned = turnedBack(at.x, at.z, heading, HOUR_STEP, wheels, CITY_PARTS);
        if (turned !== null) {
          at = { x: turned.x, z: turned.z };
          heading += turned.turnRad;
        }
        most = Math.max(most, onBridge(at.x, at.z)?.s ?? 0);
        // Round, and out of it again.
        if (Math.cos(heading) > 0.7 && at.z > z) break;
      }
      expect(Math.cos(heading)).toBeGreaterThan(0.7);
      expect(at.z).toBeGreaterThan(z);
      // There is road wherever they get to, and nothing to be seen of its end.
      expect(most).toBeLessThan(ROAD_S.to - 100);
      expect(gateInsideAt(...on(most, 0, 2))).toBeGreaterThan(0.9);
    } // prettier-ignore
  });

  it('lets people walk all of it before that', () => {
    for (let s = -800; s <= SPAN.northEnd; s += 20) {
      const [x, z] = placeAt(s, 11.6);
      expect(turnedBack(x, z, Math.PI, 0, false, CITY_PARTS)?.turnRad ?? 0).toBe(0);
    }
  });
});
