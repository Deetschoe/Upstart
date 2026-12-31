// The houses round the bought model, out of the city's own survey of them:
//
//   node scripts/outer/houses.mjs SOURCES
//
// DataSF's building footprints (ynuv-fyni, public domain dedication and licence) say where every
// house stands and how high its roof is, OpenStreetMap which of them have a shop or are a warehouse.
// Both are fetched into SOURCES once. What stands on ground of ours is kept, straightened to a hand's breadth,
// and written to `content/osm/outer-houses.txt`, a line each: what it is used for, its height in
// decimetres, and its outline in decimetres of the game, west to east and north to south, each
// corner from the one before. A `/` starts the outline of a yard inside it.
//
// The model was cut out of the world, and most houses near the cut fell out of it. Those are written
// to `content/osm/rim-houses.txt` in the same way, for `optimise-sf.mjs` to put up.
//
// Wants `model-roofs.json` in SOURCES, which `seams.mjs` leaves there.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

import { createServer } from 'vite';

import { kept, toWorld } from './lib.mjs';

const ROOT = new URL('../../', import.meta.url);
const [sources] = process.argv.slice(2);
if (sources === undefined) throw new Error('Say which folder the downloads are in.');
const TABLE = 'https://data.sfgov.org/resource/ynuv-fyni.json';
const PAGE = 20_000;
/** Out of a straight line by less than this, a corner is the surveyor's hand and not the house. */
const STRAIGHT_M = 0.55;
const LEAST_M2 = 14;
const LEAST_YARD_M2 = 80;
const LEAST_HIGH_M = 2.2;
/**
 * The survey has masts, chimneys and lift shafts for houses too. As a block with windows the one on
 * the hill over the Castro was a tower of sixty floors; `bay/far-places.ts` draws the mast it is.
 */
const MOST_HIGH_M = 100;
const MOST_SLENDER = 3.5;
/** As far in from the model's edge as `seams.mjs` notes its roofs, less the longest house. */
const RIM_M = 95;
/** A house the model has none of has less than this of it under a roof of the model. */
const FREE_SHARE = 0.12;
/**
 * South of here the map has every house, and whole estates have been pulled down since the survey: a
 * house of this size that it has less than this share of is gone. North of it the file is older, and
 * stays as it is.
 */
const GONE = { fromZ: 5112, leastM2: 70, share: 0.2 };
/** Big and low, and where things are made or kept. */
const SHED = { leastM2: 650, mostM: 15 };
/**
 * The Mission's yards, the docks, and what lies east of the freeway as far as Yosemite Slough: not
 * the schools on Bernal Heights, nor those of Visitacion Valley.
 */
const isInWorks = ([x, z]) =>
  z > 1875 && z < 6350 && x > (z < 3512 ? 150 : z < 5112 ? 1350 : 1900);

const vite = await createServer({
  configFile: false,
  root: ROOT.pathname,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
const { isInBox, isOuter, DISTRICT_BOX, MODEL_BOX } = await vite.ssrLoadModule(
  '/packages/engine/src/outer/ground.ts',
);
await vite.close();

const areaOf = (ring) =>
  ring.reduce((sum, [x, z], n) => {
    const [px, pz] = ring.at(n - 1);
    return sum + (px * z - x * pz) / 2;
  }, 0);

function centreOf(ring) {
  const area = areaOf(ring) * 6;
  const [ox, oz] = ring[0];
  let [x, z] = [0, 0];
  ring.forEach((to, n) => {
    const from = ring.at(n - 1);
    const turn = (from[0] - ox) * (to[1] - oz) - (to[0] - ox) * (from[1] - oz);
    x += (from[0] + to[0] - 2 * ox) * turn;
    z += (from[1] + to[1] - 2 * oz) * turn;
  });
  return [ox + x / area, oz + z / area];
}

function isInside(ring, x, z) {
  let inside = false;
  ring.forEach(([ax, az], n) => {
    const [bx, bz] = ring.at(n - 1);
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  });
  return inside;
}

/** Drops the corners that hardly turn, least first, as long as none of them matters. */
function straightened(ring) {
  const points = ring.filter(([x, z], n) => {
    const [px, pz] = ring.at(n - 1);
    return Math.hypot(x - px, z - pz) > 0.05;
  });
  while (points.length > 3) {
    let least = STRAIGHT_M;
    let at = -1;
    points.forEach(([x, z], n) => {
      const [ax, az] = points.at(n - 1);
      const [bx, bz] = points[(n + 1) % points.length];
      const long = Math.hypot(bx - ax, bz - az) || 1e-9;
      const off = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / long;
      if (off < least) [least, at] = [off, n];
    });
    if (at < 0) break;
    points.splice(at, 1);
  }
  return points;
}

// Every two metres that has a roof of the model over it.
const covered = new Set();
for (const [ax, az, bx, bz, cx, cz] of JSON.parse(
  readFileSync(`${sources}/model-roofs.json`, 'utf8'),
)) {
  const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
  if (Math.abs(area) < 0.01) continue;
  for (let i = Math.floor(Math.min(ax, bx, cx) / 2); i <= Math.max(ax, bx, cx) / 2; i += 1) {
    for (let j = Math.floor(Math.min(az, bz, cz) / 2); j <= Math.max(az, bz, cz) / 2; j += 1) {
      const [dx, dz] = [i * 2 + 1 - ax, j * 2 + 1 - az];
      const u = (dx * (cz - az) - (cx - ax) * dz) / area;
      const v = ((bx - ax) * dz - dx * (bz - az)) / area;
      if (u >= 0 && v >= 0 && u + v <= 1) covered.add(`${i},${j}`);
    }
  }
}
const isModel = ([x, z]) => covered.has(`${Math.floor(x / 2)},${Math.floor(z / 2)}`);

/** Whether it stands near the model's edge, on ground where the model has nothing. */
function isMissing(ring, [x, z]) {
  const { minX, maxX, minZ, maxZ } = MODEL_BOX;
  const off = Math.min(x - minX, maxX - x, z - minZ, maxZ - z);
  if (!isInBox(MODEL_BOX, x, z) || isInBox(DISTRICT_BOX, x, z) || off > RIM_M) return false;
  const [xs, zs] = [0, 1].map((axis) => ring.map((corner) => corner[axis]));
  let [all, under] = [0, 0];
  for (let atX = Math.min(...xs) + 0.5; atX < Math.max(...xs); atX += 1) {
    for (let atZ = Math.min(...zs) + 0.5; atZ < Math.max(...zs); atZ += 1) {
      if (!isInside(ring, atX, atZ)) continue;
      all += 1;
      if (isModel([atX, atZ])) under += 1;
    }
  }
  return under < all * FREE_SHARE;
}

/** What the map says of shops and of buildings, which came in as many files as it was asked for. */
const osm = (name) =>
  readdirSync(`${sources}/osm`)
    .filter((file) => file.startsWith(name) && file.endsWith('.json'))
    .flatMap((file) => JSON.parse(readFileSync(`${sources}/osm/${file}`, 'utf8')).elements);
const CELL = 40;
const near = new Map();
const keyOf = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
function note(element, what) {
  const { bounds } = element;
  const middle = bounds && {
    lon: (bounds.minlon + bounds.maxlon) / 2,
    lat: (bounds.minlat + bounds.maxlat) / 2,
  };
  const { lon, lat } = element.center ?? middle ?? element;
  if (lon === undefined) return;
  const [x, z] = toWorld(lon, lat);
  const key = keyOf(x, z);
  near.set(key, [...(near.get(key) ?? []), { x, z, what }]);
}
osm('shops').forEach((element) => note(element, 'shop'));
osm('build').forEach((element) => {
  const { building = '' } = element.tags ?? {};
  if (/^(retail|commercial|supermarket|shop)$/.test(building)) note(element, 'shop');
  if (/^(warehouse|industrial|hangar|shed_large|manufacture|depot|pier)$/.test(building)) {
    note(element, 'shed');
  }
});
function notedOn(ring, reach) {
  const [x, z] = centreOf(ring);
  const found = new Set();
  for (let i = -1; i <= 1; i += 1) {
    for (let j = -1; j <= 1; j += 1) {
      for (const at of near.get(keyOf(x + i * CELL, z + j * CELL)) ?? []) {
        const isBy = ring.some((from, n) => {
          const to = ring[(n + 1) % ring.length];
          const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
          const along = ((at.x - from[0]) * dx + (at.z - from[1]) * dz) / (dx * dx + dz * dz || 1);
          const share = Math.min(1, Math.max(0, along));
          return Math.hypot(at.x - from[0] - dx * share, at.z - from[1] - dz * share) < reach;
        });
        if (isBy || isInside(ring, at.x, at.z)) found.add(at.what);
      }
    }
  }
  return found;
}

// Every two metres of the south that has a house of the map over it.
const mapped = new Set();
function squaresIn(ring, use) {
  const zs = ring.map(([, z]) => z);
  for (let j = Math.ceil(Math.min(...zs) / 2 - 0.5); (j + 0.5) * 2 < Math.max(...zs); j += 1) {
    const z = (j + 0.5) * 2;
    const cuts = ring.flatMap(([ax, az], n) => {
      const [bx, bz] = ring.at(n - 1);
      return az > z === bz > z ? [] : [((bx - ax) * (z - az)) / (bz - az) + ax];
    });
    cuts.sort((a, b) => a - b);
    for (let n = 0; n + 1 < cuts.length; n += 2) {
      for (let i = Math.ceil(cuts[n] / 2 - 0.5); (i + 0.5) * 2 < cuts[n + 1]; i += 1) {
        use(j * 65_536 + i);
      }
    }
  }
}
for (const { geometry, members = [] } of osm('build')) {
  const lines = members.filter(({ role }) => role === 'outer').map((member) => member.geometry);
  for (const line of [geometry, ...lines]) {
    if (line === undefined) continue;
    const ring = line.filter(Boolean).map(({ lon, lat }) => toWorld(lon, lat));
    if (ring.some(([, z]) => z > GONE.fromZ)) squaresIn(ring, (key) => mapped.add(key));
  }
}
function isGone(ring, area) {
  if (area < GONE.leastM2 || ring.some(([, z]) => z < GONE.fromZ)) return false;
  let [all, there] = [0, 0];
  squaresIn(ring, (key) => {
    all += 1;
    if (mapped.has(key)) there += 1;
  });
  return there < all * GONE.share;
}

mkdirSync(`${sources}/houses`, { recursive: true });
const lines = [];
const rim = [];
const counts = { h: 0, s: 0, w: 0, gone: 0 };
for (let page = 0; ; page += 1) {
  const query = new URLSearchParams({
    $select: 'sf16_bldgid,hgt_median_m,hgt_maxcm,gnd_min_m,gnd_maxcm,shape',
    $order: 'sf16_bldgid',
    $limit: String(PAGE),
    $offset: String(page * PAGE),
  });
  const rows = JSON.parse(await kept(`${sources}/houses/${page}.json`, `${TABLE}?${query}`, 2));
  for (const row of rows) {
    const high = Number(row.hgt_median_m);
    if (!(high >= LEAST_HIGH_M)) continue;
    for (const polygon of row.shape?.coordinates ?? []) {
      const [ring, ...yards] = polygon.map((line) =>
        straightened(line.slice(1).map(([lon, lat]) => toWorld(lon, lat))),
      );
      const area = Math.abs(areaOf(ring));
      if (ring.length < 3 || area < LEAST_M2) continue;
      if (high > MOST_HIGH_M || high > MOST_SLENDER * Math.sqrt(area)) continue;
      const centre = centreOf(ring);
      const isRim = isMissing(ring, centre);
      if (!isRim) {
        if (!isOuter(...centre)) continue;
        if (isModel(centre) || ring.filter(isModel).length * 3 >= ring.length) continue;
      }
      if (isGone(ring, area)) {
        counts.gone += 1;
        continue;
      }
      const noted = notedOn(ring, 5);
      const isWorks = noted.has('shed') || isInWorks(centre);
      const isShed = isWorks && area > SHED.leastM2 && high < SHED.mostM;
      const use = isShed ? 'w' : noted.has('shop') ? 's' : 'h';
      counts[use] += 1;
      const wide = yards.filter(
        (yard) => yard.length > 2 && Math.abs(areaOf(yard)) > LEAST_YARD_M2,
      );
      const outlines = [ring, ...wide].map((line) => {
        let [px, pz] = [0, 0];
        return line
          .map(([x, z]) => {
            const [i, j] = [Math.round(x * 10), Math.round(z * 10)];
            const step = `${i - px} ${j - pz}`;
            [px, pz] = [i, j];
            return step;
          })
          .join(' ');
      });
      // Sorted by where they are, so that the file packs well and the bake is the same every time.
      const square = Math.floor(centre[1] / 500) * 100 + Math.floor(centre[0] / 500);
      (isRim ? rim : lines).push([
        square,
        `${use} ${Math.round(high * 10)} ${outlines.join(' / ')}`,
      ]);
    }
  }
  if (rows.length < PAGE) break;
}
const textOf = (
  houses,
) => `# Building footprints of the City and County of San Francisco (DataSF ynuv-fyni, PDDL).
# Written by scripts/outer/houses.mjs, which says what a line means.
${houses
  .sort(([a, one], [b, other]) => a - b || (one < other ? -1 : 1))
  .map(([, line]) => line)
  .join('\n')}
`;
const text = textOf(lines);
writeFileSync(new URL('content/osm/outer-houses.txt', ROOT), text);
writeFileSync(new URL('content/osm/rim-houses.txt', ROOT), textOf(rim));
console.log(
  `${lines.length} houses, ${rim.length} more on the model's rim`,
  counts,
  `${(text.length / 1e6).toFixed(1)} MB`,
);
