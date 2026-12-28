#!/usr/bin/env node
/**
 * Bakes the city round the bought model into the squares the game fetches as it needs them.
 *
 *   node scripts/outer/bake.mjs [--area NAME | --only COL_ROW,COL_ROW] [--out FOLDER]
 *
 * Reads what `terrain.mjs`, `houses.mjs`, `seams.mjs` and the two map scripts with `--outer` left
 * in `content/osm/`, and the lists in `packages/engine/src/outer/areas/`. For every square it writes
 *
 *   content/sf/outer/COL_ROW.bin      what is drawn from near by, packed as `city.bin` is
 *   content/sf/outer/COL_ROW.ground   heights every 2 m, and which of them are road
 *
 * and besides
 *
 *   content/sf/outer/far_COL_ROW.bin  the two simpler copies of nine squares
 *   content/sf/outer/index.json       which squares there are, and how big their files are
 *   content/sf/outer/coarse.bin       the survey they stand on, a point every 26 m
 *
 * With `--area` only the nines that an area touches are done again; the others keep what they have. The same inputs give the same bytes.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { gunzipSync, gzipSync } from 'node:zlib';

import { createServer } from 'vite';

import { cityFile, simplify } from '../sf-pack.mjs';
import { PLACEMENT, SCALE } from './lib.mjs';

const ROOT = new URL('../../', import.meta.url);
const option = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? null : process.argv[at + 1];
};
const OUT = option('out') === null ? new URL('content/sf/outer/', ROOT) : new URL(`file://${option('out')}/`); // prettier-ignore
const CREDIT =
  'Streets, land use and shores (c) OpenStreetMap contributors, ODbL. Building footprints: City ' +
  'and County of San Francisco, DataSF, PDDL. Heights: U.S. Geological Survey, 3DEP, public domain.';
/** Squares to a side of what is baked in one go. */
const BLOCK = 3;

const started = performance.now();
const say = (line) => console.log(`${((performance.now() - started) / 1000).toFixed(1)}s ${line}`);
const read = (name) => readFile(new URL(`content/osm/${name}`, ROOT));

const vite = await createServer({
  configFile: false,
  root: ROOT.pathname,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const load = (file) => vite.ssrLoadModule(`/packages/engine/src/${file}`);

try {
  const { boxOf, isOuter, squareAt, squareName, OUTER_BOX } = await load('outer/ground.ts');
  const { AREAS, squaresOf, withAreas } = await load('outer/areas/index.ts');
  const { readHeights } = await load('outer/bake/survey.ts');
  const { buildHouses, readHouses } = await load('outer/bake/houses.ts');
  const { planOuter } = await load('outer/bake/plan.ts');
  const { bakeOuterBlock } = await load('outer/bake/block.ts');
  const { frameOf } = await load('outer/bake/frame.ts');
  const { readWays } = await load('world/sf-ways.ts');
  const { readLandUse } = await load('world/sf-land-use.ts');
  const { withoutWalls } = await load('outer/walls.ts');
  const { cutSfChunks, SF_GRID_M } = await load('world/sf-chunks.ts');
  const { bakeSfHeightfield, bakeSfRoads } = await load('world/sf-heightfield.ts');
  const { encodeSfGround } = await load('world/sf-ground.ts');

  const heights = gunzipSync(await read('outer-heights.bin'));
  const seams = JSON.parse(await read('outer-seams.json'));
  const every = readHouses(String(await read('outer-houses.txt')));
  const source = withAreas({
    survey: readHeights(new Int16Array(new Uint8Array(heights).buffer)),
    houses: every,
    shapes: readLandUse(String(await read('outer-land.txt')), SCALE),
    ways: readWays(String(await read('outer-ways.txt')), SCALE),
    placement: PLACEMENT,
  });
  const roofs = buildHouses(source.houses, null, PLACEMENT);
  say(`${source.houses.length} houses read`);
  const plan = planOuter(
    source.ways,
    source.shapes,
    roofs,
    [...seams.streets, ...seams.quarter],
    frameOf(PLACEMENT),
  );
  say(
    `${plan.streets.length} streets, ${plan.joined} of ${seams.streets.length + seams.quarter.length} joined`,
  );

  const all = [];
  const first = squareAt(OUTER_BOX.minX, OUTER_BOX.minZ);
  const last = squareAt(OUTER_BOX.maxX - 1, OUTER_BOX.maxZ - 1);
  for (let col = first.col; col <= last.col; col += 1) {
    for (let row = first.row; row <= last.row; row += 1) {
      const { minX, maxX, minZ, maxZ } = boxOf({ col, row });
      let isOurs = false;
      for (let x = minX + 5; x < maxX && !isOurs; x += 10) {
        for (let z = minZ + 5; z < maxZ && !isOurs; z += 10) isOurs = isOuter(x, z);
      }
      if (isOurs) all.push({ col, row });
    }
  }
  const area = option('area');
  if (area !== null && AREAS[area] === undefined) throw new Error(`There is no area called ${area}.`); // prettier-ignore
  const only = option('only')?.split(',') ?? (area === null ? null : squaresOf(AREAS[area]));
  const wanted = only === null ? null : new Set(only);

  await mkdir(OUT, { recursive: true });
  const lighter = (part) => {
    const facade = part.attributes.get('facade');
    if (facade === undefined) return part;
    const array = withoutWalls(facade.array, part.attributes.get('surface').array);
    return { ...part, attributes: new Map(part.attributes).set('facade', { ...facade, array }) };
  };
  const old = await readFile(new URL('index.json', OUT)).catch(() => '{"far":{},"squares":{}}');
  const index = wanted === null ? { far: {}, squares: {} } : JSON.parse(String(old));

  const blocks = new Map();
  for (const square of all) {
    const key = `${Math.floor(square.col / BLOCK)}_${Math.floor(square.row / BLOCK)}`;
    blocks.set(key, [...(blocks.get(key) ?? []), square]);
  }
  let triangles = 0;
  for (const [block, squares] of blocks) {
    if (wanted !== null && !squares.some((square) => wanted.has(squareName(square)))) continue;
    const boxes = squares.map(boxOf);
    const box = {
      minX: Math.min(...boxes.map(({ minX }) => minX)),
      maxX: Math.max(...boxes.map(({ maxX }) => maxX)),
      minZ: Math.min(...boxes.map(({ minZ }) => minZ)),
      maxZ: Math.max(...boxes.map(({ maxZ }) => maxZ)),
    };
    const { root, measured } = bakeOuterBlock({ ...source, plan }, box);
    const chunks = cutSfChunks(root, simplify, (x, z) => squareName(squareAt(x, z)));
    const frame = { min: { x: box.minX, z: box.minZ }, max: { x: box.maxX, z: box.maxZ } };
    const field = bakeSfHeightfield(measured, undefined, frame);
    const isRoad = bakeSfRoads(measured, field);
    const names = new Set(squares.map(squareName));
    const about = {
      credit: CREDIT,
      generator: 'scripts/outer/bake.mjs',
      transform: PLACEMENT,
      gridM: SF_GRID_M,
    };
    const mine = chunks
      .filter(({ name }) => names.has(name))
      .map((chunk) => ({ ...chunk, levels: chunk.levels.map(lighter) }));
    for (const chunk of mine) {
      const square = squares.find((one) => squareName(one) === chunk.name);
      const { minX, maxX, minZ, maxZ } = boxOf(square);
      const near = await cityFile([{ ...chunk, levels: [chunk.levels[0]] }], about);
      const ground = await encodeSfGround({
        heightfield: {
          ...field,
          minX,
          minZ,
          cols: Math.round((maxX - minX) / field.cellM),
          rows: Math.round((maxZ - minZ) / field.cellM),
        },
        isRoad,
      });
      await writeFile(new URL(`${chunk.name}.bin`, OUT), near.bytes);
      await writeFile(new URL(`${chunk.name}.ground`, OUT), ground);
      index.squares[chunk.name] = [near.bytes.length, ground.length];
      triangles += chunk.levels[0].indices.length / 3;
    }
    if (mine.length > 0) {
      const far = await cityFile(
        mine.map((chunk) => ({ ...chunk, levels: [null, ...chunk.levels.slice(1)] })),
        about,
      );
      await writeFile(new URL(`far_${block}.bin`, OUT), far.bytes);
      index.far[block] = [far.bytes.length, ...mine.map(({ name }) => name)];
    }
    say(`${block}: ${mine.length} squares`);
  }
  const sorted = (table) => Object.fromEntries(Object.keys(table).sort().map((key) => [key, table[key]])); // prettier-ignore
  const { heights: levelled, cols, minX, minY, stepX, stepY } = source.survey;
  const cm = Int16Array.from(levelled, (y) => Math.round(y * 100));
  await writeFile(new URL('coarse.bin', OUT), gzipSync(new Uint8Array(cm.buffer), { level: 9 }));
  const { horizontalScale, offsetX, offsetZ } = PLACEMENT;
  const coarse = {
    x0: minX * horizontalScale + offsetX,
    z0: offsetZ - minY * horizontalScale,
    stepX: stepX * horizontalScale,
    stepZ: -stepY * horizontalScale,
    cols,
  };
  await writeFile(
    new URL('index.json', OUT),
    `${JSON.stringify({ coarse, far: sorted(index.far), squares: sorted(index.squares) })}\n`,
  );
  const sum = (table, at) => Object.values(table).reduce((all, row) => all + row[at], 0) / 1e6;
  say(
    `${Object.keys(index.squares).length} squares: ${sum(index.squares, 0).toFixed(2)} MB near, ${sum(index.squares, 1).toFixed(2)} MB ground, ${sum(index.far, 0).toFixed(2)} MB far; ${triangles} triangles baked`,
  );
} finally {
  await vite.close();
}
