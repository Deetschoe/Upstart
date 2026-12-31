import { existsSync, readFileSync } from 'node:fs';

import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { wholeGround } from '../outer/whole-ground.js';
import { parkBuilder } from '../park/parts.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { Building } from '../sights/scene.js';
import { layOut, type Laid } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { boxBlock } from './boxes.js';
import { cargoRail } from './cargo-rail.js';
import { quay } from './cranes.js';
import {
  along,
  BLOCK_M,
  BLOCKS_80,
  BLOCKS_90,
  FENCE,
  HEAPS,
  HOME,
  KNOWN_80,
  KNOWN_90,
  KNOWN_96,
  KNOWN_RAIL,
  lengthOf,
  MASTS,
  PIER_80,
  PIER_90,
  PIER_96,
  RAILS,
  SHIP,
  SILOS,
  SLAB_90,
  SLAB_96,
  TRUCKS_80,
  TRUCKS_90,
  TRUCKS_96,
  type Yard,
} from './port-plan.js';
import { gate, heaps, home, lorries, masts, silos, wheel } from './yard.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(name, SF))).buffer;
const flat = (): number => 3;
const laid = ({ x, z, yawRad }: Yard): Laid => layOut({ x, y: 0, z }, yawRad);

const trianglesOf = (build: (b: PlaceBuilder) => void): number => {
  const b = parkBuilder();
  build(b);
  const { body } = b.finish();
  return (body.getIndex()?.count ?? body.getAttribute('position').count) / 3;
};
const run = (job: Building<void>): void => {
  while (job.next().done !== true);
};

/** Half its length and half its width, on the axes of its yard. */
type Rect = readonly [x: number, z: number, halfX: number, halfZ: number];
const block = ([x, z]: readonly number[]): Rect => [x!, z!, BLOCK_M.long / 2, BLOCK_M.wide / 2];
const truck = ([x, z, turn]: readonly number[]): Rect =>
  Math.abs(Math.sin(turn!)) > 0.7 ? [x!, z!, 9, 1.6] : [x!, z!, 2.4, 9];
const spot = ([x, z]: readonly number[], half: number): Rect => [x!, z!, half, half];

const YARDS: readonly (readonly [string, Yard, readonly Rect[]])[] = [
  ['Pier 80', PIER_80, [...BLOCKS_80.map(block), ...TRUCKS_80.map(truck), ...MASTS.map((at) => spot(at, 0.6)), [HOME.x - 1, HOME.z, 7, 2.5]]], // prettier-ignore
  ['Pier 90', PIER_90, [...BLOCKS_90.map(block), ...TRUCKS_90.map(truck), ...SILOS.map((at) => spot(at, 3.6))]], // prettier-ignore
  ['Pier 96', PIER_96, [...TRUCKS_96.map(truck), ...HEAPS.map(([x, z, wide]) => spot([x, z], wide * 0.8))]], // prettier-ignore
];

describe('the port', () => {
  it.each(YARDS)('leaves room between the things in %s', (_, __, all) => {
    all.forEach(([x, z, w, d], n) => {
      for (const [ox, oz, ow, od] of all.slice(n + 1))
        expect(Math.max(Math.abs(x - ox) - w - ow, Math.abs(z - oz) - d - od)).toBeGreaterThan(0);
    });
  });

  it('keeps what stands on new tar on it', () => {
    for (const [slab, [, , all]] of [[SLAB_90, YARDS[1]!], [SLAB_96, YARDS[2]!]] as const)
      for (const [x, z, w, d] of all) {
        expect(x - w).toBeGreaterThan(slab[0]);
        expect(z - d).toBeGreaterThan(slab[1]);
        expect(x + w).toBeLessThan(slab[2]);
        expect(z + d).toBeLessThan(slab[3]);
      }
  }); // prettier-ignore

  it('turns every face of a wheel outwards', () => {
    for (const side of [1, -1] as const) {
      const b = parkBuilder();
      wheel(b, 0, 0, 0, 0.5, 0.4, side);
      const at = b.finish().body.getAttribute('position');
      for (let n = 0; n < at.count; n += 3) {
        const [p, q, r] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(at, n + k));
        const middle = p!.clone().add(q!).add(r!).divideScalar(3);
        expect(q!.sub(p!).cross(r!.sub(p!)).dot(middle)).toBeGreaterThan(0);
      }
    }
  });

  it('can be walked into by the gate', () => {
    const solids: Blocker[] = [];
    gate(parkBuilder(), flat, solids);
    for (let x = 3400; x < 3425; x += 0.5)
      for (const z of [3176, 3180, 3184, 3188])
        for (const { minX, maxX, minZ, maxZ } of solids)
          expect(x > minX - 0.4 && x < maxX + 0.4 && z > minZ - 0.4 && z < maxZ + 0.4).toBe(false);
  });

  it('is within its budgets', () => {
    const [p80, p90, p96] = [laid(PIER_80), laid(PIER_90), laid(PIER_96)];
    const stacks = (b: PlaceBuilder): void => {
      const roll = dice(1956);
      for (const each of BLOCKS_80) boxBlock(b, p80, each, roll, [], 4);
    };
    expect(trianglesOf((b) => { run(quay(b, p80, dice(1967), [])); })).toBeLessThan(9_000);
    expect(trianglesOf(stacks)).toBeLessThan(36_000);
    expect(trianglesOf((b) => { gate(b, flat, []); })).toBeLessThan(4_000);
    expect(trianglesOf((b) => {
      lorries(b, p80, flat, TRUCKS_80, []);
      masts(b, p80, flat, []);
      home(b, p80, flat, []);
    })).toBeLessThan(9_000);
    expect(trianglesOf((b) => { silos(b, p90, flat, []); })).toBeLessThan(2_500);
    expect(trianglesOf((b) => { heaps(b, p96, flat, dice(1971), []); })).toBeLessThan(400);
    expect(trianglesOf((b) => { run(cargoRail(b, flat, [])); })).toBeLessThan(14_000);
  }); // prettier-ignore
});

describe.skipIf(!existsSync(new URL('outer/index.json', SF)))('the port on its ground', () => {
  let heightAt: (x: number, z: number) => number;
  let isRoad: (x: number, z: number) => boolean;
  beforeAll(async () => {
    const whole = await wholeGround(await decodeSfGround(read('ground.bin')), (name) =>
      read(`outer/${name}`),
    );
    ({ isRoad } = whole);
    heightAt = (x, z) => whole.field.heightAt(x, z);
  }, 60_000);

  it('sets the containers on the tar, to half a metre', () => {
    for (const [yard, all] of [[PIER_80, BLOCKS_80], [PIER_90, BLOCKS_90]] as const) {
      const { out } = laid(yard);
      for (const [x, z, west, east] of all)
        for (const [side, y] of [[-1, west], [1, east]] as const)
          expect(Math.abs(heightAt(...out(x + (side * BLOCK_M.long) / 2, z)) - y)).toBeLessThan(0.5);
    }
  }); // prettier-ignore

  it('stands on dry open land, off the streets and clear of the houses', () => {
    for (const [, yard, all] of YARDS) {
      const { out } = laid(yard);
      for (const [x, z, w, d] of all) {
        const heights = [[-w, -d], [w, -d], [0, 0], [-w, d], [w, d]].map(([dx, dz]) => {
          const at = out(x + dx!, z + dz!);
          expect(isRoad(...at)).toBe(false);
          return heightAt(...at);
        });
        expect(Math.min(...heights)).toBeGreaterThan(0.3);
        expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(4.5);
      }
    }
    for (const line of [FENCE.south, FENCE.north])
      for (let m = 0; m <= lengthOf(line); m += 1) {
        const { x, z } = along(line, m);
        expect(isRoad(x, z)).toBe(false);
        expect(heightAt(x, z)).toBeLessThan(5);
      }
  }); // prettier-ignore

  it('lays the rails beside Cargo Way, never steep', () => {
    let before = heightAt(...RAILS[0]!);
    for (let m = 0; m <= lengthOf(RAILS); m += 5) {
      const { x, z } = along(RAILS, m);
      expect(isRoad(x, z)).toBe(false);
      expect(Math.abs(heightAt(x, z) - before)).toBeLessThan(0.5);
      before = heightAt(x, z);
    }
  });

  it('has the ship afloat', () => {
    const { out } = laid(PIER_80);
    for (let on = -SHIP.longM / 2; on <= SHIP.longM / 2; on += 4)
      for (const off of [0, SHIP.wideM / 2])
        expect(heightAt(...out(SHIP.x + on, SHIP.z + off))).toBeLessThan(0.3);
  });

  it('knows by roofs when the fine ground has come', () => {
    for (const [x, z, y] of [...KNOWN_80, ...KNOWN_90, ...KNOWN_96, ...KNOWN_RAIL])
      expect(heightAt(x, z)).toBeCloseTo(y, 1);
  });
});
