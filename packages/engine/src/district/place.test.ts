import { describe, expect, it } from 'vitest';

import { createGround } from '../airport/ground.js';
import { resolveCarCollision } from '../vehicle/collision.js';
import { pushOut, type Blocker } from '../world/blockers.js';

import { BAKE, bakeEdgeHeight, isBeside } from './bake-edge.js';
import { buildTile, tileOrigin, TILE_COLS, TILE_ROWS } from './mesh.js';
import { buildPark, PARK_ORIGIN } from './park-mesh.js';
import {
  BENCHES, BLANKETS, clearance, COURTS, DOGS, GATES, PATHS, PLAYGROUND, TREES, VENDORS,
  wallPieces,
} from './park-plan.js'; // prettier-ignore
import { deckOf, onParklet, parklets, parkletSolids } from './parklets.js';
import { createPlace } from './place.js';
import {
  ALLEY, bareHeightAt, CROSSINGS, inPark, inRegion, kindAt, lotsOf, PARK, STREETS_EW, STREETS_NS, toPlan, toWorld,
  VALENCIA_U, yardsOf,
} from './plan.js'; // prettier-ignore

const city = createPlace(false);
const mission = createPlace(true);
const ground = createGround();

function done<T>(work: Generator<void, T>): T {
  let step = work.next();
  while (step.done !== true) step = work.next();
  return step.value;
}

describe('the plan of the south Mission', () => {
  it('goes to the world and back', () => {
    const [u, v] = toPlan(...toWorld(-431, 287));
    expect(u).toBeCloseTo(-431, 1);
    expect(v).toBeCloseTo(287, 1);
  });

  it('has the park between 18th, 20th, Church and Dolores', () => {
    const street = (name: string): number =>
      [...STREETS_NS, ...STREETS_EW].find((each) => each.name === name)?.at ?? NaN;
    expect(PARK.minU).toBeGreaterThan(street('Church'));
    expect(PARK.maxU).toBeLessThan(street('Dolores'));
    expect(PARK.minV).toBeGreaterThan(street('18th'));
    expect(PARK.maxV).toBeLessThan(street('20th'));
    // 19th stops at the park on both sides and does not run through it.
    expect(kindAt((PARK.minU + PARK.maxU) / 2, street('19th'))).toBe('park');
  });

  it("leaves something behind the houses that is nobody else's", () => {
    const yards = yardsOf();
    expect(yards.length).toBeGreaterThan(200);
    const middles = lotsOf().map(({ corners }) => [
      corners.reduce((sum, corner) => sum + corner[0], 0) / 4,
      corners.reduce((sum, corner) => sum + corner[1], 0) / 4,
    ]);
    for (const { minU, maxU, minV, maxV } of yards) {
      const inU = (part: number): number => minU + (maxU - minU) * part;
      const inV = (part: number): number => minV + (maxV - minV) * part;
      for (const [u, v] of [[0.5, 0.5], [0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]] as const) {
        expect(kindAt(inU(u), inV(v))).toBe('yard');
      } // prettier-ignore
      expect(middles.some(([u = 0, v = 0]) => u > minU && u < maxU && v > minV && v < maxV)).toBe(
        false,
      );
    }
  });

  it('puts no house on a street, in the park or into another', () => {
    const lots = lotsOf();
    expect(lots.length).toBeGreaterThan(300);
    for (const { corners } of lots) {
      const u = corners.reduce((sum, corner) => sum + corner[0], 0) / 4;
      const v = corners.reduce((sum, corner) => sum + corner[1], 0) / 4;
      for (const [cu, cv] of [...corners, [u, v] as const]) {
        expect(kindAt(cu + (u - cu) * 0.02, cv + (v - cv) * 0.02)).toBe('yard');
      }
    }
    const boxes = lots.map(({ corners }) => ({
      minU: Math.min(...corners.map(([u]) => u)),
      maxU: Math.max(...corners.map(([u]) => u)),
      minV: Math.min(...corners.map(([, v]) => v)),
      maxV: Math.max(...corners.map(([, v]) => v)),
    }));
    boxes.forEach((a, n) => {
      const hit = boxes.slice(n + 1).some(
        (b) => a.minU < b.maxU - 0.01 && a.maxU > b.minU + 0.01 && a.minV < b.maxV - 0.01 && a.maxV > b.minV + 0.01,
      ); // prettier-ignore
      expect(hit).toBe(false);
    });
  });

  it('has shops down both sides of Valencia in every block to 23rd', () => {
    const shops = lotsOf().filter((lot) => lot.street === 'Valencia' && lot.use === 'shop');
    const rows = [44, 222, 404, 585, 757, 936];
    for (let n = 0; n + 1 < rows.length; n += 1) {
      for (const side of [-1, 1]) {
        const here = shops.filter(({ corners: [a] }) => {
          if (a === undefined) return false;
          return a[1] > (rows[n] ?? 0) && a[1] < (rows[n + 1] ?? 0) && a[0] * side > 0;
        });
        expect(here.length).toBeGreaterThan(8);
      }
    }
  });
});

describe('the ground of it', () => {
  it('climbs from Dolores to the corner of 20th and Church, the way the park does', () => {
    const low = city.groundAt(...toWorld(PARK.maxU, PARK.minV));
    const high = city.groundAt(...toWorld(PARK.minU, PARK.maxV));
    expect(high - low).toBeGreaterThan(30);
    // Steep to walk up, and no cliff anywhere.
    for (let u = PARK.minU + 5; u < PARK.maxU; u += 8) {
      for (let v = PARK.minV + 5; v < PARK.maxV; v += 8) {
        const [x, z] = toWorld(u, v);
        const rise = Math.abs(city.groundAt(x + 1, z) - city.groundAt(x - 1, z)) / 2;
        const run = Math.abs(city.groundAt(x, z + 1) - city.groundAt(x, z - 1)) / 2;
        expect(Math.hypot(rise, run)).toBeLessThan(0.4);
      }
    }
  });

  it('meets the city at the model and the lattice round it without a step', () => {
    for (let x = -950; x <= -50; x += 13) {
      for (const [ax, az, bx, bz] of [
        [x, 1872.05, x, 1871.95],
        [x, 2951.9, x, 2952.1],
      ] as const) {
        const here = city.groundAt(ax, az);
        const there = ground.land.groundAt(bx, Math.max(1872, bz));
        expect(Math.abs(here - there)).toBeLessThan(0.12);
      }
    }
  });

  it('meets the baked blocks at their own height', () => {
    for (let x = BAKE.minX + 5; x < -60; x += 9) {
      expect(mission.groundAt(x, BAKE.maxZ + 0.01)).toBeCloseTo(
        bakeEdgeHeight(x, BAKE.maxZ + 0.01),
        0,
      );
    }
    expect(isBeside(-300, 1900)).toBe(false);
    expect(mission.heightAt(-300, 1900)).toBeNull();
    expect(mission.heightAt(-600, 2200)).not.toBeNull();
  });
});

describe('what is drawn and what is stood on', () => {
  for (const [name, place] of [
    ['in the city', city],
    ['beside the bake', mission],
  ] as const) {
    it(`are the same surface ${name}`, () => {
      const tops = new Map<string, number>();
      const wanted: (readonly [number, number])[] = [];
      for (let u = -580; u < 140; u += 37) {
        for (let v = 60; v < 900; v += 41) wanted.push(toWorld(u, v));
      }
      for (let tile = 0; tile < TILE_COLS * TILE_ROWS; tile += 1) {
        const { shape, farCount } = done(buildTile(place, tile));
        const geometry = shape.geometry();
        const at = geometry.getAttribute('position').array;
        expect(farCount * 3).toBeLessThan(at.length);
        const [ox, oz] = tileOrigin(tile);
        for (let n = 0; n < farCount * 3; n += 9) {
          const [ax, ay, az] = [(at[n] ?? 0) + ox, at[n + 1] ?? 0, (at[n + 2] ?? 0) + oz];
          const [bx, by, bz] = [(at[n + 3] ?? 0) + ox, at[n + 4] ?? 0, (at[n + 5] ?? 0) + oz];
          const [cx, cy, cz] = [(at[n + 6] ?? 0) + ox, at[n + 7] ?? 0, (at[n + 8] ?? 0) + oz];
          const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
          // Only what faces up is seen from above, and stood on.
          if (area >= -1e-6) continue;
          for (const [x, z] of wanted) {
            const a = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / area;
            if (a < 0) continue;
            const b = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / area;
            if (b < 0 || a + b > 1) continue;
            const y = a * ay + b * by + (1 - a - b) * cy;
            const key = `${String(x)} ${String(z)}`;
            const stood = place.heightAt(x, z);
            // A roof is somebody else's floor.
            if (stood === null || y > stood + 2) continue;
            tops.set(key, Math.max(tops.get(key) ?? -Infinity, y));
          }
        }
        geometry.dispose();
      }
      let seen = 0;
      for (const [x, z] of wanted) {
        const stood = place.heightAt(x, z);
        const top = tops.get(`${String(x)} ${String(z)}`);
        if (stood === null || !place.isHere(x, z)) continue;
        expect(top, `${String(x)} ${String(z)}`).toBeDefined();
        expect(Math.abs((top ?? 0) - stood), `${String(x)} ${String(z)}`).toBeLessThan(0.16);
        seen += 1;
      }
      expect(seen).toBeGreaterThan(200);
    });
  }

  it('keeps the park inside its budget and its people on the grass', () => {
    const { shape, farCount } = done(buildPark(city));
    expect(shape.vertices / 3).toBeLessThan(40_000);
    expect(farCount).toBeLessThan(shape.vertices);
    expect(PARK_ORIGIN[0]).toBeLessThan(-600);
    for (const { u, v } of [...BLANKETS, ...DOGS, ...TREES]) {
      expect(clearance(u, v)).toBeGreaterThan(0.9);
      expect(inPark(u, v)).toBe(true);
    }
    for (const { u, v } of [...BENCHES, ...VENDORS]) expect(inPark(u, v)).toBe(true);
    expect(BLANKETS.length).toBeGreaterThan(30);
  });

  it('leaves its streets to the real ones past its own ground', () => {
    const [x, z] = toWorld(-195, 1095);
    expect(inRegion(x, z)).toBe(false);
    expect(city.heightAt(x, z)).toBeNull();
  });
});

/** Whether somebody so wide would be pushed out of a place. */
function at(u: number, v: number, radius = 0.35): boolean {
  const found: Parameters<typeof city.collect>[3] = [];
  const [x, z] = toWorld(u, v);
  city.collect(x, z, radius + 1, found);
  return found.some((box) => pushOut(x, z, radius, box) !== null);
}

describe('what is solid', () => {
  it('pushes out of a house by the wall that is nearest, and so has its outside outside', () => {
    for (const house of city.houses.slice(0, 60)) {
      const [a, b] = house.corners;
      if (a === undefined || b === undefined) continue;
      const wide = Math.hypot(b[0] - a[0], b[1] - a[1]);
      // A step in from the middle of the front, which is on the left going from `a` to `b`.
      const [nx, nz] = [(b[1] - a[1]) / wide, -(b[0] - a[0]) / wide];
      const x = (a[0] + b[0]) / 2 - nx * 0.2;
      const z = (a[1] + b[1]) / 2 - nz * 0.2;
      const push = pushOut(x, z, 0.35, house.blocker);
      expect(push).not.toBeNull();
      expect((push?.x ?? 0) * nx + (push?.z ?? 0) * nz).toBeGreaterThan(0.5);
    }
  });

  it('lets a person in at every gate and a car at none', () => {
    expect(GATES.length).toBeGreaterThan(8);
    for (const [u, v] of GATES) {
      const across = Math.abs(u - PARK.minU) < 0.5 || Math.abs(u - PARK.maxU) < 0.5;
      const free = (off: number, radius: number): boolean =>
        ![-1.5, -0.5, 0, 0.5, 1.5].some((step) =>
          across ? at(u + step, v + off, radius) : at(u + off, v + step, radius),
        );
      expect(free(0, 0.35)).toBe(true);
      expect([-1.4, -0.7, 0, 0.7, 1.4].some((off) => free(off, 0.95))).toBe(false);
    }
  });

  it('leaves every path, crossing and carriageway open', () => {
    for (const { points } of PATHS) {
      for (let n = 0; n + 1 < points.length; n += 1) {
        const [a, b] = [points[n], points[n + 1]];
        if (a === undefined || b === undefined) continue;
        const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
        for (let k = 0; k <= steps; k += 1) {
          const u = a[0] + ((b[0] - a[0]) * k) / steps;
          const v = a[1] + ((b[1] - a[1]) * k) / steps;
          expect(at(u, v), `${String(u)} ${String(v)}`).toBe(false);
        }
      }
    }
    for (const { ns, ew } of CROSSINGS) expect(at(ns.at, ew.at, 3)).toBe(false);
    for (let v = 60; v < 900; v += 3) expect(at(VALENCIA_U + 1.8, v, 1.4)).toBe(false);
    for (const { u, v } of COURTS) expect(at(u + 3, v + 3)).toBe(false);
    expect(at(PLAYGROUND.u, PLAYGROUND.v + 14)).toBe(false);
  });
});

describe('the last blocks of the city model', () => {
  it('get houses on the frontages it left bare, and only in the city', () => {
    const north = (place: typeof city): number =>
      place.houses.filter(({ corners }) => corners.every(([, z]) => z < 1872)).length;
    expect(north(city)).toBeGreaterThan(15);
    expect(north(mission)).toBe(0);
    for (const { lot, floorY, baseY } of city.houses) {
      const heights = lot.corners.map(([u, v]) => bareHeightAt(u, v));
      if (heights.some((y) => y === null)) continue;
      // Set into the hill all round, and no further out of it than a doorstep.
      for (const y of heights) {
        expect(baseY).toBeLessThan(y ?? 0);
        expect(Math.abs(floorY - (y ?? 0))).toBeLessThan(1.6);
      }
    }
  });

  it('keep their pavements and roads free', () => {
    for (let v = -130; v < 40; v += 4) {
      for (const u of [-606, -403, -389, -203, -187, -9.5, 0, 9.5]) {
        expect(at(u, v), `${String(u)} ${String(v)}`).toBe(false);
      }
    }
  });
});

describe('the painted lane', () => {
  it('has a house against it on either side, all the way in', () => {
    for (const side of [-1, 1]) {
      const v = ALLEY.v + side * (ALLEY.half + 0.6);
      for (let u = ALLEY.minU + 2; u < 30; u += 3) expect(at(u, v)).toBe(true);
    }
    for (let u = ALLEY.minU; u < ALLEY.maxU; u += 2) expect(at(u, ALLEY.v)).toBe(false);
  });
});

describe('the parklets of Valencia', () => {
  it('stand at the kerb, away from the corners, and are open to the pavement', () => {
    expect(parklets().length).toBeGreaterThan(8);
    for (const { v, side } of parklets()) {
      for (const { ns, ew } of CROSSINGS) {
        if (ns.at === VALENCIA_U) expect(Math.abs(ew.at - v)).toBeGreaterThan(20);
      }
      expect(onParklet(side * 6.2, v)).toBe(true);
      expect(onParklet(side * 4.5, v)).toBe(false);
      expect(onParklet(side * 8, v)).toBe(false);
      for (const corner of deckOf({ v, side, seed: 0 })) {
        expect(kindAt(toPlan(...corner)[0] * 0.999, v)).toBe('road');
      }
    }
    const solids = parkletSolids(() => 0);
    const [first] = parklets();
    if (first === undefined) return;
    const hit = (u: number): boolean => {
      const [x, z] = toWorld(u, first.v);
      return solids.some((box) => pushOut(x, z, 0.3, box) !== null);
    };
    expect(hit(first.side * 5.3)).toBe(true);
    expect(hit(first.side * 7.3)).toBe(false);
  });
});

describe('the wall round Dolores Park', () => {
  it('is in the way everywhere, and nowhere higher than a jump on the spot', () => {
    let tried = 0;
    for (const { from, to } of wallPieces()) {
      for (const t of [0.02, 0.25, 0.5, 0.75, 0.98]) {
        const [x, z] = toWorld(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t);
        const near: Blocker[] = [];
        city.collect(x, z, 4, near);
        const stops = near.filter((one) => pushOut(x, z, 0.05, one) !== null);
        expect(stops.length).toBeGreaterThan(0);
        for (const one of stops) expect(one.maxY - city.groundAt(x, z)).toBeLessThan(0.65);
        tried += 1;
      }
    }
    expect(tried).toBeGreaterThan(200);
  });

  it('stops a car driven straight at it, at a hundred kilometres an hour and thirty frames a second', () => {
    const car = { halfWidthM: 0.9, halfLengthM: 2.2 };
    for (const { from, to } of wallPieces()) {
      const [x, z] = toWorld((from[0] + to[0]) / 2, (from[1] + to[1]) / 2);
      const [cx, cz] = toWorld((PARK.minU + PARK.maxU) / 2, (PARK.minV + PARK.maxV) / 2);
      const along = Math.abs(from[0] - to[0]) > Math.abs(from[1] - to[1]);
      const headingRad = along ? (cz > z ? 0 : Math.PI) : cx > x ? Math.PI / 2 : -Math.PI / 2;
      for (const speed of [4, 12, 20, 28]) {
        const near: Blocker[] = [];
        city.collect(x, z, 40, near);
        const walls = near.filter((one) => pushOut(x, z, 12, one) !== null);
        let pose = {
          x: x - Math.sin(headingRad) * 8, z: z - Math.cos(headingRad) * 8, headingRad, speedMps: speed,
        }; // prettier-ignore
        for (let n = 0; n < 90; n += 1) {
          const step = pose.speedMps / 30;
          const next = {
            ...pose, x: pose.x + Math.sin(headingRad) * step, z: pose.z + Math.cos(headingRad) * step,
          }; // prettier-ignore
          pose = { ...pose, ...resolveCarCollision(next, car, walls), headingRad, speedMps: speed };
        }
        expect(inPark(...toPlan(pose.x, pose.z)), `${String(speed)} m/s`).toBe(false);
      }
    }
  });
});
