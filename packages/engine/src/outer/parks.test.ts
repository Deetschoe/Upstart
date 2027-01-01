import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { fogRoundAt } from '../bay/fog.js';
import { isInRing } from '../ui/map-view.js';
import { decodeFurniture } from '../world/sf-furniture.js';
import { isOnTar } from '../world/sf-furniture-plan.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { SF_STEP_M } from '../world/sf-heightfield.js';
import { LANDMARKS } from '../world/sf-sights.js';
import type { OuterIndex } from './city.js';
import { DISTRICT_BOX, isInBox, MODEL_BOX, squareAt, squareName } from './ground.js';
import { ALL_PARKS, isInAPark, OUTER_PARKS } from './parks.js';
import { coarseHeight } from './height-tiles.js';
import { wholeGround } from './whole-ground.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(name, SF))).buffer;

/** Over the water by more than the waves reach. */
const DRY_M = 0.5;
/** Places are rounded in the file, and may fall just over a corner of the kerb: looked for all round. */
const CORNERS = [-1, 1].flatMap((x) => [-1, 1].map((z) => [x, z] as const));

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

  it('are found in the same places by their boxes as by all of their corners', () => {
    const wrong: string[] = [];
    let found = 0;
    for (let x = -9000; x <= 5000; x += 47) {
      for (let z = -5000; z <= 9000; z += 47) {
        const is = ALL_PARKS.some(({ outlines }) => outlines.some((ring) => isInRing(ring, x, z)));
        if (is) found += 1;
        if (is !== isInAPark(x, z)) wrong.push(`${String(x)},${String(z)}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(found).toBeGreaterThan(1000);
  });
});

/** Air that one still sees a street's end through. */
const CLEAR = 0.05;

describe('every park there is to be put down in', () => {
  it('is on land that is built, with nobody standing in the haze at the end of it', () => {
    const { squares } = JSON.parse(
      new TextDecoder().decode(read('outer/index.json')),
    ) as unknown as OuterIndex;
    for (const { name, stand, x, z } of ALL_PARKS) {
      for (const at of [stand, { x, z }]) {
        const isThere =
          isInBox(MODEL_BOX, at.x, at.z) ||
          isInBox(DISTRICT_BOX, at.x, at.z) ||
          squares[squareName(squareAt(at.x, at.z))] !== undefined;
        expect(isThere, name).toBe(true);
        expect(fogRoundAt(at.x, 0, at.z), name).toBeLessThan(CLEAR);
      }
    }
  });
});

describe.skipIf(!existsSync(new URL('outer/index.json', SF)))('where they are seen from', () => {
  it('is dry, level enough to walk on, and neither in the road nor on a roof', async () => {
    const model = await decodeSfGround(read('ground.bin'));
    const { field, isRoad } = await wholeGround(model, (name) => read(`outer/${name}`));
    const index = JSON.parse(
      new TextDecoder().decode(read('outer/index.json')),
    ) as unknown as OuterIndex;
    const packed = new Blob([read('outer/coarse.bin')]).stream();
    const heights = new Int16Array(
      await new Response(packed.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
    );
    for (const { name, stand } of OUTER_PARKS) {
      const lies = coarseHeight({ ...index.coarse, heights }, stand.x, stand.z);
      expect(field.heightAt(stand.x, stand.z) - lies, name).toBeLessThan(2);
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

describe.skipIf(!existsSync(new URL('outer/index.json', SF)))(
  'the trees, lamps and benches',
  () => {
    it('stand beside the roads through the parks and never in them', async () => {
      const model = await decodeSfGround(read('ground.bin'));
      const { isRoad } = await wholeGround(model, (name) => read(`outer/${name}`));
      const inTheRoad: string[] = [];
      for (const file of ['furniture.bin', 'outer/furniture.bin']) {
        const { x, z } = await decodeFurniture(read(file));
        x.forEach((east, i) => {
          const south = z[i] ?? 0;
          if (!isOnTar(isRoad, east, south) || !isInAPark(east, south)) return;
          if (!CORNERS.every(([dx, dz]) => isOnTar(isRoad, east + dx * 0.4, south + dz * 0.4)))
            return;
          inTheRoad.push(`${file} ${east.toFixed(0)}, ${south.toFixed(0)}`);
        });
      }
      expect(inTheRoad).toEqual([]);
    });
  },
);
