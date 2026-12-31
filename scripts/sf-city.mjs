/**
 * Reads the San Francisco model with the engine's own code, for the scripts that make files of it.
 *
 * Both what is drawn (`optimise-sf.mjs`) and what is driven on (`traffic/bake-lanes.mjs`) come
 * from here, so that no car can be sent down a street that is not there.
 */
import { readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import { createServer } from 'vite';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const MODEL = join(ROOT, 'san_francisco_california_usa.glb');
const GEOREF = join(ROOT, 'content/georef/san_francisco_california_usa.json');
/** Written by `sf-ways.mjs`. */
const WAYS = join(ROOT, 'content/osm/san-francisco-ways.txt');
/** Written by `sf-land-use.mjs`. */
const LAND_USE = join(ROOT, 'content/osm/san-francisco-land.txt');
/** Both written by `outer/houses.mjs`. */
const RIM = join(ROOT, 'content/osm/rim-houses.txt');
const OUTER = join(ROOT, 'content/osm/outer-houses.txt');
/** Written by `yard-houses.mjs`. */
const YARDS = join(ROOT, 'content/osm/yard-houses.txt');
/** Written by `mission-bay.mjs`. */
const QUARTER = join(ROOT, 'content/osm/mission-bay.txt');
/** Written by `outer/terrain.mjs`. */
const HEIGHTS = join(ROOT, 'content/osm/outer-heights.bin');
/** A git-lfs pointer is about 130 bytes; the real model is tens of megabytes. */
const LFS_POINTER_MAX_BYTES = 1024;

/**
 * Calls `use` with the city, where the model stands, and a way to load more of the engine, which
 * is TypeScript whose imports end in `.js`: Node cannot follow those and Vite can.
 */
export async function withCity(use) {
  if ((await stat(MODEL)).size <= LFS_POINTER_MAX_BYTES) {
    throw new Error('san_francisco_california_usa.glb is a git-lfs pointer. Run: git lfs pull');
  }
  const vite = await createServer({
    root: ROOT,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    cacheDir: join(tmpdir(), 'upstart-sf-city'),
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  try {
    const load = (path) => vite.ssrLoadModule(`/packages/engine/src/${path}`);
    const { prepareSfSource } = await load('world/sf-source.ts');
    const { buildHouses, readHouses, reaches } = await load('outer/bake/houses.ts');
    const { insideOf, readHeights, withModel } = await load('outer/bake/survey.ts');
    const { skirtOf } = await load('outer/bake/sheet.ts');
    const { MODEL_BOX, isInBox } = await load('outer/ground.ts');
    const { besideQuarter, clearsAt, quarterPlots, raiseQuarter, readQuarter } =
      await load('world/quarter.ts');
    const { heightAt } = await load('world/sf-land.ts');
    const buildings = readQuarter(await readFile(QUARTER, 'utf8'));
    const isOurs = ({ centre: { x, z } }) => isInBox(MODEL_BOX, x, z);
    const isGone = clearsAt(buildings);
    const plots = quarterPlots(buildings);
    const left = (await Promise.all([RIM, YARDS].map((path) => readFile(path, 'utf8')))).flatMap(
      readHouses,
    );
    const rim = besideQuarter(left, isGone);
    const beside = [
      ...besideQuarter(readHouses(await readFile(OUTER, 'utf8')), isGone),
      ...plots.filter((plot) => !isOurs(plot)),
    ].filter((house) => reaches(house, (x, z) => isInBox(MODEL_BOX, x, z)));
    const heights = readHeights(
      new Int16Array(new Uint8Array(gunzipSync(await readFile(HEIGHTS))).buffer),
    );
    const { transform } = JSON.parse(await readFile(GEOREF, 'utf8'));
    const file = await readFile(MODEL);
    const source = await prepareSfSource(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
      await readFile(WAYS, 'utf8'),
      await readFile(LAND_USE, 'utf8'),
      transform,
      (survey, placement) => {
        const around = withModel(heights, insideOf(survey));
        return {
          rim: buildHouses(rim, around, placement),
          beside: buildHouses(beside, around, placement),
          skirt: skirtOf(around),
          quarter: {
            isGone,
            plots: buildHouses(plots.filter(isOurs), around, placement),
            raise: (root) => {
              const { horizontalScale, offsetX, offsetZ } = placement;
              raiseQuarter(root, buildings.filter(isOurs), (x, z) =>
                heightAt(around, (x - offsetX) / horizontalScale, (offsetZ - z) / horizontalScale),
              );
            },
          },
        };
      },
    );
    return await use({ source, transform, load });
  } finally {
    await vite.close();
  }
}
