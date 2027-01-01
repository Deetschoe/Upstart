/**
 * The outline of the city, for the map to show before it has looked at the ground itself:
 *
 *   node scripts/outer/coast.mjs
 *
 * Writes `packages/engine/src/ui/map-coast.ts` out of `map.bin` and the ground of the model. To be
 * run after `scripts/outer/map.mjs`.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

import { createServer } from 'vite';

const ROOT = new URL('../../', import.meta.url);
const SF = new URL('content/sf/', ROOT);
/** Between two looks at the ground, and how far the line may be from what was seen. */
const STEP_M = 16;
const SLACK_M = 60;
/** A pond or a rock smaller than this is not missed in the time it takes to look properly. */
const LEAST_M2 = 150_000;

const vite = await createServer({
  configFile: false,
  root: ROOT.pathname,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const load = (file) => vite.ssrLoadModule(`/packages/engine/src/${file}`);
const { isInBox, MODEL_BOX, OUTER_BOX } = await load('outer/ground.ts');
const { createOuterMapLand } = await load('outer/map-land.ts');
const { decodeSfGround } = await load('world/sf-ground.ts');
const { withSfSea } = await load('world/sf-sea.ts');
const { ROUND_STEP_M } = await load('bay/map-data.ts');
const { COAST_STEPS } = await load('ui/coast.ts');

const bare = (file) => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const index = JSON.parse(await readFile(new URL('outer/index.json', SF), 'utf8'));
const heights = new Int16Array(bare(gunzipSync(await readFile(new URL('outer/coarse.bin', SF)))));
const outer = createOuterMapLand(
  new Uint8Array(bare(gunzipSync(await readFile(new URL('outer/map.bin', SF))))),
  { ...index.coarse, heights },
);
const ground = await decodeSfGround(bare(await readFile(new URL('ground.bin', SF))));
const model = withSfSea(ground.heightfield, ground.isRoad);
/** The frame the model stands in is no land: there the city outside has the word. */
const FRAME_M = 20;

function isLand(x, z) {
  const { minX, maxX, minZ } = MODEL_BOX;
  const inModel = isInBox(MODEL_BOX, x, z) && Math.min(x - minX, maxX - x, z - minZ) > FRAME_M;
  if (inModel) return !model.isSea(x, z);
  // On past the county line, so that there is no seam to the land that is always drawn.
  return outer.surfaceAt(x, Math.min(z, OUTER_BOX.maxZ - 4)) !== 'sea';
}

const cols = Math.ceil((OUTER_BOX.maxX - OUTER_BOX.minX) / STEP_M);
const rows = Math.ceil((OUTER_BOX.maxZ - OUTER_BOX.minZ) / STEP_M) + 4;
const cells = Array.from({ length: cols * rows }, (_, at) =>
  isLand(
    OUTER_BOX.minX + ((at % cols) + 0.5) * STEP_M,
    OUTER_BOX.minZ + (Math.floor(at / cols) + 0.5) * STEP_M,
  ),
);
const at = (col, row) =>
  col >= 0 && row >= 0 && col < cols && row < rows && cells[row * cols + col];

/** The sides between land and water, each with the land on its right, by the corner it starts at. */
const sides = new Map();
const side = (from, to) => {
  const key = from.join();
  sides.set(key, [...(sides.get(key) ?? []), to]);
};
for (let row = 0; row < rows; row += 1) {
  for (let col = 0; col < cols; col += 1) {
    if (!at(col, row)) continue;
    if (!at(col, row - 1)) side([col, row], [col + 1, row]);
    if (!at(col + 1, row)) side([col + 1, row], [col + 1, row + 1]);
    if (!at(col, row + 1)) side([col + 1, row + 1], [col, row + 1]);
    if (!at(col - 1, row)) side([col, row + 1], [col, row]);
  }
}

const rings = [];
for (const [start] of sides) {
  while ((sides.get(start)?.length ?? 0) > 0) {
    const ring = [];
    let key = start;
    do {
      const to = sides.get(key).pop();
      ring.push([OUTER_BOX.minX + to[0] * STEP_M, OUTER_BOX.minZ + to[1] * STEP_M]);
      key = to.join();
    } while (key !== start);
    rings.push(ring);
  }
}

const areaOf = (ring) =>
  Math.abs(
    ring.reduce((sum, [x, z], n) => {
      const [nextX, nextZ] = ring[(n + 1) % ring.length];
      return sum + x * nextZ - nextX * z;
    }, 0) / 2,
  );
/** Douglas and Peucker: the corners that the line cannot do without. */
function thin(line) {
  const [[ax, az], [bx, bz]] = [line[0], line.at(-1)];
  const long = Math.hypot(bx - ax, bz - az);
  let [far, most] = [0, 0];
  line.forEach(([x, z], n) => {
    const off =
      long === 0
        ? Math.hypot(x - ax, z - az)
        : Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / long;
    if (off > most) [far, most] = [n, off];
  });
  if (most <= SLACK_M) return [line[0], line.at(-1)];
  return [...thin(line.slice(0, far + 1)).slice(0, -1), ...thin(line.slice(far))];
}

const bytes = [];
const number = (value) => {
  let left = value < 0 ? -value * 2 - 1 : value * 2;
  for (; left > 127; left = Math.floor(left / 128)) bytes.push((left % 128) + 128);
  bytes.push(left);
};
const kept = rings
  .filter((ring) => areaOf(ring) > LEAST_M2)
  .map((ring) => thin([...ring, ring[0]]).slice(0, -1));
for (const ring of kept) {
  // The first of the kinds of `bay/round-land.ts`, whose reader this is for.
  number(0);
  number(ring.length);
  let [beforeX, beforeZ] = [0, 0];
  for (const point of ring) {
    const [x, z] = point.map((each) => Math.round(each / ROUND_STEP_M / COAST_STEPS));
    number(x - beforeX);
    number(z - beforeZ);
    [beforeX, beforeZ] = [x, z];
  }
}
await writeFile(
  new URL('packages/engine/src/ui/map-coast.ts', ROOT),
  `/** The outline of the city and of its lakes. Written by \`scripts/outer/coast.mjs\`; do not edit. */
export const COAST =
  '${Buffer.from(bytes).toString('base64')}';
`,
);
await vite.close();
console.log(
  `${kept.length} rings, ${kept.reduce((sum, { length }) => sum + length, 0)} corners, ${bytes.length} bytes`,
);
