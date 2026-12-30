import { describe, expect, it } from 'vitest';

import { DECK, GLASSES, LEG, SPAN, onBridge, railingAt } from './bridge-plan.js';
import { MOST_GOERS, createPathLife, outAt, type Goer, type InTheWay } from './path-life.js';
import { createPathLine, type PathAt } from './path-line.js';

const spot: PathAt = { x: 0, y: 0, z: 0, headingRad: 0 };

/** The same dice every time. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** What is left between somebody's middle and the nearest edge, leg or telescope. */
function roomAt(x: number, z: number): number {
  const at = onBridge(x, z);
  if (at === null) return -Infinity;
  const { s } = at;
  const off = Math.abs(at.off);
  let room = Math.min(railingAt(s) - off, off - DECK.road - 0.28);
  for (const tower of [SPAN.south, SPAN.north]) {
    const along = Math.abs(s - tower) - LEG.halfAlong;
    const beside = Math.max(off - LEG.to, LEG.from - off);
    room = Math.min(room, along > 0 && beside > 0 ? Math.hypot(along, beside) : Math.max(along, beside)); // prettier-ignore
  }
  for (const glass of GLASSES) {
    if (at.off > 0) room = Math.min(room, Math.hypot(s - glass.s, off - glass.off) - 0.2);
  }
  return room;
}

/** A person is round, and a bicycle is long. */
const LONG_M = 0.55;
const wideOf = (goer: Goer): number => (goer.bike === null ? 0.24 : 0.27);
function between(a: Goer, b: Goer): number {
  const ends = (one: Goer): readonly (readonly [number, number])[] => {
    const { x, z, yawRad } = one.bike ?? one;
    if (one.bike === null) return [[x, z]];
    return [-1, -0.5, 0, 0.5, 1].map(
      (k) => [x + Math.sin(yawRad) * LONG_M * k, z + Math.cos(yawRad) * LONG_M * k] as const,
    );
  };
  let least = Infinity;
  for (const [ax, az] of ends(a)) {
    for (const [bx, bz] of ends(b)) least = Math.min(least, Math.hypot(ax - bx, az - bz));
  }
  return least - wideOf(a) - wideOf(b);
}

describe('the walks of the bridge', () => {
  it('have room for a bicycle all the way, also round the towers', () => {
    for (const side of [1, -1] as const) {
      const line = createPathLine(side);
      let least = Infinity;
      for (let p = 0; p <= line.lengthM; p += 0.2) {
        expect(line.rightAt(p) - line.leftAt(p)).toBeGreaterThan(0.76);
        for (const n of [line.leftAt(p), 0, line.rightAt(p)]) {
          const { x, z } = line.at(p, n, spot);
          const room = roomAt(x, z);
          least = Math.min(least, room);
        }
      }
      expect(least).toBeGreaterThan(0.3);
    }
  });

  it('know where on them somebody is', () => {
    const line = createPathLine(1);
    for (let p = 3; p < line.lengthM; p += 7.3) {
      const { x, z } = line.at(p, 0.4, spot);
      const found = line.find(x, z, { p: 0, n: 0 });
      expect(Math.abs((found?.p ?? 0) - p)).toBeLessThan(0.5);
      expect(found?.n).toBeCloseTo(0.4, 1);
    }
    expect(line.find(-5225, -4550, { p: 0, n: 0 })).toBeNull();
  });
});

describe('the people on them', () => {
  const noon = 12 * 60;
  const nobody: readonly InTheWay[] = [];

  it('are many by day and few at night, but never none', () => {
    const count = (minutes: number): number => {
      const life = createPathLife(dice(3));
      life.step(0.05, minutes, { x: 0, z: 0 }, nobody);
      return life.goers.filter(({ isOut }) => isOut).length;
    };
    expect(outAt(noon)).toBe(1);
    expect(count(noon)).toBe(MOST_GOERS);
    expect(count(2 * 60)).toBeGreaterThan(5);
    expect(count(2 * 60)).toBeLessThan(count(noon) / 5);
    expect(count(20 * 60)).toBeLessThan(count(noon));
    const kinds = new Set(createPathLife(dice(3)).goers.map(({ kind, way }) => `${kind} ${way}`));
    expect(kinds.size).toBe(8);
  });

  it.each([8, 3])('never go through each other, steel or a bystander, by dice %i', (seed) => {
    const line = createPathLine(1);
    const others = [line.at(700, 0.1, { ...spot }), line.at(line.pAt(8), 0, { ...spot })].map(
      ({ x, z }): InTheWay => ({ x, z, halfM: 0.35, vx: 0, vz: 0 }),
    );
    const life = createPathLife(dice(seed));
    const stops = new Set<number>();
    let [least, edge, toOthers, gazed] = [Infinity, Infinity, Infinity, 0];
    for (let i = 0; i < 240 * 20; i += 1) {
      life.step(0.05, noon, { x: 0, z: 0 }, others);
      if (i % 4 !== 0 || i < 200) continue;
      const out = life.goers.filter(({ isOut }) => isOut);
      out.forEach((one, a) => {
        if (one.act === 'shoot' || one.act === 'pose') stops.add(one.id);
        if (one.act === 'gaze') gazed += 1;
        const { x, z } = one.bike ?? one;
        edge = Math.min(edge, roomAt(x, z));
        for (const other of others) {
          toOthers = Math.min(toOthers, Math.hypot(x - other.x, z - other.z) - wideOf(one) - 0.35);
        }
        for (const two of out.slice(a + 1)) {
          if (Math.abs(two.z - one.z) > 4 || Math.abs(two.x - one.x) > 4) continue;
          least = Math.min(least, between(one, two));
        }
      });
    }
    expect(least).toBeGreaterThan(0);
    expect(toOthers).toBeGreaterThan(0);
    expect(edge).toBeGreaterThan(0.28);
    expect(stops.size).toBeGreaterThan(4);
    expect(gazed).toBeGreaterThan(20);
  });

  it('take turns round the towers, and never jam, watched or not', () => {
    const line = createPathLine(1);
    // Out in the city, at a tower, and at the very end, where they turn before one's eyes.
    for (const from of [
      { x: 0, z: 0 },
      line.at(line.pAt(-20), 0, { ...spot }),
      line.at(line.lengthM - 12, 0, { ...spot }),
    ]) {
      // prettier-ignore
      const life = createPathLife(dice(5));
      let most = 0;
      for (let i = 0; i < 300 * 20; i += 1) {
        life.step(0.05, noon, from, nobody);
        if (i % 400 !== 399) continue;
        most = Math.max(most, life.goers.filter(({ act, isOut }) => isOut && act === 'halt').length); // prettier-ignore
      }
      expect(most).toBeLessThan(MOST_GOERS / 5);
    }
  });
});
