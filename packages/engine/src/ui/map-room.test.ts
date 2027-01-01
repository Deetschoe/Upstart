import { describe, expect, it } from 'vitest';

import { profileFor } from '../render/device-profile.js';
import { groupPins } from './map-groups.js';
import { boxAround, type Box, type MapPin } from './map-pins.js';
import { isSmallMap, settle, worthOf, type Standing } from './map-room.js';

const TALL = 26;
const sign = (px: number, py = 0, isKept = false): Standing => ({ px, py, half: 12, isKept });
const isApart = (a: Box, b: Box): boolean =>
  a.left >= b.right || a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top;

describe('signs on a small map', () => {
  it('is small on a phone held either way, and never on a computer', () => {
    const touch = { isTouch: true, memoryGb: undefined };
    const phone = profileFor({ ...touch, shortSide: 393 });
    const computer = profileFor({ ...touch, isTouch: false, shortSide: 900 });
    expect([isSmallMap(393, 852, phone), isSmallMap(852, 393, phone)]).toEqual([true, true]);
    expect(isSmallMap(744, 1133, phone)).toBe(false);
    // Neither the whole window, nor a small one, nor the map inside the phone of the game.
    expect([1440, 500, 340].map((wide) => isSmallMap(wide, 700, computer))).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('never lays one over another, a name, a button or the player', () => {
    const blocked = [boxAround(100, 0, 90, 18), boxAround(0, 60, 30, 30)];
    const crowd = Array.from({ length: 60 }, (_, i) => sign((i * 37) % 200, (i * 23) % 90));
    const stands = settle(crowd, TALL, blocked);
    expect(stands.length).toBeGreaterThan(5);
    const boxes = [...blocked, ...stands.map(({ px, py }) => boxAround(px, py, 24, TALL))];
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) expect(isApart(a, b)).toBe(true);
    });
  });

  it('steps aside by no more than its height, or is left out', () => {
    const [free] = settle([sign(10)], TALL, [boxAround(0, 0, 10, 10)]);
    expect(free).toBeDefined();
    expect(Math.hypot((free?.px ?? 0) - 10, free?.py ?? 0)).toBeLessThanOrEqual(TALL);
    expect(settle([sign(0)], TALL, [boxAround(0, 0, 200, 200)])).toEqual([]);
  });

  it('shows what the player needs whatever lies there', () => {
    const [kept] = settle([sign(0, 0, true)], TALL, [boxAround(0, 0, 200, 200)]);
    expect([kept?.px, kept?.py]).toEqual([0, 0]);
  });

  it('puts a sign of many before one of its kind', () => {
    const cafe = (id: string, x: number): MapPin => ({ id, name: id, kind: 'cafe', x, z: 0 });
    const groups = groupPins([cafe('a', 0), cafe('b', 5), cafe('c', 900)], 1);
    const worth = groups.map((group) => [group.pins.length, worthOf(group)] as const);
    const of = (count: number): number => worth.find(([pins]) => pins === count)?.[1] ?? NaN;
    expect(of(2)).toBeGreaterThan(of(1));
  });
});
