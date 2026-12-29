import { describe, expect, it } from 'vitest';

import { wayOut } from './shore.js';

describe('the way out of the water', () => {
  it('leads past the rail of a quay', () => {
    const out = wayOut((_x, z) => (z > 0 ? 3.5 : null), 10, -0.3);
    expect(out?.y).toBe(3.5);
    expect(out?.to.z).toBeGreaterThan(2);
  });

  it('stops in the middle of a narrow float', () => {
    const out = wayOut((_x, z) => (z > 0 && z < 2.6 ? 0.2 : null), 10, -0.3);
    expect(out?.to.z).toBeGreaterThan(0);
    expect(out?.to.z).toBeLessThan(2.6);
  });

  it('takes the float before the quay, and nothing that is out of reach', () => {
    const float = wayOut((_x, z) => (z > 1 ? 3.5 : z < -1 ? 0.2 : null), 0, 0);
    expect(float?.y).toBe(0.2);
    expect(wayOut((_x, z) => (z > 9 ? 3.5 : null), 0, 0)).toBeNull();
  });
});
