import { describe, expect, it } from 'vitest';

import { DWELL_S, HEADWAY_S } from './line.js';
import { errandOf, isTaken, whereOn } from './people.js';
import { planOf, zoneAt } from './plan.js';
import { STATIONS } from './stations.js';
import { isAboard, SEATS, trackOf } from './train-plan.js';

const now = () => ({ x: 0, y: 0, z: 0, yawRad: 0, walkedM: 0, isWalking: false });

describe('whoever changes trains', () => {
  it('walks where there is a floor, out of one train and into another', () => {
    for (const plan of STATIONS.map(planOf)) {
      for (const from of ['south', 'north'] as const) {
        for (const isUp of [false, true]) {
          for (let crossing = 0; crossing < 4; crossing += 1) {
            const errand = errandOf(plan, from, crossing, isUp);
            const at = now();
            for (let atS = 4.5; atS < errand.leavesS + 2; atS += 0.5) {
              expect(whereOn(errand, atS, at)).toBe(true);
              expect(zoneAt(plan, at.x, at.y + 0.1, at.z), `${plan.station.name} ${String(atS)}`).not.toBeNull(); // prettier-ignore
            }
            expect(whereOn(errand, 0, at)).toBe(true);
            expect(isAboard(trackOf(from), at.x, at.z, 0)).toBe(true);
            expect(whereOn(errand, errand.leavesS + DWELL_S - 1, at)).toBe(true);
            expect(isAboard(trackOf(from === 'south' ? 'north' : 'south'), at.x, at.z, 0)).toBe(true); // prettier-ignore
            expect(errand.lastsS).toBeLessThan(HEADWAY_S * 5);
          }
        }
      }
    }
  });
  it('leaves most seats to the player', () => {
    const taken = SEATS.filter((_, n) => isTaken('south', n));
    expect(taken.length).toBeGreaterThan(2);
    expect(taken.length).toBeLessThan(SEATS.length / 4);
  });
});
