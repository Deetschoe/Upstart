import { describe, expect, it } from 'vitest';

import {
  arrivalsAt, bagsOn, beltM, crewAt, crewOut, CREW, LANDED_MIN, OFF_PLANE, passengerAt, pickedMin, type Arrival, type Walker,
} from './arrivals.js'; // prettier-ignore
import { SOLID } from './hall-plan.js';
import { FLOOR_Y } from './site.js';
import { TERMINALS, worldX, worldZ, type Terminal } from './terminals.js';

const solidOf = (t: Terminal) =>
  (SOLID.find(({ terminal }) => terminal === t)?.blockers ?? []).filter(({ maxY }) => maxY > FLOOR_Y + 0.5); // prettier-ignore

function hit(t: Terminal, { a, b }: Walker, thick: number): boolean {
  const [x, z] = [worldX(t, a, b), worldZ(t, a, b)];
  return solidOf(t).some((box) => x > box.minX - thick && x < box.maxX + thick && z > box.minZ - thick && z < box.maxZ + thick); // prettier-ignore
}

const everyArrival = (t: Terminal): Omit<Arrival, 'sinceMin'>[] => {
  const found = new Map<string, Omit<Arrival, 'sinceMin'>>();
  for (let minute = 0; minute < 1440; minute += 5) {
    for (const one of arrivalsAt(t, minute)) found.set(`${one.gate.id} ${String(one.belt)}`, one);
  }
  return [...found.values()];
};

describe.each(TERMINALS.map((t) => [t.name, t] as const))('landing at %s', (_name, t) => {
  it('never puts two planes on one belt, and seldom leaves one out', () => {
    let some = 0;
    for (let minute = 0; minute < 1440; minute += 0.5) {
      const belts = arrivalsAt(t, minute).map(({ belt }) => belt);
      expect(new Set(belts).size).toBe(belts.length);
      if (belts.length > 0) some += 1;
    }
    expect(some / 2880).toBeGreaterThan(t.international ? 0.1 : 0.5);
  });

  it('walks everybody from the plane to the kerb, through no wall and without a jump', () => {
    for (const each of everyArrival(t)) {
      for (let n = 0; n < OFF_PLANE + CREW; n += 1) {
        let last: Walker | null = null;
        let seen = 0;
        for (let sinceMin = 0; sinceMin < LANDED_MIN; sinceMin += 0.01) {
          const one = { ...each, sinceMin };
          const who = n < OFF_PLANE ? passengerAt(t, one, n) : crewAt(t, one, n - OFF_PLANE);
          if (who !== null) {
            const when = `${one.gate.id} ${String(n)} ${sinceMin.toFixed(2)} ${who.a.toFixed(1)} ${who.b.toFixed(1)}`;
            if (last !== null) expect(Math.hypot(who.a - last.a, who.b - last.b), when).toBeLessThan(1.4); // prettier-ignore
            if (sinceMin % 0.03 < 0.01) expect(hit(t, who, 0.1), when).toBe(false);
            seen += 1;
          }
          last = who;
        }
        expect(seen).toBeGreaterThan(50);
        // They are gone before the next lot need their belt.
        expect(last).toBeNull();
      }
    }
  });
});

describe('the belts', () => {
  const t2 = TERMINALS[2];
  if (t2 === undefined) throw new Error('No Terminal 2');
  const [first] = everyArrival(t2);
  if (first === undefined) throw new Error('Nothing lands');

  it('bring everybody their own bag, once, at the place where they stand', () => {
    const picked = Array.from({ length: OFF_PLANE }, (_, n) => pickedMin(first.belt, n));
    for (const [n, min] of picked.entries()) {
      const at = { ...first, sinceMin: min - 0.001 };
      const who = passengerAt(t2, at, n);
      const gap = Math.min(...bagsOn(first.belt, at).map(({ a, b }) => Math.hypot(a - (who?.a ?? 0), b - (who?.b ?? 0)))); // prettier-ignore
      expect(gap).toBeLessThan(1.3);
      const before = bagsOn(first.belt, at).length;
      expect(bagsOn(first.belt, { ...first, sinceMin: min + 0.001 }).length).toBeLessThan(before);
    }
  });

  it('stand still with one bag on them when no plane is in', () => {
    expect(bagsOn(0, undefined)).toHaveLength(1);
    expect(beltM(undefined)).toBe(0);
  });

  it('and a crew goes out to a plane some time in the hour', () => {
    let out = 0;
    for (let minute = 0; minute < 240; minute += 0.5) if (crewOut(t2, minute, 0) !== null) out += 1;
    expect(out).toBeGreaterThan(3);
  });
});
