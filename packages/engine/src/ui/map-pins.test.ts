import { describe, expect, it } from 'vitest';

import { STILL_INTENT } from '../input/keyboard.js';
import { CAFE_SLOTS, hasPlan } from '../places/cafe-registry.js';
import { PLACE_PINS } from '../places/place-pins.js';
import {
  besideTheMap,
  boxAround,
  nameHeight,
  nextPin,
  phoneAsMap,
  pointedAt,
  spread,
  type MapPin,
} from './map-pins.js';

const pin = (id: string, x: number): MapPin => ({ id, name: id, kind: 'cafe', x, z: 0 });
const PINS = [pin('far', 900), pin('near', 100), pin('middle', 400)];

describe('map pins', () => {
  it('goes outwards from the player and round again', () => {
    const here = { x: 0, z: 0 };
    const names: string[] = [];
    let at: MapPin | null = null;
    for (let press = 0; press < 4; press += 1) {
      at = nextPin(PINS, here, at);
      names.push(at?.id ?? '');
    }
    expect(names).toEqual(['near', 'middle', 'far', 'near']);
    expect(nextPin([], here, null)).toBeNull();
  });

  it('means the one nearest the middle, and nothing when none is near', () => {
    expect(pointedAt(PINS, { x: 380, z: 0 }, 0.5)?.id).toBe('middle');
    expect(pointedAt(PINS, { x: 250, z: 0 }, 0.5)).toBeNull();
  });

  it('opens for the phone button where there is no phone', () => {
    expect(phoneAsMap(STILL_INTENT)).toBe(STILL_INTENT);
    const asked = { ...STILL_INTENT, edges: { ...STILL_INTENT.edges, phone: true } };
    expect(phoneAsMap(asked).edges).toMatchObject({ phone: false, map: true });
  });

  it('keeps the feet and takes the buttons', () => {
    const edges = { ...STILL_INTENT.edges, jump: true, build: true };
    const beside = besideTheMap({ ...STILL_INTENT, z: 1, jumpHeld: true, edges });
    expect(beside.z).toBe(1);
    expect(beside.jumpHeld).toBe(false);
    expect(beside.edges.jump || beside.edges.build).toBe(false);
  });

  it('has every café that has a plan on it, in one world or the other', () => {
    const cafes = [...PLACE_PINS.mission, ...PLACE_PINS.city].filter(({ kind }) => kind === 'cafe');
    expect(PLACE_PINS.mission.map(({ id }) => id)).toContain('cafe');
    expect(cafes).toHaveLength(CAFE_SLOTS.filter(({ id }) => hasPlan(id)).length);
  });
});

describe('signs close together', () => {
  const placed = (kind: MapPin['kind'], px: number): Parameters<typeof spread>[0][number] => ({
    first: { ...pin(kind, 0), kind },
    px,
    py: 0,
    half: 12,
  });

  it('steps off one neighbour without stepping onto the next', () => {
    const signs = [placed('landmark', 0), placed('landmark', 40), placed('cafe', 16)];
    spread(signs, 22);
    expect(signs.slice(0, 2).map(({ px, py }) => [px, py])).toEqual([[0, 0], [40, 0]]); // prettier-ignore
    // No room between the two, so it goes up.
    expect([signs[2]?.px, signs[2]?.py]).toEqual([16, -22]);
    const free = [placed('landmark', 0), placed('landmark', 60), placed('cafe', 16)];
    spread(free, 22);
    expect(free[2]?.px).toBe(24);
  });

  it('leaves a stop of the train and its name to be read', () => {
    const signs = [placed('landmark', 5)];
    spread(signs, 22, [{ left: -7, right: 90, top: -7, bottom: 7 }]);
    expect(signs[0]?.px).toBe(-19);
    const above = [{ ...placed('landmark', 5), py: -30 }];
    spread(above, 22, [{ left: -7, right: 90, top: -7, bottom: 7 }]);
    expect(above[0]?.px).toBe(5);
  });
});

describe('names of pins close together', () => {
  it('puts the second name above its sign, and leaves a third out', () => {
    const taken = [boxAround(0, 0, 20, 20), boxAround(30, 0, 20, 20)];
    const first = nameHeight(taken, 0, 0, 18, 80, 13);
    expect(first).toBe(18);
    taken.push(boxAround(0, 18, 80, 13));
    expect(nameHeight(taken, 30, 0, 18, 80, 13)).toBe(-18);
    taken.push(boxAround(30, -18, 80, 13));
    expect(nameHeight(taken, 15, 0, 18, 80, 13)).toBeNull();
  });
});
