#!/usr/bin/env node
/**
 * Plants the trees and stands the lamps, benches, bins, shelters and planters of San Francisco.
 *
 *   node scripts/sf-furniture.mjs            write content/sf/furniture.bin
 *   node scripts/sf-furniture.mjs --check    write nothing, and fail if that file is out of date
 *
 * It reads `content/sf/city.bin`, which is what the player sees, so a lamp stands on the pavement
 * that is drawn and in the pool of light the shader paints there. The rules are the engine's own,
 * in `world/sf-furniture-plan.ts`; this only opens the files. Nothing is left to chance: the same
 * city gives the same bytes. Run it after `optimise-sf.mjs`, and after anything that moves a door,
 * a café's or a company's.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { createServer } from 'vite';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'content/sf/furniture.bin');
/** What it may cost to download. */
const MOST_BYTES = 400_000;

/** Every triangle of the city as it is drawn up close, in the engine's metres. */
async function readCity() {
  await MeshoptDecoder.ready;
  const file = gunzipSync(await readFile(join(ROOT, 'content/sf/city.bin')));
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
  const parts = near.flatMap((node) =>
    node
      .getMesh()
      .listPrimitives()
      .map((primitive) => ({ m: node.getWorldMatrix(), primitive })),
  );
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
      city.kinds[triangle] = surface[index[i] * 4];
    }
  }
  return city;
}

const vite = await createServer({
  root: ROOT,
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  cacheDir: join(tmpdir(), 'upstart-sf-furniture'),
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false },
});
try {
  const load = (path) => vite.ssrLoadModule(`/packages/engine/src/${path}`);
  const [
    plan,
    codec,
    { DOORS },
    { SF_LANDMARKS },
    { SF_START },
    { CIVIC_CENTER },
    city,
    companies,
  ] = await Promise.all([
    load('world/sf-furniture-plan.ts'),
    load('world/sf-furniture.ts'),
    load('places/doors.ts'),
    load('world/sf-landmarks.ts'),
    load('world/sf-arrival.ts'),
    load('civic/plaza-plan.ts'),
    readCity(),
    readFile(join(ROOT, 'content/companies/companies.json'), 'utf8').then(JSON.parse),
  ]);
  const doors = [
    ...DOORS.filter(({ world }) => world === 'city'),
    ...companies.buildings.map(({ door }) => door),
    ...SF_LANDMARKS.flatMap((landmark) => landmark.doors),
  ];
  const items = plan.planFurniture(city, doors, [SF_START, { x: 634, z: -2258 }], [CIVIC_CENTER]);
  const bytes = Buffer.from(await codec.encodeFurniture(items));
  const counts = Object.entries(codec.SF_FURNITURE).map(
    ([name, kind]) => `${items.filter((item) => item.kind === kind).length} ${name}`,
  );
  console.log(`${counts.join(', ')}: ${(bytes.byteLength / 1000).toFixed(0)} kB`);
  if (bytes.byteLength > MOST_BYTES) {
    throw new Error(`furniture.bin would be ${bytes.byteLength} bytes, over ${MOST_BYTES}.`);
  }
  if (process.argv.includes('--check')) {
    const old = await readFile(OUT).catch(() => null);
    if (old === null || !old.equals(bytes)) {
      console.error('content/sf/furniture.bin is out of date. Run: node scripts/sf-furniture.mjs');
      process.exitCode = 1;
    }
  } else {
    await writeFile(OUT, bytes);
  }
} finally {
  await vite.close();
}
