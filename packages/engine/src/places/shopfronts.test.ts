import { describe, expect, it } from 'vitest';

import { wallAhead } from '../world/blockers.js';
import { CORNER_STORE } from './corner-store.js';
import { beside, DOORS } from './doors.js';
import { wallBlocker } from './shopfronts.js';

describe('the wall behind a front in the city', () => {
  it.each(DOORS.map((door) => [door.id, door] as const))(
    'stops a camera in front of %s before it is in the building',
    (_id, door) => {
      const wall = wallBlocker(CORNER_STORE.front, door, 0);
      const [from, to] = [beside(door, 0.2, 1.35), beside(door, 0.2, -3)];
      // Up to the wall less the margin, and not up to the back of it.
      expect(wallAhead(from, to, 0.3, wall) * 4.35).toBeCloseTo(1.05);
    },
  );
});
