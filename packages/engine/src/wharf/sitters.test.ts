import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import { extrasNow } from '../people/extras.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { buildVisitor } from './folk.js';
import { createCompany, type Seat } from './sitters.js';

const paint = new MeshBasicMaterial();
const host = { materials: { get: () => paint } } as unknown as WorldHost;
const seats: readonly Seat[] = Array.from({ length: 40 }, (_, i) => ({
  x: 0,
  y: 2,
  z: 4 + i * 5,
  yaw: 0,
  beat: i,
  ...(i % 3 === 0 ? { doing: 'stand' } : { doing: 'lounge', seatM: 0.1 }),
}));
const now = (eyeZ: number, aheadZ: number) => ({
  elapsedS: 3,
  eye: { x: 0, z: eyeZ },
  ahead: { x: 0, z: aheadZ },
});

describe('a company on the grass', () => {
  it('has faces nearby and only a few boxes far off', () => {
    const company = createCompany(host, 'test', 'dolores', seats);
    company.step(now(0, 1));
    const drawn = company.mesh.geometry.drawRange.count / 3;
    expect(drawn).toBeGreaterThan(0);
    expect(drawn).toBeLessThan(company.triangles / 2);
    for (const [i, one] of company.extras.entries()) expect(one.isShown).toBe(4 + i * 5 < 48);
    company.dispose();
  });

  it('draws nobody behind the camera, nor whoever a full body stands in for', () => {
    const company = createCompany(host, 'test', 'dolores', seats);
    company.step(now(0, 1));
    const all = company.mesh.geometry.drawRange.count;
    company.extras[0]!.isPlayed = true;
    company.step(now(0, 1));
    expect(company.mesh.geometry.drawRange.count).toBeLessThan(all);
    company.step(now(-10, -1));
    expect(company.mesh.geometry.drawRange.count).toBe(0);
    company.dispose();
  });

  it('is on offer for as long as it is there', () => {
    const company = createCompany(host, 'test', 'alamo', seats);
    expect(extrasNow().has(company.extras)).toBe(true);
    company.dispose();
    expect(extrasNow().has(company.extras)).toBe(false);
  });
});

describe('a visitor', () => {
  it('always has eyes in the front of the head', () => {
    const roll = dice(4);
    for (const size of [0.62, 1]) {
      for (const isSeated of [false, true]) {
        const b = new PlaceBuilder();
        const ends: number[] = [];
        buildVisitor(b, roll, { size, hasPhone: false, isSeated }, () => ends.push(b.triangles));
        const made = b.build();
        const [position, colour] = [made.getAttribute('position'), made.getAttribute('color')];
        let dark = 0;
        for (let c = ends[0]! * 3; c < ends[1]! * 3; c += 1) {
          const isDark = colour.getX(c) + colour.getY(c) + colour.getZ(c) < 0.12;
          if (isDark && position.getZ(c) > 0.08 * size) dark += 1;
        }
        expect(dark).toBeGreaterThanOrEqual(12);
      }
    }
  });
});
