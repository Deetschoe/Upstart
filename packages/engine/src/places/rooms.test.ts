import { describe, expect, it } from 'vitest';

import { DEFAULT_LOOK } from '../character/look.js';
import { ART } from './cafe-art.js';
import type { CafePlan } from './cafe-plan.js';
import { CAFE_SLOTS, hasPlan, loadCafePlan, type CafeId } from './cafe-registry.js';
import { GARMENTS, isWorn, LATTE, putOn, takeOff } from './catalogue.js';
import { DOORS, type PlaceId } from './doors.js';
import { EATERIES } from './eateries.js';
import { RESTAURANTS } from './eateries/restaurants.js';
import type { RoomPlan } from './room-kit.js';
import { buildRoom, loadPlan, onFloor } from './rooms.js';
import { REGIONS, SHEET_PX } from './sheet.js';
import { buildFront } from './shopfronts.js';

const ORIGIN = { x: 0, y: -120, z: 0 };
/** Half the player's width, near enough. */
const BODY_M = 0.25;
/** How far away somebody can be talked to, which comes before the counter. See `people.ts`. */
const TALK_REACH_M = 2.3;
const GRID_M = 0.1;

const CAFES = CAFE_SLOTS.filter(({ id }) => hasPlan(id));
const PLACES: readonly PlaceId[] = [
  'corner-store',
  'clothes-shop',
  'raw-data',
  'gus-market',
  'bike-kitchen',
  ...[...EATERIES, ...RESTAURANTS].map(({ id }) => id),
  ...CAFES.map(({ id }) => id as CafeId),
];

async function planOf(id: PlaceId): Promise<RoomPlan> {
  const plan = await loadPlan(id);
  if (plan === null) throw new Error(`There is no plan for ${id}.`);
  return plan;
}

const cafePlan = async (id: CafeId): Promise<CafePlan> => {
  const plan = await loadCafePlan(id);
  if (plan === null) throw new Error(`There is no plan for ${id}.`);
  return plan;
};

describe('the rooms', () => {
  it.each(PLACES)('%s can be walked: counter, people and chairs within reach', async (id) => {
    const plan = await planOf(id);
    const { built, blockers, seats } = buildRoom(plan, ORIGIN, false);
    const stuck = (x: number, z: number, slackM: number): boolean =>
      blockers.some(
        (box) =>
          (box.maxY ?? Infinity) > ORIGIN.y + 0.4 &&
          x + slackM > box.minX &&
          x - slackM < box.maxX &&
          z + slackM > box.minZ &&
          z - slackM < box.maxZ,
      );
    // Everywhere the player can get to on foot from just inside the door.
    const reached = new Set<string>();
    const queue: [number, number][] = [[0, 10]];
    while (queue.length > 0) {
      const [i, j] = queue.pop() ?? [0, 0];
      const key = `${String(i)} ${String(j)}`;
      if (reached.has(key) || stuck(i * GRID_M, j * GRID_M, BODY_M)) continue;
      reached.add(key);
      queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    const near = (x: number, z: number, withinM: number): boolean =>
      [...reached].some((key) => {
        const [i = 0, j = 0] = key.split(' ').map(Number);
        return Math.hypot(i * GRID_M - x, j * GRID_M - z) < withinM;
      });

    expect(stuck(0, 1, BODY_M)).toBe(false);
    expect(stuck(plan.counter.x, plan.counter.z, BODY_M)).toBe(false);
    expect(near(plan.counter.x, plan.counter.z, 0.2)).toBe(true);
    for (const person of [...plan.staff, ...plan.guests]) {
      expect(onFloor(plan, person.x, person.z)).toBe(true);
      if (person.seated !== true) expect(stuck(person.x, person.z, 0.1), person.id).toBe(false);
    }
    // Or the button that should order coffee starts a conversation.
    for (const { id: who, x, z } of plan.guests) {
      const apart = Math.hypot(x - plan.counter.x, z - plan.counter.z);
      expect(apart, who).toBeGreaterThan(TALK_REACH_M);
    }
    for (const seat of seats) {
      expect(onFloor(plan, seat.x, seat.z)).toBe(true);
      // Nearer than the 0.95 m from which the prompt to sit down is offered.
      expect(near(seat.x, seat.z, 0.9), `chair at ${seat.x}, ${seat.z}`).toBe(true);
    }
    const corners =
      built.body.getAttribute('position').count + (built.art?.getAttribute('position').count ?? 0);
    expect(corners / 3).toBeLessThan(25_000);
  });

  it.each(CAFES)('$name is the café its slot says it is', async ({ id, name, frontM }) => {
    const plan = await cafePlan(id);
    expect([plan.id, plan.name, plan.front.width]).toEqual([id, name, frontM]);
    expect(plan.menu).toContain(LATTE);
    expect(plan.menu.length).toBeLessThanOrEqual(6);
    // Somewhere to work, with a table under the laptop.
    const { seats } = buildRoom(plan, ORIGIN, false);
    expect(seats.filter((seat) => seat.table.y > 0.65).length).toBeGreaterThanOrEqual(3);
    // As wide as the front it is behind, or the windows are not the ones seen from outside.
    expect(plan.size.width).toBeGreaterThanOrEqual(frontM);
    expect(plan.size.depth).toBeLessThanOrEqual(14);
  });

  it.each(PLACES)('%s has a front that is light enough', async (id) => {
    const plan = await planOf(id);
    const { body, art } = buildFront(id, plan.front, 0);
    const corners =
      body.getAttribute('position').count + (art?.getAttribute('position').count ?? 0);
    expect(corners / 3).toBeLessThan(2_000);
  });

  it('hangs every door it lists on a wall', () => {
    expect(new Set(DOORS.map(({ id }) => id)).size).toBe(DOORS.length);
    for (const { id, stand } of DOORS) {
      expect(Number.isFinite(stand.x + stand.z), id).toBe(true);
    }
  });
});

describe('the sheets', () => {
  it.each([
    ['shop sheet', REGIONS, SHEET_PX],
    ['page of a café', ART, 512],
  ] as const)('%s has no two pictures on top of each other', (_, regions, px) => {
    const all = Object.entries(regions);
    for (const [name, region] of all) {
      const { x, y, w, h } = region;
      expect(x >= 0 && y >= 0 && x + w <= px && y + h <= px, name).toBe(true);
      for (const [other, { x: ox, y: oy, w: ow, h: oh }] of all) {
        if (other === name) continue;
        const apart = x + w <= ox || ox + ow <= x || y + h <= oy || oy + oh <= y;
        expect(apart, `${name} and ${other}`).toBe(true);
      }
    }
  });
});

describe('the catalogue', () => {
  it('puts every garment on, knows it is on, and only takes off what can come off', () => {
    const plain = { ...DEFAULT_LOOK, extra: 'none' as const };
    for (const garment of GARMENTS) {
      expect(isWorn(plain, garment), garment.id).toBe(false);
      const dressed = putOn(plain, garment);
      expect(isWorn(dressed, garment), garment.id).toBe(true);
      const bare = takeOff(dressed, garment);
      expect(bare === null).toBe(garment.part === 'top');
      if (bare !== null) expect(isWorn(bare, garment)).toBe(false);
    }
  });
});
