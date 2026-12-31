import { describe, expect, it } from 'vitest';

import { endAt, fogRoundAt } from '../bay/fog.js';
import { gateInsideAt } from '../bay/gate-fog.js';
import { headingAt, on, onBridge, placeAt, ROAD_S, SPAN } from '../bridge/bridge-plan.js';
import { BAY } from '../freeway/plan.js';
import { FOOT_Z } from '../outer/ground.js';
import {
  bankAt,
  BANK_M,
  type Bounds,
  CITY_PARTS,
  easedSpeed,
  easedStep,
  insideM,
  keptInside,
  WORLD_PARTS,
} from './edge.js';

const FRAME_S = 1 / 30;

/** Somebody who only ever goes straight on, and where that gets them. */
function goOn(
  from: { readonly x: number; readonly z: number },
  headingRad: number,
  mps: number,
  seconds: number,
  parts: readonly Bounds[] = CITY_PARTS,
) {
  let at = from;
  for (let t = 0; t < seconds; t += FRAME_S) {
    const to = {
      x: at.x + Math.sin(headingRad) * mps * FRAME_S,
      z: at.z + Math.cos(headingRad) * mps * FRAME_S,
    };
    at = easedStep(at, to, FRAME_S, parts);
  }
  return at;
}

const isInside = (at: { readonly x: number; readonly z: number }, parts = CITY_PARTS): boolean =>
  parts.some(({ minX, maxX, minZ, maxZ }) => at.x > minX && at.x < maxX && at.z > minZ && at.z < maxZ); // prettier-ignore

/** Out over the water, over the hills in the west and the south, and up the road to the north. */
const WAYS = [
  [6000, -1000, Math.PI / 2], [1000, -4000, Math.PI], [-8800, 300, -Math.PI / 2],
  [-3400, 2100, 0], [-4100, 2200, 0], [-7000, 2200, -0.4], [-6000, -4000, Math.PI], [1000, 21_800, 0],
] as const; // prettier-ignore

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

  it('lets nobody past, and stops nobody with a jolt', () => {
    for (const mps of [1.5, 6, 22]) {
      for (const [x, z, heading] of [[200, 1500, Math.PI / 2], [0, 1300, Math.PI], [-900, 2300, -Math.PI / 2], [-400, 2940, 0]] as const) {
        expect(insideM(...pair(goOn({ x, z }, heading, mps, 90, WORLD_PARTS)))).toBeGreaterThan(1.9);
      }
    } // prettier-ignore
    expect(insideM(...pair(keptInside({ x: 900, z: 1600 })))).toBeCloseTo(2, 5);
  });
});

const pair = ({ x, z }: { readonly x: number; readonly z: number }) => [x, z] as const;

describe('the end of the world', () => {
  it('hands nothing back that could turn anybody', () => {
    for (const [x, z, heading] of WAYS) {
      const to = { x: x + Math.sin(heading), z: z + Math.cos(heading) };
      expect(Object.keys(easedStep({ x, z }, to, FRAME_S, CITY_PARTS)).sort()).toEqual(['x', 'z']);
      expect(typeof easedSpeed({ x, z, headingRad: heading, speedMps: 9 }, CITY_PARTS)).toBe('number'); // prettier-ignore
    }
  });

  it('is never reached, only the steps get shorter, and the way back is as long as ever', () => {
    for (const [x, z, heading] of WAYS) {
      for (const mps of [1.5, 6, 40]) {
        let at: { readonly x: number; readonly z: number } = { x, z };
        let before = Infinity;
        for (let n = 0; n < 60; n += 1) {
          const next = goOn(at, heading, mps, 10);
          const gone = Math.hypot(next.x - at.x, next.z - at.z);
          expect(gone).toBeLessThanOrEqual(before + 0.01);
          before = gone;
          at = next;
        }
        expect(isInside(at)).toBe(true);
        const back = goOn(at, heading + Math.PI, 6, 10);
        expect(Math.hypot(back.x - at.x, back.z - at.z)).toBeCloseTo(60, 0);
      }
    }
  });

  it('is in haze so thick that nobody sees they are getting nowhere', () => {
    for (const [x, z, heading] of WAYS) {
      const at = goOn({ x, z }, heading, 40, 120);
      expect(endAt(at.x, at.z)).toBeGreaterThan(0.95);
      expect(fogRoundAt(at.x, 60, at.z)).toBeGreaterThan(0.95);
    }
  });

  it('leaves the air clear over the whole of the Bay Bridge, and where it lands', () => {
    for (const { stations } of [BAY.out, BAY.loop, BAY.vista, BAY.back]) {
      for (const { x, z } of stations) {
        expect(endAt(x, z)).toBe(0);
        expect(keptInside({ x, z }, CITY_PARTS)).toEqual({ x, z });
      }
    }
  });

  it('thickens over hundreds of metres, and never by a step', () => {
    let before = endAt(-6000, FOOT_Z - 700);
    expect(before).toBe(0);
    for (let z = FOOT_Z - 700; z < FOOT_Z; z += 10) {
      const now = endAt(-6000, z);
      expect(now - before).toBeGreaterThanOrEqual(0);
      expect(now - before).toBeLessThan(0.03);
      before = now;
    }
  });

  it('slows whatever has wheels as if in thick air, and lets it go backwards out of it', () => {
    const parts = CITY_PARTS;
    const end = { x: -4100, z: FOOT_Z - 40 };
    expect(easedSpeed({ ...end, headingRad: 0, speedMps: 20 }, parts)).toBeLessThan(5);
    expect(easedSpeed({ ...end, headingRad: 0, speedMps: -20 }, parts)).toBe(-20);
    expect(easedSpeed({ ...end, headingRad: Math.PI, speedMps: 20 }, parts)).toBe(20);
    expect(easedSpeed({ ...end, headingRad: Math.PI / 2, speedMps: 20 }, parts)).toBeCloseTo(20, 5);
  });

  it('puts whoever was set down beyond it at the nearest place there is', () => {
    const put = easedStep({ x: 0, z: 0 }, { x: -20_000, z: 0 }, FRAME_S, CITY_PARTS);
    expect(isInside(put)).toBe(true);
    expect(put.x).toBeLessThan(-9000);
  });

  it('is nowhere on the way through the city', () => {
    // The freeway, the water front, the laid streets behind Dolores Park, the park and the piers, and
    // where the west of the city meets the rest of it.
    const free = [
      [1010, 9000], [3000, -900], [-900, 2900], [0, -2950], [-5000, 1100], [-7900, 900], [-8300, -200],
      [-5150, -3200], [400, -3400], [3000, 3300], [-3027, 300], [-3030, 1400],
    ] as const; // prettier-ignore
    for (const [x, z] of free) {
      expect(endAt(x, z), `${x} ${z}`).toBe(0);
      for (const heading of [0, 1, 2, 3, 4, 5, 6]) {
        const to = { x: x + Math.sin(heading), z: z + Math.cos(heading) };
        expect(easedStep({ x, z }, to, FRAME_S, CITY_PARTS)).toBe(to);
        expect(easedSpeed({ x, z, headingRad: heading, speedMps: 30 }, CITY_PARTS)).toBe(30);
      }
    }
  });
});

describe('the far end of the Golden Gate Bridge', () => {
  it('lets everybody go on into the fog, and there is road wherever they get to', () => {
    for (const mps of [1.5, 6, 30]) {
      const [x, z] = placeAt(SPAN.north + 100, 6);
      const at = goOn({ x, z }, headingAt(SPAN.north), mps, 300 / mps);
      const s = onBridge(at.x, at.z)?.s ?? 0;
      expect(s).toBeGreaterThan(SPAN.north + 220);
      expect(s).toBeLessThan(ROAD_S.to - 60);
      expect(gateInsideAt(...on(s, 0, 2))).toBeGreaterThan(0.9);
    }
  });

  it('is walked at the pace of the rest of it, in the fog that is there and no other', () => {
    for (let s = -800; s <= SPAN.northEnd - 40; s += 20) {
      const [x, z] = placeAt(s, 11.6);
      const to = { x, z: z - 1.5 * FRAME_S };
      expect(easedStep({ x, z }, to, FRAME_S, CITY_PARTS)).toBe(to);
      expect(endAt(x, z), String(s)).toBe(0);
    }
  });
});
