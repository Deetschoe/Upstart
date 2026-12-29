import { describe, expect, it } from 'vitest';

import { clearance, parkSolids } from '../district/park-plan.js';
import { inPark, toPlan } from '../district/plan.js';
import { layOut } from '../sights/shapes.js';
import { streetSolids } from '../wharf/street.js';
import { pierFloor } from '../wharf/village-plan.js';
import { PIER, WHEEL } from '../wharf/wharf-plan.js';
import { SIGHT_PINS } from './sight-pins.js';

describe('Dolores Park on the map', () => {
  const pin = SIGHT_PINS.find(({ name }) => name === 'Dolores Park');

  it('is one of the parks, and is there once', () => {
    expect(pin?.kind).toBe('park');
    expect(SIGHT_PINS.filter(({ name }) => name === 'Dolores Park')).toHaveLength(1);
  });

  it('puts a visitor on a path of the park, clear of everything that stands in it', () => {
    const at = pin?.stand;
    if (at === undefined) throw new Error('nowhere to stand');
    const [u, v] = toPlan(at.x, at.z);
    expect(inPark(u, v)).toBe(true);
    expect(clearance(u, v)).toBeLessThan(0);
    for (const { minX, maxX, minZ, maxZ } of parkSolids(() => 0)) {
      const away = Math.hypot(
        Math.max(minX - at.x, 0, at.x - maxX),
        Math.max(minZ - at.z, 0, at.z - maxZ),
      );
      expect(away).toBeGreaterThan(1);
    }
  });
});

describe('the northern shore on the map', () => {
  const find = (name: string) => {
    const pin = SIGHT_PINS.find((one) => one.name === name);
    if (pin?.stand === undefined) throw new Error(`no ${name}`);
    return { ...pin, stand: pin.stand };
  };

  it('has Pier 39 on its planks, and puts a visitor before the gate', () => {
    const pier = layOut({ x: PIER.x, y: 0, z: PIER.z }, PIER.yawRad);
    const { x, z, stand, sign } = find('Pier 39');
    expect(sign).toBe('seaLion');
    expect(pierFloor(...pier.into(x, z), 0)).toBe(0);
    expect(pierFloor(...pier.into(stand.x, stand.z), 0)).toBe(0);
    expect(pier.into(stand.x, stand.z)[1]).toBeLessThan(20);
  });

  it('puts a visitor of the wharf clear of what stands in the street', () => {
    const { stand } = find("Fisherman's Wharf");
    expect(Math.hypot(stand.x - WHEEL.x, stand.z - WHEEL.z)).toBeLessThan(16);
    for (const { minX, maxX, minZ, maxZ } of streetSolids()) {
      const away = Math.hypot(
        Math.max(minX - stand.x, 0, stand.x - maxX),
        Math.max(minZ - stand.z, 0, stand.z - maxZ),
      );
      expect(away).toBeGreaterThan(0.6);
    }
  });
});
