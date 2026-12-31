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
 * `sf-surface.ts`, `sf-heightfield.ts`, `sf-chunks.ts`, the streets, the land, `rim-houses.txt`
 * and `yard-houses.txt` in `content/osm/` or the fit in `content/georef/`. If it moved a street, run `scripts/traffic/bake-lanes.mjs` as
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

import { ROOT, withCity } from './sf-city.mjs';
import { cityFile, simplify } from './sf-pack.mjs';

const OUTPUT = join(ROOT, 'content/sf');
const CREDIT =
  'San Francisco, California, USA, by jack.simmons, CC-BY-4.0. ' +
  'Changes: rescaled, recoloured, streets relaid as flat ribbons, land under the towers levelled, ' +
  'bars along the shore removed, land cut into parks, squares, piers and sea, landmarks added, ' +
  'split, simplified, compressed. ' +
  'Street and land use lines (c) OpenStreetMap contributors, ODbL.';

const started = performance.now();
const say = (line) => console.log(`${((performance.now() - started) / 1000).toFixed(1)}s ${line}`);

await withCity(async ({ source, transform, load }) => {
  const { cutSfChunks, SF_GRID_M } = await load('world/sf-chunks.ts');
  const { encodeSfGround } = await load('world/sf-ground.ts');
  say('streets relaid, walls painted, ground measured');
  const ground = await encodeSfGround(source);
  const chunks = cutSfChunks(source.root, simplify);
  say(`${chunks.length} squares`);

  const { bytes, triangles, vertices } = await cityFile(chunks, {
    credit: CREDIT,
    generator: 'scripts/optimise-sf.mjs',
    transform,
    gridM: SF_GRID_M,
  });
  say(`triangles by level ${triangles.join(' / ')}, vertices ${vertices.join(' / ')}`);

  const outputs = [
    ['city.bin', bytes],
    ['ground.bin', ground],
  ];
  if (process.argv.includes('--check')) {
    for (const [name, file] of outputs) {
      const old = await readFile(join(OUTPUT, name)).catch(() => null);
      if (old === null || !old.equals(file)) {
        console.error(`content/sf/${name} is out of date. Run: node scripts/optimise-sf.mjs`);
        process.exitCode = 1;
      }
    }
  } else {
    await mkdir(OUTPUT, { recursive: true });
    for (const [name, file] of outputs) {
      await writeFile(join(OUTPUT, name), file);
      say(`content/sf/${name} ${(file.byteLength / 1e6).toFixed(2)} MB`);
    }
  }
});
