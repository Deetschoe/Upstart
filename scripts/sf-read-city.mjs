/**
 * Reads `content/sf/city.bin`, or squares of the city round it, back as plain triangles, for the
 * scripts that work out what stands where: `sf-furniture.mjs`, `outer/furniture.mjs` and
 * `sf-victorians.mjs`.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

/**
 * Every triangle of the city as it is drawn up close, in the engine's metres: nine numbers of
 * `corners` each, the `facade` of each corner in `marks`, and the first number of its `surface`,
 * with those of `sf-lab-shader.ts` as the plain walls and roofs they are to a tree.
 */
export async function readCity(root, files = ['content/sf/city.bin']) {
  await MeshoptDecoder.ready;
  const parts = [];
  for (const file of files) parts.push(...(await readParts(join(root, file))));
  return joined(parts);
}

/** The kinds of `SF_LAB_SURFACE`, which begin above all the others and end with the roof. */
export const plainKind = (kind) => (kind < 30 || kind > 40 ? kind : kind === 40 ? 4 : 3);

async function readParts(path) {
  const file = gunzipSync(await readFile(path));
  const end = 20 + file.readUInt32LE(12);
  // The same codec under the name glTF-Transform knows it by. See `optimise-sf.mjs`.
  const json = file.toString('latin1', 20, end);
  file.write(json.replaceAll('KHR_meshopt_compression', 'EXT_meshopt_compression'), 20, 'latin1');
  const document = await new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    .readBinary(file);
  // The squares, and not the simpler copies of them for the distance.
  const near = document
    .getRoot()
    .listNodes()
    .filter((node) => node.getMesh() !== null && node.getName().endsWith('-0'));
  return near.flatMap((node) =>
    node
      .getMesh()
      .listPrimitives()
      .map((primitive) => ({ m: node.getWorldMatrix(), primitive })),
  );
}

function joined(parts) {
  const count = parts.reduce(
    (sum, { primitive }) => sum + primitive.getIndices().getCount() / 3,
    0,
  );
  const city = {
    count,
    corners: new Float32Array(count * 9),
    marks: new Uint16Array(count * 12),
    kinds: new Uint8Array(count),
  };
  let triangle = 0;
  for (const { m, primitive } of parts) {
    const index = primitive.getIndices().getArray();
    const position = primitive.getAttribute('POSITION');
    const at = new Float64Array(position.getCount() * 3);
    const point = [];
    for (let i = 0; i < position.getCount(); i += 1) {
      const [x, y, z] = position.getElement(i, point);
      at[i * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
      at[i * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      at[i * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    const facade = primitive.getAttribute('_FACADE').getArray();
    const surface = primitive.getAttribute('_SURFACE').getArray();
    for (let i = 0; i < index.length; i += 3, triangle += 1) {
      for (let corner = 0; corner < 3; corner += 1) {
        const from = index[i + corner];
        city.corners.set(at.subarray(from * 3, from * 3 + 3), triangle * 9 + corner * 3);
        city.marks.set(facade.subarray(from * 4, from * 4 + 4), triangle * 12 + corner * 4);
      }
      city.kinds[triangle] = plainKind(surface[index[i] * 4]);
    }
  }
  return city;
}
