// The ground round the bought model, from the survey of the United States:
//
//   node scripts/outer/terrain.mjs SOURCES
//
// Heights are USGS 3DEP (public domain), three metres apart, fetched into SOURCES once. They are
// averaged onto the grid of `outer/bake/survey.ts`, lifted out of the water where a pier stands,
// and bent to meet what is already there: the model's edge, Dolores and Valencia, and the land the
// airport lies on. Writes `content/osm/outer-heights.bin`, and `airport/foothills.ts`, which gives
// that land the true hills along the line where it takes over.
//
// Wants `outer-seams.json` and `outer-land.txt`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

import { createServer } from 'vite';

import { PLACEMENT, SCALE, kept, toMercator } from './lib.mjs';

const ROOT = new URL('../../', import.meta.url);
const [sources] = process.argv.slice(2);
if (sources === undefined) throw new Error('Say which folder the downloads are in.');
const SERVER =
  'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage';

/** Pixel centres lie on this lattice, in engine metres. */
const DEM = { x: -9300, z: -6300, step: 3, wide: 1536, high: 1152, cols: 4, rows: 5 };
/** Land is never lower than this, or it would lie under the sheet of the sea. */
const FLOOR_M = 0.6;
/** The deck of a pier, and the quay it starts from. */
const PIER_M = 2.6;
const PIER_REACH_M = 45;
/** How far the ground takes to get from what is there to what is true. */
const MODEL_FADE_M = 190;
const QUARTER_FADE_M = 260;
const FOOT_FADE_M = 170;
/** The highest kerb a street may have where it leaves the city. */
const MOST_STEP_M = 0.2;
const HILL = { step: 80, minX: -3040, cols: 89, minZ: 7872, rows: 8 };

const smooth = (t) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** The one kind of picture that server answers with: plain 32 bit numbers, in rows or in tiles. */
function readTiff(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const little = view.getUint16(0) === 0x4949;
  const tags = new Map();
  const at = view.getUint32(4, little);
  for (let n = 0; n < view.getUint16(at, little); n += 1) {
    const entry = at + 2 + n * 12;
    const type = view.getUint16(entry + 2, little);
    if (type !== 3 && type !== 4) continue;
    const many = view.getUint32(entry + 4, little);
    const size = type === 3 ? 2 : 4;
    const from = many * size <= 4 ? entry + 8 : view.getUint32(entry + 8, little);
    const read = (i) =>
      size === 2 ? view.getUint16(from + i * 2, little) : view.getUint32(from + i * 4, little);
    tags.set(
      view.getUint16(entry, little),
      Array.from({ length: many }, (_, i) => read(i)),
    );
  }
  const one = (tag) => tags.get(tag)?.[0];
  if ((one(259) ?? 1) !== 1 || one(258) !== 32) throw new Error('Not plain 32 bit numbers');
  const [wide, high] = [one(256), one(257)];
  const tiled = tags.has(324);
  const [w, h] = tiled ? [one(322), one(323)] : [wide, one(278)];
  const out = new Float32Array(wide * high);
  const across = Math.ceil(wide / w);
  tags.get(tiled ? 324 : 273).forEach((from, n) => {
    const [left, top] = [(n % across) * w, Math.floor(n / across) * h];
    for (let y = 0; y < h && top + y < high; y += 1) {
      for (let x = 0; x < w && left + x < wide; x += 1) {
        out[(top + y) * wide + left + x] = view.getFloat32(from + (y * w + x) * 4, little);
      }
    }
  });
  return out;
}

mkdirSync(`${sources}/dem`, { recursive: true });
const wide = DEM.wide * DEM.cols;
const high = DEM.high * DEM.rows;
const dem = new Float32Array(wide * high);
for (let j = 0; j < DEM.rows; j += 1) {
  for (let i = 0; i < DEM.cols; i += 1) {
    const x = DEM.x + i * DEM.wide * DEM.step;
    const z = DEM.z + j * DEM.high * DEM.step;
    const query = new URLSearchParams({
      bbox: [
        ...toMercator(x - DEM.step / 2, z + (DEM.high - 0.5) * DEM.step),
        ...toMercator(x + (DEM.wide - 0.5) * DEM.step, z - DEM.step / 2),
      ].join(','),
      bboxSR: '3857',
      imageSR: '3857',
      size: `${DEM.wide},${DEM.high}`,
      format: 'tiff',
      pixelType: 'F32',
      interpolation: 'RSP_BilinearInterpolation',
      f: 'image',
    });
    const tile = readTiff(await kept(`${sources}/dem/${i}_${j}.tif`, `${SERVER}?${query}`, 1e6));
    for (let row = 0; row < DEM.high; row += 1) {
      const from = row * DEM.wide;
      dem.set(tile.subarray(from, from + DEM.wide), (j * DEM.high + row) * wide + i * DEM.wide);
    }
  }
}

/** The ground round a place, averaged over a tent as wide as the grid is, so no gully is missed. */
function demAt(x, z, reachX, reachZ) {
  const [toX, toZ] = [Math.ceil(reachX / DEM.step), Math.ceil(reachZ / DEM.step)];
  const col = Math.round((x - DEM.x) / DEM.step);
  const row = Math.round((z - DEM.z) / DEM.step);
  let sum = 0;
  let all = 0;
  for (let j = -toZ; j <= toZ; j += 1) {
    for (let i = -toX; i <= toX; i += 1) {
      const share = (1 - Math.abs(i) / (toX + 1)) * (1 - Math.abs(j) / (toZ + 1));
      const c = Math.min(wide - 1, Math.max(0, col + i));
      const r = Math.min(high - 1, Math.max(0, row + j));
      // Under water the survey goes on along the bottom of the Bay, which is no use to a quay.
      sum += Math.max(-1, dem[r * wide + c]) * share;
      all += share;
    }
  }
  return sum / all + PLACEMENT.offsetY;
}

const foothills = Array.from({ length: HILL.rows }, (_, row) =>
  Array.from({ length: HILL.cols }, (_, col) => {
    const y = demAt(HILL.minX + col * HILL.step, HILL.minZ + row * HILL.step, 36, 36);
    return Math.round((y < 0.5 ? -1 : y) * 10) / 10;
  }),
);
writeFileSync(
  new URL('packages/engine/src/airport/foothills.ts', ROOT),
  `/**
 * How high the real hills are along the line where the open data ends and this land begins.
 *
 * Written by \`scripts/outer/terrain.mjs\` from USGS 3DEP. Metres, west to east, a line for every
 * ${HILL.step} m south of the first; -1 is water.
 */
export const FOOTHILLS = Object.freeze({
  stepM: ${HILL.step},
  minX: ${HILL.minX},
  minZ: ${HILL.minZ},
  cols: ${HILL.cols},
  // prettier-ignore
  heights: Object.freeze([
${foothills.map((line) => `    ${line.join(', ')},`).join('\n')}
  ]) as readonly number[],
});
`,
);

const vite = await createServer({
  configFile: false,
  root: new URL('.', ROOT).pathname,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const load = (file) => vite.ssrLoadModule(`/packages/engine/src/${file}`);
const { COLS, GRID, MODEL_SURVEY, ROWS, SPLIT } = await load('outer/bake/survey.ts');
const { outsideM } = await load('outer/bake/frame.ts');
const { DISTRICT_BOX, FOOT_Z, MODEL_BOX } = await load('outer/ground.ts');
const { createLand } = await load('airport/land.ts');
const { createRoutes } = await load('airport/routes.ts');
const { readLandUse } = await load('world/sf-land-use.ts');
const { STREET_ENDS } = await load('airport/street-ends.ts');
const land = createLand(createRoutes().grade);
const seams = JSON.parse(readFileSync(new URL('content/osm/outer-seams.json', ROOT), 'utf8'));

const stepX = (MODEL_SURVEY.stepX / SPLIT) * SCALE;
const stepZ = (MODEL_SURVEY.stepY / SPLIT) * SCALE;
const clamp = (value, low, top) => Math.min(top, Math.max(low, value));
const along = (line, at) => {
  const n = clamp(Math.floor(at), 0, line.length - 2);
  return line[n] + (line[n + 1] - line[n]) * clamp(at - n, 0, 1);
};

/** The model's own height at the point of its edge that is nearest. */
function modelEdgeAt(x, z) {
  const col = clamp((x - MODEL_BOX.minX) / (stepX * SPLIT), 0, MODEL_SURVEY.cells);
  const row = clamp((MODEL_BOX.maxZ - z) / (stepZ * SPLIT), 0, MODEL_SURVEY.cells);
  const { west, east, south, north } = seams.model;
  if (z >= MODEL_BOX.maxZ) return along(south, col);
  if (z <= MODEL_BOX.minZ) return along(north, col);
  return x <= MODEL_BOX.minX ? along(west, row) : along(east, row);
}

function quarterEdgeAt(x, z) {
  const { ring } = seams;
  const { minX, maxX, minZ, maxZ } = DISTRICT_BOX;
  const col = (clamp(x, minX, maxX) - minX) / ring.step;
  const row = (clamp(z, minZ, maxZ) - minZ) / ring.step;
  const sides = [
    [Math.abs(x - minX), ring.west, row],
    [Math.abs(maxX - x), ring.east, row],
    [Math.abs(maxZ - z), ring.south, col],
  ].filter(([, line]) => (z >= maxZ ? line === ring.south : line !== ring.south || z > minZ));
  const [, line, at] = sides.sort(([a], [b]) => a - b)[0];
  return along(line, at);
}

// Where a pier stands, as cells of ten metres round every one of its corners and along its sides.
const piers = new Set();
const CELL_M = 10;
const shapes = readLandUse(
  readFileSync(new URL('content/osm/outer-land.txt', ROOT), 'utf8'),
  SCALE,
);
for (const { kind, rings } of shapes) {
  if (kind !== 'pier') continue;
  for (const ring of rings) {
    ring.forEach((from, n) => {
      const to = ring[(n + 1) % ring.length];
      const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / CELL_M) + 1;
      for (let step = 0; step <= steps; step += 1) {
        const x = from.x + ((to.x - from.x) * step) / steps + PLACEMENT.offsetX;
        const z = PLACEMENT.offsetZ - from.y - ((to.y - from.y) * step) / steps;
        const reach = Math.ceil(PIER_REACH_M / CELL_M);
        for (let i = -reach; i <= reach; i += 1) {
          for (let j = -reach; j <= reach; j += 1) {
            piers.add(`${Math.round(x / CELL_M) + i},${Math.round(z / CELL_M) + j}`);
          }
        }
      }
    });
  }
}
const isByPier = (x, z) => piers.has(`${Math.round(x / CELL_M)},${Math.round(z / CELL_M)}`);

/**
 * How much higher or lower the points along the county line are than the land beyond. They stand
 * farther apart than some of its folds, and where a street crosses one the two did not meet.
 */
const atFoot = new Float64Array(COLS);
for (const { x } of STREET_ENDS) {
  const at = (x - MODEL_BOX.minX) / stepX - GRID.fromCol;
  const col = Math.floor(at);
  const share = at - col;
  if (x < MODEL_BOX.minX || col < 0 || col + 1 >= COLS) continue;
  const ofCol = (n) => land.groundAt(MODEL_BOX.minX + (GRID.fromCol + n) * stepX, FOOT_Z);
  const step = ofCol(col) * (1 - share) + ofCol(col + 1) * share - land.groundAt(x, FOOT_Z);
  if (Math.abs(step) < MOST_STEP_M) continue;
  const all = share ** 2 + (1 - share) ** 2;
  atFoot[col] -= (step * (1 - share)) / all;
  atFoot[col + 1] -= (step * share) / all;
}

const steps = new Int16Array(COLS * ROWS);
for (let row = 0; row < ROWS; row += 1) {
  for (let col = 0; col < COLS; col += 1) {
    const x = MODEL_BOX.minX + (GRID.fromCol + col) * stepX;
    const z = MODEL_BOX.maxZ - (GRID.fromRow + row) * stepZ;
    const trueAt = (px, pz) =>
      Math.max(isByPier(px, pz) ? PIER_M : FLOOR_M, demAt(px, pz, stepX / 2, stepZ / 2));
    let y = trueAt(x, z);
    const toModel = outsideM(MODEL_BOX, x, z);
    const isEdge = toModel === 0;
    if (toModel < MODEL_FADE_M) {
      const [ex, ez] = [
        clamp(x, MODEL_BOX.minX, MODEL_BOX.maxX),
        clamp(z, MODEL_BOX.minZ, MODEL_BOX.maxZ),
      ];
      const edge = modelEdgeAt(ex, ez);
      y += (edge - trueAt(ex, ez)) * (1 - smooth(toModel / MODEL_FADE_M));
      if (isEdge) y = edge;
    }
    const toQuarter = outsideM(DISTRICT_BOX, x, z);
    if (!isEdge && toQuarter < QUARTER_FADE_M && z > MODEL_BOX.maxZ) {
      const there = quarterEdgeAt(x, z);
      // The corner belongs to both, and the model does not move.
      const share = (1 - smooth(toQuarter / QUARTER_FADE_M)) * smooth(toModel / 40);
      y += (there - y) * (toQuarter === 0 ? 1 : share);
    }
    if (!isEdge && z > FOOT_Z - FOOT_FADE_M && x > MODEL_BOX.minX) {
      // The rows on either side of the line are both as high as the line is. The slope breaks there,
      // and halfway between two rows that break was a step in the street.
      const isByLine = Math.abs(z - FOOT_Z) < stepZ;
      const there =
        land.groundAt(x, isByLine ? FOOT_Z : Math.min(z, FOOT_Z + 60)) +
        (isByLine ? atFoot[col] : 0);
      const share = isByLine ? 1 : smooth((z - FOOT_Z + FOOT_FADE_M) / FOOT_FADE_M);
      y += (Math.max(there, FLOOR_M) - y) * share;
    }
    steps[row * COLS + col] = Math.round(Math.max(FLOOR_M, y) * 100);
  }
}
await vite.close();
const file = gzipSync(new Uint8Array(steps.buffer), { level: 9 });
writeFileSync(new URL('content/osm/outer-heights.bin', ROOT), file);
console.log(`${COLS} x ${ROWS} heights, ${(file.length / 1024).toFixed(0)} KB`);
