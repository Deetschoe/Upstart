import { describe, expect, it } from 'vitest';

import { createTrafficShapes, NUMBERS } from './vehicle-shapes.js';

describe('number plates', () => {
  it('look like California and cannot be anybody’s', () => {
    // The state does not start the letters with I, O or Q.
    for (const number of NUMBERS) expect(number).toMatch(/^[4-9][IOQ][A-Z]{2}\d{3}$/);
    expect(new Set(NUMBERS).size).toBe(NUMBERS.length);
  });

  it('hold what is written on them', () => {
    for (const shape of createTrafficShapes().numbers) {
      const at = shape.build().getAttribute('position');
      for (let i = 0; i < at.count; i += 1) {
        expect(Math.abs(at.getX(i))).toBeLessThan(0.165);
        expect(Math.abs(at.getY(i))).toBeLessThan(0.055);
      }
    }
  });

  it('are on everything with an engine', () => {
    const { vehicles } = createTrafficShapes();
    expect(vehicles.sedan.plates).not.toBeNull();
    expect(vehicles.bus.plates).not.toBeNull();
    expect(vehicles.cyclist.plates).toBeNull();
  });
});
