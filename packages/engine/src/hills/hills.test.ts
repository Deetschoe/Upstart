import { existsSync, readFileSync } from 'node:fs';

import { beforeAll, describe, expect, it } from 'vitest';

import { isInside } from '../outer/areas/index.js';
import type { HeightTiles } from '../outer/height-tiles.js';
import { wholeGround } from '../outer/whole-ground.js';
import { parkBuilder } from '../park/parts.js';
import { dice } from '../places/sheet.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { mast, mastSolids, slopes, station } from './bernal.js';
import { BERNAL, isTrodden, RESERVOIR } from './hills-plan.js';
import { fenceRound, roofs, spanAt, tables, tableSolids } from './reservoir.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(name, SF))).buffer;

const run = (job: Building<void>): void => {
  while (job.next().done !== true);
};
const trianglesOf = (build: (b: PlaceBuilder) => void): number => {
  const b = parkBuilder();
  build(b);
  const { body } = b.finish();
  return (body.getIndex()?.count ?? body.getAttribute('position').count) / 3;
};

describe('Sunset Reservoir', () => {
  it('has its panels on the one roof and none over the edge', () => {
    const all = [...tables()];
    expect(all.length).toBeGreaterThan(500);
    for (const { minX, maxX, minZ, maxZ } of tableSolids()) {
      for (const x of [minX, maxX]) {
        for (const z of [minZ, maxZ]) expect(isInside(RESERVOIR.north, x, z)).toBe(true);
      }
    }
    expect(spanAt(RESERVOIR.north, 400)).toBeNull();
  });

  it('has a fence that anybody can walk through by the gate', () => {
    const solids: Blocker[] = [];
    run(fenceRound(parkBuilder(), () => RESERVOIR.roofY, solids));
    const [[ax, az], [bx, bz]] = [RESERVOIR.fence[0]!, RESERVOIR.fence[1]!];
    const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
    expect(solids).toHaveLength(RESERVOIR.fence.length - 1);
    for (const { minX, maxX, minZ, maxZ } of solids) {
      expect(x > minX - 0.6 && x < maxX + 0.6 && z > minZ - 0.6 && z < maxZ + 0.6).toBe(false);
    }
  });

  it('is cheap enough to be seen from the next hill', () => {
    expect(trianglesOf((b) => { run(roofs(b)); })).toBeLessThan(12_000); // prettier-ignore
    expect(trianglesOf((b) => { run(fenceRound(b, () => 0, [])); })).toBeLessThan(18_000); // prettier-ignore
  });
});

describe('the top of Bernal Heights', () => {
  it('has nothing standing on a path', () => {
    const solids: Blocker[] = [];
    run(slopes(parkBuilder(), () => 130, isTrodden, dice(1906), solids));
    solids.push(...mastSolids());
    for (const way of BERNAL.ways) {
      way.slice(1).forEach(([bx, bz], n) => {
        const [ax, az] = way[n]!;
        for (let share = 0; share <= 1; share += 0.05) {
          const [x, z] = [ax + (bx - ax) * share, az + (bz - az) * share];
          for (const { minX, maxX, minZ, maxZ, outline } of solids) {
            if (outline !== undefined) continue;
            expect(x > minX && x < maxX && z > minZ && z < maxZ, `${String(x)}, ${String(z)}`).toBe(false); // prettier-ignore
          }
        }
      });
    }
  });

  it('is within its budget, mast and slopes', () => {
    const rolls = dice(1906);
    expect(
      trianglesOf((b) => {
        mast(b);
        station(b);
      }),
    ).toBeLessThan(2_500);
    expect(trianglesOf((b) => { run(slopes(b, () => 0, isTrodden, rolls, [])); })).toBeLessThan(16_000); // prettier-ignore
  });
});

describe.skipIf(!existsSync(new URL('outer/index.json', SF)))('the ground they stand on', () => {
  let field: HeightTiles['field'];
  beforeAll(async () => {
    const model = await decodeSfGround(read('ground.bin'));
    ({ field } = await wholeGround(model, (name) => read(`outer/${name}`)));
  }, 60_000);

  it('is level under the roofs and the mast', () => {
    for (const { minX, maxX, minZ, maxZ } of tableSolids()) {
      const y = field.heightAt((minX + maxX) / 2, (minZ + maxZ) / 2);
      expect(Math.abs(y - RESERVOIR.roofY)).toBeLessThan(0.45);
    }
    for (const [x, z] of BERNAL.pad) {
      expect(Math.abs(field.heightAt(x, z) - BERNAL.padY)).toBeLessThan(1.2);
    }
  });

  it('makes a hill of Bernal that can be walked up from every side', () => {
    const { x, z, padY } = BERNAL;
    for (const [toX, toZ] of [[300, 3560], [760, 3990], [330, 4300], [60, 4000]] as const) {
      expect(padY - field.heightAt(toX, toZ)).toBeGreaterThan(18);
    }
    expect(field.heightAt(x, z)).toBeGreaterThan(padY - 0.5);
  }); // prettier-ignore
});
