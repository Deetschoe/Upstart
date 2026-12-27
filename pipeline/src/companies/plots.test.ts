import { describe, expect, it } from 'vitest';

import { addressKey } from './address.js';
import { toLocal } from './place.js';
import { cityAddressKey, readPlots, ringsOf } from './plots.js';

describe('the plots', () => {
  it('read the spelling of the city and ours as one address', () => {
    expect(cityAddressKey('665 03RD ST')).toBe(addressKey('665 3rd Street'));
    expect(cityAddressKey('100 PINE ST')).toBe(addressKey('100 Pine Street'));
  });

  it('take the outer edge of every part, in metres', () => {
    const corner = [-122.4, 37.79];
    const hole = [[-122.41, 37.78]];
    const { x, z } = toLocal(-122.4, 37.79);
    const [first, second] = ringsOf({ coordinates: [[[corner], hole], [[corner]]] });
    expect(first).toEqual(second);
    expect(first).toHaveLength(1);
    expect(first?.[0]?.[0]).toBeCloseTo(x, 0);
    expect(first?.[0]?.[1]).toBeCloseTo(z, 0);
  });

  it.each([[null], [{}], [{ coordinates: [null] }]])('find nothing in %j', (shape) => {
    expect(ringsOf(shape)).toEqual([]);
  });

  it('are written down under the address they belong to', () => {
    const plots = readPlots();
    expect(plots.size).toBeGreaterThan(0);
    for (const [key] of plots) expect(addressKey(key)).toBe(key);
  });
});
