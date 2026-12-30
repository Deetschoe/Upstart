import { describe, expect, it } from 'vitest';

import { pushOut, type Blocker } from '../world/blockers.js';

import { createCrowd, wayTo } from './crowd.js';
import { FLIGHTS } from './flights.js';
import { ARCH, CHECK, DESK_A, gateDoor, KIOSKS, SHUT, SOLID, TRAY_SPOT } from './hall-plan.js';
import {
  atGate, box, BRIDGE, DOOR_HALF, findGate, insideTerminal, localA, localB, onBridge, planeAt, TERMINALS, toBlocker,
  worldX, worldZ, type Terminal,
} from './terminals.js'; // prettier-ignore

const NAMES = [
  'International Terminal A', 'Harvey Milk Terminal 1', 'Terminal 2', 'Terminal 3', 'International Terminal G',
]; // prettier-ignore
const STEP_M = 0.4;
const WALKER_M = 0.3;

const wallsIn = (t: Terminal): readonly Blocker[] =>
  SOLID.find(({ terminal }) => terminal === t)?.blockers ?? [];

/** Whether somebody of a normal width can stand there. */
function isFree(t: Terminal, solid: readonly Blocker[], a: number, b: number): boolean {
  const [x, z] = [worldX(t, a, b), worldZ(t, a, b)];
  return solid.every((box) => pushOut(x, z, WALKER_M, box) === null);
}

/** Everywhere that can be walked to from a place, as cells of the plan. */
function flood(t: Terminal, solid: readonly Blocker[], a0: number, b0: number): Set<string> {
  const near = new Map<string, Blocker[]>();
  const cell = (a: number, b: number): string => `${String(a)},${String(b)}`;
  const block = (a: number, b: number): string =>
    `${String(Math.floor(a / 8))},${String(Math.floor(b / 8))}`;
  // Only what is close by is asked, or this takes a minute.
  const closeTo = (a: number, b: number): readonly Blocker[] => {
    const key = block(a, b);
    const known = near.get(key);
    if (known !== undefined) return known;
    const [ma, mb] = [Math.floor(a / 8) * 8 + 4, Math.floor(b / 8) * 8 + 4];
    const [x, z] = [worldX(t, ma, mb), worldZ(t, ma, mb)];
    const found = solid.filter((box) => pushOut(x, z, 7, box) !== null);
    near.set(key, found);
    return found;
  };
  const start: [number, number] = [Math.round(a0 / STEP_M), Math.round(b0 / STEP_M)];
  const seen = new Set([cell(...start)]);
  const queue = [start];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    for (const [da, db] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      // prettier-ignore
      const [i, j] = [next[0] + da, next[1] + db];
      const [a, b] = [i * STEP_M, j * STEP_M];
      if (a < -2 || a > 230 || Math.abs(b) > 230 || seen.has(cell(i, j))) continue;
      if (!isFree(t, closeTo(a, b), a, b)) continue;
      seen.add(cell(i, j));
      queue.push([i, j]);
    }
  }
  return seen;
}

const has = (seen: ReadonlySet<string>, a: number, b: number): boolean => {
  const [i, j] = [Math.round(a / STEP_M), Math.round(b / STEP_M)];
  for (let di = -1; di <= 1; di += 1) {
    for (let dj = -1; dj <= 1; dj += 1) {
      if (seen.has(`${String(i + di)},${String(j + dj)}`)) return true;
    }
  }
  return false;
};

describe('the terminals', () => {
  it('are the five of the real airport, with a gate for every flight', () => {
    expect(TERMINALS.map(({ name }) => name)).toEqual(NAMES);
    const letters = TERMINALS.flatMap((t) => t.letters);
    expect([...letters].sort().join('')).toBe('ABCDEFG');
    for (const t of TERMINALS) {
      for (const { id } of t.gates) expect(t.letters).toContain(id.charAt(0));
    }
    for (const one of FLIGHTS) {
      const found = findGate(one.gate);
      expect(found?.terminal.id).toBe(one.terminal);
      expect(found?.terminal.international).toBe(one.to.international);
    }
    const ids = TERMINALS.flatMap(({ gates }) => gates.map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('turn the plan into the world and back', () => {
    for (const t of TERMINALS) {
      const [x, z] = [worldX(t, 41, -13), worldZ(t, 41, -13)];
      expect(localA(t, x, z)).toBeCloseTo(41);
      expect(localB(t, x, z)).toBeCloseTo(-13);
    }
  });

  it('keep every aeroplane clear of every other', () => {
    const planes = TERMINALS.flatMap((t) =>
      t.gates.map((g) => {
        const [a, b] = planeAt(g);
        return [worldX(t, a, b), worldZ(t, a, b)] as const;
      }),
    );
    for (const [n, p] of planes.entries()) {
      for (const q of planes.slice(n + 1)) {
        expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThan(30);
      }
    }
  });
});

describe.each(TERMINALS.map((t) => [t.name, t] as const))('walking through %s', (_name, t) => {
  const bars = Object.values(SHUT).map((bar) => toBlocker(t, bar));
  const doors = t.gates.map((g) => toBlocker(t, gateDoor(g)));

  it('reaches every desk, machine, gate and aircraft door', () => {
    const seen = flood(t, wallsIn(t), 1.2, 0);
    expect(has(seen, DESK_A - 1.2, -13)).toBe(true);
    for (const { a, b } of KIOSKS) expect(has(seen, a - 0.9, b)).toBe(true);
    expect(has(seen, TRAY_SPOT.a, TRAY_SPOT.b)).toBe(true);
    for (const g of t.gates) {
      const [a, b] = atGate(g, -4.5, -3.9);
      expect([g.id, has(seen, a, b)]).toEqual([g.id, true]);
      const [ea, eb] = atGate(g, BRIDGE.long - 2.6, 0);
      expect([g.id, has(seen, ea, eb)]).toEqual([g.id, true]);
    }
  }, 30000);

  it('goes nowhere but where there is a floor', () => {
    // With the front doors shut, as outside of them there is all of the world.
    const front = toBlocker(t, box(-0.3, 0.3, -DOOR_HALF, DOOR_HALF, 3));
    const out: string[] = [];
    for (const key of flood(t, [...wallsIn(t), front], 6, 0)) {
      const [i, j] = key.split(',').map(Number);
      const [a, b] = [(i ?? 0) * STEP_M, (j ?? 0) * STEP_M];
      if (!insideTerminal(t, a, b) && onBridge(t, a, b) === null) out.push(key);
    }
    expect(out.slice(0, 5)).toEqual([]);
  }, 30000);

  it('gets nobody past security with the bars shut, nor out on to a bridge', () => {
    const seen = flood(t, [...wallsIn(t), ...bars, ...doors], 1.2, 0);
    expect(has(seen, CHECK.a - 2.4, 0)).toBe(true);
    expect(has(seen, CHECK.a + 1.2, 0)).toBe(false);
    expect(has(seen, ARCH.a + 1.2, 0)).toBe(false);
    for (const g of t.gates) expect(has(seen, ...atGate(g, 3, 0))).toBe(false);
  }, 30000);

  it('lets everybody who is past security out again', () => {
    const [check, arch] = bars;
    const seen = flood(
      t,
      [...wallsIn(t), ...doors, check, arch].filter((box) => box !== undefined),
      70,
      0,
    );
    expect(has(seen, 1.2, 0)).toBe(true);
  }, 30000);

  it('has people who walk round things and not through them', () => {
    const solid = wallsIn(t);
    for (const g of t.gates) {
      const way = wayTo(t, g);
      for (const [n, to] of way.entries()) {
        const from = way[n - 1];
        if (from === undefined) continue;
        const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
        for (let at = 0; at <= far; at += 0.5) {
          const a = from[0] + ((to[0] - from[0]) * at) / far;
          const b = from[1] + ((to[1] - from[1]) * at) / far;
          expect([g.id, a, b, isFree(t, solid, a, b)]).toEqual([g.id, a, b, true]);
        }
      }
    }
  });

  it('keeps its people out of the walls and out of one another for ten minutes', () => {
    const [gate] = t.gates;
    if (gate === undefined) throw new Error('No gate');
    const solid = wallsIn(t);
    const crowd = createCrowd();
    crowd.settle(t, gate);
    const walkers = crowd.staged.flatMap(({ lead }) => (lead === undefined ? [] : [lead]));
    const standing = crowd.staged.filter(({ lead }) => lead === undefined);
    expect(walkers.length).toBeGreaterThan(5);
    let [inWall, touching, checked, boarded] = [0, 0, false, false];
    for (let s = 0; s < 600; s += 0.1) {
      crowd.update(0.1, -200, 0);
      checked ||= crowd.atArch;
      boarded ||= crowd.atGate;
      for (const [n, one] of walkers.entries()) {
        if (!isFree(t, solid, localA(t, one.x, one.z), localB(t, one.x, one.z))) inWall += 1;
        for (const other of walkers.slice(n + 1)) {
          if (Math.hypot(one.x - other.x, one.z - other.z) < 0.4) touching += 1;
        }
        for (const { at } of standing) {
          if (Math.hypot(one.x - at.x, one.z - at.z) < 0.4) touching += 1;
        }
      }
    }
    expect({ inWall, touching, checked, boarded }).toEqual({ inWall: 0, touching: 0, checked: true, boarded: true }); // prettier-ignore
  });
});
