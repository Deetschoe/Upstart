import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { wholeGround } from '../outer/whole-ground.js';
import { decodeSfGround } from '../world/sf-ground.js';
import { SHORE_ROCKS } from './shore-rocks.js';

const SF = new URL('../../../../content/sf/', import.meta.url);
const read = (name: string): ArrayBuffer => new Uint8Array(readFileSync(new URL(name, SF))).buffer;

describe('the rocks along the shore', async () => {
  const { field } = await wholeGround(await decodeSfGround(read('ground.bin')), (name) =>
    read(`outer/${name}`),
  );

  it('lie in the water, close to the land', () => {
    for (const [x, z] of SHORE_ROCKS) {
      expect(field.heightAt(x, z), `${x}, ${z}`).toBeLessThan(0.6);
      const round = Array.from({ length: 12 }, (_, n) =>
        field.heightAt(x + 8 * Math.sin(n / 1.91), z + 8 * Math.cos(n / 1.91)),
      );
      expect(Math.max(...round), `${x}, ${z}`).toBeGreaterThan(0.6);
    }
  });
});
