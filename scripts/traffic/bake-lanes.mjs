#!/usr/bin/env node
/**
 * Writes the streets that traffic drives on, for both worlds, as small committed files.
 *
 * The Mission comes from the same OpenStreetMap extract the bake was made from, so its lanes lie
 * on the asphalt the bake drew. The city's come from the plan its streets are drawn from, see
 * `world/sf-streets.ts`, so theirs do too: run this after anything that moves a street there.
 *
 * Heights are read off the ground meshes here rather than in the game. There a street height in
 * the Mission is a raycast, and thirty cars would want sixty of them a frame.
 *
 * The city's come twice, and both are fetched: the model's alone, `content/sf/lanes.txt`, and with
 * all the streets round it, `content/sf/outer/lanes.txt`. After a bake of the squares
 * round the model only `whole` has to be done again.
 *
 *   node scripts/traffic/bake-lanes.mjs [mission] [city] [whole]
 *
 * The freeways that stand on columns come from `freeway/plan.ts` with heights of their own.
 *
 * Map data (c) OpenStreetMap contributors, ODbL. City model CC-BY-4.0, see `content/georef`.
 */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { readOuter } from '../outer/source.mjs';
import { ROOT, withCity } from '../sf-city.mjs';
import { addDecks } from './deck-lanes.mjs';

const OUT = join(ROOT, 'packages/engine/src/traffic');
const CITY = join(ROOT, 'content/sf');
const OUTER = join(CITY, 'outer');
const EXTRACT = join(ROOT, 'pipeline/.cache/mission16th/osm-overpass.json');
const TILES = join(ROOT, 'pipeline/out/mission16th/bake/tiles');

/** What the bake covers, less the strip at its edge where the ground stops. */
const MISSION_BOX = { minX: -498, maxX: 248, minZ: 1252, maxZ: 1998 };
/** Two junctions closer than this are the two halves of one, where a road has a middle strip. */
const JOIN_M = 15;
/** As near as this to a freeway of the map, and as nearly along it, and for this much of its length. */
const FREEWAY_M = 4;
const FREEWAY_COS = 0.95;
const FREEWAY_SHARE = 0.85;
/** The two carriageways of a freeway are no further apart than this. */
const HALVES_M = 40;
/** So are two with less than this between their stop lines: a bus waiting there blocks both. */
const WAIT_M = 8;
/** But only as far across as one junction can be: a turn over it has to look like a turn. */
const SPAN_M = 40;

// ---- vectors and meshes ------------------------------------------------------

function readGlb(bytes) {
  const jsonLength = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  const bin = bytes.subarray(20 + jsonLength + 8);
  const accessor = (index) => {
    const at = json.accessors[index];
    const view = json.bufferViews[at.bufferView];
    const parts = { VEC3: 3, VEC2: 2, SCALAR: 1 }[at.type];
    const start = (view.byteOffset ?? 0) + (at.byteOffset ?? 0);
    const size = { 5126: 4, 5125: 4, 5123: 2 }[at.componentType];
    const stride = view.byteStride ?? size * parts;
    const read = {
      5126: (o) => bin.readFloatLE(o),
      5125: (o) => bin.readUInt32LE(o),
      5123: (o) => bin.readUInt16LE(o),
    }[at.componentType];
    const out = new Float64Array(at.count * parts);
    for (let i = 0; i < at.count; i += 1)
      for (let p = 0; p < parts; p += 1) out[i * parts + p] = read(start + i * stride + p * size);
    return out;
  };
  return { json, accessor };
}

/** Triangles by the square they stand over, for asking how high the ground is. */
function groundTable(triangles, cell, highest = true) {
  const table = new Map();
  for (let t = 0; t < triangles.length; t += 9) {
    const xs = [triangles[t], triangles[t + 3], triangles[t + 6]];
    const zs = [triangles[t + 2], triangles[t + 5], triangles[t + 8]];
    for (
      let i = Math.floor(Math.min(...xs) / cell);
      i <= Math.floor(Math.max(...xs) / cell);
      i += 1
    )
      for (
        let j = Math.floor(Math.min(...zs) / cell);
        j <= Math.floor(Math.max(...zs) / cell);
        j += 1
      ) {
        const key = `${i},${j}`;
        if (!table.has(key)) table.set(key, []);
        table.get(key).push(t);
      }
  }
  return (x, z) => {
    let best = null;
    for (const t of table.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`) ?? []) {
      const ax = triangles[t];
      const az = triangles[t + 2];
      const bx = triangles[t + 3] - ax;
      const bz = triangles[t + 5] - az;
      const cx = triangles[t + 6] - ax;
      const cz = triangles[t + 8] - az;
      const area = bx * cz - cx * bz;
      if (Math.abs(area) < 1e-9) continue;
      const wb = ((x - ax) * cz - cx * (z - az)) / area;
      const wc = (bx * (z - az) - (x - ax) * bz) / area;
      if (wb < -1e-6 || wc < -1e-6 || wb + wc > 1 + 1e-6) continue;
      const ay = triangles[t + 1];
      const y = ay + wb * (triangles[t + 4] - ay) + wc * (triangles[t + 7] - ay);
      if (best === null || (highest ? y > best : y < best)) best = y;
    }
    return best;
  };
}

// ---- the graph ---------------------------------------------------------------

/** Streets as `{points, width, oneWay}`, cut where they meet, into nodes and edges. */
function buildGraph(streets, snapM) {
  const buckets = new Map();
  const spots = [];
  const spotAt = (x, z) => {
    const i = Math.round(x / snapM);
    const j = Math.round(z / snapM);
    for (let di = -1; di <= 1; di += 1)
      for (let dj = -1; dj <= 1; dj += 1)
        for (const id of buckets.get(`${i + di},${j + dj}`) ?? [])
          if (Math.hypot(spots[id].x - x, spots[id].z - z) <= snapM) return id;
    const id = spots.length;
    spots.push({ x, z, uses: new Set() });
    const key = `${i},${j}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(id);
    return id;
  };

  let pieces = [];
  for (const street of streets) {
    let before = null;
    for (const point of street.points) {
      const id = spotAt(point.x, point.z);
      if (before !== null && before !== id)
        pieces.push({ path: [before, id], width: street.width, oneWay: street.oneWay });
      before = id;
    }
  }
  // The same length of street twice, from two bars or two ways.
  const seen = new Set();
  pieces = pieces.filter(({ path: [a, b], oneWay }) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (seen.has(key) && !oneWay) return false;
    seen.add(key);
    return true;
  });
  return { spots, pieces: joinChains(spots, pieces) };
}

const lengthOf = (spots, path) => {
  let total = 0;
  for (let i = 1; i < path.length; i += 1)
    total += Math.hypot(
      spots[path[i]].x - spots[path[i - 1]].x,
      spots[path[i]].z - spots[path[i - 1]].z,
    );
  return total;
};

/** Runs pieces together wherever exactly two meet and neither turns the other round. */
function joinChains(spots, given) {
  const pieces = new Set(given);
  const at = new Map();
  const link = (piece) => {
    for (const end of [piece.path[0], piece.path.at(-1)]) {
      if (!at.has(end)) at.set(end, new Set());
      at.get(end).add(piece);
    }
  };
  const unlink = (piece) => {
    for (const end of [piece.path[0], piece.path.at(-1)]) at.get(end)?.delete(piece);
  };
  pieces.forEach(link);
  for (const spot of [...at.keys()]) {
    const here = [...at.get(spot)];
    if (here.length !== 2 || spots[spot].isFoot) continue;
    let [a, b] = here;
    if (a.oneWay !== b.oneWay || a.path[0] === a.path.at(-1) || b.path[0] === b.path.at(-1))
      continue;
    if (a.oneWay) {
      if (a.path.at(-1) !== spot) [a, b] = [b, a];
      if (a.path.at(-1) !== spot || b.path[0] !== spot) continue;
    }
    const first = a.path.at(-1) === spot ? a.path : [...a.path].reverse();
    const second = b.path[0] === spot ? b.path : [...b.path].reverse();
    const joined = {
      path: [...first, ...second.slice(1)],
      width: Math.min(a.width, b.width),
      oneWay: a.oneWay,
      mouthsM: (a.mouthsM ?? 0) + (b.mouthsM ?? 0),
    };
    unlink(a);
    unlink(b);
    pieces.delete(a);
    pieces.delete(b);
    pieces.add(joined);
    link(joined);
  }
  return [...pieces];
}

/** Drops what leads nowhere: the stubs left where a pavement or a crossing was taken away. */
function pruneStubs(spots, given, shortM, keepAt = () => false) {
  let pieces = given;
  for (;;) {
    const degree = new Map();
    for (const { path } of pieces)
      for (const end of [path[0], path.at(-1)]) degree.set(end, (degree.get(end) ?? 0) + 1);
    const kept = pieces.filter(({ path }) => {
      const [a, b] = [path[0], path.at(-1)];
      const loose =
        (degree.get(a) === 1 && !keepAt(spots[a])) || (degree.get(b) === 1 && !keepAt(spots[b]));
      return !(loose && lengthOf(spots, path) < shortM);
    });
    if (kept.length === pieces.length) return pieces;
    pieces = joinChains(spots, kept);
  }
}

/** Every piece that can be reached from the biggest cluster. */
function mainPart(pieces, smallest) {
  const root = new Map();
  const find = (id) => {
    let at = id;
    while ((root.get(at) ?? at) !== at) at = root.get(at);
    return at;
  };
  for (const { path } of pieces) root.set(find(path[0]), find(path.at(-1)));
  const sizes = new Map();
  for (const { path } of pieces) {
    const key = find(path[0]);
    sizes.set(key, (sizes.get(key) ?? 0) + 1);
  }
  return pieces.filter(({ path }) => sizes.get(find(path[0])) >= smallest);
}

/** Keeps only the points a straight line between their neighbours would miss. */
function thin(points, acrossM, upM) {
  if (points.length < 3) return points;
  const a = points[0];
  const b = points.at(-1);
  const run = Math.hypot(b.x - a.x, b.z - a.z) || 1e-9;
  let worst = 0;
  let where = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const p = points[i];
    const t = Math.min(
      1,
      Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / (run * run)),
    );
    const away = Math.hypot(a.x + (b.x - a.x) * t - p.x, a.z + (b.z - a.z) * t - p.z) / acrossM;
    const over = Math.abs(a.y + (b.y - a.y) * t - p.y) / upM;
    if (Math.max(away, over) > worst) {
      worst = Math.max(away, over);
      where = i;
    }
  }
  if (worst <= 1) return [a, b];
  return [
    ...thin(points.slice(0, where + 1), acrossM, upM).slice(0, -1),
    ...thin(points.slice(where), acrossM, upM),
  ];
}

/** A point every few metres, with the height of the ground there, evened out. */
function withHeights(path, heightAt, stepM) {
  const out = [];
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / stepM));
    for (let s = i === 1 ? 0 : 1; s <= steps; s += 1)
      out.push({
        x: a.x + ((b.x - a.x) * s) / steps,
        z: a.z + ((b.z - a.z) * s) / steps,
        // On a deck the heights are known, and what is on the ground there is far below.
        y: a.y === undefined || b.y === undefined ? null : a.y + ((b.y - a.y) * s) / steps,
      });
  }
  for (const point of out) point.y ??= heightAt(point.x, point.z);
  const known = out.filter((point) => point.y !== null);
  if (known.length === 0) return null;
  out.forEach((point, i) => {
    if (point.y !== null) return;
    const near = known.reduce((best, other) =>
      Math.abs(out.indexOf(other) - i) < Math.abs(out.indexOf(best) - i) ? other : best,
    );
    point.y = near.y;
  });
  const raw = out.map((point) => point.y);
  out.forEach((point, i) => {
    if (i > 0 && i < raw.length - 1) point.y = (raw[i - 1] + raw[i] * 2 + raw[i + 1]) / 4;
  });
  return out;
}

/** Junction numbers, with the halves of a divided one counted once. */
function groupNodes(spots, pieces) {
  const root = new Map();
  const find = (id) => {
    let at = id;
    while ((root.get(at) ?? at) !== at) at = root.get(at);
    return at;
  };
  const degree = new Map();
  for (const { path } of pieces)
    for (const end of [path[0], path.at(-1)]) degree.set(end, (degree.get(end) ?? 0) + 1);
  const inside = new Set();
  const joined = [...degree.keys()].reduce((groups, id) => groups.set(id, [spots[id]]), new Map());
  const join = (a, b) => {
    const [from, to] = [find(a), find(b)];
    if (from === to) return;
    root.set(from, to);
    joined.get(to).push(...joined.get(from));
  };
  const spanOf = (group) =>
    Math.max(...group.flatMap((p) => group.map((q) => Math.hypot(p.x - q.x, p.z - q.z))));
  const inner = pieces.filter(({ path }) => degree.get(path[0]) > 1 && degree.get(path.at(-1)) > 1);
  const isHalf = (piece) => piece.isMeeting === true || lengthOf(spots, piece.path) < JOIN_M;
  for (const piece of inner.filter(isHalf)) {
    join(piece.path[0], piece.path.at(-1));
    inside.add(piece);
  }
  const gapOf = ({ path, mouthsM = 0 }) => lengthOf(spots, path) - mouthsM;
  const tight = inner.filter((piece) => !isHalf(piece) && gapOf(piece) < WAIT_M);
  for (const piece of tight.sort((a, b) => gapOf(a) - gapOf(b))) {
    const [a, b] = [find(piece.path[0]), find(piece.path.at(-1))];
    if (a !== b && spanOf([...joined.get(a), ...joined.get(b)]) > SPAN_M) continue;
    join(a, b);
    inside.add(piece);
  }
  const members = new Map();
  for (const id of degree.keys()) {
    const key = find(id);
    if (!members.has(key)) members.set(key, []);
    members.get(key).push(spots[id]);
  }
  const numbers = new Map();
  const nodes = [];
  for (const [key, group] of members) {
    numbers.set(key, nodes.length);
    nodes.push({
      x: group.reduce((sum, spot) => sum + spot.x, 0) / group.length,
      z: group.reduce((sum, spot) => sum + spot.z, 0) / group.length,
    });
  }
  return {
    nodes,
    edges: pieces
      .filter((piece) => !inside.has(piece) && find(piece.path[0]) !== find(piece.path.at(-1)))
      .map((piece) => ({
        a: numbers.get(find(piece.path[0])),
        b: numbers.get(find(piece.path.at(-1))),
        ...piece,
      })),
  };
}

// ---- writing -----------------------------------------------------------------

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Five bits to a letter, low first, the sixth saying more is to come. As source maps do it. */
function letters(value) {
  let left = value < 0 ? -value * 2 + 1 : value * 2;
  let text = '';
  do {
    const digit = left % 32;
    left = Math.floor(left / 32);
    text += DIGITS[left > 0 ? digit + 32 : digit];
  } while (left > 0);
  return text;
}

/** Whole decimetres, each number as its difference from the one before. */
function encode({ nodes, edges }) {
  let text = letters(nodes.length);
  let x = 0;
  let z = 0;
  let y = 0;
  const to = (point) => {
    const next = [Math.round(point.x * 10), Math.round(point.z * 10)];
    text += letters(next[0] - x) + letters(next[1] - z);
    [x, z] = next;
  };
  nodes.forEach(to);
  text += letters(edges.length);
  for (const edge of edges) {
    text += letters(edge.a) + letters(edge.b) + letters(Math.round(edge.width * 10));
    text += letters((edge.oneWay ? 1 : 0) + (edge.isFreeway ? 2 : 0)) + letters(edge.points.length);
    for (const point of edge.points) {
      to(point);
      const up = Math.round(point.y * 20);
      text += letters(up - y);
      y = up;
    }
  }
  return text;
}

const inCode = (name, about) => ({
  file: join(OUT, `lanes-${name}.ts`),
  wrap: (text) =>
    `/**\n * ${about}\n *\n * Written by \`scripts/traffic/bake-lanes.mjs\`. Read by \`decodeStreets\` in \`streets.ts\`.\n */\nexport const LANES =\n  '${text}';\n`,
});

const inContent = (folder) => ({ file: join(folder, 'lanes.txt'), wrap: (text) => text });

async function write(name, { file, wrap }, graph) {
  const text = encode(graph);
  const km = graph.edges.reduce(
    (sum, edge) =>
      sum +
      edge.points.reduce(
        (part, point, i) =>
          i === 0
            ? 0
            : part + Math.hypot(point.x - edge.points[i - 1].x, point.z - edge.points[i - 1].z),
        0,
      ),
    0,
  );
  await writeFile(file, wrap(text));
  console.log(
    `${name}: ${graph.nodes.length} junctions, ${graph.edges.length} streets, ` +
      `${(km / 1000).toFixed(1)} km, ${(text.length / 1024).toFixed(0)} KB`,
  );
}

// ---- the Mission -------------------------------------------------------------

/** Lane width and lanes, as `pipeline/src/model/roads.ts` drew them. */
const CLASSES = {
  secondary: [3.4, 3],
  tertiary: [3.3, 2],
  residential: [3.75, 2],
  unclassified: [3.5, 2],
};

function earth() {
  const rad = Math.PI / 180;
  const a = 6378137;
  const e2 = 6.69437999014e-3;
  const ecef = ({ lat, lon, alt = 0 }) => {
    const n = a / Math.sqrt(1 - e2 * Math.sin(lat * rad) ** 2);
    return [
      (n + alt) * Math.cos(lat * rad) * Math.cos(lon * rad),
      (n + alt) * Math.cos(lat * rad) * Math.sin(lon * rad),
      (n * (1 - e2) + alt) * Math.sin(lat * rad),
    ];
  };
  return { ecef, rad };
}

async function missionOrigin() {
  const source = await readFile(join(ROOT, 'packages/shared/src/coords.ts'), 'utf8');
  const body = /SF_LOCAL_ORIGIN[^{]*\{([^}]*)\}/.exec(source)[1];
  const value = (name) => Number(new RegExp(`${name}:\\s*([-\\d._]+)`).exec(body)[1]);
  return {
    lat: value('latitudeDeg'),
    lon: value('longitudeDeg'),
    alt: value('ellipsoidHeightM'),
  };
}

async function mission() {
  const { ecef, rad } = earth();
  const origin = await missionOrigin();
  const from = ecef(origin);
  const [sinP, cosP] = [Math.sin(origin.lat * rad), Math.cos(origin.lat * rad)];
  const [sinL, cosL] = [Math.sin(origin.lon * rad), Math.cos(origin.lon * rad)];
  const local = (point) => {
    const [dx, dy, dz] = ecef({ ...point, alt: origin.alt }).map((value, i) => value - from[i]);
    return {
      x: -sinL * dx + cosL * dy,
      z: sinP * cosL * dx + sinP * sinL * dy - cosP * dz,
    };
  };

  const ground = [];
  for (const tile of await readdir(TILES)) {
    const { json, accessor } = readGlb(await readFile(join(TILES, tile, 'lod0.glb')));
    const manifest = JSON.parse(await readFile(join(TILES, tile, 'manifest.json'), 'utf8'));
    const { x: ox, y: oy, z: oz } = manifest.originLocal;
    for (const node of json.nodes) {
      if (!/_ground$/.test(node.name)) continue;
      for (const part of json.meshes[node.mesh].primitives) {
        const position = accessor(part.attributes.POSITION);
        for (const i of accessor(part.indices))
          ground.push(position[i * 3] + ox, position[i * 3 + 1] + oy, position[i * 3 + 2] + oz);
      }
    }
  }
  const heightAt = groundTable(Float64Array.from(ground), 8);

  const { elements } = JSON.parse(await readFile(EXTRACT, 'utf8'));
  const inBox = ({ x, z }) =>
    x >= MISSION_BOX.minX &&
    x <= MISSION_BOX.maxX &&
    z >= MISSION_BOX.minZ &&
    z <= MISSION_BOX.maxZ;
  const streets = [];
  for (const way of elements) {
    const kind = CLASSES[way.tags?.highway];
    if (way.type !== 'way' || kind === undefined || way.tags.name === undefined) continue;
    const oneWay = way.tags.oneway === 'yes' || way.tags.oneway === '-1';
    const lanes = Number.parseInt(way.tags.lanes ?? '', 10);
    const width = Number.isFinite(lanes) ? lanes * kind[0] : (kind[0] * kind[1]) / (oneWay ? 2 : 1);
    const points = way.geometry.map(({ lat, lon }) => local({ lat, lon }));
    if (way.tags.oneway === '-1') points.reverse();
    // Cut at the edge of the bake, landing exactly on it.
    let run = [];
    const flush = () => {
      if (run.length > 1) streets.push({ points: run, width, oneWay });
      run = [];
    };
    points.forEach((point, i) => {
      const before = points[i - 1];
      if (before !== undefined && inBox(before) !== inBox(point)) {
        let [inside, outside] = inBox(point) ? [point, before] : [before, point];
        for (let n = 0; n < 30; n += 1) {
          const middle = { x: (inside.x + outside.x) / 2, z: (inside.z + outside.z) / 2 };
          if (inBox(middle)) inside = middle;
          else outside = middle;
        }
        run.push(inside);
        if (!inBox(point)) flush();
      }
      if (inBox(point)) run.push(point);
    });
    flush();
  }

  const { spots, pieces } = buildGraph(streets, 0.4);
  const atEdge = ({ x, z }) =>
    x < MISSION_BOX.minX + 2 ||
    x > MISSION_BOX.maxX - 2 ||
    z < MISSION_BOX.minZ + 2 ||
    z > MISSION_BOX.maxZ - 2;
  const graph = groupNodes(spots, pruneStubs(spots, mainPart(pieces, 4), 25, atEdge));
  for (const edge of graph.edges)
    edge.points = thin(
      withHeights(
        edge.path.map((id) => spots[id]),
        heightAt,
        4,
      ),
      0.12,
      0.06,
    );
  await write('mission', inCode('mission', 'The streets of the baked Mission block.'), graph);
}

// ---- the city ----------------------------------------------------------------

/** Every street traffic can go round for ever: into it from any other, and out again to any. */
function roundTrips({ nodes, edges }) {
  const reach = (start, isBack) => {
    const next = nodes.map(() => []);
    for (const { a, b, oneWay } of edges) {
      if (!oneWay || !isBack) next[a].push(b);
      if (!oneWay || isBack) next[b].push(a);
    }
    const seen = new Set([start]);
    // Grows as it is walked.
    for (const node of seen) next[node].forEach((other) => seen.add(other));
    return seen;
  };
  let best = new Set();
  const tried = new Set();
  nodes.forEach((_, start) => {
    if (tried.has(start) || best.size * 2 > nodes.length) return;
    const back = reach(start, true);
    const part = new Set([...reach(start, false)].filter((node) => back.has(node)));
    part.forEach((node) => tried.add(node));
    if (part.size > best.size) best = part;
  });
  const numbers = new Map([...best].sort((a, b) => a - b).map((node, index) => [node, index]));
  return {
    nodes: nodes.filter((_, node) => best.has(node)),
    edges: edges
      .filter(({ a, b }) => best.has(a) && best.has(b))
      .map((edge) => ({ ...edge, a: numbers.get(edge.a), b: numbers.get(edge.b) })),
  };
}

/** Square metres seen from above for each metre a face climbs: less is the side of the slab. */
const SLAB_SIDE = 0.5;
const SLAB_FLOOR_M = -60;

/** How high the tar is, and the land where there is none. */
function surfaceHeight(root) {
  const faces = [];
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!node.isMesh || !/TOPO|highway/i.test(node.name)) return;
    const position = node.geometry.getAttribute('position');
    const index = node.geometry.getIndex();
    const corner = position.clone().applyMatrix4(node.matrixWorld);
    for (let i = 0; i + 2 < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index.getX(i + k));
      const flat =
        (corner.getX(b) - corner.getX(a)) * (corner.getZ(c) - corner.getZ(a)) -
        (corner.getX(c) - corner.getX(a)) * (corner.getZ(b) - corner.getZ(a));
      const tall =
        Math.max(corner.getY(a), corner.getY(b), corner.getY(c)) -
        Math.min(corner.getY(a), corner.getY(b), corner.getY(c));
      // The land is a slab. Its sides and its floor are no road, and a street that ran out over
      // the edge would drop eighty metres.
      if (Math.abs(flat) < SLAB_SIDE * tall || corner.getY(a) < SLAB_FLOOR_M) continue;
      for (const at of [a, b, c]) faces.push(corner.getX(at), corner.getY(at), corner.getZ(at));
    }
  });
  return groundTable(Float64Array.from(faces), 60);
}

async function city() {
  await withCity(async ({ source, transform, load }) => {
    const { drivenWidthM } = await load('world/sf-streets.ts');
    const { ROADS } = await load('freeway/plan.ts');
    const heightAt = surfaceHeight(source.root);
    const spots = [];
    const ends = new Map();
    const spotAt = ({ x, y }, end) => {
      if (ends.has(end)) return ends.get(end);
      spots.push({ x: x + transform.offsetX, z: transform.offsetZ - y });
      if (end !== undefined) ends.set(end, spots.length - 1);
      return spots.length - 1;
    };
    const pieces = source.plan.streets.flatMap((street) => {
      if (street.traffic === null) return [];
      const { from, to } = street.traffic;
      const last = street.points.length - 1;
      const path = street.points.map((point, i) =>
        spotAt(point, i === 0 ? from : i === last ? to : undefined),
      );
      const piece = { width: drivenWidthM(street), oneWay: street.oneWay };
      const mouthsM = (street.start?.reachM ?? 0) + (street.end?.reachM ?? 0);
      if (from !== to) return [{ ...piece, mouthsM, path }];
      // Round and back to its own start. In two halves, it has two ends.
      const half = path.length >> 1;
      return [
        { ...piece, path: path.slice(0, half + 1) },
        { ...piece, path: path.slice(half) },
      ];
    });
    addDecks(spots, pieces, ROADS, heightAt);
    const graph = roundTrips(groupNodes(spots, pieces));
    for (const edge of graph.edges) {
      const points = withHeights(
        edge.path.map((id) => spots[id]),
        heightAt,
        8,
      );
      edge.points = thin(points, 0.25, 0.14);
    }
    await write('city', inContent(CITY), graph);
  });
}

// ---- the city and all that is round it ---------------------------------------

/** Ours and the model's meet to within a step. */
const SEAM_M = 5;
/** Or in the middle of one, as wide as half a street is. */
const SIDE_M = 14;

/** The stretches of a line that are `here`, each with whether its ends are cuts. */
function stretches(points, isHere) {
  const runs = [];
  let run = null;
  points.forEach((point, i) => {
    const before = points[i - 1];
    if (before !== undefined && isHere(before) !== isHere(point)) {
      let [inside, outside] = isHere(point) ? [point, before] : [before, point];
      for (let n = 0; n < 24; n += 1) {
        const middle = { x: (inside.x + outside.x) / 2, z: (inside.z + outside.z) / 2 };
        if (isHere(middle)) inside = middle;
        else outside = middle;
      }
      run ??= { points: [], isCutAtStart: true, isCutAtEnd: false };
      run.points.push(inside);
      if (!isHere(point)) {
        runs.push({ ...run, isCutAtEnd: true });
        run = null;
      }
    }
    if (isHere(point)) {
      run ??= { points: [], isCutAtStart: false, isCutAtEnd: false };
      run.points.push(point);
    }
  });
  if (run !== null) runs.push(run);
  return runs.filter(({ points: line }) => line.length > 1);
}

/**
 * Whether a one-way street is a freeway of the map, from what the map calls the line under it. Only
 * south of the model: north of there the freeways are on columns, and have a flow of their own.
 */
function freewaysOf(ways, toWorld, fromZ) {
  const lines = ways
    .filter(({ kind }) => kind === 'freeway')
    .map(({ points }) => points.map(toWorld));
  const isBeside = (x, z, dx, dz) =>
    lines.some((line) =>
      line.slice(1).some((b, n) => {
        const a = line[n];
        const [ux, uz] = [b.x - a.x, b.z - a.z];
        const long = Math.hypot(ux, uz) || 1;
        const share = Math.min(1, Math.max(0, ((x - a.x) * ux + (z - a.z) * uz) / long ** 2));
        const away = Math.hypot(a.x + ux * share - x, a.z + uz * share - z);
        return away < FREEWAY_M && (ux * dx + uz * dz) / long > FREEWAY_COS;
      }),
    );
  return ({ oneWay, points }) => {
    if (!oneWay || points.some(({ z }) => z < fromZ)) return false;
    let [on, all] = [0, 0];
    points.slice(1).forEach((b, n) => {
      const a = points[n];
      const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      for (let s = 0; s < long; s += 10) {
        const [x, z] = [a.x + ((b.x - a.x) * s) / long, a.z + ((b.z - a.z) * s) / long];
        all += 1;
        if (isBeside(x, z, (b.x - a.x) / long, (b.z - a.z) / long)) on += 1;
      }
    });
    return on / all > FREEWAY_SHARE;
  };
}

/**
 * A freeway is two roads here, one each way, and past the foot of the city it is one again, see
 * `airport/routes.ts`. Its halves have to meet there, or each would be a road to nowhere, which
 * {@link roundTrips} takes away for miles.
 */
function meetings(spots, pieces, footZ) {
  const isAtFoot = (id) => footZ - spots[id].z < 3;
  const oneWay = pieces.filter((piece) => piece.oneWay);
  const out = oneWay.map(({ path }) => path.at(-1)).filter(isAtFoot);
  const back = oneWay.map(({ path }) => path[0]).filter(isAtFoot);
  const apart = (a, b) => Math.hypot(spots[a].x - spots[b].x, spots[a].z - spots[b].z);
  return out.flatMap((end) => {
    const start = back.toSorted((a, b) => apart(end, a) - apart(end, b))[0];
    return start === undefined || apart(end, start) > HALVES_M
      ? []
      : [{ path: [end, start], width: 0, oneWay: true, isMeeting: true }];
  });
}

/** The model's streets and those laid round it, as one: a car leaves the one by the other. */
async function whole() {
  await withCity(async ({ source, transform, load }) => {
    const { drivenWidthM } = await load('world/sf-streets.ts');
    const { ROADS } = await load('freeway/plan.ts');
    const { FOOT_Z, MODEL_BOX, isInBox, isOuter } = await load('outer/ground.ts');
    const { wholeGround } = await load('outer/whole-ground.ts');
    const { decodeSfGround } = await load('world/sf-ground.ts');
    const { source: outer, plan, frame } = await readOuter(load);
    const bytesOf = async (path) => new Uint8Array(await readFile(path)).buffer;
    const ground = await wholeGround(
      await decodeSfGround(await bytesOf(join(ROOT, 'content/sf/ground.bin'))),
      (name) => bytesOf(join(OUTER, name)),
    );
    const modelHeightAt = surfaceHeight(source.root);
    const heightAt = (x, z) =>
      isInBox(MODEL_BOX, x, z) ? modelHeightAt(x, z) : ground.field.heightAt(x, z);

    const spots = [];
    const ends = new Map();
    /** Where a street was cut at the seam, for the other side to find. */
    const cuts = { model: [], outer: [] };
    const add = (point) => spots.push({ x: point.x, z: point.z }) - 1;
    const pieces = [];
    const lay = (side, street, line, isHere) => {
      if (street.traffic === null) return;
      const nodeAt = (id) => {
        const key = `${side} ${id}`;
        if (!ends.has(key)) ends.set(key, add(id === street.traffic.from ? line[0] : line.at(-1)));
        return ends.get(key);
      };
      const reachM = (mouth) => mouth?.reachM ?? 0;
      for (const run of stretches(line, isHere)) {
        const path = run.points.map((point, i) => {
          if (i === 0 && !run.isCutAtStart) return nodeAt(street.traffic.from);
          if (i === run.points.length - 1 && !run.isCutAtEnd) return nodeAt(street.traffic.to);
          return add(point);
        });
        if (run.isCutAtStart) cuts[side].push(path[0]);
        if (run.isCutAtEnd) cuts[side].push(path.at(-1));
        const piece = { side, width: drivenWidthM(street), oneWay: street.oneWay };
        const mouthsM =
          (run.isCutAtStart ? 0 : reachM(street.start)) + (run.isCutAtEnd ? 0 : reachM(street.end));
        if (path[0] !== path.at(-1)) {
          pieces.push({ ...piece, mouthsM, path });
          continue;
        }
        const half = path.length >> 1;
        pieces.push(
          { ...piece, path: path.slice(0, half + 1) },
          { ...piece, path: path.slice(half) },
        );
      }
    };
    for (const street of source.plan.streets) {
      const line = street.points.map(({ x, y }) => ({
        x: x + transform.offsetX,
        z: transform.offsetZ - y,
      }));
      lay('model', street, line, ({ x, z }) => isInBox(MODEL_BOX, x, z));
    }
    for (const street of plan.streets) {
      // Up to the end of a street of the model that stops short of the edge, ours goes on inside.
      const aprons = plan.aprons.filter((apron) => apron.street === street);
      const isHere = ({ x, z }) => {
        if (isOuter(x, z)) return true;
        const at = frame.toMap({ x, z });
        return aprons.some(
          ({ within }) =>
            at.x >= within.minX &&
            at.x <= within.maxX &&
            at.y >= within.minY &&
            at.y <= within.maxY,
        );
      };
      lay('outer', street, street.points.map(frame.toWorld), isHere);
    }

    // A street of ours ends where one of the model's does, whether that was cut there or stops.
    const uses = new Map();
    for (const { path } of pieces) {
      for (const end of [path[0], path.at(-1)]) uses.set(end, (uses.get(end) ?? 0) + 1);
    }
    const stops = [...ends].flatMap(([key, id]) =>
      key.startsWith('model') && uses.get(id) === 1 ? [id] : [],
    );
    const same = new Map();
    // What goes on inside along an apron may end right on a crossing of the model, uncut.
    const [inside, crossings] = ['outer', 'model'].map((side) =>
      [...ends].flatMap(([key, id]) => (key.startsWith(side) ? [id] : [])),
    );
    for (const id of inside.filter((one) => isInBox(MODEL_BOX, spots[one].x, spots[one].z))) {
      const there = crossings.find(
        (other) => Math.hypot(spots[other].x - spots[id].x, spots[other].z - spots[id].z) < 0.5,
      );
      if (there !== undefined) same.set(id, there);
    }
    for (const id of cuts.outer) {
      if (same.has(id)) continue;
      const near = [...cuts.model, ...stops]
        .map((other) => [
          other,
          Math.hypot(spots[other].x - spots[id].x, spots[other].z - spots[id].z),
        ])
        .sort((a, b) => a[1] - b[1])[0];
      if (near !== undefined && near[1] < SEAM_M) same.set(id, near[0]);
    }
    // Or it runs into the side of one, which then is two that meet there.
    for (const id of cuts.outer) {
      if (same.has(id)) continue;
      const { x, z } = spots[id];
      let best = null;
      for (const piece of pieces) {
        if (piece.side !== 'model') continue;
        piece.path.slice(1).forEach((to, n) => {
          const [a, b] = [spots[piece.path[n]], spots[to]];
          const [dx, dz] = [b.x - a.x, b.z - a.z];
          const along = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1);
          const share = Math.min(1, Math.max(0, along));
          const there = { x: a.x + dx * share, z: a.z + dz * share };
          const away = Math.hypot(there.x - x, there.z - z);
          if (away < (best?.away ?? SIDE_M)) best = { piece, n, there, away };
        });
      }
      if (best === null) continue;
      const { piece, n, there } = best;
      const near = [piece.path[n], piece.path[n + 1]].find(
        (end) => Math.hypot(spots[end].x - there.x, spots[end].z - there.z) < SEAM_M,
      );
      const at = near ?? add(there);
      same.set(id, at);
      if (at === piece.path[0] || at === piece.path.at(-1)) continue;
      const before = [...piece.path.slice(0, n + 1), at].filter(
        (one, i, all) => one !== all[i - 1],
      );
      const after = [at, ...piece.path.slice(n + 1)].filter((one, i, all) => one !== all[i - 1]);
      piece.path = before;
      pieces.push({ ...piece, path: after });
    }
    for (const piece of pieces) piece.path = piece.path.map((id) => same.get(id) ?? id);
    console.log(`whole: ${same.size} of ${cuts.outer.length} streets go on over the seam`);

    addDecks(spots, pieces, ROADS, heightAt);
    const chains = joinChains(spots, pieces);
    const halves = meetings(spots, chains, FOOT_Z);
    console.log(`whole: ${halves.length} freeways come together at the foot of the city`);
    const graph = roundTrips(groupNodes(spots, [...chains, ...halves]));
    for (const edge of graph.edges) {
      const points = withHeights(
        edge.path.map((id) => spots[id]),
        heightAt,
        8,
      );
      edge.points = thin(points, 0.25, 0.14);
    }
    const isFreeway = freewaysOf(outer.ways, frame.toWorld, MODEL_BOX.maxZ);
    for (const edge of graph.edges) edge.isFreeway = isFreeway(edge);
    const found = graph.edges.filter((edge) => edge.isFreeway).length;
    console.log(`whole: ${found} streets are freeways`);
    await write('whole', inContent(OUTER), graph);
  });
}

const asked = process.argv.slice(2);
const isAsked = (name) => asked.length === 0 || asked.includes(name);
if (isAsked('mission')) await mission();
if (isAsked('city')) await city();
if (isAsked('whole')) await whole();
