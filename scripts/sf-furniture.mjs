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

import { createServer } from 'vite';

import { readCity } from './sf-read-city.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'content/sf/furniture.bin');
/** What it may cost to download. */
const MOST_BYTES = 400_000;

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
    { BAY_PLANTING },
    { PLANTED_PARKS },
    { embarcaderoPalms, withPalms },
    { decodeSfGround },
    { wholeGround },
    city,
    companies,
  ] = await Promise.all([
    load('world/sf-furniture-plan.ts'),
    load('world/sf-furniture.ts'),
    load('places/doors.ts'),
    load('world/sf-landmarks.ts'),
    load('world/sf-arrival.ts'),
    load('civic/plaza-plan.ts'),
    load('missionbay/planting.ts'),
    load('squares/planted.ts'),
    load('world/embarcadero-palms.ts'),
    load('world/sf-ground.ts'),
    load('outer/whole-ground.ts'),
    readCity(ROOT),
    readFile(join(ROOT, 'content/companies/companies.json'), 'utf8').then(JSON.parse),
  ]);
  const doors = [
    ...DOORS.filter(({ world }) => world === 'city'),
    ...companies.buildings.map(({ door }) => door),
    ...SF_LANDMARKS.flatMap((landmark) => landmark.doors),
  ];
  const bufferOf = async (name) =>
    new Uint8Array(await readFile(join(ROOT, 'content/sf', name))).buffer;
  // With the squares outside: a street along the edge of the model is theirs.
  const { isRoad } = await wholeGround(await decodeSfGround(await bufferOf('ground.bin')), (name) =>
    bufferOf(`outer/${name}`),
  );
  const parks = [CIVIC_CENTER, BAY_PLANTING, ...PLANTED_PARKS];
  const known = withPalms(parks, embarcaderoPalms(isRoad));
  const items = plan
    .planFurniture(city, doors, [SF_START, { x: 634, z: -2258 }], known)
    .filter(({ x, z }) => !plan.isOnTar(isRoad, x, z));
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
