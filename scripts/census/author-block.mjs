/**
 * Authors the Stonemill block: census -> append-only delta documents.
 *
 * Reads docs/stonemill-block/census.json (OSM/DataSF ground truth) plus the pinned OSM
 * cache (for the Valencia Street centreline), lays out every prop, and writes:
 *
 *   content/deltas/sf_m001_p006.json   (and _p007 for the 17th St end)
 *   docs/stonemill-block/CENSUS.md     the HP1 census, one row per feature type
 *   docs/stonemill-block/census-counts.json   machine-readable counts for the vitest
 *
 * Provenance per row: `osm` / `datasf` exact positions from the census; `inferred`
 * SF-standard streetscape placement (no photos were available — see the goal doc's
 * ground-truth note). Street trees are NOT re-placed: the bake already instances the
 * DataSF inventory, and doubling them would be a parity failure, not a parity win.
 *
 * Deltas are append-only and attributed. Re-running this script rewrites the two files
 * wholesale — acceptable only until a human edit lands in them; after that, append.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const census = JSON.parse(
  readFileSync(join(ROOT, 'docs', 'stonemill-block', 'census.json'), 'utf8'),
);
const osm = JSON.parse(
  readFileSync(join(ROOT, 'pipeline', '.cache', 'mission16th', 'osm-overpass.json'), 'utf8'),
);

// Same ENU math as scripts/census/fetch.mjs (mirrors packages/shared/src/coords.ts).
const A = 6378137,
  F = 1 / 298.257223563,
  E2 = F * (2 - F);
const ORIGIN = { latitudeDeg: 37.7793, longitudeDeg: -122.4193 };
const D2R = Math.PI / 180;
function toEcef(latDeg, lonDeg) {
  const phi = latDeg * D2R,
    lambda = lonDeg * D2R,
    sinPhi = Math.sin(phi);
  const n = A / Math.sqrt(1 - E2 * sinPhi * sinPhi);
  return {
    x: n * Math.cos(phi) * Math.cos(lambda),
    y: n * Math.cos(phi) * Math.sin(lambda),
    z: n * (1 - E2) * sinPhi,
  };
}
const originEcef = toEcef(ORIGIN.latitudeDeg, ORIGIN.longitudeDeg);
const oPhi = ORIGIN.latitudeDeg * D2R,
  oLam = ORIGIN.longitudeDeg * D2R;
function toLocal(latDeg, lonDeg) {
  const p = toEcef(latDeg, lonDeg);
  const dx = p.x - originEcef.x,
    dy = p.y - originEcef.y,
    dz = p.z - originEcef.z;
  const east = -Math.sin(oLam) * dx + Math.cos(oLam) * dy;
  const north =
    -Math.sin(oPhi) * Math.cos(oLam) * dx -
    Math.sin(oPhi) * Math.sin(oLam) * dy +
    Math.cos(oPhi) * dz;
  return { x: east, z: -north };
}

// --- The Valencia centreline between 16th and 17th, from the pinned OSM ways ---
const valenciaPts = [];
for (const e of osm.elements) {
  if (e.type === 'way' && e.tags?.name === 'Valencia Street' && e.tags?.highway) {
    for (const g of e.geometry ?? []) {
      const p = toLocal(g.lat, g.lon);
      // 1585 is the 16th St junction, 1765.3 the 17th; the way runs on past both.
      if (p.z > 1580 && p.z < 1768) valenciaPts.push(p);
    }
  }
}
if (valenciaPts.length < 2) throw new Error('no Valencia centreline points in cache');
valenciaPts.sort((a, b) => a.z - b.z);
const A16 = valenciaPts[0]; // 16th St end (north)
const A17 = valenciaPts[valenciaPts.length - 1]; // 17th St end (south)
const axis = { x: A17.x - A16.x, z: A17.z - A16.z };
const blockLen = Math.hypot(axis.x, axis.z);
const d = { x: axis.x / blockLen, z: axis.z / blockLen }; // unit, pointing south
const east = { x: d.z, z: -d.x }; // unit, street's east side
const streetYaw = Math.atan2(d.x, d.z); // engine yaw: 0 faces +z
console.log(
  `Valencia 16th->17th: ${blockLen.toFixed(0)} m, 16th at (${A16.x.toFixed(1)}, ${A16.z.toFixed(1)})`,
);

/** Point at distance t from 16th along the street, offset metres toward the east side. */
function at(t, offset) {
  return { x: A16.x + d.x * t + east.x * offset, z: A16.z + d.z * t + east.z * offset };
}

// --- SF streetscape constants (metres). Valencia: ~12.2 m roadway, ~4.6 m sidewalks,
// curbside protected bike lanes (the 2024+ configuration, after the centre-running pilot).
// Curb face sits 6.1 m from the centreline; furniture stands just inside it.
const FURNITURE = 6.9; // trash cans, meters, lamps: just inside the curb
const RACK = 7.4; // bike racks sit deeper into the sidewalk
const BIKE_LANE = 4.4; // centre of the curbside bike lane
const PARKLET = 5.2; // parklets occupy the parking lane against the curb

// --- Delta assembly ---
const yawQ = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
const ONE = { x: 1, y: 1, z: 1 };
const BASE_TS = 1755300000000;
let seq = 0;
const deltas = [];
const counts = {};

function add(model, x, z, yaw = 0, scale = ONE, kind = model) {
  seq += 1;
  deltas.push({
    deltaId: `sm-${String(seq).padStart(3, '0')}`,
    op: 'add',
    author: 'claude',
    ts: BASE_TS + seq,
    baseBakeRevision: 1,
    featureId: `grandfun:stonemill/${String(seq).padStart(3, '0')}`,
    modelId: `mdl_block${model.replace(/[^a-z0-9]/g, '')}`,
    transform: {
      position: { x: Number(x.toFixed(2)), y: 0, z: Number(z.toFixed(2)) },
      rotation: yawQ(yaw),
      scale,
    },
  });
  counts[kind] = (counts[kind] ?? 0) + 1;
}

const faceStreet = (side) => streetYaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);

// Trash cans: one at each corner, one mid-block each side. SFMTA places them at
// intersections first.
for (const t of [12, blockLen - 12]) {
  for (const side of [-1, 1]) {
    const p = at(t, side * FURNITURE);
    add('sf-trash-can', p.x, p.z, faceStreet(side), ONE, 'sf-trash-can');
  }
}
for (const side of [-1, 1]) {
  const p = at(blockLen * 0.55, side * FURNITURE);
  add('sf-trash-can', p.x, p.z, faceStreet(side), ONE, 'sf-trash-can');
}

// Bike racks: exact OSM nodes, plus two inferred outside Stonemill (561, east side).
const rackSpots = [];
for (const e of census.elements) {
  if (e.tags?.amenity === 'bicycle_parking')
    rackSpots.push({ x: e.local.x, z: e.local.z, provenance: 'osm' });
}
const stonemill = census.elements.find((e) => e.tags?.name === 'Stonemill Matcha');
{
  // Project Stonemill onto the street axis, racks at the kerb-side furniture line.
  const sx = stonemill.local.x - A16.x,
    sz = stonemill.local.z - A16.z;
  const t = sx * d.x + sz * d.z;
  for (const dt of [-4, 4]) {
    const p = at(t + dt, RACK);
    rackSpots.push({ x: p.x, z: p.z, provenance: 'inferred' });
  }
}
for (const spot of rackSpots) {
  add('bike-rack', spot.x, spot.z, streetYaw, ONE, 'bike-rack', spot.provenance);
  // One locked bike per rack, nudged off the rack plane, yaw jittered deterministically.
  const jitter = (((seq * 37) % 20) - 10) * 0.02;
  add(
    'city-bike',
    spot.x + east.x * 0.35,
    spot.z + east.z * 0.35,
    streetYaw + jitter,
    ONE,
    'city-bike',
  );
}

// Street lamps: staggered, ~28 m spacing, alternating sides.
let lampSide = 1;
for (let t = 14; t < blockLen - 8; t += 28) {
  const p = at(t, lampSide * FURNITURE);
  add('street-lamp', p.x, p.z, faceStreet(lampSide), ONE, 'street-lamp');
  lampSide = -lampSide;
}

// Parking meters: both parking lanes, 8 m pitch, clear of corners and the parklets.
const parkletTs = [blockLen * 0.42, blockLen * 0.68];
for (const side of [-1, 1]) {
  for (let t = 20; t < blockLen - 20; t += 8) {
    if (side > 0 && parkletTs.some((pt) => Math.abs(t - pt) < 7)) continue;
    const p = at(t, side * FURNITURE);
    add('parking-meter', p.x, p.z, faceStreet(side), ONE, 'parking-meter');
  }
}

// Hydrants: diagonal corners, per SFFD spacing on commercial blocks.
for (const [t, side] of [
  [8, 1],
  [blockLen - 8, -1],
]) {
  const p = at(t, side * FURNITURE);
  add('fire-hydrant', p.x, p.z, faceStreet(side), ONE, 'fire-hydrant');
}

// Newspaper boxes: a cluster by the 16th St corner, west side.
for (const dt of [16, 17.1, 18.2]) {
  const p = at(dt, -RACK);
  add('newspaper-box', p.x, p.z, faceStreet(-1), ONE, 'newspaper-box');
}

// Utility cabinets: one near each corner, back of sidewalk.
for (const [t, side] of [
  [6, -1],
  [blockLen - 6, 1],
]) {
  const p = at(t, side * (RACK + 1.2));
  add('utility-box', p.x, p.z, faceStreet(side), ONE, 'utility-box');
}

// Parklets: Valencia's signature. Two, east side parking lane (one fronting Stonemill's
// stretch), scaled to a 2.2 x 5.5 m platform.
for (const t of parkletTs) {
  const p = at(t, PARKLET);
  add('parklet', p.x, p.z, streetYaw, { x: 1.2, y: 1, z: 2.5 }, 'parklet');
}

// Crosswalks: continental bars across Valencia at both intersections. Bars are the unit
// paint quad stretched to 0.45 x 2.6 m, long axis along traffic, arrayed across the road.
for (const tEnd of [3, blockLen - 3]) {
  for (let k = -4; k <= 4; k += 1) {
    if (k === 0) continue;
    const p = at(tEnd, k * 1.25);
    add('paint-white', p.x, p.z, streetYaw, { x: 0.45, y: 1, z: 2.6 }, 'crosswalk-bar');
  }
}

// Centre line: dashed yellow reads as white at this palette; 2 m dashes, 6 m pitch.
for (let t = 12; t < blockLen - 12; t += 6) {
  const p = at(t, 0);
  add('paint-white', p.x, p.z, streetYaw, { x: 0.12, y: 1, z: 2 }, 'centre-dash');
}

// Curbside bike lanes, both directions: one long green strip each.
for (const side of [-1, 1]) {
  const p = at(blockLen / 2, side * BIKE_LANE);
  add('paint-green', p.x, p.z, streetYaw, { x: 1.5, y: 1, z: blockLen - 24 }, 'bike-lane');
}

// --- Split by tile and write the documents ---
const byTile = new Map();
for (const delta of deltas) {
  const { x, z } = delta.transform.position;
  const tileId = `sf_${x < 0 ? 'm' : 'p'}${String(Math.abs(Math.floor(x / 250))).padStart(3, '0')}_${z < 0 ? 'm' : 'p'}${String(Math.abs(Math.floor(z / 250))).padStart(3, '0')}`;
  if (!byTile.has(tileId)) byTile.set(tileId, []);
  byTile.get(tileId).push(delta);
}

const deltasDir = join(ROOT, 'content', 'deltas');
mkdirSync(deltasDir, { recursive: true });
for (const [tileId, tileDeltas] of byTile) {
  // Rewrite only this script's own sm-* rows; anything else in the document (the
  // facade replace deltas, future hand edits) is preserved. Rewriting wholesale once
  // silently dropped all 26 facades.
  const path = join(deltasDir, `${tileId}.json`);
  let kept = [];
  try {
    kept = JSON.parse(readFileSync(path, 'utf8')).deltas.filter(
      (delta) => !String(delta.deltaId).startsWith('sm-'),
    );
  } catch {
    // First run: nothing to keep.
  }
  const doc = {
    schemaVersion: 1,
    contractVersion: '0.1.0',
    tileId,
    deltas: [...tileDeltas, ...kept],
  };
  writeFileSync(path, JSON.stringify(doc, null, 2) + '\n');
  console.log(`${tileId}: ${tileDeltas.length} authored + ${kept.length} preserved`);
}

// --- CENSUS.md + machine-readable counts ---
const treeRows = census.elements.filter((e) => e.tags?.source === 'datasf-street-trees');
const nearStreet = treeRows.filter((e) => {
  const sx = e.local.x - A16.x,
    sz = e.local.z - A16.z;
  const t = sx * d.x + sz * d.z,
    o = sx * east.x + sz * east.z;
  return t > -5 && t < blockLen + 5 && Math.abs(o) < 12;
});
const businesses = census.elements.filter((e) => {
  if (!e.tags?.name) return false;
  const sx = e.local.x - A16.x,
    sz = e.local.z - A16.z;
  const t = sx * d.x + sz * d.z,
    o = sx * east.x + sz * east.z;
  return t > -5 && t < blockLen + 5 && Math.abs(o) < 25;
});

const countsOut = { ...counts, 'street-tree (baked, datasf)': nearStreet.length };
writeFileSync(
  join(ROOT, 'docs', 'stonemill-block', 'census-counts.json'),
  JSON.stringify(
    { deltaCounts: counts, bakedTrees: nearStreet.length, tiles: [...byTile.keys()] },
    null,
    2,
  ) + '\n',
);

const md = [
  '# Stonemill block census — Valencia St, 16th → 17th',
  '',
  'Ground truth: OpenStreetMap (pinned Overpass attic 2026-08-01, © OpenStreetMap',
  'contributors, ODbL-1.0) and DataSF (public domain), via `scripts/census/fetch.mjs`.',
  'No photos were available in this authoring pass, so rows marked `inferred` follow',
  'SFMTA/SF Better Streets standard placement instead of a photo survey; rows marked',
  '`osm`/`datasf` are exact mapped positions. Street trees are placed by the bake from',
  'DataSF and are deliberately not duplicated here.',
  '',
  `Block frame: 16th St corner (${A16.x.toFixed(1)}, ${A16.z.toFixed(1)}) to 17th St`,
  `corner (${A17.x.toFixed(1)}, ${A17.z.toFixed(1)}), ${blockLen.toFixed(0)} m. Local ENU`,
  'metres, origin SF City Hall.',
  '',
  '| feature | count | provenance | placement |',
  '| --- | --- | --- | --- |',
  `| sf-trash-can | ${counts['sf-trash-can']} | inferred | corners + mid-block, furniture line |`,
  `| bike-rack | ${counts['bike-rack']} | 3 osm + 2 inferred | mapped nodes + Stonemill frontage |`,
  `| city-bike | ${counts['city-bike']} | inferred | one locked per rack (jackable) |`,
  `| street-lamp | ${counts['street-lamp']} | inferred | staggered, 28 m pitch |`,
  `| parking-meter | ${counts['parking-meter']} | inferred | both parking lanes, 8 m pitch |`,
  `| fire-hydrant | ${counts['fire-hydrant']} | inferred | diagonal corners |`,
  `| newspaper-box | ${counts['newspaper-box']} | inferred | 16th St cluster |`,
  `| utility-box | ${counts['utility-box']} | inferred | back of sidewalk at corners |`,
  `| parklet | ${counts['parklet']} | inferred | east-side parking lane |`,
  `| crosswalk-bar | ${counts['crosswalk-bar']} | inferred | continental, both crossings |`,
  `| centre-dash | ${counts['centre-dash']} | inferred | 6 m pitch |`,
  `| bike-lane | ${counts['bike-lane']} | inferred | curbside, both directions |`,
  `| street-tree | ${nearStreet.length} | datasf (baked) | exact inventory positions |`,
  '',
  `## Businesses on the block (${businesses.length}, from OSM)`,
  '',
  ...businesses
    .sort((a, b) =>
      (a.tags['addr:housenumber'] ?? '').localeCompare(b.tags['addr:housenumber'] ?? ''),
    )
    .map(
      (e) =>
        `- ${e.tags.name} (${e.tags['addr:housenumber'] ?? '?'} — ${e.id}) at (${e.local.x}, ${e.local.z})`,
    ),
  '',
].join('\n');
writeFileSync(join(ROOT, 'docs', 'stonemill-block', 'CENSUS.md'), md);

console.log('counts:', JSON.stringify(countsOut));
console.log(
  `CENSUS.md: ${businesses.length} businesses, ${nearStreet.length} baked trees on the block`,
);
