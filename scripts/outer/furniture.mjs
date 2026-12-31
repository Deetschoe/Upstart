#!/usr/bin/env node
/**
 * Plants the streets and parks round the bought model, and stands their lamps and benches.
 *
 *   node scripts/outer/furniture.mjs            write content/sf/outer/furniture.bin
 *   node scripts/outer/furniture.mjs --check    write nothing, and fail if that is out of date
 *
 * The same rules as `scripts/sf-furniture.mjs`, over the squares `bake.mjs` made, nine at a time.
 * The gardens inside the blocks get their trees from `outer/bake/yard-trees.ts`.
 * What an area of `outer/areas/` keeps bare stays bare. Run it after every bake of the squares.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createServer } from 'vite';

import { readCity } from '../sf-read-city.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const FOLDER = 'content/sf/outer';
const OUT = join(ROOT, FOLDER, 'furniture.bin');
/**
 * What it may cost to download. It comes in the background, after the city can be played in.
 * 700 kB were for the city down to Glen Park; to the county line it is half as much land again.
 */
const MOST_BYTES = 1_100_000;
const BLOCK = 3;
/** What two things keep from one another where one plan ends and the next begins. */
const APART_M = 1.5;
const LAMPS_APART_M = 14;

/** Remembers what stands already, for no plan knows what the one beside it has put up. */
function createStanding(lamp) {
  const cells = new Map();
  const cellOf = (at) => Math.floor(at / LAMPS_APART_M);
  return {
    add(item) {
      const key = `${cellOf(item.x)}_${cellOf(item.z)}`;
      cells.set(key, [...(cells.get(key) ?? []), item]);
    },
    hasRoomFor({ kind, x, z }) {
      for (let col = cellOf(x) - 1; col <= cellOf(x) + 1; col += 1) {
        for (let row = cellOf(z) - 1; row <= cellOf(z) + 1; row += 1) {
          for (const other of cells.get(`${col}_${row}`) ?? []) {
            const apartM = kind === lamp && other.kind === lamp ? LAMPS_APART_M : APART_M;
            if (Math.hypot(other.x - x, other.z - z) < apartM) return false;
          }
        }
      }
      return true;
    },
  };
}

const vite = await createServer({
  root: ROOT,
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  cacheDir: join(tmpdir(), 'upstart-outer-furniture'),
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false },
});
try {
  const load = (path) => vite.ssrLoadModule(`/packages/engine/src/${path}`);
  const { isOnTar, planFurniture } = await load('world/sf-furniture-plan.ts');
  const { embarcaderoPalms } = await load('world/embarcadero-palms.ts');
  const { plantYards } = await load('outer/bake/yard-trees.ts');
  const codec = await load('world/sf-furniture.ts');
  const { isKeptBare, isTreeless } = await load('outer/areas/index.ts');
  const { boxOf, isInBox, squareAt, squareName } = await load('outer/ground.ts');
  const { decodeSfGround } = await load('world/sf-ground.ts');
  const { wholeGround } = await load('outer/whole-ground.ts');
  const bufferOf = async (path) => new Uint8Array(await readFile(join(ROOT, path))).buffer;
  const { isRoad } = await wholeGround(
    await decodeSfGround(await bufferOf('content/sf/ground.bin')),
    (name) => bufferOf(`${FOLDER}/${name}`),
  );
  const { squares } = JSON.parse(await readFile(join(ROOT, FOLDER, 'index.json'), 'utf8'));

  const { streetTree, parkTree, cypress, palm } = codec.SF_FURNITURE;
  const trees = new Set([streetTree, parkTree, cypress, palm]);

  const blocks = new Map();
  for (const name of Object.keys(squares)) {
    const [col, row] = name.split('_').map(Number);
    const key = `${Math.floor(col / BLOCK)}_${Math.floor(row / BLOCK)}`;
    blocks.set(key, [...(blocks.get(key) ?? []), { col, row }]);
  }
  const palms = embarcaderoPalms(isRoad);
  const items = [];
  const standing = createStanding(codec.SF_FURNITURE.lamp);
  const model = await readFile(join(ROOT, 'content/sf/furniture.bin'));
  const theirs = await codec.decodeFurniture(new Uint8Array(model).buffer);
  const slots = theirs.cols * theirs.rows;
  for (let slot = 0; slot + 1 < theirs.first.length; slot += 1) {
    for (let index = theirs.first[slot]; index < theirs.first[slot + 1]; index += 1) {
      const kind = Math.floor(slot / slots);
      standing.add({ kind, x: theirs.x[index], z: theirs.z[index] });
    }
  }
  for (const block of blocks.values()) {
    const files = block.map((square) => `${FOLDER}/${squareName(square)}.bin`);
    const city = await readCity(ROOT, files);
    if (city.count === 0) continue;
    const boxes = new Map(block.map((square) => [squareName(square), boxOf(square)]));
    const placed = [];
    for (const item of [...planFurniture(city, [], [], [palms]), ...plantYards(city)]) {
      const box = boxes.get(squareName(squareAt(item.x, item.z)));
      if (box === undefined || !isInBox(box, item.x, item.z)) continue;
      if (isKeptBare(item.x, item.z) || !standing.hasRoomFor(item)) continue;
      if (trees.has(item.kind) && isTreeless(item.x, item.z)) continue;
      if (isOnTar(isRoad, item.x, item.z)) continue;
      placed.push(item);
    }
    for (const item of placed) standing.add(item);
    items.push(...placed);
  }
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
      console.error(
        `${FOLDER}/furniture.bin is out of date. Run: node scripts/outer/furniture.mjs`,
      );
      process.exitCode = 1;
    }
  } else {
    await writeFile(OUT, bytes);
  }
} finally {
  await vite.close();
}
