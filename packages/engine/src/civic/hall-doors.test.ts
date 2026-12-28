import { describe, expect, it } from 'vitest';

import { hallOrigin } from '../layers/civic-layer.js';
import { DOORS } from '../places/doors.js';
import { CITY_HALL } from '../world/landmarks/city-hall.js';
import { SF_STEP_M } from '../world/sf-heightfield.js';
import {
  DOME,
  HALL_DOORS,
  MARBLE_Y,
  POLK_STEPS,
  polkStepAt,
  TURN_RAD,
  vanNessApronAt,
} from './hall-doors.js';
import { onAxis } from './plaza-plan.js';

describe('the doors of City Hall', () => {
  it('are in the two fronts of the building there is', () => {
    expect(DOME.x).toBe(CITY_HALL.x);
    expect(DOME.z).toBe(CITY_HALL.z);
    expect((TURN_RAD * 180) / Math.PI).toBeCloseTo(CITY_HALL.turnDeg);
    HALL_DOORS.forEach((door, i) => {
      const front = CITY_HALL.doorways[i];
      const at = onAxis(front?.at[0] ?? 0, front?.at[1] ?? 0);
      expect(Math.hypot(door.x - at.x, door.z - at.z), door.id).toBeLessThan(0.01);
      // Its way out is away from the dome.
      const [x, z] = [door.x - DOME.x, door.z - DOME.z];
      expect(Math.sin(door.headingRad) * x + Math.cos(door.headingRad) * z).toBeGreaterThan(47);
    });
  });

  it('is reached on Polk Street by steps nobody stumbles over', () => {
    const { count, tread, rise, landing } = POLK_STEPS;
    const foot = 47.5 + landing + (count - 1) * tread;
    let last: number | null = null;
    for (let along = foot - 0.02; along > 47.5; along -= 0.1) {
      const { x, z } = onAxis(along, 1);
      const y = polkStepAt(x, z);
      expect(y).not.toBeNull();
      if (last !== null) expect(Math.abs((y ?? 0) - last)).toBeLessThan(SF_STEP_M);
      last = y;
    }
    expect(last).toBe(MARBLE_Y);
    const { x, z } = onAxis(foot - 0.02, 0);
    expect(polkStepAt(x, z)).toBeCloseTo(MARBLE_Y - (count - 1) * rise);
    const beyond = onAxis(foot + 1, 0);
    expect(polkStepAt(beyond.x, beyond.z)).toBeNull();
    const beside = onAxis(foot - 1, 14);
    expect(polkStepAt(beside.x, beside.z)).toBeNull();
  });

  it('come up to Van Ness Avenue on the pavement', () => {
    const door = HALL_DOORS[1]!;
    for (const out of [0, 1, 2.4, 3.2]) {
      for (const side of [-6, 0, 6]) {
        const { x, z } = onAxis(-50.3 - out, side);
        expect(vanNessApronAt(x, z), `${String(out)} ${String(side)}`).toBe(door.groundY);
      }
    }
    const inTheStreet = onAxis(-56, 0);
    expect(vanNessApronAt(inTheStreet.x, inTheStreet.z)).toBeNull();
    const behind = onAxis(-48, 0);
    expect(vanNessApronAt(behind.x, behind.z)).toBeNull();
  });

  it('lead to a hall that is under none of the shops', () => {
    const { x, z } = hallOrigin();
    for (const door of DOORS) {
      if (door.world !== 'city') continue;
      const [dx, dz] = [
        Math.max(0, Math.abs(door.x - x) - 19),
        Math.max(0, z - door.z, door.z - z - 38),
      ];
      expect(Math.hypot(dx, dz)).toBeGreaterThan(45);
    }
  });
});
