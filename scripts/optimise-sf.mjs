#!/usr/bin/env node
/**
 * Makes the San Francisco the game downloads out of the one that was bought.
 *
 * `san_francisco_california_usa.glb` stays as it was delivered and stays the source of truth.
 * This reads it, relays the streets along the lines OpenStreetMap has for them, cuts the land into
 * parks, squares, car parks, piers and sea along its lines too, paints the walls and puts up the
 * landmarks, all with the engine's own code. Then it cuts the result into 500 m squares with a
 * simpler copy of each, measures the ground, and writes:
 *
 *   content/sf/city.bin     the squares: a GLB, quantised, meshopt-compressed and gzipped. Not
 *                           called `.gz`, which some servers unpack on the way and some do not
 *   content/sf/ground.bin   heights every 2 m, and which of them are road
 *
 * Run it again after changing anything that decides what the city looks like: `sf-roads.ts`,
 * `sf-streets.ts`, `sf-land.ts`, `sf-land-map.ts`, `sf-cut.ts`, `sf-landmarks.ts`,
 * `sf-surface.ts`, `sf-heightfield.ts`, `sf-chunks.ts`, the streets and the land in `content/osm/`
 * or the fit in `content/georef/`. If it moved a street, run `scripts/traffic/bake-lanes.mjs` as
 * well, or cars will drive where it was, and if it moved a wall, `scripts/places/place-cafes.mjs`.
 * After either, `scripts/sf-furniture.mjs`, or trees will stand in doorways.
 * The result depends on nothing else, so the same inputs give the same bytes, and `--check` says
 * whether the files on disk are what the code would write.
 *
 *   node scripts/optimise-sf.mjs [--check]
 *
 * The model is "San Francisco, California, USA" by jack.simmons, CC-BY-4.0. The credit and what
 * was changed, and OpenStreetMap's (ODbL), are written into the output's own metadata as well as
 * the site's `credits.txt`.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';

import { Accessor, Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

import { ROOT, withCity } from './sf-city.mjs';

const OUTPUT = join(ROOT, 'content/sf');
const CREDIT =
  'San Francisco, California, USA, by jack.simmons, CC-BY-4.0. ' +
  'Changes: rescaled, recoloured, streets relaid as flat ribbons, land under the towers levelled, ' +
  'bars along the shore removed, land cut into parks, squares, piers and sea, landmarks added, ' +
  'split, simplified, compressed. ' +
  'Street and land use lines (c) OpenStreetMap contributors, ODbL.';

const started = performance.now();
const say = (line) => console.log(`${((performance.now() - started) / 1000).toFixed(1)}s ${line}`);

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const simplify = (indices, positions, errorM, keepEdge) =>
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

await withCity(async ({ source, transform, load }) => {
  const { cutSfChunks, SF_GRID_M } = await load('world/sf-chunks.ts');
  const { encodeSfGround } = await load('world/sf-ground.ts');
  say('streets relaid, walls painted, ground measured');
  const ground = await encodeSfGround(source);
  const chunks = cutSfChunks(source.root, simplify);
  say(`${chunks.length} squares`);

  const document = new Document();
  document.createExtension(KHRMeshQuantization).setRequired(true);
  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  document.getRoot().getAsset().copyright = CREDIT;
  document.getRoot().getAsset().generator = 'scripts/optimise-sf.mjs';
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
      .setScale([SF_GRID_M, SF_GRID_M, SF_GRID_M]);
    chunk.levels.forEach((part, level) => {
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
  say(`triangles by level ${triangles.join(' / ')}, vertices ${vertices.join(' / ')}`);

  const outputs = [
    ['city.bin', gzipSync(city, { level: 9 })],
    ['ground.bin', ground],
  ];
  if (process.argv.includes('--check')) {
    for (const [name, bytes] of outputs) {
      const old = await readFile(join(OUTPUT, name)).catch(() => null);
      if (old === null || !old.equals(bytes)) {
        console.error(`content/sf/${name} is out of date. Run: node scripts/optimise-sf.mjs`);
        process.exitCode = 1;
      }
    }
  } else {
    await mkdir(OUTPUT, { recursive: true });
    for (const [name, bytes] of outputs) {
      await writeFile(join(OUTPUT, name), bytes);
      say(`content/sf/${name} ${(bytes.byteLength / 1e6).toFixed(2)} MB`);
    }
  }
});
