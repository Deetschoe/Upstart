import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { isInRing } from '../ui/map-view.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { SF_STEP_M } from '../world/sf-heightfield.js';
import { LANDMARKS } from '../world/sf-sights.js';
import { ALL_PARKS, OUTER_PARKS } from './parks.js';
import { wholeGround } from './whole-ground.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(name, SF))).buffer;

/** Over the water by more than the waves reach. */
const DRY_M = 0.5;

describe('the parks round the model', () => {
  it('are stood in, and pinned in, and each of them is there once', () => {
    for (const { name, outlines, stand, x, z } of OUTER_PARKS) {
      expect(
        outlines.some((ring) => isInRing(ring, stand.x, stand.z)),
        name,
      ).toBe(true);
      expect(
        outlines.some((ring) => isInRing(ring, x, z)),
        name,
      ).toBe(true);
    }
    const ids = [...ALL_PARKS, ...LANDMARKS].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe.skipIf(!existsSync(new URL('outer/index.json', SF)))('where they are seen from', () => {
  it('is dry, level enough to walk on, and not in the road', async () => {
    const model = await decodeSfGround(read('ground.bin'));
    const { field, isRoad } = await wholeGround(model, (name) => read(`outer/${name}`));
    for (const { name, stand } of OUTER_PARKS) {
      expect(isRoad(stand.x, stand.z), name).toBe(false);
      const y = field.heightAt(stand.x, stand.z);
      expect(y, name).toBeGreaterThan(DRY_M);
      for (let turn = 0; turn < 8; turn += 1) {
        const [dx, dz] = [Math.sin((turn * Math.PI) / 4), Math.cos((turn * Math.PI) / 4)];
        const rise = Math.abs(field.heightAt(stand.x + dx * 1.5, stand.z + dz * 1.5) - y);
        expect(rise, name).toBeLessThan(SF_STEP_M);
      }
    }
  });
});
