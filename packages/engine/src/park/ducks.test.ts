import { describe, expect, it } from 'vitest';

import { DUCK_WATERS } from './critters.js';
import { holds, LAKE_SHORE, LAKE_Y } from './park-plan.js';
import { POND_LEVELS } from './ponds.js';

describe('the ducks of the park', () => {
  it('swim on the water that was baked, and not under it', () => {
    for (const [x, z, , y] of DUCK_WATERS) {
      const pond = POND_LEVELS.find(({ within }) => holds(within, x, z));
      const level = pond?.y ?? (holds(LAKE_SHORE, x, z) ? LAKE_Y : null);
      expect([x, z, y]).toEqual([x, z, level]);
    }
  });
});
