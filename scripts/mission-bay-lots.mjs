#!/usr/bin/env node
/**
 * Says where cars stand in the car parks of Mission Bay: in the very bays that the ground shader
 * paints there, see kind 23 in `render/sf-ground-shader.ts`, on ground that is level and nobody's
 * wall. Writes `packages/engine/src/missionbay/lot-plan.ts`, which is committed.
 *
 *   node scripts/mission-bay-lots.mjs     after optimise-sf.mjs, whose ground it stands them on
 */
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createServer } from 'vite';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT = join(ROOT, 'packages/engine/src/missionbay/lot-plan.ts');
/** What of the city is Mission Bay, in metres. */
const BOX = { minX: 1900, maxX: 2990, minZ: 420, maxZ: 1874 };
/** As the shader has them. */
const [BAY_M, ROW_M, DEEP_M] = [2.6, 15, 2.75];
/** How many of the bays are taken: scientists cycle, and there is no game on. */
const TAKEN = 0.42;
/** From the middle of a car to the tar of a street: half of it, and a pavement. */
const OFF_STREET_M = 5.4;
/** A car park is laid out again as this many metres of it, or one draw would hold too much. */
const CLUSTER_M = 110;

const vite = await createServer({
  root: ROOT,
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  cacheDir: join(tmpdir(), 'upstart-lots'),
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false },
});
const load = (path) => vite.ssrLoadModule(`/packages/engine/src/${path}`);
const [{ readLandUse }, { frameOf }, { decodeSfGround }, { dice }] = await Promise.all([
  load('world/sf-land-use.ts'),
  load('world/sf-land-map.ts'),
  load('world/sf-ground.ts'),
  load('places/sheet.ts'),
]);
const georef = JSON.parse(
  await readFile(join(ROOT, 'content/georef/san_francisco_california_usa.json'), 'utf8'),
);
const land = await readFile(join(ROOT, 'content/osm/san-francisco-land.txt'), 'utf8');
const bin = await readFile(join(ROOT, 'content/sf/ground.bin'));
const ground = await decodeSfGround(
  bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
);
await vite.close();
const { horizontalScale, offsetX, offsetZ } = georef.transform;
const { heightfield } = ground;
const roll = dice(715);

const inside = (x, y, ring) => {
  let odd = false;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
  });
  return odd;
};

/** Level, off the streets, and nothing standing on it. */
const isFree = (x, z) => {
  const y = heightfield.heightAt(x, z);
  if (y === null || y < 0.4) return false;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const [px, pz] = [x + Math.sin(a) * 3, z + Math.cos(a) * 3];
    const other = heightfield.heightAt(px, pz);
    if (other === null || Math.abs(other - y) > 0.3) return false;
  }
  // Nor on the pavement of a street, which lies over the edge of many a car park.
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    if (ground.isRoad(x + Math.sin(a) * OFF_STREET_M, z + Math.cos(a) * OFF_STREET_M)) return false;
  }
  return !ground.isRoad(x, z);
};

const clusters = new Map();
for (const { kind, rings } of readLandUse(land, horizontalScale)) {
  if (kind !== 'parking') continue;
  const ring = rings[0];
  const frame = frameOf(ring);
  if (frame === null || frame.wideM <= 8) continue;
  const { x: fx, y: fy, ux, uy, longM, wideM } = frame;
  const [midX, midZ] = [
    fx + (ux * longM - uy * wideM) / 2 + offsetX,
    offsetZ - (fy + (uy * longM + ux * wideM) / 2),
  ];
  if (midX < BOX.minX || midX > BOX.maxX || midZ < BOX.minZ || midZ > BOX.maxZ) continue;
  const row = wideM < ROW_M ? wideM : wideM / Math.floor(wideM / ROW_M);
  for (let q = 0; q + row <= wideM + 0.1; q += row) {
    for (const [deep, way] of wideM < ROW_M
      ? [[DEEP_M, 1]]
      : [
          [DEEP_M, 1],
          [row - DEEP_M, -1],
        ]) {
      // prettier-ignore
      for (let p = BAY_M * 1.5; p < longM - 2; p += BAY_M) {
        if (roll() > TAKEN) continue;
        const v = q + deep;
        const [x, y] = [fx + ux * p - uy * v, fy + uy * p + ux * v];
        const [gx, gz] = [x + offsetX, offsetZ - y];
        const corners = [[-2, -2.5], [2, -2.5], [2, 2.5], [-2, 2.5]]; // prettier-ignore
        const isIn = corners.every(([a, b]) =>
          inside(x + ux * a - uy * b, y + uy * a + ux * b, ring),
        );
        if (!isIn || !isFree(gx, gz)) continue;
        // Nose in, but for the one in five who will want to be gone fast.
        const nose = roll() < 0.2 ? way : -way;
        const yaw = Math.atan2(-uy * nose, -ux * nose);
        const key = [midX, midZ, Math.floor(p / CLUSTER_M), Math.floor(q / CLUSTER_M)].join();
        const list = clusters.get(key) ?? [];
        list.push([gx, gz, yaw]);
        clusters.set(key, list);
      }
    }
  }
}

const lists = [...clusters.values()].filter((list) => list.length > 5);
const text = lists.map((cars) =>
  cars
    .map(([x, z, yaw]) => `${Math.round(x * 10)} ${Math.round(z * 10)} ${Math.round(yaw * 100)}`)
    .join(' '),
);
await writeFile(
  OUTPUT,
  `/**
 * Cars that are parked: x and z in tenths of a metre and the way of the nose in hundredths of a
 * radian, a line for each draw. Written by scripts/mission-bay-lots.mjs. Do not edit.
 */
export const LOTS: readonly string[] = Object.freeze([
${text.map((line) => `  '${line}', // prettier-ignore`).join('\n')}
]);
`,
);
for (const cars of lists)
  console.log(cars.length, 'cars at', ...cars[0].slice(0, 2).map(Math.round));
