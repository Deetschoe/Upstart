import { existsSync, readFileSync } from 'node:fs';

import { beforeAll, describe, expect, it } from 'vitest';

import type { HeightTiles } from '../outer/height-tiles.js';
import { isInside } from '../outer/areas/index.js';
import { wholeGround } from '../outer/whole-ground.js';
import { parkBuilder } from '../park/parts.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { bareSlope, cross, overlook, tankRing } from './heights.js';
import { awayFromLine, BOWLS, DAVIDSON, GLEN, KITE_HILL, PORT_EDGE, TANK_HILL, TWIN_PEAKS } from './heights-plan.js'; // prettier-ignore
import { portEdge, wharfFloorAt } from './port-edge.js';
import { deckAt, inBowlM, skatepark } from './skatepark.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(name, SF))).buffer;
const nowhere = (): boolean => false;
const flat = (): number => 100;

const run = (job: Building<void>): void => {
  while (job.next().done !== true);
};
const trianglesOf = (build: (b: PlaceBuilder) => void): number => {
  const b = parkBuilder();
  build(b);
  const { body } = b.finish();
  return (body.getIndex()?.count ?? body.getAttribute('position').count) / 3;
};

describe('the bare hills', () => {
  it('have no rock on a path', () => {
    for (const hill of [TWIN_PEAKS, TANK_HILL, KITE_HILL, GLEN]) {
      const solids: Blocker[] = [];
      run(bareSlope(parkBuilder(), hill, flat, nowhere, dice(1957), solids));
      expect(solids.length).toBeGreaterThan(5);
      for (const { minX, maxX, minZ, maxZ } of solids) {
        for (const way of hill.ways) {
          const away = awayFromLine(way, (minX + maxX) / 2, (minZ + maxZ) / 2);
          expect(away).toBeGreaterThan(Math.max(maxX - minX, maxZ - minZ) / 2);
        }
      }
    }
  });

  it('leave out what would stand on a street', () => {
    const solids: Blocker[] = [];
    const everywhere = (): boolean => true;
    run(bareSlope(parkBuilder(), TWIN_PEAKS, flat, everywhere, dice(1957), solids));
    expect(solids).toEqual([]);
  });

  it('are within their budgets', () => {
    const slope = (hill: Parameters<typeof bareSlope>[1]) =>
      trianglesOf((b) => { run(bareSlope(b, hill, flat, nowhere, dice(1957), [])); }); // prettier-ignore
    expect(slope(TWIN_PEAKS)).toBeLessThan(11_000);
    expect(slope(TANK_HILL)).toBeLessThan(3_000);
    expect(slope(KITE_HILL)).toBeLessThan(4_000);
    expect(slope(GLEN)).toBeLessThan(6_000);
    expect(trianglesOf((b) => { overlook(b, flat, []); })).toBeLessThan(500); // prettier-ignore
    expect(trianglesOf((b) => { cross(b, []); })).toBeLessThan(100); // prettier-ignore
    expect(trianglesOf((b) => { tankRing(b, flat); })).toBeLessThan(400); // prettier-ignore
  });
});

describe('the bowls of Potrero del Sol', () => {
  const [minX, maxX] = [1198, 1252];
  const [minZ, maxZ] = [3147, 3202];

  it('are a floor that begins level with the lawn and can be walked up to and down into', () => {
    let deepest = 0;
    for (let x = minX; x < maxX; x += 0.5) {
      for (let z = minZ; z < maxZ; z += 0.5) {
        const here = deckAt(x, z);
        for (const [dx, dz] of [[0.25, 0], [0, 0.25]] as const) {
          const next = deckAt(x + dx, z + dz);
          if (here === null || next === null) {
            expect(Math.max(here ?? 0, next ?? 0)).toBeLessThan(0.15);
          } else expect(Math.abs(here - next)).toBeLessThan(0.75);
        }
        deepest = Math.max(deepest, inBowlM(x, z));
      }
    }
    expect(deepest).toBeGreaterThan(5);
  }); // prettier-ignore

  it('keep every hole inside the concrete', () => {
    for (let x = minX - 5; x < maxX + 5; x += 1)
      for (let z = minZ - 5; z < maxZ + 5; z += 1)
        if (inBowlM(x, z) > 0) expect(isInside(BOWLS.pad, x, z), `${x}, ${z}`).toBe(true);
  });

  it('cost no more than a house', () => {
    expect(trianglesOf((b) => { run(skatepark(b, flat, [])); })).toBeLessThan(12_000); // prettier-ignore
  });
});

describe('the edge of the port', () => {
  const solids: Blocker[] = [];
  const triangles = trianglesOf((b) => { run(portEdge(b, () => 3.4, dice(1941), solids)); }); // prettier-ignore

  const wharves = PORT_EDGE.wharves.map((levels) => [levels[0]![0], levels.at(-1)![0]] as const);

  it('lets nobody walk out over the water', () => {
    for (const [from, to] of [...wharves, ...PORT_EDGE.banks])
      for (let z = from + 0.5; z < to; z += 0.5)
        expect(solids.some((s) => s.minZ <= z && s.maxZ >= z && s.maxX > PORT_EDGE.x + 1 && s.maxY > 3.4), `z ${z}`).toBe(true);
  }); // prettier-ignore

  it('is within its budget', () => {
    expect(triangles).toBeLessThan(26_000);
  });
});

describe.skipIf(!existsSync(new URL('outer/index.json', SF)))('the ground they stand on', () => {
  let field: HeightTiles['field'];
  beforeAll(async () => {
    const model = await decodeSfGround(read('ground.bin'));
    ({ field } = await wholeGround(model, (name) => read(`outer/${name}`)));
  }, 60_000);

  it('is where the cross was told it is', () => {
    const { x, z, y } = DAVIDSON;
    for (const [dx, dz] of [[0, 0], [3.5, 3.5], [-3.5, 3.5], [3.5, -3.5], [-3.5, -3.5]] as const) {
      expect(Math.abs(field.heightAt(x + dx, z + dz) - y)).toBeLessThan(1);
    }
  }); // prettier-ignore

  it('falls away under the wall of Christmas Tree Point', () => {
    const { overlook: wall } = TWIN_PEAKS;
    const [x, z] = wall[Math.floor(wall.length / 2)]!;
    expect(field.heightAt(x, z) - field.heightAt(x + 12, z - 45)).toBeGreaterThan(8);
  });

  it('goes on as a wharf by the port, without a step', () => {
    const { x, wharves } = PORT_EDGE;
    let checked = 0;
    for (const levels of wharves)
      for (let z = levels[0]![0]; z <= levels.at(-1)![0]; z += 4) {
        const land = field.heightAt(x - 0.7, z);
        // One shed stands on the line, and the survey has its roof.
        if (land > 8) continue;
        checked += 1;
        expect(Math.abs(land - wharfFloorAt(x + 6, z)!), `z ${z}`).toBeLessThan(0.45);
      }
    expect(checked).toBeGreaterThan(90);
  });
});
