/**
 * What the maps show of the city outside the model, read out of its ground:
 *
 *   node scripts/outer/map.mjs [--out content/sf/outer/]
 *
 * Writes `map.bin`: two bits for every three metres, water, street, land or house, packed. To be
 * run after `scripts/outer/bake.mjs`, whose files it reads.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';

import { createServer } from 'vite';

import { PLACEMENT, SCALE } from './lib.mjs';

const ROOT = new URL('../../', import.meta.url);

const outAt = process.argv.indexOf('--out');
const OUT = new URL(
  outAt < 0 ? '../../content/sf/outer/' : `file://${process.argv[outAt + 1]}/`,
  import.meta.url,
);

const vite = await createServer({
  configFile: false,
  root: ROOT.pathname,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const load = (file) => vite.ssrLoadModule(`/packages/engine/src/${file}`);

const { OUTER_BOX, squareAt, squareName } = await load('outer/ground.ts');
const { MAP_CELL_M, MAP_COLS, MAP_KINDS, MAP_ROWS } = await load('outer/map-land.ts');
const { coarseHeight } = await load('outer/height-tiles.ts');
const { decodeSfGround } = await load('world/sf-ground.ts');
const { readLandUse } = await load('world/sf-land-use.ts');
const { frameOf } = await load('outer/bake/frame.ts');

/** The sheet of the water, as `world/sf-sea.ts` knows it, and what stands higher than this is built. */
const SHEET_Y = -0.027;
const SHEET_SLACK_M = 0.05;
const HOUSE_M = 2.8;

const index = JSON.parse(await readFile(new URL('index.json', OUT), 'utf8'));
const packed = gunzipSync(await readFile(new URL('coarse.bin', OUT)));
const heights = new Int16Array(
  packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength),
);
const coarse = { ...index.coarse, heights };

const tiles = new Map();
for (const name of Object.keys(index.squares)) {
  const file = await readFile(new URL(`${name}.ground`, OUT));
  tiles.set(
    name,
    await decodeSfGround(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)),
  );
}

/**
 * The lakes, which lie as high as the park round them, so that no height tells them from a lawn.
 * One line across a shape at a time: in at the first shore it crosses, out at the next.
 */
const lakes = new Uint8Array(MAP_COLS * MAP_ROWS);
const land = await readFile(new URL('content/osm/outer-land.txt', ROOT), 'utf8');
const { toWorld } = frameOf(PLACEMENT);
for (const shape of readLandUse(land, SCALE)) {
  if (shape.kind !== 'pond') continue;
  const rings = shape.rings.map((ring) =>
    ring.map((point) => {
      const { x, z } = toWorld(point);
      return [(x - OUTER_BOX.minX) / MAP_CELL_M - 0.5, (z - OUTER_BOX.minZ) / MAP_CELL_M - 0.5];
    }),
  );
  for (let row = 0; row < MAP_ROWS; row += 1) {
    const shores = rings
      .flatMap((ring) =>
        ring.flatMap(([x, z], at) => {
          const [fromX, fromZ] = ring.at(at - 1);
          return z > row === fromZ > row ? [] : [x + ((row - z) / (fromZ - z)) * (fromX - x)];
        }),
      )
      .sort((one, other) => one - other);
    for (let n = 0; n + 1 < shores.length; n += 2) {
      const first = Math.max(0, Math.ceil(shores[n]));
      const end = Math.min(MAP_COLS, Math.floor(shores[n + 1]) + 1);
      if (end > first) lakes.fill(1, row * MAP_COLS + first, row * MAP_COLS + end);
    }
  }
}

const cells = new Uint8Array(Math.ceil((MAP_COLS * MAP_ROWS) / 4));
for (let row = 0; row < MAP_ROWS; row += 1) {
  for (let col = 0; col < MAP_COLS; col += 1) {
    const x = OUTER_BOX.minX + (col + 0.5) * MAP_CELL_M;
    const z = OUTER_BOX.minZ + (row + 0.5) * MAP_CELL_M;
    const tile = tiles.get(squareName(squareAt(x, z)));
    const at = row * MAP_COLS + col;
    let kind = MAP_KINDS.sea;
    if (tile !== undefined) {
      const y = tile.heightfield.heightAt(x, z);
      if (tile.isRoad(x, z)) kind = MAP_KINDS.road;
      else if (Math.abs(y - SHEET_Y) >= SHEET_SLACK_M && lakes[at] === 0)
        kind = y - coarseHeight(coarse, x, z) > HOUSE_M ? MAP_KINDS.house : MAP_KINDS.land;
    }
    cells[at >> 2] |= kind << ((at & 3) * 2);
  }
}
const file = gzipSync(cells, { level: 9 });
await writeFile(new URL('map.bin', OUT), file);
await vite.close();
console.log(
  `map.bin: ${(file.length / 1e3).toFixed(0)} KB, ${(cells.length / 1e6).toFixed(1)} MB unpacked`,
);
