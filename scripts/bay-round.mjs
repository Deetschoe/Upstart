#!/usr/bin/env node
/**
 * Makes what lies round the city: the hills of the Bay Area as they stand on the horizon, and the
 * land, the water, the parks and the main roads that the map goes on with where the model ends.
 *
 * Writes `packages/engine/src/bay/relief-data.ts` and `packages/engine/src/bay/map-data.ts`, which
 * are committed, so that nobody needs a network to build the game. Both are in the game's own
 * metres: where things really are goes no further than this file.
 *
 * ## The hills
 *
 * Heights on a square grid, cut into right triangles that are halved again and again wherever the
 * land is not as flat as they are. How flat is flat enough goes by how far away it will be looked
 * at from, so that Twin Peaks has corners to spare and Mount Diablo has a dozen. What is written
 * down is one bit a triangle (halved or not) and one byte a corner; `bay/relief.ts` does the same
 * walk and gets the same triangles.
 *
 * ## The map
 *
 * Outlines with fewer corners the farther out they are, each corner as the step from the one before.
 *
 *   node scripts/bay-round.mjs [folder]   where the answers are kept, to be asked for only once
 *
 * Heights: U.S. Geological Survey, 3D Elevation Program. Shore lines and roads: U.S. Census Bureau,
 * TIGER/Line. Both are public domain. Parks: (c) OpenStreetMap contributors, ODbL.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URLSearchParams } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'packages/engine/src/bay');
const CACHE = process.argv[2] ?? join(tmpdir(), 'bay-round');

/** The model's zero in web mercator, what a unit of it is in the game, and where it was put. */
const ORIGIN = { x: -13_627_020.152, y: 4_548_809.86 };
const SCALE = 0.7901985237203235;
const OFFSET = { x: 489.34501119073946, z: -453.2260088773706 };
const EARTH_M = 6_378_137;
const RAD = Math.PI / 180;

const toGame = ([x, y]) => [(x - ORIGIN.x) * SCALE + OFFSET.x, -(y - ORIGIN.y) * SCALE + OFFSET.z];
const toMercator = (x, z) => [
  (x - OFFSET.x) / SCALE + ORIGIN.x,
  -(z - OFFSET.z) / SCALE + ORIGIN.y,
];
const fromDegrees = (lon, lat) =>
  toGame([EARTH_M * lon * RAD, EARTH_M * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2))]);

const LEVELS = 1024;
const CELL = 64;
const GRID = { x0: -17_500, z0: -22_000 };
/** What the map can be moved to. */
const MAP = { minX: -21_000, maxX: 34_000, minZ: -15_500, maxZ: 21_500 };
/** Farther east than this there are only freeways. */
const ROADS_MAX_X = 19_500;

// --- Asking ------------------------------------------------------------------------------------

async function kept(name, ask) {
  const file = join(CACHE, name);
  try {
    return await readFile(file);
  } catch {
    const response = await ask();
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    await mkdir(CACHE, { recursive: true });
    await writeFile(file, bytes);
    return bytes;
  }
}

const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb';
async function tiger(name, layer, where, box, slackM) {
  const query = new URLSearchParams({
    where,
    geometry: box.join(','),
    geometryType: 'esriGeometryEnvelope',
    inSR: '3857',
    outSR: '3857',
    outFields: 'NAME,MTFCC',
    maxAllowableOffset: String(slackM),
    f: 'geojson',
  });
  const text = await kept(name, () =>
    fetch(`${TIGER}/${layer}/query`, { method: 'POST', body: query }),
  );
  const { features } = JSON.parse(text.toString('utf8'));
  if (!Array.isArray(features) || features.length === 0) throw new Error(`${name}: nothing in it`);
  return features;
}

/** The one kind of picture that this server answers with: numbers in a row, or in tiles. */
function readTiff(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const isLittle = view.getUint16(0) === 0x4949;
  const tags = new Map();
  const at = view.getUint32(4, isLittle);
  const count = view.getUint16(at, isLittle);
  for (let n = 0; n < count; n += 1) {
    const entry = at + 2 + n * 12;
    const type = view.getUint16(entry + 2, isLittle);
    const many = view.getUint32(entry + 4, isLittle);
    const size = type === 3 ? 2 : 4;
    if (type !== 3 && type !== 4) continue;
    const from = many * size <= 4 ? entry + 8 : view.getUint32(entry + 8, isLittle);
    tags.set(
      view.getUint16(entry, isLittle),
      Array.from({ length: many }, (_, i) =>
        size === 2
          ? view.getUint16(from + i * 2, isLittle)
          : view.getUint32(from + i * 4, isLittle),
      ),
    );
  }
  const one = (tag) => tags.get(tag)?.[0];
  if ((one(259) ?? 1) !== 1 || one(258) !== 32) throw new Error('Not plain 32 bit numbers');
  const [wide, high] = [one(256), one(257)];
  const out = new Float32Array(wide * high);
  const isTiled = tags.has(324);
  const [w, h] = isTiled ? [one(322), one(323)] : [wide, one(278)];
  const across = Math.ceil(wide / w);
  (tags.get(isTiled ? 324 : 273) ?? []).forEach((from, n) => {
    const left = (n % across) * w;
    const top = Math.floor(n / across) * h;
    for (let y = 0; y < h && top + y < high; y += 1) {
      for (let x = 0; x < w && left + x < wide; x += 1) {
        out[(top + y) * wide + left + x] = view.getFloat32(from + (y * w + x) * 4, isLittle);
      }
    }
  });
  return { wide, high, out };
}

const ringsOf = ({ type, coordinates }) =>
  type === 'Polygon' ? coordinates : type === 'MultiPolygon' ? coordinates.flat() : [];
const linesOf = ({ type, coordinates }) => (type === 'LineString' ? [coordinates] : coordinates);

// --- The hills ---------------------------------------------------------------------------------

/** The Pacific's shore, roughly, from the Golden Gate southwards: x at a z. */
const PACIFIC = [
  [-1000, -8300], [4000, -8250], [7100, -7400], [12400, -6800], [20500, -8900], [25500, -8500],
  [31600, -6950], [35500, -2300], [51000, 1500], [90000, 6000],
]; // prettier-ignore
function coastAt(z) {
  const next = Math.max(1, PACIFIC.findIndex(([at]) => at > z)); // prettier-ignore
  const [[az, ax], [bz, bx]] = [PACIFIC[next - 1], PACIFIC[next]];
  return ax + ((bx - ax) * (z - az)) / (bz - az);
}

async function heights(water) {
  const [west, north] = toMercator(GRID.x0 - CELL / 2, GRID.z0 - CELL / 2);
  const [east, south] = toMercator(
    GRID.x0 + (LEVELS + 0.5) * CELL,
    GRID.z0 + (LEVELS + 0.5) * CELL,
  );
  const query = new URLSearchParams({
    bbox: [west, south, east, north].join(','),
    bboxSR: '3857',
    imageSR: '3857',
    size: `${LEVELS + 1},${LEVELS + 1}`,
    format: 'tiff',
    pixelType: 'F32',
    interpolation: 'RSP_BilinearInterpolation',
    f: 'image',
  });
  const bytes = await kept('heights.tif', () =>
    fetch(
      `https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?${query}`,
    ),
  );
  const { wide, high, out } = readTiff(bytes);
  if (wide !== LEVELS + 1 || high !== LEVELS + 1)
    throw new Error('Not the grid that was asked for');
  // Water has whatever height the survey plane saw. Where there is any, it is the sea or as good.
  const isWet = new Uint8Array(wide * high);
  for (const rings of water) {
    for (let row = 0; row < high; row += 1) {
      const z = GRID.z0 + row * CELL;
      const cuts = [];
      for (const ring of rings) {
        for (let i = 1; i < ring.length; i += 1) {
          const [ax, az] = ring[i - 1];
          const [bx, bz] = ring[i];
          if (az > z !== bz > z) cuts.push(ax + ((z - az) / (bz - az)) * (bx - ax));
        }
      }
      cuts.sort((a, b) => a - b);
      for (let c = 0; c + 1 < cuts.length; c += 2) {
        const from = Math.max(0, Math.ceil((cuts[c] - GRID.x0) / CELL));
        const to = Math.min(LEVELS, Math.floor((cuts[c + 1] - GRID.x0) / CELL));
        for (let col = from; col <= to; col += 1) isWet[row * wide + col] = 1;
      }
    }
  }
  // Beyond the county's three miles there is no water to ask, and the survey holds noise.
  const isOcean = (i) => {
    const x = GRID.x0 + (i % wide) * CELL;
    const z = GRID.z0 + Math.floor(i / wide) * CELL;
    return z > -1000 && x < coastAt(z) - 350;
  };
  return out.map((h, i) =>
    isWet[i] === 1 || !(h > 0.4) || h > 4000 || isOcean(i) ? 0 : Math.max(1, h),
  );
}

const TOP_M = 1250;
const byteOf = (h) => (h === 0 ? 0 : Math.max(1, Math.round(255 * Math.sqrt(h / TOP_M))));

/** The nearest anybody will ever look at a place from: the city, or the freeway to the airport. */
function nearestLook(x, z) {
  const city = Math.hypot(Math.max(0, -3000 - x, x - 3700), Math.max(0, -2950 - z, z - 3200));
  const road = Math.hypot(Math.max(0, 1000 - x, x - 3600), Math.max(0, 3200 - z, z - 20_000));
  return Math.max(1500, Math.min(city, road * 2 + 1500));
}

function cutHills(ground) {
  const size = LEVELS + 1;
  const at = (x, z) => ground[z * size + x];
  const errors = new Float32Array(size * size);
  // Smallest triangles first, so that a corner knows how bad the ones that hang on it would be.
  const measure = (ax, az, bx, bz, cx, cz) => {
    // The smallest have no corner halfway along their long side.
    if (Math.abs(ax - cx) + Math.abs(az - cz) <= 1) return;
    const mx = (ax + bx) >> 1;
    const mz = (az + bz) >> 1;
    measure(cx, cz, ax, az, mx, mz);
    measure(bx, bz, cx, cz, mx, mz);
    const isShore =
      (at(ax, az) === 0) !== (at(bx, bz) === 0) || (at(mx, mz) === 0) !== (at(ax, az) === 0);
    const off = Math.abs((at(ax, az) + at(bx, bz)) / 2 - at(mx, mz)) + (isShore ? 6 : 0);
    const look = nearestLook(GRID.x0 + mx * CELL, GRID.z0 + mz * CELL);
    const i = mz * size + mx;
    errors[i] = Math.max(errors[i], off / look);
    const worst = (x1, z1, x2, z2) =>
      (x1 + x2) % 2 !== 0 || (z1 + z2) % 2 !== 0
        ? 0
        : errors[((z1 + z2) >> 1) * size + ((x1 + x2) >> 1)];
    errors[i] = Math.max(errors[i], worst(cx, cz, ax, az), worst(bx, bz, cx, cz));
  };
  measure(0, 0, LEVELS, LEVELS, LEVELS, 0);
  measure(LEVELS, LEVELS, 0, 0, 0, LEVELS);
  // A corner on a long side belongs to the triangles of both halves, which were measured one after
  // the other: once more, until nothing changes, or there would be cracks.
  for (let pass = 0; pass < 12; pass += 1) {
    const before = errors.slice();
    measure(0, 0, LEVELS, LEVELS, LEVELS, 0);
    measure(LEVELS, LEVELS, 0, 0, 0, LEVELS);
    if (errors.every((each, i) => each === before[i])) break;
  }

  function walk(limit) {
    const bits = [];
    const corners = new Map();
    const bytes = [];
    let land = 0;
    const corner = (x, z) => {
      const key = z * size + x;
      if (!corners.has(key)) {
        corners.set(key, bytes.length);
        bytes.push(byteOf(at(x, z)));
      }
      return bytes[corners.get(key)];
    };
    const cut = (ax, az, bx, bz, cx, cz) => {
      const mx = (ax + bx) >> 1;
      const mz = (az + bz) >> 1;
      const canHalve = Math.abs(ax - cx) + Math.abs(az - cz) > 1;
      const isHalved = canHalve && errors[mz * size + mx] > limit;
      if (canHalve) bits.push(isHalved ? 1 : 0);
      if (isHalved) {
        cut(cx, cz, ax, az, mx, mz);
        cut(bx, bz, cx, cz, mx, mz);
        return;
      }
      if (corner(ax, az) + corner(bx, bz) + corner(cx, cz) > 0) land += 1;
    };
    cut(0, 0, LEVELS, LEVELS, LEVELS, 0);
    cut(LEVELS, LEVELS, 0, 0, 0, LEVELS);
    return { bits, bytes, land };
  }
  let [low, high] = [0.0002, 0.2];
  for (let n = 0; n < 24; n += 1) {
    const middle = Math.sqrt(low * high);
    if (walk(middle).land > MOST_TRIANGLES) low = middle;
    else high = middle;
  }
  return walk(high);
}
const MOST_TRIANGLES = 9000;

/** Lamps along the main roads of the far shores, none of which has to be where a real one is. */
function lamps(ground, roads) {
  const size = LEVELS + 1;
  const out = [];
  let left = 0;
  for (const road of roads) {
    for (let i = 1; i < road.length; i += 1) {
      const [ax, az] = road[i - 1];
      const [bx, bz] = road[i];
      const long = Math.hypot(bx - ax, bz - az);
      for (left -= long; left < 0; left += 900) {
        const t = Math.min(1, Math.max(0, 1 + left / Math.max(long, 1)));
        const n = out.length + 1;
        // Off the road by a step that never repeats: the towns behind it are lit as well.
        const x = ax + (bx - ax) * t + (((n * 0.618) % 1) - 0.5) * 900;
        const z = az + (bz - az) * t + (((n * 0.7549) % 1) - 0.5) * 900;
        const col = Math.round((x - GRID.x0) / CELL);
        const row = Math.round((z - GRID.z0) / CELL);
        if (col < 0 || row < 0 || col > LEVELS || row > LEVELS) continue;
        const h = ground[row * size + col];
        const isHome = x > -7500 && x < 4500 && z > -3500 && z < 20_600;
        if (h === 0 || h > 260 || isHome || nearestLook(x, z) > 22_000) continue;
        out.push(col, row, byteOf(h));
      }
    }
  }
  return out;
}

// --- The map -----------------------------------------------------------------------------------

/** How far a line may move for the sake of a corner less: less where the city is near. */
function slack(x, z) {
  const farM = Math.hypot(Math.max(0, -8000 - x, x - 4200), Math.max(0, -4500 - z, z - 7000));
  return 14 + Math.min(46, farM / 160);
}

function plainer(points) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const todo = [[0, points.length - 1]];
  while (todo.length > 0) {
    const [from, to] = todo.pop();
    const [ax, az] = points[from];
    const [bx, bz] = points[to];
    const long = Math.hypot(bx - ax, bz - az);
    let [worst, at] = [0, -1];
    for (let i = from + 1; i < to; i += 1) {
      const [x, z] = points[i];
      const off =
        long < 1
          ? Math.hypot(x - ax, z - az)
          : Math.abs((bx - ax) * (z - az) - (bz - az) * (x - ax)) / long;
      if (off / slack(x, z) > worst) [worst, at] = [off / slack(x, z), i];
    }
    if (worst > 1) {
      keep[at] = 1;
      todo.push([from, at], [at, to]);
    }
  }
  return points.filter((_, i) => keep[i] === 1);
}

const EDGE_M = 600;
/** Cuts a ring along the edges of the map, one after another. */
function clipRing(ring) {
  const sides = [
    [0, MAP.minX - EDGE_M, 1],
    [0, MAP.maxX + EDGE_M, -1],
    [1, MAP.minZ - EDGE_M, 1],
    [1, MAP.maxZ + EDGE_M, -1],
  ];
  let points = ring;
  for (const [axis, limit, sign] of sides) {
    const isIn = (p) => (p[axis] - limit) * sign >= 0;
    const next = [];
    points.forEach((p, i) => {
      const before = points[(i + points.length - 1) % points.length];
      if (isIn(p) !== isIn(before)) {
        const t = (limit - before[axis]) / (p[axis] - before[axis]);
        next.push([before[0] + (p[0] - before[0]) * t, before[1] + (p[1] - before[1]) * t]);
      }
      if (isIn(p)) next.push(p);
    });
    points = next;
  }
  return points;
}

const isOnMap = ([x, z]) =>
  x > MAP.minX - EDGE_M && x < MAP.maxX + EDGE_M && z > MAP.minZ - EDGE_M && z < MAP.maxZ + EDGE_M;

/** Joins lines of one name end to end, so that a street is one stroke and has no gaps. */
function joined(lines) {
  const near = ([ax, az], [bx, bz]) => Math.hypot(ax - bx, az - bz) < 12;
  const todo = lines.map((line) => line.slice());
  const out = [];
  while (todo.length > 0) {
    let line = todo.pop();
    for (let i = 0; i < todo.length; i += 1) {
      const other = todo[i];
      const [a, b, c, d] = [line[0], line.at(-1), other[0], other.at(-1)];
      if (near(b, c)) line = [...line, ...other.slice(1)];
      else if (near(b, d)) line = [...line, ...other.slice(0, -1).reverse()];
      else if (near(a, d)) line = [...other, ...line.slice(1)];
      else if (near(a, c)) line = [...other.slice(1).reverse(), ...line];
      else continue;
      todo.splice(i, 1);
      i = -1;
    }
    out.push(line);
  }
  return out;
}

const areaOf = (ring) =>
  Math.abs(
    ring.reduce((sum, [x, z], i) => {
      const [px, pz] = ring[(i + ring.length - 1) % ring.length];
      return sum + px * z - x * pz;
    }, 0) / 2,
  );
const longOf = (line) =>
  line.reduce(
    (sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1])),
    0,
  );

/** What the streets of the city beyond the model are found by. */
const CITY_STREETS = [
  'Geary Blvd', 'California St', 'Balboa St', 'Fulton St', 'Clement St', 'Lake St', 'Lincoln Way',
  'Irving St', 'Judah St', 'Noriega St', 'Taraval St', 'Quintara St', 'Sloat Blvd', 'Ocean Ave',
  'Sunset Blvd', '19th Ave', 'Great Hwy', 'Upper Great Hwy', '7th Ave', 'Park Presidio Blvd', '25th Ave', '34th Ave', '43rd Ave',
  'Arguello Blvd', 'Portola Dr', 'Market St', 'Laguna Honda Blvd', 'Dewey Blvd', 'Woodside Ave',
  "O'Shaughnessy Blvd", 'Monterey Blvd', 'Junipero Serra Blvd', 'Lake Merced Blvd',
  'John Muir Dr', 'Skyline Blvd', 'Brotherhood Way', 'Alemany Blvd', 'Mission St', 'Geneva Ave',
  'San Jose Ave', 'Dolores St', 'Guerrero St', 'Clipper St', 'Diamond Heights Blvd', '24th St',
  'Cesar Chavez St', 'Cortland Ave', 'Bayshore Blvd', 'San Bruno Ave', 'Silver Ave', '3rd St',
  'Evans Ave', 'Palou Ave', 'Oakdale Ave', 'Sunnydale Ave', 'Visitacion Ave', 'Potrero Ave', 'Persia Ave',
  'Lincoln Blvd', 'Presidio Blvd', 'Presidio Ave', 'Masonic Ave', 'Clarendon Ave', 'Twin Peaks Blvd', 'John F Kennedy Dr', 'Martin Luther King Jr Dr',
  'Point Lobos Ave', 'El Camino Del Mar', 'Plymouth Ave', 'Capitol Ave', 'Holloway Ave', 'Winston Dr', 'Hudson Ave', 'Innes Ave', 'Jennings St',
]; // prettier-ignore
const EAST_STREETS = [
  'University Ave', 'Shattuck Ave', 'Telegraph Ave', 'College Ave', 'Broadway', 'Sacramento St',
  'Martin Luther King Jr Way', 'Grand Ave', 'W Grand Ave', 'Alcatraz Ave', 'Fruitvale Ave', 'Foothill Blvd',
  'MacArthur Blvd', 'Park St', 'Webster St', '7th St', 'Mandela Pkwy', 'High St', '73rd Ave', 'Hegenberger Rd',
  'Dwight Way', 'Cedar St', 'Solano Ave', 'Gilman St', 'Marin Ave', '40th St', '51st St', 'Piedmont Ave', 'Lincoln Ave', 'Santa Clara Ave',
]; // prettier-ignore

/** Parks and hills with a name that is known, or that a town would look wrong without. */
const PARKS =
  '^(Golden Gate Park|The Presidio|Presidio of San Francisco|Lincoln Park|Lands End|Harding Park Golf Course|TPC Harding Park|Sigmund Stern Recreation Grove|Pine Lake Park|Fort Funston|John McLaren Park|McLaren Park|Twin Peaks|Glen Canyon Park|Mount Davidson Park|Mount Sutro Open Space Reserve|Bernal Heights Park|Balboa Park|San Bruno Mountain State .*|Angel Island State Park|Alcatraz Island|Mount Tamalpais State Park|Marin Headlands|Tilden Regional Park|Charles Lee Tilden Regional Park|Wildcat Canyon Regional Park|Claremont Canyon Regional Preserve|Redwood Regional Park|Dr. Aurelia Reinhardt Redwood Regional Park|Anthony Chabot Regional Park|Robert Sibley Volcanic Regional Preserve|Joaquin Miller Park|Candlestick Point State Recreation Area|The Olympic Club|San Francisco Golf Club|Lake Merced Golf Club|Buena Vista Park|Sweeney Ridge|Milagra Ridge|Bayview Park|Bayview Hill Park|Ocean Beach|Mori Point|Sutro Heights Park|Robert W. Crown Memorial State Beach|Lakeside Park|McLaughlin Eastshore State Park|Point Isabel Regional Shoreline)$';
const PARK_BOX = '(37.60,-122.62,37.95,-122.10)';

async function parks() {
  const query = `[out:json][timeout:120];wr["name"~"${PARKS}"]["leisure"]${PARK_BOX}->.a;wr["name"~"${PARKS}"]["boundary"]${PARK_BOX}->.b;wr["name"~"${PARKS}"]["natural"]${PARK_BOX}->.c;(.a;.b;.c;);out body geom;`;
  const bytes = await kept('parks.json', () =>
    fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      body: new URLSearchParams({ data: query }),
      headers: { 'user-agent': 'map-tool/1.0' },
    }),
  );
  const { elements } = JSON.parse(bytes.toString('utf8'));
  return elements.map(({ tags, type, geometry, members }) => {
    const line = (points) =>
      points.filter((p) => p !== null).map(({ lon, lat }) => fromDegrees(lon, lat));
    const rings =
      type === 'way'
        ? [line(geometry)]
        : joined(
            members
              .filter((m) => m.type === 'way' && m.role !== 'inner')
              .map((m) => line(m.geometry)),
          );
    return { name: tags.name, kind: tags.natural === 'beach' ? 'beach' : 'park', rings };
  });
}

// --- Writing -----------------------------------------------------------------------------------

/** Steps of so many metres, small ones in one byte. */
const STEP_M = 4;
function packed(shapes) {
  const out = [];
  const number = (value) => {
    let rest = value >= 0 ? value * 2 : -value * 2 - 1;
    while (rest > 127) {
      out.push((rest & 127) | 128);
      rest = Math.floor(rest / 128);
    }
    out.push(rest);
  };
  for (const { kind, points } of shapes) {
    number(kind);
    number(points.length);
    let [px, pz] = [0, 0];
    for (const [x, z] of points) {
      const [gx, gz] = [Math.round(x / STEP_M), Math.round(z / STEP_M)];
      number(gx - px);
      number(gz - pz);
      [px, pz] = [gx, gz];
    }
  }
  return Buffer.from(out).toString('base64');
}

const banner = (what) => `/** ${what} Written by \`scripts/bay-round.mjs\`; do not edit. */\n\n`;
const text = (name, value) => `export const ${name} =\n  '${value}';\n`;

const [x0, , ,] = toMercator(GRID.x0, 0);
const west = Math.min(x0, toMercator(MAP.minX, 0)[0]) - 3000;
const box = [west, 4_490_000, -13_566_000, 4_585_000];
const [water, primary, secondary, city, east, ponds] = await Promise.all([
  tiger('water.json', 'Hydro/MapServer/1', 'AREAWATER>300000', box, 10),
  tiger('primary.json', 'Transportation/MapServer/2', '1=1', box, 12),
  tiger('secondary.json', 'Transportation/MapServer/6', '1=1', box, 12),
  tiger('city.json', 'Transportation/MapServer/8', `NAME IN (${CITY_STREETS.map((n) => `'${n.replaceAll("'", "''")}'`).join(',')})`, [-13_640_500, 4_538_000, -13_620_500, 4_552_500], 4),
  tiger('east.json', 'Transportation/MapServer/8', `NAME IN (${EAST_STREETS.map((n) => `'${n}'`).join(',')})`, [-13_616_500, 4_541_000, -13_600_000, 4_566_000], 8),
  // The lakes of Golden Gate Park and the Presidio.
  tiger('ponds.json', 'Hydro/MapServer/1', 'AREAWATER>5000 AND AREAWATER<=300000', [-13_636_300, 4_541_600, -13_630_800, 4_552_600], 5),
]); // prettier-ignore

const waters = water.map(({ geometry }) => ringsOf(geometry).map((ring) => ring.map(toGame)));
const ground = await heights(waters);
const roadLines = [...primary, ...secondary].flatMap(({ geometry }) =>
  linesOf(geometry).map((line) => line.map(toGame)),
);
const { bits, bytes, land } = cutHills(ground);
const bitBytes = Buffer.alloc(Math.ceil(bits.length / 8));
bits.forEach((bit, i) => {
  bitBytes[i >> 3] |= bit << (i & 7);
});
const lampData = lamps(ground, roadLines);

await mkdir(OUT, { recursive: true });
await writeFile(
  join(OUT, 'relief-data.ts'),
  banner(
    'The hills of the Bay Area: U.S. Geological Survey 3DEP, U.S. Census Bureau TIGER/Line (public domain).',
  ) +
    `export const RELIEF_GRID = Object.freeze({\n  levels: ${LEVELS},\n  cellM: ${CELL},\n  minX: ${GRID.x0},\n  minZ: ${GRID.z0},\n  topM: ${TOP_M},\n});\n\n` +
    text('RELIEF_CUTS', bitBytes.toString('base64')) +
    '\n' +
    text('RELIEF_HEIGHTS', Buffer.from(bytes).toString('base64')) +
    '\n' +
    text('FAR_LAMPS', Buffer.from(Uint16Array.from(lampData).buffer).toString('base64')),
);

/** The letters of `bay/round-land.ts`. */
const KIND = {
  ring: 0,
  water: 1,
  park: 2,
  beach: 3,
  freeway: 4,
  road: 5,
  street: 6,
  pond: 7,
  ocean: 8,
};
const shapes = [];
for (const rings of waters) {
  const cut = rings
    .map((ring) => plainer(clipRing(ring)))
    .filter((ring) => ring.length > 3 && areaOf(ring) > 25_000);
  // The first ring of a shape says what it is, and the ones after it are holes in it: islands.
  cut.forEach((points, i) => shapes.push({ kind: i === 0 ? KIND.water : KIND.ring, points }));
}
// The county's water ends three miles out. The ocean does not, and laps over where that does.
shapes.push({
  kind: KIND.ocean,
  points: [[-23_000, -7900], [-20_700, -7900], [-16_100, -5000], [-13_600, -1000], [-12_300, 15_600], [-13_800, 22_500], [-23_000, 22_500], [-23_000, -7900]],
}); // prettier-ignore
const found = new Set();
for (const { name, kind, rings } of await parks()) {
  const kept_ = rings
    .map((ring) => plainer(clipRing(ring)))
    .filter((ring) => ring.length > 3 && areaOf(ring) > 60_000);
  if (kept_.length > 0) found.add(name);
  for (const points of kept_) shapes.push({ kind: KIND[kind], points });
}
for (const { geometry } of ponds) {
  const [shore = []] = ringsOf(geometry).map((ring) => plainer(clipRing(ring.map(toGame))));
  if (shore.length > 3 && areaOf(shore) > 4_000) shapes.push({ kind: KIND.pond, points: shore });
}
const byName = (features) => {
  const out = new Map();
  for (const { properties, geometry } of features) {
    const list = out.get(properties.NAME) ?? [];
    list.push(...linesOf(geometry).map((line) => line.map(toGame)));
    out.set(properties.NAME, list);
  }
  return [...out.values()];
};
const seen = new Set();
for (const [features, kind] of [
  [primary, KIND.freeway],
  [secondary, KIND.road],
  [[...city, ...east], KIND.street],
]) {
  // prettier-ignore
  for (const lines of byName(features)) {
    for (const line of joined(lines)) {
      const points = plainer(line);
      if (longOf(points) < 260 || !points.some(isOnMap)) continue;
      if (kind !== KIND.freeway && !points.some(([x]) => x < ROADS_MAX_X)) continue;
      // A freeway has two or three names, and is wanted once.
      const key = [points[0], points.at(-1)].map(([x, z]) => `${Math.round(x / 40)} ${Math.round(z / 40)}`).sort().join(); // prettier-ignore
      if (seen.has(key)) continue;
      seen.add(key);
      shapes.push({ kind, points });
    }
  }
}
await writeFile(
  join(OUT, 'map-data.ts'),
  banner(
    'The Bay Area on the map: U.S. Census Bureau TIGER/Line (public domain); parks (c) OpenStreetMap contributors, ODbL.',
  ) +
    `export const ROUND_BOUNDS = Object.freeze({\n  minX: ${MAP.minX},\n  maxX: ${MAP.maxX},\n  minZ: ${MAP.minZ},\n  maxZ: ${MAP.maxZ},\n});\n\nexport const ROUND_STEP_M = ${STEP_M};\n\n` +
    text('ROUND_SHAPES', packed(shapes)),
);
console.log(
  `hills: ${land} triangles, ${bytes.length} corners, ${bits.length} bits, ${lampData.length / 3} lamps`,
);
console.log(
  `map: ${shapes.length} shapes, ${shapes.reduce((n, { points }) => n + points.length, 0)} corners`,
);
console.log(`parks: ${[...found].join(', ')}`);
