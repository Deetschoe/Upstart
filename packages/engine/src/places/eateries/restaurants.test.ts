import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import type { Blocker } from '../../world/blockers.js';
import { SEAT_REACH_M } from '../room-kit.js';
import { buildRoom, loadPlan } from '../rooms.js';
import { serve, strokesOf, type Dish } from './dish.js';
import { itemOf, type Restaurant } from './restaurant.js';
import { RESTAURANT_SLOTS, RESTAURANTS } from './restaurants.js';
import { along, elbowRoomM, findRoutes } from './routes.js';
import type { Stage } from './table-service.js';

const ORIGIN = { x: 100, y: -120, z: 50 };
const files = import.meta.glob<{ readonly RESTAURANT: Restaurant }>([
  './kitchens/*.ts',
  '../../chinatown/kitchens/*.ts',
]);
const kitchens = Object.entries(files).map(([path, load]) => {
  return { id: /([^/]+)\.ts$/.exec(path)?.[1] ?? path, load };
});

const box = (x: number, z: number, half: number): Blocker => ({
  minX: ORIGIN.x + x - half,
  maxX: ORIGIN.x + x + half,
  minZ: ORIGIN.z + z - half,
  maxZ: ORIGIN.z + z + half,
  maxY: ORIGIN.y + 1.8,
});

/** Enough of one for a show to be put on and asked where it is. */
const STAGE = {
  piece: (_name: string, _build: unknown, x: number, y: number, z: number) => {
    const mesh = new Mesh();
    mesh.position.set(x, y, z);
    return mesh;
  },
  puff: () => undefined,
  play: () => undefined,
} as unknown as Stage;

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

  it('puts beer and wine in the bag as drink, other glasses as a cup, and soup as food', async () => {
    const all = await Promise.all(kitchens.map(async ({ load }) => (await load()).RESTAURANT));
    const names = (item: string): string[] =>
      all.flatMap(({ dishes }) => dishes.filter((dish) => itemOf(dish) === item)).map(({ name }) => name); // prettier-ignore
    expect(names('drink').sort()).toEqual(['Anchor-style steam beer', 'Beer', 'Tej', 'Wine, white, cold']); // prettier-ignore
    expect(names('coffee')).toEqual(expect.arrayContaining(['Hot chocolate', 'Horchata', 'Buna']));
    for (const soup of ['Jook', 'Beef noodle soup', 'Soup of the day']) {
      expect(names('food')).toContain(soup);
    }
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
      let least = Infinity;
      for (let walkedM = 0; !along(way, walkedM).isThere; walkedM += 0.05) {
        least = Math.min(least, elbowRoomM(along(way, walkedM), seat));
      }
      least = Math.min(least, elbowRoomM(last, seat));
      expect(least, `${id}: the waiter shoves whoever sits at ${String(seat.x)}, ${String(seat.z)}`).toBeGreaterThan(0.4); // prettier-ignore
    }
  });

  it.each(RESTAURANTS)('$name has its guests on its chairs', async ({ id }) => {
    const plan = await loadPlan(id);
    if (plan === null) throw new Error(`There is no plan for ${id}.`);
    const chairs = buildRoom({ ...plan, guests: [] }, ORIGIN, false).seats;
    const free = buildRoom(plan, ORIGIN, false).seats;
    const nearest = (at: { x: number; z: number }, seats: typeof chairs): number =>
      Math.min(...seats.map((seat) => Math.hypot(seat.x - at.x, seat.z - at.z)));
    for (const guest of plan.guests.filter((each) => each.seated === true)) {
      expect(nearest(guest, chairs), `${id}: ${guest.id} sits beside the chair`).toBeLessThan(0.25);
      // Two bodies: any closer and whoever sits down is pushed off again.
      expect(nearest(guest, free), `${id}: elbows of ${guest.id}`).toBeGreaterThan(0.56);
    }
  });

  it.each(RESTAURANTS)('$name lets one past the waiter to what there is to do', async ({ id }) => {
    const plan = await loadPlan(id);
    const file = await kitchens.find((each) => each.id === id)?.load();
    if (plan === null || file === undefined) throw new Error(`There is no plan for ${id}.`);
    const { pass, staff, guests, show } = file.RESTAURANT;
    if (show === undefined) return;
    const { blockers, seats } = buildRoom(plan, ORIGIN, false);
    // People are 26 cm to each side, and the player is a little wider than a waiter with a plate.
    const people = [pass, ...staff, ...guests].map(({ x, z }) => box(x, z, 0.26));
    const wider = blockers.map((b) => ({ ...b, minX: b.minX - 0.1, maxX: b.maxX + 0.1, minZ: b.minZ - 0.1, maxZ: b.maxZ + 0.1 })); // prettier-ignore
    const routes = findRoutes([...wider, ...people], ORIGIN, plan.size, { x: 0, z: 1.3 });
    const nowhere = { x: 99, z: 99 };
    const scene = show(STAGE);
    const spots: string[] = [];
    for (let x = -plan.size.width / 2; x < plan.size.width / 2; x += 0.2) {
      for (let z = 1.3; z < plan.size.depth; z += 0.2) {
        const here = { x, z };
        if ((scene.prompt?.(here) ?? null) === null) continue;
        if (seats.some((seat) => Math.hypot(seat.x - x, seat.z - z) < SEAT_REACH_M)) continue;
        const end = routes.to(here, nowhere).at(-1) ?? nowhere;
        if (Math.hypot(end.x - x, end.z - z) < 0.15) spots.push(`${x.toFixed(1)} ${z.toFixed(1)}`);
      }
    }
    expect(spots.length, `${id}: ${spots.join(', ')}`).toBeGreaterThan(3);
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
