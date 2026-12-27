import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { facadeBox } from './facade-sizes.js';

interface Glb {
  readonly meshes: readonly {
    readonly primitives: readonly { readonly attributes: { readonly POSITION: number } }[];
  }[];
  readonly accessors: readonly { readonly min: number[]; readonly max: number[] }[];
}

const read = (path: string): Buffer =>
  readFileSync(fileURLToPath(new URL(`../../../../content/models/${path}`, import.meta.url)));

/** The bounds the exporter wrote into the file. The JSON is a GLB's first chunk. */
function boundsOf(path: string): { readonly min: number[]; readonly max: number[] } {
  const file = read(path);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as Glb;
  const at = gltf.meshes[0]?.primitives[0]?.attributes.POSITION ?? -1;
  const bounds = gltf.accessors[at];
  if (bounds === undefined) throw new Error(`${path} has no positions`);
  return bounds;
}

describe('the sizes of the block', () => {
  for (const folder of ['block-facades', 'block-facades-b', 'block-facades-c']) {
    const { models } = JSON.parse(read(`${folder}/index.json`).toString('utf8')) as {
      models: readonly { readonly modelId: string; readonly file: string }[];
    };
    it(`matches every model in ${folder}`, () => {
      expect(models.length).toBeGreaterThan(0);
      for (const { modelId, file } of models) {
        const { min, max } = boundsOf(`${folder}/${file}`);
        const box = facadeBox(modelId);
        expect(box, modelId).not.toBeNull();
        box?.min.toArray().forEach((value, axis) => {
          expect(value, modelId).toBeCloseTo(min[axis] ?? NaN, 2);
        });
        box?.max.toArray().forEach((value, axis) => {
          expect(value, modelId).toBeCloseTo(max[axis] ?? NaN, 2);
        });
      }
    });
  }

  it('leaves a building it has never measured to be fetched', () => {
    expect(facadeBox('mdl_facunheardof')).toBeNull();
  });
});
