import { describe, expect, it } from 'vitest';

import { buildRoom, onFloor } from '../places/rooms.js';
import { GUS_MARKET } from './market.js';
import { SHELVES, standAt } from './shelves.js';
import { moodAt, MOODS } from './till-panel.js';
import { wareAhead } from './visit.js';
import { GROCERIES, type WareId } from './wares.js';

const BODY_M = 0.35;
/** People within this may be talked to, and the button is theirs. */
const TALK_REACH_M = 2.3;
const { blockers } = buildRoom(GUS_MARKET, { x: 0, y: 0, z: 0 }, false);

const isFree = (x: number, z: number): boolean =>
  onFloor(GUS_MARKET, x, z) &&
  !blockers.some(
    (box) =>
      (box.maxY ?? Infinity) > 0.4 &&
      x + BODY_M > box.minX &&
      x - BODY_M < box.maxX &&
      z + BODY_M > box.minZ &&
      z - BODY_M < box.maxZ,
  );
const looking = (ware: WareId, at: { x: number; z: number }): [number, number] => {
  const { x, z } = SHELVES[ware];
  const far = Math.hypot(x - at.x, z - at.z);
  return [(x - at.x) / far, (z - at.z) / far];
};

describe('what stands on the shelves', () => {
  it.each(GROCERIES.map(({ id }) => id))('%s can be stood at, seen and taken', (id) => {
    const stand = standAt(id);
    // Pushed up against the shelf, or a step back from it.
    const { turn } = SHELVES[id];
    const spots = [0, 0.15, 0.3, 0.45]
      .map((back) => ({ x: stand.x + Math.sin(turn) * back, z: stand.z + Math.cos(turn) * back }))
      .filter(({ x, z }) => isFree(x, z));
    expect(spots.length).toBeGreaterThan(0);
    for (const at of spots) expect(wareAhead(at, ...looking(id, at))).toBe(id);
  });

  it('is out of reach with his back to it, and from the till', () => {
    for (const { id } of GROCERIES) {
      const at = standAt(id);
      const [x, z] = looking(id, at);
      expect(wareAhead(at, -x, -z)).not.toBe(id);
      expect(wareAhead(GUS_MARKET.counter, x, z)).toBeNull();
    }
  });

  it('is not in front of somebody who would rather talk', () => {
    for (const { id } of GROCERIES) {
      const at = standAt(id);
      for (const guest of GUS_MARKET.guests) {
        const apart = Math.hypot(guest.x - at.x, guest.z - at.z);
        expect(apart, `${guest.id} at the ${id}`).toBeGreaterThan(TALK_REACH_M / 2);
      }
    }
  });
});

describe('whoever is next at the till', () => {
  it('looks up, gasps and holds on to her face as it adds up', () => {
    expect(moodAt(0)).toBe(0);
    expect(MOODS.map(moodAt)).toEqual([1, 2, 3]);
    expect(moodAt((MOODS[0] ?? 0) - 1)).toBe(0);
    // Every one of the twelve at its first price is more than enough for the last of them.
    const all = GROCERIES.reduce((sum, { dollars }) => sum + dollars, 0);
    expect(moodAt(all)).toBe(MOODS.length);
  });
});
