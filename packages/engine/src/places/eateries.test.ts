import { describe, expect, it } from 'vitest';

import { sharedPlace } from '../district/place.js';
import { frontagesOf } from '../valencia/frontage.js';
import { EATERIES, EATERY_DOOR_OUT_M } from './eateries.js';

describe('the eateries of Valencia Street', () => {
  const fronts = frontagesOf(sharedPlace(false));

  it.each(EATERIES)('$name has its door in the middle of its own front', ({ id, name, foot }) => {
    const front = fronts.find(({ shop }) => shop.room === id);
    if (front === undefined) throw new Error(`No front for ${id}.`);
    expect(front.shop.name).toBe(name);
    expect(front.shop.door).toBe('middle');
    const out = EATERY_DOOR_OUT_M;
    expect(foot.x).toBeCloseTo(front.x + Math.sin(front.yawRad) * out, 1);
    expect(foot.z).toBeCloseTo(front.z + Math.cos(front.yawRad) * out, 1);
    expect(foot.headingRad).toBeCloseTo(front.yawRad, 2);
  });
});
