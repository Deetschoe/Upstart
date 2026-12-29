/**
 * Packs squares of a city into the file the game reads: a GLB, quantised, compressed with meshopt
 * and gzipped. For the bakes only: `optimise-sf.mjs` and `outer/bake.mjs`.
 */
import { gzipSync } from 'node:zlib';

import { Accessor, Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

/** What `cutSfChunks` thins a mesh out with. */
export const simplify = (indices, positions, errorM, keepEdge) =>
  MeshoptSimplifier.simplify(
    indices,
    positions,
    3,
    0,
    errorM,
    keepEdge ? ['ErrorAbsolute', 'LockBorder'] : ['ErrorAbsolute'],
  )[0];

const TYPES = {
  1: Accessor.Type.SCALAR,
  2: Accessor.Type.VEC2,
  3: Accessor.Type.VEC3,
  4: Accessor.Type.VEC4,
};
/** glTF's own names, and an underscore in front of the engine's, which is how it marks extras. */
const semanticOf = (name) =>
  ({ position: 'POSITION', normal: 'NORMAL', color: 'COLOR_0' })[name] ?? `_${name.toUpperCase()}`;

/**
 * The second version of the vertex codec, which is 15% smaller here. glTF calls it
 * `KHR_meshopt_compression`, a name glTF-Transform does not know yet, and says everything else
 * the same way as the `EXT_` one that it does. See `renamed`.
 */
const NEWER = {
  ...MeshoptEncoder,
  encodeGltfBuffer: (source, count, stride, mode) =>
    MeshoptEncoder.encodeGltfBuffer(source, count, stride, mode, 1),
};

function renamed(glb) {
  const [from, to] = ['EXT_meshopt_compression', 'KHR_meshopt_compression'];
  const file = Buffer.from(glb);
  const end = 20 + file.readUInt32LE(12);
  // Same length, so nothing after it moves.
  file.write(file.toString('latin1', 20, end).replaceAll(from, to), 20, 'latin1');
  return file;
}

function primitiveOf(document, buffer, part) {
  // In the order they are used, which compresses best and is kindest to the graphics card.
  const indices = part.indices.slice();
  const [remap, count] = MeshoptEncoder.reorderMesh(indices, true, true);
  const primitive = document.createPrimitive().setIndices(
    document
      .createAccessor()
      .setType(Accessor.Type.SCALAR)
      .setArray(count > 65_535 ? indices : Uint16Array.from(indices))
      .setBuffer(buffer),
  );
  for (const [name, { size, normalized, array }] of part.attributes) {
    const moved = new array.constructor(count * size);
    remap.forEach((to, from) => {
      if (to < count) {
        moved.set(array.subarray(from * size, (from + 1) * size), to * size);
      }
    });
    const accessor = document
      .createAccessor()
      .setType(TYPES[size])
      .setArray(moved)
      .setNormalized(normalized)
      .setBuffer(buffer);
    primitive.setAttribute(semanticOf(name), accessor);
  }
  return primitive;
}

/**
 * @param chunks From `cutSfChunks`. A level that is null is left out, and the others keep their
 *   numbers, which is how the game knows what distance each is for.
 * @param about The credit, what wrote it, the fit it was cut for and `SF_GRID_M`.
 */
export async function cityFile(chunks, { credit, generator, transform, gridM }) {
  const document = new Document();
  document.createExtension(KHRMeshQuantization).setRequired(true);
  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  document.getRoot().getAsset().copyright = credit;
  document.getRoot().getAsset().generator = generator;
  const buffer = document.createBuffer();
  const scene = document.createScene('san-francisco');
  // The loader compares this with the calibration it was given: a city cut for another one would
  // stand beside its own streets.
  scene.setExtras({ transform });
  const triangles = [];
  const vertices = [];
  for (const chunk of chunks) {
    const square = document
      .createNode(`sf-${chunk.name}`)
      .setTranslation([...chunk.centre])
      .setScale([gridM, gridM, gridM]);
    chunk.levels.forEach((part, level) => {
      if (part === null || part.indices.length === 0) return;
      const primitive = primitiveOf(document, buffer, part);
      triangles[level] = (triangles[level] ?? 0) + part.indices.length / 3;
      vertices[level] = (vertices[level] ?? 0) + primitive.getAttribute('POSITION').getCount();
      const name = `sf-${chunk.name}-${level}`;
      const mesh = document.createMesh(name).addPrimitive(primitive);
      square.addChild(document.createNode(name).setMesh(mesh));
    });
    scene.addChild(square);
  }
  const io = new NodeIO()
    .registerExtensions([KHRMeshQuantization, EXTMeshoptCompression])
    .registerDependencies({ 'meshopt.encoder': NEWER });
  const city = renamed(await io.writeBinary(document));
  return { bytes: gzipSync(city, { level: 9 }), triangles, vertices };
}
