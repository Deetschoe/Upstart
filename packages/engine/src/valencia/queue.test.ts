import { describe, expect, it } from 'vitest';

import { BENCH, CASE, EATING, QUEUE, SCOOPERS } from '../places/eateries/garden-creamery.js';

import { creamery, DOOR, RULES } from './creamery.js';
import type { Spot } from './line.js';
import { alongOf, createQueue, type Queue, type QueueRules } from './queue.js';
import { STOOLS, TABLES } from './round.js';
import { RULES as INDOORS } from './scoops-room.js';

const TICK = 1 / 30;
const NOBODY: Spot = { u: 0, v: 660 };

function run(queue: Queue, forS: number, player = NOBODY, each?: (t: number) => void): void {
  for (let t = 0; t < forS; t += TICK) {
    queue.step(TICK, player);
    each?.(t);
  }
}
const far = (a: Spot, b: Spot): number => Math.hypot(a.u - b.u, a.v - b.v);

/** How many get to the front in so long. */
function served(rules: QueueRules, forS: number): number {
  const queue = createQueue(rules);
  let many = 0;
  const were = queue.people.map(({ doing }) => doing);
  run(queue, forS, NOBODY, () => {
    queue.people.forEach(({ doing }, n) => {
      if (doing === 'goes' && were[n] !== 'goes') many += 1;
      were[n] = doing;
    });
  });
  return many;
}

describe('the line for ice cream', () => {
  it('is there at every hour of the day and night', () => {
    const scene = creamery({ x: 0, z: 0 });
    for (let minutes = 0; minutes < 24 * 60; minutes += 20) expect(scene.isOn(minutes)).toBe(true);
  });

  it('is long, for as long as anybody looks, and goes round the corner', () => {
    const queue = createQueue(RULES);
    let least = Infinity;
    let round = Infinity;
    run(queue, 1200, NOBODY, () => {
      least = Math.min(least, queue.waiting);
      round = Math.min(round, queue.people.filter(({ doing, u, v }) => doing === 'waits' && u < 75.2 && v < 394.4).length); // prettier-ignore
    });
    expect(least).toBeGreaterThanOrEqual(12);
    expect(round).toBeGreaterThanOrEqual(6);
  });

  it('moves: one after the other gets in, and one after the other comes out with a cone', () => {
    expect(served(RULES, 300)).toBeGreaterThan(30);
    expect(served(INDOORS, 300)).toBeGreaterThan(25);
    const queue = createQueue(RULES);
    const out = new Set<number>();
    run(queue, 300, NOBODY, () => {
      queue.eaters.forEach(({ doing }, n) => {
        if (doing === 'comes') out.add(n);
      });
    });
    expect(out.size).toBe(RULES.out?.people);
  });

  it('leaves everybody some room', () => {
    const queue = createQueue(RULES);
    let least = Infinity;
    run(queue, 400, NOBODY, () => {
      const waiting = queue.people.filter(({ doing }) => doing === 'waits');
      for (const [n, one] of waiting.entries()) {
        for (const other of waiting.slice(n + 1)) least = Math.min(least, far(one, other));
      }
    });
    expect(least).toBeGreaterThan(0.4);
  });

  it('has nobody in a wall, on the road or in the things at the window', () => {
    // The pavement between the fronts, which stand out half a metre, and the kerb.
    const isOnPavement = ({ u, v }: Spot): boolean =>
      (v > 394.95 && v < 397.8 && u > 73.3 && u < 121) ||
      (u > 73.3 && u < 75.05 && v > 330 && v < 397.8) ||
      (Math.abs(u - DOOR.u) < 0.5 && v > 394.1 && v < 396.2);
    const set = [...TABLES, ...STOOLS].map(({ x, z }) => ({ u: DOOR.u + x, v: DOOR.v + z }));
    // The trees and lamps along the two kerbs.
    const kerb = [
      ...[342, 360.5, 379.5].map((v) => ({ u: 73.75, v })).slice(1),
      ...[82, 101, 120].map((u) => ({ u, v: 397.25 })),
    ];
    const queue = createQueue(RULES);
    let least = Infinity;
    run(queue, 600, { u: 80, v: 396 }, () => {
      const out = queue.eaters.filter(({ doing }) => doing !== 'inside');
      for (const one of [...queue.people, ...out]) {
        expect(isOnPavement(one), `${one.doing} at ${one.u.toFixed(2)}, ${one.v.toFixed(2)}`).toBe(true); // prettier-ignore
        for (const thing of [...set, ...kerb]) least = Math.min(least, far(one, thing));
      }
    });
    expect(least).toBeGreaterThan(0.4);
  });

  it('lets somebody in ahead of everybody, and goes on after them', () => {
    const queue = createQueue(RULES);
    run(queue, 20);
    for (let t = 0; t < 12; t += TICK) queue.step(TICK, NOBODY, true);
    expect(queue.next).not.toBeNull();
    // The way in is free while they are waited for.
    for (const one of queue.people) expect(far(one, DOOR)).toBeGreaterThan(1.2);
    const [first] = [queue.next];
    run(queue, 1);
    expect(first?.doing).toBe('goes');
  });

  it('brings nobody new where the player would see them come', () => {
    const queue = createQueue(RULES);
    const player = { u: 74.4, v: 350 };
    const were = queue.people.map(({ doing }) => doing);
    run(queue, 200, player, () => {
      queue.people.forEach((one, n) => {
        if (one.doing === 'comes' && were[n] === 'goes') expect(far(one, player)).toBeGreaterThan(34); // prettier-ignore
        were[n] = one.doing;
      });
    });
  });
});

describe('the line indoors', () => {
  it('stands along the wall, clear of the case and of the way through to it', () => {
    const along = alongOf(INDOORS.path);
    const queue = createQueue(INDOORS);
    expect(along(0).u).toBeCloseTo(QUEUE[0]?.x ?? 0);
    run(queue, 300, NOBODY, () => {
      for (const { doing, u, v } of queue.people) {
        expect(Math.abs(u)).toBeLessThan(3.75);
        expect(v).toBeLessThan(CASE.z - CASE.d / 2 - 0.2);
        // From the door straight to the counter is free, but for whoever is on their way.
        if (doing === 'waits') expect(u).toBeGreaterThan(1);
      }
    });
  });

  it('keeps everybody else out of it too', () => {
    for (const { x } of [...EATING, { x: BENCH.x }]) expect(x).toBeLessThan(-1.5);
    for (const { z } of SCOOPERS) expect(z).toBeGreaterThan(CASE.z + CASE.d / 2 + 0.2);
  });
});
