/**
 * Lays the freeways of the city: their lines from the map, their heights from the ground and the
 * streets below, where they end on either side and where their columns can stand.
 *
 *   node scripts/freeway/lay.mjs            writes lines.ts and lots-laid.ts of packages/engine/src/freeway
 *   node scripts/freeway/lay.mjs --check    says whether that is what lies there
 *
 * It reads content/osm/freeways.txt, content/osm/san-francisco-ways.txt and content/sf/ground.bin,
 * and has to run again when one of them changes in South of Market or by the Caltrain yard.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { format, resolveConfig } from 'prettier';

import { readCity } from './city.mjs';
import { cutEdges, standColumns, tuckEnds } from './decks.mjs';
import { solve } from './heights.mjs';
import { layRoads, readFreeways } from './net.mjs';
import { DROPPED } from './roads.mjs';
import { lotsUnder } from './under.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FREEWAY = join(ROOT, 'packages/engine/src/freeway');

const freeways = readFreeways(ROOT);
const roads = layRoads(freeways);
const city = await readCity(ROOT, roads, freeways);
solve(roads, city);
cutEdges(roads);
const missing = standColumns(roads, city);
tuckEnds(roads);
for (const { road, from, to } of missing) console.warn(`${road}: nowhere to stand from ${from} to ${to} m`); // prettier-ignore

const cm = (value) => Math.round(value * 100);
/** Each number as its difference from the one before it in the same column. */
function steps(rows) {
  const last = [];
  return rows
    .map((row) => {
      const out = row.map((value, i) => value - (last[i] ?? 0));
      row.forEach((value, i) => (last[i] = value));
      return out.join(' ');
    })
    .join(';');
}

const lines = [];
for (const { name, stations, bents, line, from } of Object.values(roads)) {
  const rows = stations.map((at) => [
    cm(at.x), cm(at.z), cm(at.y), Math.round(at.g * 10), Math.round(at.bank * 1000), cm(at.half),
    cm(at.left), cm(at.right), at.leftKind, at.rightKind, at.lanes,
  ]); // prettier-ignore
  const columns = bents.map(({ s, at, inStreet }) => {
    const i = Math.max(1, stations.findIndex((station) => station.s >= s)); // prettier-ignore
    const [a, b] = [stations[i - 1], stations[i]];
    const t = (s - a.s) / (b.s - a.s);
    const mix = (key) => a[key] + (b[key] - a[key]) * t;
    return [s, ...at.flatMap((u, n) => {
      const [x, z] = [mix('x') - mix('hz') * u, mix('z') + mix('hx') * u];
      return [Math.round(u * 10), Math.round((city.heightAt(x, z) - mix('y')) * 10), inStreet[n] ? 1 : 0];
    })].join(' ');
  }); // prettier-ignore
  // What comes before it on the ground, for whoever drives up from there.
  const lead = line
    .filter(({ s }, i) => (s < from || s > from + stations.at(-1).s) && i % 6 === 0)
    .map(({ x, z }) => [cm(x), cm(z)]);
  lines.push(`  {\n    name: '${name}',\n    stations: '${steps(rows)}',\n    bents: '${columns.join(';')}',\n    lead: '${steps(lead)}',\n  },`); // prettier-ignore
}
/** The road over the Bay, which `sights/bay-bridge.ts` stands in for. */
const overBay = Object.values(roads).flatMap(({ line, from, stations, spec }) => {
  if (spec.endM === undefined && spec.startM === undefined) return [];
  const to = from + stations.at(-1).s;
  const rest = line.filter(({ s }) => (spec.endM === undefined ? s < from + 6 : s > to - 6));
  return [rest.filter((_, i) => i % 40 === 0 || i === rest.length - 1)];
});
const gone = [...DROPPED.map((id) => freeways.get(id).points), ...overBay].map(
  (points) => `  '${steps(points.map(({ x, z }) => [cm(x), cm(z)]))}',`,
);

const text = `/**
 * The freeways of the city, laid out by \`scripts/freeway/lay.mjs\`. Do not change by hand.
 * Lines: map data © OpenStreetMap contributors, ODbL. Read by \`./plan.ts\`.
 */

/**
 * \`stations\`: x, z, y in cm, ground in dm, bank in mm per m, half its width, the edges to the left
 * and the right in cm, the kinds of those, lanes. \`bents\`: metres along, then for each column dm to
 * the right, dm down to its ground, whether it stands in a street. All but those as differences.
 */
export const LINES: readonly {
  readonly name: string;
  readonly stations: string;
  readonly bents: string;
  readonly lead: string;
}[] = Object.freeze([
${lines.join('\n')}
]);

/** Ramps that lay on the ground and are not there any more. */
export const GONE: readonly string[] = Object.freeze([
${gone.join('\n')}
]);
`;

const lots = lotsUnder(roads, city).map(({ road, from, to, lo, hi, gate, heights }) => {
  const flat = [from * 10, to * 10, lo * 10, hi * 10, gate?.side ?? -1, (gate?.at ?? 0) * 10];
  return `  { road: '${road}', at: '${flat.map(Math.round).join(' ')}', heights: '${steps(heights.map((row) => row.map(cm)))}' },`; // prettier-ignore
});
const lotsText = `/**
 * The lots under the freeways, found by \`scripts/freeway/lay.mjs\` between the streets, the
 * houses and the columns. Do not change by hand. Read by \`./lots.ts\`.
 */

/**
 * \`at\`: from and to along the road, from and to across it, the side of the gate (0 left, 1 right,
 * 2 first end, 3 last end, -1 none) and where along that side, all in dm. \`heights\`: of the ground
 * in cm, across and then along, as differences.
 */
export const LOTS_LAID: readonly {
  readonly road: string;
  readonly at: string;
  readonly heights: string;
}[] = Object.freeze([
${lots.join('\n')}
]);
`;

const files = { 'lines.ts': text, 'lots-laid.ts': lotsText };
const isCheck = process.argv.includes('--check');
for (const [name, content] of Object.entries(files)) {
  const made = await format(content, { ...(await resolveConfig(FREEWAY)), parser: 'typescript' });
  const path = join(FREEWAY, name);
  if (!isCheck) writeFileSync(path, made);
  else if (readFileSync(path, 'utf8') !== made) {
    console.log(`${name} would be another one now`);
    process.exitCode = 1;
  }
}
console.log(`${Object.keys(roads).length} roads, ${(text.length / 1024).toFixed(0)} KB, ${lots.length} lots, ${(lotsText.length / 1024).toFixed(0)} KB`); // prettier-ignore
