import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { createGround } from '../airport/ground.js';
import { LAND_MAX_X, LAND_MAX_Z, GRID_X0 } from '../airport/land.js';
import { STAND_M } from '../places/doors.js';
import { PLACE_PINS } from '../places/place-pins.js';
import { landingFor } from './map-landing.js';
import { wholeGround } from '../outer/whole-ground.js';
import { decodeSfGround } from './sf-ground.js';
import { SF_STEP_M } from './sf-heightfield.js';
import {
  blockedBy,
  findDoorLanding,
  findKerbBeside,
  findLanding,
  isLanding,
  sfLandAt,
  type LandingGround,
} from './sf-landing.js';
import { withSfSea } from './sf-sea.js';
import { LANDMARKS, PARKS } from './sf-sights.js';
import { SIGHT_PINS } from './sight-pins.js';

const GROUND = new URL('../../../../content/sf/ground.bin', import.meta.url);
const OUTER = new URL('../../../../content/sf/outer/', import.meta.url);
const COMPANIES = new URL('../../../../content/companies/companies.json', import.meta.url);

/** A street along `z`, pavement at both sides, and one big house on the plot beside it. */
const street: LandingGround = {
  heightAt: (x, z) => (x > 8 && x < 40 && Math.abs(z) < 30 ? 15 : 0),
  isSea: (x) => x < -30,
  surfaceAt: (x) => (Math.abs(x) < 4 ? 'road' : Math.abs(x) < 8 ? 'pavement' : 'yard'),
  isBlocked: () => false,
};

describe('coming down somewhere', () => {
  it('stands beside the house whose roof was pointed at, and on the pavement', () => {
    const spot = findLanding(street, 12, 0);
    expect(street.surfaceAt(spot?.x ?? 0, spot?.z ?? 0)).toBe('pavement');
    expect(spot?.x).toBeGreaterThan(4);
  });

  it('comes ashore from the sea', () => {
    const spot = findLanding(street, -400, 10);
    expect(spot?.x).toBeGreaterThan(-30);
  });

  it('is not put in a wall that somebody built on the pavement', () => {
    const wall = { minX: 4, maxX: 8, minZ: -20, maxZ: 20, minY: 0, maxY: 3 };
    const isBlocked = blockedBy([wall]);
    const spot = findLanding({ ...street, isBlocked }, 6, 0);
    expect(spot).not.toBeNull();
    expect(isBlocked(spot?.x ?? 6, spot?.z ?? 0)).toBe(false);
  });

  it('comes down beside a friend and not inside them, and looks at them', () => {
    const friend = { x: 6, z: 0 };
    const isBlocked = (x: number, z: number): boolean => Math.hypot(x - 6, z) < 1.6;
    const pin = { id: 'ada', name: 'Ada', kind: 'friend', ...friend } as const;
    const spot = landingFor(pin, { ...street, isBlocked }, null);
    if (spot === null) throw new Error('There is a whole street.');
    const awayM = Math.hypot(spot.x - friend.x, spot.z - friend.z);
    expect(awayM).toBeGreaterThanOrEqual(1.6);
    expect(awayM).toBeLessThan(6);
    expect(spot.x + Math.sin(spot.headingRad) * awayM).toBeCloseTo(friend.x, 3);
    expect(spot.z + Math.cos(spot.headingRad) * awayM).toBeCloseTo(friend.z, 3);
  });

  it('looks at the door it was sent to, from outside it', () => {
    const spot = findDoorLanding(street, { x: 8, z: 0, headingRad: -Math.PI / 2 });
    // Near enough to be asked in, and not in the doorway.
    expect(spot?.x).toBeCloseTo(6.4, 1);
    expect(Math.sin(spot?.headingRad ?? 0)).toBeGreaterThan(0.9);
  });
});

/** The same numbers every time, spread like the ones of `Math.random`. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

describe.skipIf(!existsSync(GROUND))('coming down in San Francisco', async () => {
  const read = (file: URL): ArrayBuffer => new Uint8Array(readFileSync(file)).buffer;
  const model = await decodeSfGround(read(GROUND));
  const whole = await wholeGround(model, (name) => read(new URL(name, OUTER)));
  const sf = { heightfield: whole.field, isRoad: whole.isRoad };
  const field = withSfSea(sf.heightfield, sf.isRoad);
  const south = createGround();
  const surfaceAt: LandingGround['surfaceAt'] = (x, z) =>
    south.surfaceAt(x, z) ?? sfLandAt(field, sf.isRoad, x, z);
  const city: LandingGround = {
    heightAt: (x, z) => south.heightAt(x, z) ?? field.heightAt(x, z),
    isSea: (x, z) => surfaceAt(x, z) === 'sea',
    surfaceAt,
    isBlocked: () => false,
  };
  const { minX, minZ, cols, cellM } = field;
  const east = Math.max(LAND_MAX_X, minX + cols * cellM);
  const west = Math.min(GRID_X0, minX);

  it('does not take the frame round the model for land', () => {
    expect(model.heightfield.heightAt(1908, -2966)).toBeGreaterThan(5);
    expect(surfaceAt(1908, -2966)).toBe('sea');
  });

  /** Dry, off the freeway, with room to turn round, and no roof: there is a way to a street. */
  /** @param roomM Level ground on every side: elbow room, or shoulders in front of a door. */
  function expectSafe(
    spot: { readonly x: number; readonly z: number },
    from: string,
    roomM = 1.5,
  ): void {
    const { x, z } = spot;
    expect(['pavement', 'road', 'yard'], from).toContain(surfaceAt(x, z));
    const y = city.heightAt(x, z);
    for (let turn = 0; turn < 8; turn += 1) {
      const [dx, dz] = [Math.sin((turn * Math.PI) / 4), Math.cos((turn * Math.PI) / 4)];
      const rise = Math.abs(city.heightAt(x + dx * roomM, z + dz * roomM) - y);
      expect(rise, from).toBeLessThanOrEqual(SF_STEP_M);
    }
  }

  it('finds somewhere to stand from 400 places anywhere on the map', () => {
    const roll = dice(20261227);
    let faced = 0;
    for (let press = 0; press < 400; press += 1) {
      // Four in five on the city itself, which is what people point at.
      const deepest = press % 5 === 0 ? LAND_MAX_Z : minZ + field.rows * cellM;
      const x = west + roll() * (east - west);
      const z = minZ + roll() * (deepest - minZ);
      const spot = findLanding(city, x, z);
      const from = `${x.toFixed(0)}, ${z.toFixed(0)}`;
      expect(spot, from).not.toBeNull();
      if (spot === null) continue;
      expectSafe(spot, from);
      const { headingRad } = spot;
      const top = city.heightAt(spot.x, spot.z) + 1.7;
      const isWall = [2, 4, 6].some(
        (on) =>
          city.heightAt(spot.x + Math.sin(headingRad) * on, spot.z + Math.cos(headingRad) * on) >
          top,
      );
      if (isWall) faced += 1;
    }
    // Into the open, that is, but for the odd backyard with walls all round.
    expect(faced).toBeLessThan(6);
  }, 30_000);

  it('leaves the car at a kerb, and hardly ever in the picture', () => {
    const roll = dice(7);
    let kerbs = 0;
    let hides = 0;
    let blocks = 0;
    // Nearly half of it is water, with no kerb anywhere near.
    for (let press = 0; press < 340; press += 1) {
      const spot = findLanding(
        city,
        minX + roll() * (field.cols * cellM),
        minZ + roll() * (field.rows * cellM),
      );
      const kerb = spot === null ? null : findKerbBeside(field, spot, sf.isRoad);
      if (spot === null || kerb === null) continue;
      kerbs += 1;
      expect(sf.isRoad(kerb.x, kerb.z)).toBe(true);
      const [sin, cos] = [Math.sin(spot.headingRad), Math.cos(spot.headingRad)];
      const [dx, dz] = [kerb.x - spot.x, kerb.z - spot.z];
      const aheadM = dx * sin + dz * cos;
      const offM = Math.abs(dx * cos - dz * sin);
      if (aheadM < 0 && aheadM > -6 && offM < 2) hides += 1;
      if (aheadM >= 0 && aheadM < 8 && offM < 2) blocks += 1;
    }
    expect(kerbs).toBeGreaterThan(100);
    expect(hides / kerbs).toBeLessThan(0.05);
    expect(blocks / kerbs).toBeLessThan(0.05);
  }, 30_000);

  it('knows a lake from a lawn, and the lawns to be put down on in every park', () => {
    // The lagoon of the Palace of Fine Arts, on its hill.
    expect(field.isSea?.(-2500, -2700)).toBe(false);
    expect(surfaceAt(-2500, -2700)).toBe('sea');
    for (const { name, stand } of [...PARKS, ...LANDMARKS]) {
      expect(isLanding(city, stand.x, stand.z), name).toBe(true);
    }
  });

  it('comes to every place on the map, and to the outside of every door', () => {
    const { buildings } = JSON.parse(readFileSync(COMPANIES, 'utf8')) as {
      readonly buildings: readonly {
        readonly id: string;
        readonly door: { readonly x: number; readonly z: number; readonly headingRad: number };
      }[];
    };
    const doors = buildings.map(({ id, door }) => ({
      id,
      name: id,
      kind: 'company' as const,
      headingRad: door.headingRad,
      x: door.x + Math.sin(door.headingRad) * STAND_M,
      z: door.z + Math.cos(door.headingRad) * STAND_M,
    }));
    const airport = { x: 0, z: 0, headingRad: 0 };
    let asked = 0;
    for (const pin of [...doors, ...PLACE_PINS.city, ...SIGHT_PINS]) {
      const spot = landingFor(pin, city, airport);
      expect(spot, pin.id).not.toBeNull();
      // Neither stands on the model's ground. For the bridge see `bridge/bridge-plan.test.ts`.
      const isBesideModel = pin.kind === 'airport' || pin.id === 'landmark Golden Gate Bridge';
      if (spot === null || isBesideModel) continue;
      expectSafe(spot, pin.id, pin.headingRad === undefined ? 1.5 : 0.3);
      if (pin.headingRad === undefined) continue;
      expect(Math.hypot(spot.x - pin.x, spot.z - pin.z), pin.id).toBeLessThan(6);
      // Outside: on the side of the wall that the door opens to.
      const out =
        (spot.x - pin.x) * Math.sin(pin.headingRad) + (spot.z - pin.z) * Math.cos(pin.headingRad);
      expect(out, pin.id).toBeGreaterThan(0);
      if (Math.hypot(spot.x - pin.x, spot.z - pin.z) < 0.75) asked += 1;
    }
    // Nearly always so near that the prompt to go in is already there.
    expect(asked).toBeGreaterThan(doors.length * 0.85);
  }, 30_000);
});
