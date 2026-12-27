import { describe, expect, it } from 'vitest';

import { decodeSfGround, encodeSfGround, isSfGround, type SfGround } from './sf-ground.js';

/** A hillside with a sharp-edged building on it and one street across. */
function hillside(): SfGround {
  const [cols, rows, cellM, minX, minZ] = [37, 23, 2, -40, 10];
  const heightAt = (x: number, z: number): number =>
    12 + x * 0.21 - z * 0.13 + (x > 0 && x < 14 && z > 20 && z < 34 ? 31.7 : 0);
  return {
    heightfield: { heightAt, cols, rows, cellM, minX, minZ } as SfGround['heightfield'],
    isRoad: (_, z) => z > 40 && z < 48,
  };
}

describe('the ground file', () => {
  it('gives back every height to within half a step, and every road', async () => {
    const before = hillside();
    const after = await decodeSfGround((await encodeSfGround(before)).buffer);
    const { cols, rows, cellM, minX, minZ } = after.heightfield;
    expect([cols, rows, cellM, minX, minZ]).toEqual([37, 23, 2, -40, 10]);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = minX + (col + 0.5) * cellM;
        const z = minZ + (row + 0.5) * cellM;
        const out = after.heightfield.heightAt(x, z) - before.heightfield.heightAt(x, z);
        expect(Math.abs(out)).toBeLessThanOrEqual(1 / 64 + 1e-6);
        expect(after.isRoad(x, z)).toBe(before.isRoad(x, z));
      }
    }
  });

  it('is told apart from a page served in its place', async () => {
    expect(isSfGround((await encodeSfGround(hillside())).buffer)).toBe(true);
    const page = new TextEncoder().encode(`<!doctype html>${' '.repeat(200)}`);
    expect(isSfGround(page.buffer)).toBe(false);
    expect(isSfGround(new ArrayBuffer(2))).toBe(false);
  });
});
