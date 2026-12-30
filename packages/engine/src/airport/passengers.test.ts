import { describe, expect, it } from 'vitest';

import { wayTo } from './crowd.js';
import { benchesOf, CHECK, KIOSKS, SOLID, SHUT } from './hall-plan.js';
import { passengersOf } from './passengers.js';
import { atGate, localA, localB, TERMINALS, type Terminal } from './terminals.js';

const ROOM_M = 0.25;

/** Whether somebody at this place has a wall, a rope or a counter in them. */
function isIn(t: Terminal, a: number, b: number): boolean {
  const solid = SOLID.find(({ terminal }) => terminal === t)?.blockers ?? [];
  return solid.some(({ minX, maxX, minZ, maxZ }) => {
    const [a0, a1] = [localA(t, minX, minZ), localA(t, maxX, maxZ)];
    const [b0, b1] = [localB(t, minX, minZ), localB(t, maxX, maxZ)];
    return (
      a > Math.min(a0, a1) - ROOM_M &&
      a < Math.max(a0, a1) + ROOM_M &&
      b > Math.min(b0, b1) - ROOM_M &&
      b < Math.max(b0, b1) + ROOM_M
    );
  });
}

describe.each(TERMINALS.map((t) => [t.name, t] as const))('the passengers of %s', (_name, t) => {
  const { roles, bags } = passengersOf(t);
  const spots = roles
    .filter(({ doing }) => doing !== 'stroll')
    .map(({ path }) => path[0] ?? [0, 0]);

  it('are enough to fill it, and never too many to draw', () => {
    expect(roles.length).toBeGreaterThan(40);
    expect(roles.length).toBeLessThan(100);
    expect(passengersOf(t).roles).toEqual(roles);
    for (const g of t.gates) {
      const close = spots.filter(([a, b]) => Math.hypot(a - g.a, b - g.b) < 16);
      expect([g.id, close.length > 3]).toEqual([g.id, true]);
    }
  });

  it('walk and stand clear of everything, and sit only on benches', () => {
    for (const { doing, path, isSeated } of roles) {
      if (doing === 'serve') continue;
      if (isSeated === true) {
        const [a, b] = path[0] ?? [0, 0];
        const on = benchesOf(t).some((s) => a > s.a0 && a < s.a1 && b > s.b0 && b < s.b1);
        expect([path[0], on]).toEqual([path[0], true]);
        continue;
      }
      path.forEach(([a, b], n) => {
        const [c, d] = path[n + 1] ?? [a, b];
        for (let k = 0; k <= 1; k += 0.02) {
          const at = [a + (c - a) * k, b + (d - b) * k] as const;
          expect([doing, at, isIn(t, ...at)]).toEqual([doing, at, false]);
        }
      });
    }
    for (const { a, b } of bags) {
      const isHung = benchesOf(t).some((s) => a > s.a0 && a < s.a1 && b > s.b0 && b < s.b1);
      expect([a, b, isHung]).toEqual([a, b, false]);
    }
  });

  it('keep out of one another, and out of the way to the machines, security and the gates', () => {
    spots.forEach(([a, b], n) => {
      for (const [c, d] of spots.slice(n + 1))
        expect(Math.hypot(a - c, b - d)).toBeGreaterThan(0.6);
    });
    const kept = [
      ...KIOSKS.map(({ a, b }) => [a - 0.9, b] as const),
      [CHECK.a - 1.5, 0] as const,
      [(SHUT.arch.a0 + SHUT.arch.a1) / 2, 0] as const,
      ...t.gates.map((g) => atGate(g, -1.5, 0)),
      ...t.gates.flatMap((g) => wayTo(t, g)),
    ];
    for (const [a, b] of [...spots, ...bags.map((bag) => [bag.a, bag.b] as const)]) {
      for (const [c, d] of kept) expect(Math.hypot(a - c, b - d)).toBeGreaterThan(0.9);
    }
  });
});
