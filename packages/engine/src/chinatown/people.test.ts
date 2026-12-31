import { describe, expect, it } from 'vitest';

import { PORTSMOUTH } from '../squares/squares-plan.js';
import { buildFigure } from '../valencia/folk-shapes.js';

import { createFortunes, FORTUNES } from './fortunes.js';
import {
  DANCE_S,
  lionBack,
  lionDrum,
  lionFront,
  LONG_M,
  moodAt,
  moveLion,
  newLion,
  STROKE_S,
  strokeAt,
} from './lion.js';
import { clothesFor, DRUM, ERHU, HOURS, isOut, RING, SQUARE } from './people.js';
import { erhuThings, leaf, lettuceHead } from './things.js';
import { HANGINGS, NAMES, TRADES } from './words.js';

describe('the people of Portsmouth Square', () => {
  it('leaves everybody the room of one person', () => {
    for (const [i, one] of SQUARE.entries())
      for (const other of SQUARE.slice(i + 1))
        expect(Math.hypot(one.x - other.x, one.z - other.z)).toBeGreaterThan(0.8);
  });

  it('seats the card players at a table, looking at it', () => {
    const players = SQUARE.filter((post) => post.doing === 'cards');
    expect(players).toHaveLength(11);
    for (const { x, z, yaw } of players) {
      const near = PORTSMOUTH.tables.map(([tx, tz]) =>
        Math.hypot(x + Math.sin(yaw) * 0.86 - tx, z + Math.cos(yaw) * 0.86 - tz),
      );
      expect(Math.min(...near)).toBeLessThan(0.01);
    }
  });

  it('keeps the ring of the lion clear', () => {
    for (const { x, z } of SQUARE)
      expect(Math.hypot(x - RING[0], z - RING[1])).toBeGreaterThan(4.6);
    expect(Math.hypot(DRUM[0] - RING[0], DRUM[1] - RING[1])).toBeGreaterThan(4.6);
  });

  it('gives each of them clothes of their own and sends them home at night', () => {
    const seeds = SQUARE.map(({ seed }) => seed);
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(clothesFor(ERHU).top).not.toBe(clothesFor(ERHU).legs);
    for (const doing of Object.keys(HOURS) as (keyof typeof HOURS)[]) {
      expect(isOut(doing, 12)).toBe(true);
      expect(isOut(doing, 3.5)).toBe(false);
    }
  });
});

describe('the figures', () => {
  it('are all painted, and light enough for a crowd', () => {
    const things = [lionFront, lionBack, lionDrum, erhuThings, leaf, lettuceHead].map((build) => build()); // prettier-ignore
    const people = [...SQUARE, ERHU].map((post) => buildFigure(clothesFor(post)));
    for (const { position, uv } of [...things, ...people])
      expect(uv.length / 2).toBe(position.length / 3);
    const corners = [...things, ...people].map(({ position }) => position.length / 3);
    // The most one mesh of them has room for.
    expect(corners.reduce((sum, one) => sum + one, 0)).toBeLessThan(80_000 * 0.9);
  });
});

describe('the lion', () => {
  it('dances round its ring and never out of it, at any frame rate', () => {
    for (const deltaS of [1 / 144, 1 / 60, 0.1]) {
      const lion = newLion(RING[0], RING[1], 0);
      const guest = { x: RING[0] + 2, z: RING[1] + 9 };
      let farthest = 0;
      let highest = 0;
      for (let t = 0; t < DANCE_S; t += deltaS) {
        moveLion(lion, t, deltaS, RING, guest);
        farthest = Math.max(farthest, Math.hypot(lion.x - RING[0], lion.z - RING[1]));
        highest = Math.max(highest, lion.upM);
        expect(Math.hypot(lion.x - lion.backX, lion.z - lion.backZ)).toBeCloseTo(LONG_M, 5);
      }
      expect(farthest).toBeLessThan(4.2);
      expect(lion.walkedM).toBeGreaterThan(20);
      expect(highest).toBeGreaterThan(0.4);
      expect(lion.upM).toBeLessThan(0.05);
      expect(lion.lying).toBeLessThan(0.05);
    }
  });

  it('lies down when the drum is quiet', () => {
    expect(moodAt(-1)).toBe('rest');
    expect(moodAt(DANCE_S)).toBe('rest');
    for (let t = 0; t < DANCE_S; t += STROKE_S) expect('CDr.').toContain(strokeAt(t + 0.01));
    const lion = newLion(0, 0, 1);
    moveLion(lion, -1, 1, RING, { x: 5, z: 5 });
    expect([lion.x, lion.z, lion.yaw]).toEqual([0, 0, 1]);
  });
});

describe('what is written in Chinatown', () => {
  it('has a fortune for every cookie, short enough for its slip, and none twice before all are out', () => {
    expect(new Set(FORTUNES).size).toBe(FORTUNES.length);
    for (const fortune of FORTUNES) expect(fortune.length).toBeLessThan(76);
    const next = createFortunes(7);
    const first = FORTUNES.map(() => next());
    expect(new Set(first).size).toBe(FORTUNES.length);
    expect(next()).not.toBe(first.at(-1));
  });

  it('has a board and a hanging sign for every trade that hangs one, in Chinese and in English', () => {
    for (const trade of TRADES) expect(NAMES.some((name) => name.trade === trade)).toBe(true);
    for (const { zh, en } of [...NAMES, ...HANGINGS]) {
      expect(zh).toMatch(/^\p{Script=Han}{2,6}$/u);
      expect(en).not.toMatch(/\p{Script=Han}/u);
    }
  });
});
