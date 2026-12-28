import { describe, expect, it } from 'vitest';

import type { MapPin } from '../ui/map-pins.js';
import { pinOfPlace, placeText, readPlaceText } from './place-text.js';

describe('a place in a line of the chat', () => {
  it('comes back as it went, to the metre', () => {
    const text = placeText({ name: 'Dolores Park', x: -512.4, z: 339.8 });
    expect(text).toBe('Dolores Park @-512,340');
    expect(readPlaceText(text)).toEqual({ name: 'Dolores Park', x: -512, z: 340 });
  });

  it('fits a line of the chat however long the name is', () => {
    const text = placeText({ name: 'A '.repeat(200), x: -99999, z: 99999 });
    expect(text.length).toBeLessThanOrEqual(140);
    expect(readPlaceText(text)).not.toBeNull();
  });

  it('has no minus in front of nothing, and always a name', () => {
    expect(placeText({ name: '  ', x: -0.2, z: 0 })).toBe('Here @0,0');
  });

  it('leaves everything else that is said alone', () => {
    for (const text of ['meet @ 5', 'hello', '@1,2', 'x @1,2 now', 'x @123456,1', 'a @1.5,2']) {
      expect(readPlaceText(text)).toBeNull();
    }
  });

  it('is what stands there, when that has the same name', () => {
    const park: MapPin = { id: 'park', name: 'Dolores Park', kind: 'park', x: -510, z: 341 };
    const said = { name: 'Dolores Park', x: -512, z: 340 };
    expect(pinOfPlace(said, [park], 4)).toBe(park);
    expect(pinOfPlace({ ...said, name: 'Under the tree' }, [park], 4)).toMatchObject({
      name: 'Under the tree',
      kind: 'spot',
      x: -512,
    });
    expect(pinOfPlace({ ...said, x: 100 }, [park], 4).kind).toBe('spot');
  });
});
