import { existsSync, readFileSync } from 'node:fs';

import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { wholeGround } from '../outer/whole-ground.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from '../sights/scene.js';
import { pushOut } from '../world/blockers.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { SIGHT_PINS } from '../world/sight-pins.js';
import { LAKE_Y, PARK_OWNS } from './park-plan.js';
import { PARK_SITES } from './places.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(name, SF))).buffer;
/** Room for somebody to turn round in. */
const ROOM_M = 0.5;
/** More than this in a step and a half is a wall or a ditch, and not a slope. */
const STEEP_M = 0.7;

function run<T>(building: Building<T>): T {
  for (;;) {
    const { done, value } = building.next();
    if (done === true) return value;
  }
}

describe('the great places of the park on the map', () => {
  it('are pins, each of them once', () => {
    expect(PARK_OWNS.places.length).toBeGreaterThan(15);
    for (const { name } of PARK_OWNS.places)
      expect(SIGHT_PINS.filter((pin) => pin.name === name)).toHaveLength(1);
  });
});

describe.skipIf(!existsSync(new URL('outer/index.json', SF)))('where they are seen from', () => {
  it('is dry, level, off the road and clear of what stands there', async () => {
    const model = await decodeSfGround(read('ground.bin'));
    const { field, isRoad } = await wholeGround(model, (name) => read(`outer/${name}`));
    const paint = new MeshBasicMaterial();
    const host = {
      groundAt: (x: number, z: number) => field.heightAt(x, z),
      streetAt: (x: number, z: number) => field.heightAt(x, z),
      isRoad: () => false,
      materials: { get: () => paint },
      mixer: { cueLoop: () => null },
    } as unknown as WorldHost;
    const tools = { toss: () => undefined, moveTo: () => undefined, isMusic: () => false };
    const solids = PARK_SITES.flatMap((site) => run(site.build(host, tools)).solids ?? []);
    const wrong: string[] = [];
    for (const { name, stand } of PARK_OWNS.places) {
      if (stand === undefined) throw new Error(`nowhere to stand at ${name}`);
      const { x, z } = stand;
      const y = field.heightAt(x, z);
      if (isRoad(x, z)) wrong.push(`${name} in the road`);
      // Within the shore of the lake its bed is under this.
      if (name.includes('Heron') && y < LAKE_Y + 0.05) wrong.push(`${name} in the lake`);
      for (let turn = 0; turn < 8; turn += 1) {
        const [dx, dz] = [Math.sin((turn * Math.PI) / 4), Math.cos((turn * Math.PI) / 4)];
        const rise = Math.abs(field.heightAt(x + dx * 1.5, z + dz * 1.5) - y);
        if (rise > STEEP_M) wrong.push(`${name} on a slope of ${rise.toFixed(2)}`);
      }
      for (const solid of solids)
        if (solid.maxY > y + 0.4 && pushOut(x, z, ROOM_M, solid) !== null)
          wrong.push(`${name} against something`);
    }
    expect(wrong).toEqual([]);
  });
});
