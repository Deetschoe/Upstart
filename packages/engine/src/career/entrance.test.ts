import { readFileSync } from 'node:fs';

import { isCompanyCatalogue, type CompanyCatalogue } from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import { DOOR_H, DOOR_W } from '../places/door-leaf.js';
import { PlaceBuilder } from '../places/place-builder.js';
import { COMPANY_MARKS, markOf, streetColour } from './entrance-marks.js';
import {
  addEntrance,
  ENTRANCE,
  entranceBlockers,
  entranceSigns,
  pavementOf,
  type Pavement,
} from './entrance.js';

const FOOT = Object.freeze({ x: 40, z: -12, headingRad: 0 });

/** A pavement that falls to one side, with a step across it. */
const uneven = (x: number, z: number): number =>
  10 + (x - FOOT.x) * 0.08 + (z - FOOT.z > 1.3 ? 0.09 : 0);
const pavement = (): Pavement => pavementOf({ streetAt: uneven, pavementAt: uneven }, FOOT);

function corners(night: boolean): (readonly [number, number, number])[] {
  const b = new PlaceBuilder(null);
  addEntrance(b, { hex: 0x2f6f74, roof: 'round', night, ground: pavement() });
  const geometry = b.build();
  const at = geometry.getAttribute('position');
  const found = Array.from(
    { length: at.count },
    (_, i) => [at.getX(i), at.getY(i), at.getZ(i)] as const,
  );
  geometry.dispose();
  return found;
}

function catalogue(): CompanyCatalogue {
  const path = new URL('../../../../content/companies/companies.json', import.meta.url);
  const read: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!isCompanyCatalogue(read)) throw new Error('not a catalogue');
  return read;
}

describe('a door that is seen from down the street', () => {
  it('stays over the pavement, over heads and on its own wall', () => {
    for (const [x, y, z] of corners(true)) {
      // The kerb is nowhere nearer than 2.4 m, and every wall goes up 6.5 m at least.
      expect(z).toBeLessThan(2.35);
      expect(z).toBeGreaterThan(-0.05);
      expect(y).toBeLessThan(ENTRANCE.top);
      expect(Math.abs(x)).toBeLessThan(1.72);
      // Out in front of the frame there is nothing between the pots and the headroom.
      if (z > 0.95 && y > 0.3) expect(y).toBeGreaterThanOrEqual(ENTRANCE.headroom - 0.01);
    }
  });

  it('leaves the doorway as wide as the door', () => {
    for (const { minX, maxX } of entranceBlockers(FOOT, 0)) {
      const inside = Math.min(Math.abs(minX - FOOT.x), Math.abs(maxX - FOOT.x));
      expect(inside).toBeGreaterThan(DOOR_W / 2 + 0.4);
    }
    expect(ENTRANCE.headroom).toBeGreaterThan(DOOR_H);
  });

  it('hangs its sign over everybody, with the shape on both sides of it', () => {
    const both = entranceSigns('street0', 'mark0').filter(({ name }) => name === 'mark0');
    expect(both.map(({ yaw }) => yaw)).toEqual([Math.PI / 2, -Math.PI / 2]);
    for (const { y } of both) expect(y).toBeGreaterThan(ENTRANCE.headroom + 1);
  });

  it('lies on the pavement, over a step in it as well, and never under it', () => {
    const ground = pavement();
    const { half, from, to } = ENTRANCE.mat;
    // Not under the doorstep, which would cover its border on the low side.
    expect(from).toBeGreaterThan(ENTRANCE.step);
    for (let along = -half; along <= half; along += 0.05) {
      for (let out = from; out <= to; out += 0.05) {
        const over = ground.landAt(along, out) - uneven(FOOT.x + along, FOOT.z + out);
        expect(over).toBeGreaterThan(0);
        expect(over).toBeLessThan(0.16);
      }
    }
    expect(ground.doorY).toBeCloseTo(10 + 0.7 * 0.08, 5);
  });
});

describe('what tells one door from the next', () => {
  it('is the same shape for a building every time, and uses all of them', () => {
    const { buildings } = catalogue();
    const used = buildings.map(({ id }) => markOf(id));
    expect(buildings.map(({ id }) => markOf(id))).toEqual(used);
    expect(new Set(used).size).toBe(COMPANY_MARKS.length);
    expect(used).not.toContain('house');
  });

  it('is a colour that is neither grey nor so pale that the shape on it is lost', () => {
    for (const { colour } of catalogue().companies) {
      const hex = streetColour(colour);
      const parts = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
      expect(Math.max(...parts) - Math.min(...parts)).toBeGreaterThan(60);
      expect(Math.min(...parts)).toBeLessThan(110);
    }
  });
});
