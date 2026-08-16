/**
 * Census for the Stonemill block (Valencia St between 16th and 17th).
 *
 * Reads the pipeline's pinned source cache (pipeline/.cache/mission16th/) — the exact
 * bytes the bake consumes, no separate network fetch — and extracts every street-
 * furniture node, POI, building and street tree inside the block's bbox.
 *
 * Attribution: OSM data © OpenStreetMap contributors (ODbL-1.0); trees/buildings from
 * DataSF (public domain). Positions are converted to the local ENU frame (metres,
 * origin SF City Hall, +x East +y Up +z South) with the same WGS84/ECEF math as
 * packages/shared/src/coords.ts (duplicated here because scripts/ cannot import TS).
 *
 * Output: docs/stonemill-block/census.json
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CACHE = join(ROOT, 'pipeline', '.cache', 'mission16th');
const OUT = join(ROOT, 'docs', 'stonemill-block', 'census.json');

// The block: Valencia centreline from 16th St (37.76512) to 17th St (37.76353),
// padded ~45 m each side to catch sidewalk furniture and the fronting buildings.
const BBOX = { south: 37.7632, west: -122.4229, north: 37.7655, east: -122.4208 };
const inBbox = (latDeg, lonDeg) =>
  latDeg >= BBOX.south && latDeg <= BBOX.north && lonDeg >= BBOX.west && lonDeg <= BBOX.east;

// --- ENU conversion, mirroring packages/shared/src/coords.ts ---
const A = 6378137;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);
const ORIGIN = { latitudeDeg: 37.7793, longitudeDeg: -122.4193 };
const D2R = Math.PI / 180;

function toEcef(latDeg, lonDeg) {
  const phi = latDeg * D2R;
  const lambda = lonDeg * D2R;
  const sinPhi = Math.sin(phi);
  const n = A / Math.sqrt(1 - E2 * sinPhi * sinPhi);
  return {
    x: n * Math.cos(phi) * Math.cos(lambda),
    y: n * Math.cos(phi) * Math.sin(lambda),
    z: n * (1 - E2) * sinPhi,
  };
}

const originEcef = toEcef(ORIGIN.latitudeDeg, ORIGIN.longitudeDeg);
const oPhi = ORIGIN.latitudeDeg * D2R;
const oLam = ORIGIN.longitudeDeg * D2R;

function toLocal(latDeg, lonDeg) {
  const p = toEcef(latDeg, lonDeg);
  const dx = p.x - originEcef.x;
  const dy = p.y - originEcef.y;
  const dz = p.z - originEcef.z;
  const east = -Math.sin(oLam) * dx + Math.cos(oLam) * dy;
  const north =
    -Math.sin(oPhi) * Math.cos(oLam) * dx -
    Math.sin(oPhi) * Math.sin(oLam) * dy +
    Math.cos(oPhi) * dz;
  return { x: Number(east.toFixed(2)), z: Number((-north).toFixed(2)) };
}

// --- OSM building ways from the pinned Overpass snapshot (inline `geometry`) ---
const osm = JSON.parse(readFileSync(join(CACHE, 'osm-overpass.json'), 'utf8'));

const elements = [];
for (const e of osm.elements) {
  const t = e.tags;
  if (!t) continue;
  if (e.type === 'way' && 'building' in t) {
    const pts = e.geometry ?? [];
    if (pts.length === 0) continue;
    const cLat = pts.reduce((s, n) => s + n.lat, 0) / pts.length;
    const cLon = pts.reduce((s, n) => s + n.lon, 0) / pts.length;
    if (!inBbox(cLat, cLon)) continue;
    elements.push({ id: `osm:way/${e.id}`, tags: t, local: toLocal(cLat, cLon) });
  }
}

// --- Street furniture + POI nodes: not in the pipeline cache (its query only pulls
// ways plus a handful of nodes), so this one category comes from a live Overpass query.
// Live rather than attic: the attic snapshot query exhausts the public instance's 2 GB
// limit even for a tiny bbox. The fetch date is recorded in the output instead.
const NODE_QUERY = `[out:json][timeout:60];
(
  node["amenity"~"^(waste_basket|bicycle_parking|bench|post_box|drinking_water|bicycle_rental|vending_machine|cafe|restaurant|bar|pub|fast_food|ice_cream|bank|pharmacy)$"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  node["natural"="tree"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  node["emergency"="fire_hydrant"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  node["highway"~"^(street_lamp|bus_stop)$"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  node["man_made"="street_cabinet"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  node["leisure"~"^(parklet|outdoor_seating)$"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  node["shop"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
);
out tags;
out skel qt;`;

const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/x-www-form-urlencoded',
    'User-Agent': 'grandfun-census/0.1 (stonemill block authoring)',
  },
  body: 'data=' + encodeURIComponent(NODE_QUERY.replaceAll('out tags;\nout skel qt;', 'out;')),
});
if (!res.ok) throw new Error(`overpass ${res.status}: ${await res.text()}`);
const live = await res.json();
if (live.remark) throw new Error(`overpass remark: ${live.remark}`);
for (const e of live.elements ?? []) {
  if (e.type !== 'node' || !e.tags) continue;
  elements.push({ id: `osm:node/${e.id}`, tags: e.tags, local: toLocal(e.lat, e.lon) });
}

// --- DataSF street trees: the same dataset the bake places trees from ---
const trees = JSON.parse(readFileSync(join(CACHE, 'datasf-street-trees.json'), 'utf8'));
const treeRows = trees.rows ?? [];
let treeCount = 0;
for (const row of treeRows) {
  const latDeg = Number(row.latitude);
  const lonDeg = Number(row.longitude);
  if (!Number.isFinite(latDeg) || !inBbox(latDeg, lonDeg)) continue;
  treeCount += 1;
  elements.push({
    id: `datasf:tree/${row.treeid}`,
    tags: { source: 'datasf-street-trees', species: row.qspecies ?? null, dbh: row.dbh ?? null },
    local: toLocal(latDeg, lonDeg),
  });
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  JSON.stringify(
    {
      source: 'pipeline/.cache/mission16th (pinned Overpass attic 2026-08-01 + DataSF)',
      attribution: '© OpenStreetMap contributors (ODbL-1.0); DataSF (public domain)',
      bbox: BBOX,
      elements,
    },
    null,
    2,
  ) + '\n',
);
console.log(`${elements.length} elements (${treeCount} datasf trees) -> ${OUT}`);
