import { describe, expect, it } from 'vitest';

import type { WorldFrame } from '../runtime/world-layer.js';

import { SOLID } from './hall-plan.js';
import { createGround } from './ground.js';
import { createRoutes } from './routes.js';
import { DOOR_Z, RING, RING_HALF } from './site.js';
import { createSkipWatch, OFFER_AFTER_S, WORTH_IT_M, type SkipWatch } from './skip.js';

const routes = createRoutes();
const { points } = routes.freeway;
const lengthM = points[points.length - 1]?.s ?? 0;
type Ride = NonNullable<WorldFrame['ride']>;

/** A car this far along the freeway, on the right side of it for the way it is going. */
function rideAt(s: number, to: 'airport' | 'city', more: Partial<Ride> = {}): Ride {
  const at = points.find((point) => point.s >= s) ?? points[0];
  if (at === undefined) throw new Error('The freeway has no points.');
  const way = to === 'airport' ? 1 : -1;
  return {
    kind: 'car',
    x: at.x - at.dz * 6 * way,
    y: at.y,
    z: at.z + at.dx * 6 * way,
    headingRad: Math.atan2(at.dx * way, at.dz * way),
    speedMps: 30,
    ...more,
  };
}

/** Drives for a while and says what was on offer at the end. */
function drive(watch: SkipWatch, seconds: number, from: number, to: 'airport' | 'city'): number {
  const way = to === 'airport' ? 1 : -1;
  let s = from;
  for (let t = 0; t < seconds; t += 0.1) {
    s += 3 * way;
    watch.update({ deltaS: 0.1, world: 'city', held: false, ride: rideAt(s, to) });
  }
  return s;
}

const watched = (): SkipWatch => createSkipWatch(routes, () => true);

describe('the way past the drive to the airport', () => {
  it('is offered after twenty seconds of it, with most of the drive still to come', () => {
    const watch = watched();
    const s = drive(watch, OFFER_AFTER_S - 1, 300, 'airport');
    expect(watch.offer).toBeNull();
    const now = drive(watch, 2, s, 'airport');
    expect(watch.offer?.to).toBe('airport');
    expect(now).toBeLessThan(lengthM * 0.1);
  });

  it('goes to the kerb by the doors, on the road, facing as the traffic there does', () => {
    const watch = watched();
    drive(watch, 25, 300, 'airport');
    const spots = watch.offer?.spots ?? [];
    expect(spots.length).toBeGreaterThan(3);
    expect(spots[0]?.z).toBe(DOOR_Z);
    for (const { x, z, headingRad } of spots) {
      expect(x + 1).toBeLessThan(RING.maxX + RING_HALF);
      expect(x).toBeGreaterThan(RING.maxX);
      expect(headingRad).toBe(Math.PI);
      expect(routes.near(x, z)?.route.id).toBe('ring');
      for (const box of SOLID.flatMap(({ blockers }) => blockers)) {
        const isClear =
          box.minX > x + 1 || box.maxX < x - 1 || box.minZ > z + 2.5 || box.maxZ < z - 2.5;
        expect(isClear).toBe(true);
      }
    }
  });

  it('leaves room for something wider than a car', () => {
    const watch = watched();
    const loan = { halfWidthM: 1.25 } as NonNullable<Ride['loan']>;
    for (let s = 300; s < 1100; s += 3) {
      const ride = rideAt(s, 'airport', { loan });
      watch.update({ deltaS: 0.1, world: 'city', held: false, ride });
    }
    expect((watch.offer?.spots[0]?.x ?? Infinity) + 1.25).toBeLessThan(RING.maxX + RING_HALF);
  });

  it('is offered on the way back, to the shoulder just before the first streets', () => {
    const watch = watched();
    drive(watch, 25, lengthM - 200, 'city');
    expect(watch.offer?.to).toBe('city');
    const ground = createGround();
    for (const { x, z, headingRad } of watch.offer?.spots ?? []) {
      const road = routes.near(x, z);
      expect(road?.route.id).toBe('freeway');
      expect(road?.s).toBeLessThan(500);
      expect((road?.distance ?? Infinity) + 1).toBeLessThan(road?.half ?? 0);
      // Left of the way to the airport is the side that comes back.
      expect(road?.across).toBeLessThan(0);
      expect(Math.cos(headingRad)).toBeLessThan(-0.5);
      expect(ground.heightAt(x, z)).not.toBeNull();
    }
  });

  it('is not offered when the drive is nearly over', () => {
    const watch = watched();
    drive(watch, 30, lengthM - WORTH_IT_M - 300, 'airport');
    expect(watch.offer).toBeNull();
    drive(watch, 60, 1500, 'city');
    expect(watch.offer).toBeNull();
  });

  it('goes the moment the car leaves the road, and starts again after a while off it', () => {
    const watch = watched();
    const s = drive(watch, 25, 300, 'airport');
    expect(watch.offer).not.toBeNull();
    const on = rideAt(s, 'airport');
    const off = { ...on, x: on.x + 60 };
    watch.update({ deltaS: 0.1, world: 'city', held: false, ride: off });
    expect(watch.offer).toBeNull();
    // A bump over the edge costs nothing.
    watch.update({ deltaS: 0.1, world: 'city', held: false, ride: on });
    expect(watch.offer).not.toBeNull();
    for (let t = 0; t < 4; t += 0.1) {
      watch.update({ deltaS: 0.1, world: 'city', held: false, ride: off });
    }
    drive(watch, 10, s, 'airport');
    expect(watch.offer).toBeNull();
  });

  it('starts again when they turn round', () => {
    const watch = watched();
    const s = drive(watch, 25, 3000, 'airport');
    drive(watch, 2, s, 'city');
    expect(watch.offer).toBeNull();
  });

  it('counts driving and not waiting, and stays for somebody who has stopped to read it', () => {
    const watch = watched();
    const still = rideAt(4000, 'airport', { speedMps: 0 });
    for (let t = 0; t < 60; t += 0.1) {
      watch.update({ deltaS: 0.1, world: 'city', held: false, ride: still });
    }
    expect(watch.offer).toBeNull();
    drive(watch, 25, 4000, 'airport');
    const { offer } = watch;
    watch.update({ deltaS: 5, world: 'city', held: false, ride: still });
    expect(watch.offer).toBe(offer);
    expect(offer).not.toBeNull();
  });

  it('is for cars, in the city, with somebody in them', () => {
    const watch = watched();
    const others: Pick<WorldFrame, 'world' | 'ride'>[] = [
      { world: 'city', ride: null },
      { world: 'mission', ride: rideAt(2000, 'airport') },
      { world: 'city', ride: rideAt(2000, 'airport', { kind: 'bike' }) },
    ];
    for (const other of others) {
      drive(watch, 25, 1000, 'airport');
      expect(watch.offer).not.toBeNull();
      watch.update({ deltaS: 0.1, held: false, ...other });
      expect(watch.offer).toBeNull();
    }
  });

  it('is never offered in the streets of the city, however long they are driven', () => {
    const watch = watched();
    for (let x = -2800; x <= 3600; x += 200) {
      for (let z = -2900; z <= 1900; z += 200) {
        for (const headingRad of [0, Math.PI]) {
          const ride = { ...rideAt(300, 'airport'), x, z, headingRad };
          for (let t = 0; t < 30; t += 1) {
            watch.update({ deltaS: 1, world: 'city', held: false, ride });
          }
          expect(watch.offer).toBeNull();
        }
      }
    }
  });
});
