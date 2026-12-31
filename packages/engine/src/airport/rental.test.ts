import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { LoanedRide } from '../vehicle/loaned.js';
import type { Blocker } from '../world/blockers.js';

import { SOLID, YARD_BLOCKERS } from './hall-plan.js';
import { createRental, RENTAL_BAY } from './rental.js';
import { FLOOR_Y } from './site.js';
import { terminalOf, turnOf, worldX, worldZ } from './terminals.js';

const T2 = terminalOf('t2');

function bench(mayLend = true) {
  const rides: LoanedRide[] = [];
  const player = {
    x: 0,
    y: FLOOR_Y,
    z: 0,
    headingRad: 0,
    alive: true,
    mode: 'onFoot',
    flying: false,
  };
  const host = {
    mayLend,
    note: () => undefined,
    materials: { get: () => undefined },
    budget: { addMergedStatic: () => undefined, remove: () => undefined },
    lend(ride: LoanedRide) {
      rides.push(ride);
      return true;
    },
  };
  const rental = createRental(host as unknown as WorldHost);
  const camera = new PerspectiveCamera();
  const step = (): void => {
    rental.update({
      deltaS: 0.02,
      elapsedS: 0,
      world: 'city',
      camera,
      player,
    } as unknown as WorldFrame);
  };
  const solids = (x: number, z: number): Blocker[] => {
    const out: Blocker[] = [];
    rental.collectBlockers(x, z, 3, out);
    return out;
  };
  return { rental, rides, player, step, solids };
}

const bayX = worldX(T2, RENTAL_BAY.a, RENTAL_BAY.b);
const bayZ = worldZ(T2, RENTAL_BAY.a, RENTAL_BAY.b);

describe('the car from the counter', () => {
  it('waits until its driver is at the kerb, and then lends itself once', () => {
    const { rental, rides, player, step, solids } = bench();
    const pose = rental.rent(T2);
    // Still at the counter, with the dark to come.
    Object.assign(player, { x: worldX(T2, 34, 0), z: worldZ(T2, 34, 0) });
    step();
    expect(rides).toHaveLength(0);
    expect(solids(bayX, bayZ)).toHaveLength(1);
    Object.assign(player, pose);
    step();
    step();
    expect(rides).toHaveLength(1);
    expect(rental.isOpen).toBe(false);
    expect(solids(bayX, bayZ)).toHaveLength(0);
  });

  it('sets its driver down beside it, on the side of the road', () => {
    const { x, z } = bench().rental.rent(T2);
    expect(Math.hypot(x - bayX, z - bayZ)).toBeLessThan(2.4);
    expect(Math.hypot(x - bayX, z - bayZ)).toBeGreaterThan(1.2);
    expect(x).toBeLessThan(bayX);
  });

  it('can be driven on from where it was left, and goes home when it is forgotten', () => {
    const { rental, rides, player, step, solids } = bench();
    Object.assign(player, rental.rent(T2));
    step();
    const [ride] = rides;
    if (ride === undefined) throw new Error('nothing was lent');
    ride.giveBack();
    step();
    expect(rental.prompt()).not.toBeNull();
    expect(rental.interact()).toBe(true);
    ride.giveBack();
    player.x += 2000;
    step();
    expect(rental.prompt()).toBeNull();
    expect(solids(bayX, bayZ)).toHaveLength(0);
    expect(rental.isOpen).toBe(true);
  });

  it('is only a conversation where cars belong to the server', () => {
    expect(bench(false).rental.isOpen).toBe(false);
  });

  it('stands clear of everything at the kerb of each terminal', () => {
    for (const id of ['t1', 't2', 't3'] as const) {
      const t = terminalOf(id);
      const x = worldX(t, RENTAL_BAY.a, RENTAL_BAY.b);
      const z = worldZ(t, RENTAL_BAY.a, RENTAL_BAY.b);
      const [halfX, halfZ] = Math.abs(Math.sin(turnOf(t))) > 0.7 ? [2.35, 0.95] : [0.95, 2.35];
      const hit = [...YARD_BLOCKERS, ...SOLID.flatMap(({ blockers }) => blockers)].filter(
        (one) =>
          one.minX < x + halfX &&
          one.maxX > x - halfX &&
          one.minZ < z + halfZ &&
          one.maxZ > z - halfZ,
      );
      expect(hit, id).toEqual([]);
    }
  });
});
