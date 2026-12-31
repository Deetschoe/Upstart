import { describe, expect, it } from 'vitest';

import { buildRoom, loadPlan } from '../rooms.js';
import { serve, strokesOf, type Dish } from './dish.js';
import type { Restaurant } from './restaurant.js';
import { RESTAURANT_SLOTS, RESTAURANTS } from './restaurants.js';
import { along, findRoutes } from './routes.js';

const ORIGIN = { x: 100, y: -120, z: 50 };
const files = import.meta.glob<{ readonly RESTAURANT: Restaurant }>([
  './kitchens/*.ts',
  '../../chinatown/kitchens/*.ts',
]);
const kitchens = Object.entries(files).map(([path, load]) => {
  return { id: /([^/]+)\.ts$/.exec(path)?.[1] ?? path, load };
});

describe('the restaurants', () => {
  it('have a line in a list for every file, a door for every line, and names of their own', () => {
    const ids = RESTAURANT_SLOTS.map(({ id }) => id).sort();
    expect(kitchens.map(({ id }) => id).sort()).toEqual(ids);
    expect(RESTAURANTS.map(({ id }) => id).sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(kitchens)('$id brings food that can be eaten up', async ({ load }) => {
    const { RESTAURANT } = await load();
    expect(RESTAURANT.dishes.length).toBeGreaterThanOrEqual(3);
    expect(RESTAURANT.dishes.length).toBeLessThanOrEqual(6);
    expect(new Set(RESTAURANT.dishes.map(({ name }) => name)).size).toBe(RESTAURANT.dishes.length);
    for (const dish of RESTAURANT.dishes) check(dish);
  });

  it.each(RESTAURANTS)('$name can be waited on at every free chair', async ({ id }) => {
    const plan = await loadPlan(id);
    if (plan === null) throw new Error(`There is no plan for ${id}.`);
    const file = await kitchens.find((each) => each.id === id)?.load();
    const pass = file?.RESTAURANT.pass ?? { x: 0, z: 0 };
    const { blockers, seats } = buildRoom(plan, ORIGIN, false);
    const routes = findRoutes(blockers, ORIGIN, plan.size, pass);
    expect(seats.length).toBeGreaterThan(3);
    for (const seat of seats) {
      const way = routes.to(seat.table, seat);
      const [first, last] = [way[0], way[way.length - 1]];
      if (first === undefined || last === undefined) throw new Error('No way at all.');
      expect(Math.hypot(first.x - pass.x, first.z - pass.z)).toBeLessThan(0.45);
      // An arm, a tray and a bit of leaning over.
      const reach = Math.hypot(last.x - seat.table.x, last.z - seat.table.z);
      expect(reach, `${id}: the table at ${String(seat.table.x)}, ${String(seat.table.z)}`).toBeLessThan(1.35); // prettier-ignore
    }
  });
});

function check(dish: Dish): void {
  const { geometry, left, hexes } = serve(dish);
  expect(hexes.length, dish.name).toBeGreaterThan(0);
  expect(hexes.length, dish.name).toBeLessThanOrEqual(5);
  expect(left).toHaveLength(hexes.length + 1);
  for (let bite = 1; bite < left.length; bite += 1) {
    expect(left[bite], dish.name).toBeLessThan(left[bite - 1] ?? 0);
  }
  expect((geometry.index?.count ?? 0) / 3, dish.name).toBeLessThan(3000);
  expect(strokesOf(dish).length, dish.name).toBeGreaterThan(0);
  expect(dish.line.length, dish.name).toBeLessThan(62);
  geometry.dispose();
}

describe('the way to a table', () => {
  const at = { x: 0, y: 0, z: 0 };

  it('goes round what stands in it', () => {
    const wall = { minX: -2, maxX: 0.6, minZ: 1.9, maxZ: 2.1, maxY: 1 };
    const { to } = findRoutes([wall], at, { width: 4, depth: 4 }, { x: -1.5, z: 3.5 });
    const way = to({ x: -1.5, z: 0.5 }, { x: -1.5, z: -0.2 });
    expect(Math.max(...way.map(({ x }) => x))).toBeGreaterThan(0.8);
    expect(way[way.length - 1]?.z).toBeLessThan(1.7);
  });

  it('is walked at the speed asked for, and ends', () => {
    const way = [{ x: 0, z: 0 }, { x: 0, z: 2 }, { x: 1, z: 2 }]; // prettier-ignore
    expect(along(way, 1)).toMatchObject({ x: 0, z: 1, headingRad: 0, isThere: false });
    expect(along(way, 2.5)).toMatchObject({ x: 0.5, z: 2, isThere: false });
    expect(along(way, 9)).toMatchObject({ x: 1, z: 2, isThere: true });
  });
});
