import { describe, expect, it } from 'vitest';

import { BART_BOX, BOLLARD_A, BOLLARDS, COLUMN_A, COLUMNS } from './hall-plan.js';
import { BAYS, pickupAt } from './pickups.js';
import { LANE } from './site.js';

const HALF = [2.4, 2.4, 3.6];

describe('the kerb of Terminal 2', () => {
  it('lets its cars come and go without a jump, and never through one another', () => {
    const last: (number | null)[] = [null, null, null];
    for (let s = 0; s < 180; s += 0.1) {
      const cars = BAYS.map((_, n) => pickupAt(n, s).car);
      cars.forEach((car, n) => {
        const was = last[n];
        if (car !== null && was != null && car.b < was) expect(was - car.b).toBeLessThan(0.9);
        // It is only ever put there or taken away inside one of the mouths.
        if ((car === null) !== (was == null)) {
          const b = car?.b ?? was ?? 0;
          expect(b > LANE.from || b < LANE.to).toBe(true);
        }
        last[n] = car?.b ?? null;
        const behind = cars[n + 1];
        if (car !== null && behind != null) expect(behind.b - car.b).toBeGreaterThan((HALF[n] ?? 0) + (HALF[n + 1] ?? 0) + 0.8);
      });
    }
  }); // prettier-ignore

  it('has somebody waiting at every bay, who is gone with the car', () => {
    for (let n = 0; n < BAYS.length; n += 1) {
      expect(pickupAt(n, 5).rider?.walkedM).toBeNull();
      expect(pickupAt(n, 5).guest).toBeNull();
      expect(pickupAt(n, 44).car?.mps).toBe(0);
      expect(pickupAt(n, 44).rider).toBeNull();
      const out = Array.from({ length: 880 }, (_, k) => pickupAt(n, k / 10).guest).filter((one) => one !== null);
      expect(out.length).toBeGreaterThan(100);
    }
  }); // prettier-ignore

  it('walks nobody through a bollard, a column or the station', () => {
    for (let n = 0; n < BAYS.length; n += 1) {
      for (let s = 0; s < 88; s += 0.1) {
        const { rider, guest } = pickupAt(n, s);
        for (const one of [rider, guest]) {
          if (one === null) continue;
          for (const b of BOLLARDS) expect(Math.hypot(one.a - BOLLARD_A, one.b - b)).toBeGreaterThan(0.4);
          for (const b of COLUMNS) expect(Math.hypot(one.a - COLUMN_A, one.b - b)).toBeGreaterThan(0.75);
          expect(one.b).toBeLessThan(BART_BOX.b0);
        }
      }
    }
  }); // prettier-ignore
});
