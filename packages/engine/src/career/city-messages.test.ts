import { describe, expect, it } from 'vitest';

import type { MapPin } from '../ui/map-pins.js';
import { CITY_GAP_S, CITY_LATER_S, createCityMessages } from './city-messages.js';

const pin = (name: string): MapPin => ({ id: name, name, kind: 'company', x: 0, z: 0 });

describe('messages from the city', () => {
  it('come a while after the visit, and once', () => {
    const city = createCityMessages(() => 0);
    city.met('startup', pin('Forty Unread'));
    city.met('startup', pin('Forty Unread'));
    expect(city.step(CITY_LATER_S - 1)).toBeNull();
    expect(city.step(1)).toMatchObject({ from: 'Forty Unread', kind: 'startup' });
    city.met('startup', pin('Forty Unread'));
    expect(city.step(CITY_GAP_S * 10)).toBeNull();
  });

  it('never come close together, however many places somebody has been to', () => {
    const city = createCityMessages();
    for (const name of ['a', 'b', 'c', 'd']) city.met('cafe', pin(name));
    const at: number[] = [];
    for (let s = 0; s < 3600; s += 1) if (city.step(1) !== null) at.push(s);
    expect(at).toHaveLength(2);
    expect((at[1] ?? 0) - (at[0] ?? 0)).toBeGreaterThanOrEqual(CITY_GAP_S);
  });
});
