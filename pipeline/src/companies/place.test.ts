import { describe, expect, it } from 'vitest';

import { toLocal } from './place.js';

describe('the way to the drawn city', () => {
  it('puts Salesforce Tower where the city draws it', () => {
    const tower = toLocal(-122.3969, 37.7897);
    expect(Math.hypot(tower.x - 1939, tower.z + 1236)).toBeLessThan(60);
  });

  it('has +x to the east and +z to the south', () => {
    const here = toLocal(-122.41, 37.78);
    expect(toLocal(-122.4, 37.78).x).toBeGreaterThan(here.x);
    expect(toLocal(-122.41, 37.77).z).toBeGreaterThan(here.z);
  });

  it('draws a kilometre as a kilometre', () => {
    // 0.01 degrees north to south is 1,110 m on the ground.
    const lengthM = toLocal(-122.41, 37.77).z - toLocal(-122.41, 37.78).z;
    expect(lengthM).toBeGreaterThan(1100);
    expect(lengthM).toBeLessThan(1120);
  });
});
