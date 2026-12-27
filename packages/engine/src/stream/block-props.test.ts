import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { BLOCK_PROPS, paintPalette } from './block-props.js';

interface Expected {
  readonly heightM: number;
  /** Half the footprint of the model each replaces, measured from its GLB. */
  readonly half: readonly [x: number, z: number];
  readonly triangles: number;
}

const EXPECTED: Readonly<Record<string, Expected>> = {
  mdl_blockparklet: { heightM: 1, half: [0.56, 0.72], triangles: 700 },
  mdl_blockstreettree: { heightM: 8, half: [3, 3], triangles: 1200 },
  mdl_blockparkingmeter: { heightM: 1.5, half: [0.18, 0.17], triangles: 200 },
  mdl_blocknewspaperbox: { heightM: 1.15, half: [0.36, 0.37], triangles: 200 },
  mdl_blocksftrashcan: { heightM: 1.1, half: [0.36, 0.36], triangles: 400 },
  mdl_blockutilitybox: { heightM: 1.4, half: [0.79, 0.35], triangles: 200 },
  mdl_blockbikerack: { heightM: 0.85, half: [0.45, 0.1], triangles: 250 },
  mdl_blockfirehydrant: { heightM: 0.75, half: [0.25, 0.25], triangles: 400 },
  mdl_blockcitybike: { heightM: 1.05, half: [0.29, 0.78], triangles: 1000 },
};

describe('BLOCK_PROPS', () => {
  it.each(Object.entries(EXPECTED))(
    '%s stands at its height, inside the old footprint',
    (id, expected) => {
      const geometry = BLOCK_PROPS.get(id)?.();
      const box = geometry?.boundingBox;
      if (geometry === undefined || box === null || box === undefined) {
        throw new Error(`${id} was not built`);
      }
      expect(box.min.y).toBeCloseTo(0, 1);
      expect(box.min.y).toBeGreaterThan(-0.01);
      expect(Math.abs(box.max.y - expected.heightM)).toBeLessThan(0.06);
      expect(Math.max(-box.min.x, box.max.x)).toBeLessThanOrEqual(expected.half[0] + 0.005);
      expect(Math.max(-box.min.z, box.max.z)).toBeLessThanOrEqual(expected.half[1] + 0.005);
      expect(geometry.getAttribute('position').count / 3).toBeLessThan(expected.triangles);
      const normal = geometry.getAttribute('normal');
      for (let vertex = 0; vertex < normal.count; vertex += 1) {
        expect(new Vector3().fromBufferAttribute(normal, vertex).length()).toBeCloseTo(1, 3);
      }
    },
  );

  it('covers every id once', () => {
    expect([...BLOCK_PROPS.keys()].sort()).toEqual(Object.keys(EXPECTED).sort());
  });
});

describe('paintPalette', () => {
  it('stays in the row of the atlas that no packed model uses', () => {
    const fillRect = vi.fn<(x: number, y: number, w: number, h: number) => void>();
    paintPalette({ fillStyle: '', fillRect }, 1024);
    for (const [x, y, width, height] of fillRect.mock.calls) {
      expect(y).toBeGreaterThanOrEqual(768);
      expect(y + height).toBeLessThanOrEqual(1024);
      expect(x + width).toBeLessThanOrEqual(1024);
    }
    const index = JSON.parse(
      readFileSync(new URL('../../../../content/models/block/index.json', import.meta.url), 'utf8'),
    ) as { readonly models: readonly unknown[] };
    // Four cells to a row: a thirteenth model would be packed under the paint.
    expect(index.models.length).toBeLessThanOrEqual(12);
  });
});
