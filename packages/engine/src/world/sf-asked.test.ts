import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { STATIONS } from '../bart/stations.js';
import { endsOf, LAID } from '../crossing/plan.js';
import { PALACE_PLAN } from './landmarks/palace-plan.js';
import { isAskedFor } from './sf-asked.js';

const at = (x: number, z: number, halfM = 5): Box3 =>
  new Box3(new Vector3(x - halfM, 0, z - halfM), new Vector3(x + halfM, 30, z + halfM));

describe('isAskedFor', () => {
  it('is so at every station, at both ends of the crossing, and at the palace', () => {
    for (const { x, z } of STATIONS) expect(isAskedFor(at(x, z))).toBe(true);
    for (const cut of [LAID.from, LAID.to]) {
      const [x, z, otherX, otherZ] = endsOf(cut);
      expect(isAskedFor(at(x, z))).toBe(true);
      expect(isAskedFor(at(otherX, otherZ))).toBe(true);
    }
    expect(isAskedFor(at(PALACE_PLAN.x, PALACE_PLAN.z))).toBe(true);
  });

  it('is so for a square that only reaches near one of them', () => {
    const [station] = STATIONS;
    if (station === undefined) throw new Error('No stations.');
    expect(isAskedFor(at(station.x + 300, station.z, 250))).toBe(true);
  });

  it('is not so for most of the city', () => {
    let squares = 0;
    let kept = 0;
    for (let x = -8000; x <= 4000; x += 400) {
      for (let z = -7000; z <= 6000; z += 400) {
        squares += 1;
        if (isAskedFor(at(x, z, 200))) kept += 1;
      }
    }
    expect(kept / squares).toBeLessThan(0.1);
  });
});
