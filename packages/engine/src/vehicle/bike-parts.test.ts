import { BoxGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { bikePartsOf, markBikeParts, sliceOf } from './bike-parts.js';

describe('the parts of a bicycle that turn', () => {
  it('are remembered on the geometry, and drawn from the same buffers', () => {
    const geometry = new BoxGeometry();
    expect(bikePartsOf(geometry)).toBeNull();
    markBikeParts(geometry, { cranks: 6, pedals: 12 });
    expect(bikePartsOf(geometry)).toEqual({ cranks: 6, pedals: 12 });
    const slice = sliceOf(geometry, 6, 6);
    expect(slice.getAttribute('position')).toBe(geometry.getAttribute('position'));
    expect(slice.drawRange).toEqual({ start: 6, count: 6 });
  });
});
