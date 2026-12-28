import { describe, expect, it } from 'vitest';

import type { MapPin } from '../ui/map-pins.js';
import { whereabouts } from './phone-messages.js';
import { homePin, shortcutsOf } from './phone-places.js';

const pin = (id: string, x: number, more: Partial<MapPin> = {}): MapPin => ({
  id,
  name: id,
  kind: 'cafe',
  x,
  z: 0,
  ...more,
});
const ROOM = pin('room', 5, { kind: 'home', name: 'Your room' });
const WORK = pin('company w', 50, { kind: 'company' });
const HOME = { id: 'at 1 Main', name: '1 Main', x: 9, z: 0 };
const NONE = { home: null, starred: [] };

describe('the round buttons of the Maps app', () => {
  it('begin with a home that is still to be chosen', () => {
    const all = shortcutsOf({ saved: NONE, pins: [], room: null, work: null, waypoint: null });
    expect(all.map(({ id, says, pin: at }) => [id, says, at])).toEqual([
      ['home', 'Set your home', null],
    ]);
  });

  it('have the room and the work of a story beside a home of their own', () => {
    const saved = { home: HOME, starred: [{ id: 'a', name: 'A', x: 1, z: 2 }] };
    const all = shortcutsOf({ saved, pins: [], room: ROOM, work: WORK, waypoint: null });
    expect(all.slice(0, 3).map(({ id }) => id)).toEqual(['home', 'room', 'work']);
    expect(all).toHaveLength(4);
    expect(all[0]?.pin).toMatchObject({ name: '1 Main', x: 9 });
  });

  it('do not have the room twice for somebody whose home it is', () => {
    const saved = { home: { ...HOME, id: 'room' }, starred: [] };
    const all = shortcutsOf({ saved, pins: [ROOM], room: ROOM, work: null, waypoint: null });
    expect(all.map(({ id }) => id)).toEqual(['home']);
    expect(all[0]?.pin).toBe(ROOM);
  });

  it('show a home nobody else has on the map', () => {
    expect(homePin(HOME, [])).toMatchObject({ id: HOME.id, kind: 'home' });
  });
});

describe('what friends are told of where somebody is', () => {
  it('is the nearest name on the map', () => {
    expect(whereabouts({ x: 1, z: 0 }, [pin('Near', 4), pin('Nearer', 2)])).toBe('Nearer');
  });
  it('is never their home, a star or a friend', () => {
    const pins = [
      pin('Mine', 1, { mark: 'home' }),
      pin('Secret', 1, { kind: 'saved' }),
      pin('Robin', 1, { kind: 'friend' }),
      ROOM,
    ];
    expect(whereabouts({ x: 1, z: 0 }, pins)).toBe('I am here');
  });
});
