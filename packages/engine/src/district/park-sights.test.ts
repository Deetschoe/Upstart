import { describe, expect, it } from 'vitest';

import { pushOut, type Blocker } from '../world/blockers.js';

import { buildSchool, schoolSolids, stepHeightAt } from './mission-high.js';
import {
  BELL,
  BLANKETS,
  BOAT,
  clearance,
  HIDALGO,
  MOUND,
  moundHeight,
  NET,
  PARK_PALMS,
  PLAYGROUND,
  ROCKS,
} from './park-plan.js';
import { createPlace } from './place.js';
import { lotsOf, onSchool, toWorld } from './plan.js';

const city = createPlace(false);

function trianglesOf(work: ReturnType<typeof buildSchool>): { far: number; near: number } {
  let step = work.next();
  while (step.done !== true) step = work.next();
  const { shape, farCount } = step.value;
  return { far: farCount / 3, near: (shape.vertices - farCount) / 3 };
}

describe('what Dolores Park is known for', () => {
  it('keeps the palms and the playground out of the way of its walks', () => {
    for (const { u, v } of PARK_PALMS) expect(clearance(u, v), `${u}, ${v}`).toBeGreaterThan(0.5);
    for (const [u, v] of [[MOUND.u, MOUND.v], [BOAT.u, BOAT.v], [NET.u, NET.v], ...ROCKS] as const) {
      expect(Math.hypot(u - PLAYGROUND.u, v - PLAYGROUND.v)).toBeLessThan(PLAYGROUND.r);
    }
  }); // prettier-ignore

  it('lets people climb the hill of the playground, without a step at its foot', () => {
    expect(moundHeight(MOUND.u, MOUND.v)).toBeCloseTo(MOUND.high);
    expect(moundHeight(MOUND.u + MOUND.r, MOUND.v)).toBe(0);
    const [x, z] = toWorld(MOUND.u, MOUND.v);
    const [fx, fz] = toWorld(MOUND.u + MOUND.r + 1, MOUND.v);
    expect(city.heightAt(x, z) ?? NaN).toBeGreaterThan((city.heightAt(fx, fz) ?? NaN) + 2);
    for (const { u, v } of BLANKETS) expect(moundHeight(u, v)).toBe(0);
  });

  it('has a statue and a bell nobody walks through', () => {
    for (const { u, v } of [HIDALGO, BELL]) {
      const [x, z] = toWorld(u, v);
      const near: Blocker[] = [];
      city.collect(x, z, 1, near);
      const pushes = near.map((blocker) => pushOut(x + 0.6, z + 0.4, 0.35, blocker));
      expect(pushes.some((push) => push !== null)).toBe(true);
    }
  });
});

describe('Mission High School', () => {
  it('has the whole of its block, and no house left standing in it', () => {
    for (const { corners } of lotsOf()) {
      for (const [u, v] of corners) expect(onSchool(u, v), `${u}, ${v}`).toBe(false);
    }
  });

  it('is up a flight of steps, each low enough to walk', () => {
    let before = city.heightAt(...toWorld(-503, 35)) ?? NaN;
    for (let v = 35; v > 29; v -= 0.1) {
      const y = city.heightAt(...toWorld(-503, v)) ?? NaN;
      expect(Math.abs(y - before)).toBeLessThan(0.45);
      before = y;
    }
    expect(stepHeightAt(-503, 29) ?? NaN).toBeGreaterThan(24.5);
  });

  it('has walls, and is cheap from afar', () => {
    expect(schoolSolids().length).toBeGreaterThan(4);
    const { far, near } = trianglesOf(buildSchool(city));
    expect(far).toBeLessThan(14_000);
    expect(near).toBeLessThan(14_000);
  });
});
