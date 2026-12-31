#!/usr/bin/env node
/**
 * Fetches what OpenStreetMap says the ground of the San Francisco model is: lawn, square, car park,
 * pitch, pier or water.
 *
 * The model has one grey sheet of land with a height every hundred metres. It does not know where
 * a park is, and its shore is out by a block: the Bay is drawn as sand in some places and stands in
 * the streets of Mission Bay in others. `world/sf-cut.ts` cuts the land along the lines of this
 * file and says of each piece what it is.
 *
 * Writes `content/osm/san-francisco-land.txt`, which is committed, so that `optimise-sf.mjs` needs
 * no network. One line a shape, in the order they are to be painted, later ones over earlier ones:
 * `kind detail` and then its rings with ` / ` between them, in decimetres in the model's own frame,
 * each corner as the step from the one before. What is inside an odd number of rings is inside.
 * Read by `world/sf-land-use.ts`, which says what the letters mean.
 *
 *   node scripts/sf-land-use.mjs [--outer|--south] [answer.json]   an answer already on disk, or a new one
 *
 * With `--outer` it is the ground of the whole city, for `scripts/outer/bake.mjs`, and goes to
 * `content/osm/outer-land.txt`. That was fetched in two goes, like the ways: `--south` adds the shapes
 * down to the county line in between those in the file, where they belong by their size, and carries
 * the shore on from either end. What is in the file stays as it is, corner for corner.
 *
 * Map data (c) OpenStreetMap contributors, ODbL.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const isSouth = process.argv.includes('--south');
const isOuter = isSouth || process.argv.includes('--outer');
const [saved] = process.argv.slice(2).filter((word) => !word.startsWith('--'));
const OUTPUT = join(ROOT, `content/osm/${isOuter ? 'outer' : 'san-francisco'}-land.txt`);
const SERVER = 'https://overpass-api.de/api/interpreter';
const WHERE = isSouth
  ? '(37.700,-122.530,37.735,-122.360)'
  : isOuter
    ? '(37.730,-122.530,37.840,-122.360)'
    : '(37.733,-122.464,37.814,-122.370)';
const QUERY = `[out:json][timeout:170];(${[
  '["leisure"~"^(park|garden|pitch|playground|golf_course|dog_park|nature_reserve|recreation_ground|common|track)$"]',
  '["landuse"~"^(grass|recreation_ground|cemetery|village_green|construction|brownfield|greenfield|railway|flowerbed|meadow|forest)$"]',
  '["natural"~"^(water|coastline|sand|beach|scrub|wood|grassland|bare_rock|wetland|heath)$"]',
  '["man_made"~"^(pier|breakwater)$"]',
  '["amenity"="parking"]',
  '["place"="square"]',
  '["highway"]["area"="yes"]',
  '["highway"="pedestrian"]',
]
  .map((filter) => `wr${filter}${WHERE};`)
  .join('')});out body geom;`;

/** The model's zero in web mercator, as `sf-ways.mjs` found it, and what is a metre there. */
const ORIGIN = { x: -13_627_020.152, y: 4_548_809.86 };
const EARTH_M = 6_378_137;
const SCALE = 0.7901985237203235;
/** The land that is baked, with a little to spare, in the model's units. The rest is not kept. */
const FIRST_FOOT_Y = -6800;
const FIRST_EDGE_X = 5300;
const KEPT = isOuter
  ? {
      minX: -12500,
      maxX: isSouth ? 6300 : FIRST_EDGE_X,
      minY: isSouth ? -11_000 : FIRST_FOOT_Y,
      maxY: 7000,
    }
  : { minX: -4500, maxX: 4150, minY: -3000, maxY: 3250 };
/** How far a line may move for the sake of a corner less. */
const SLACK_M = 0.5;
/** A lawn on a traffic island or a bed under one tree is not worth cutting the land for. */
const LEAST_M2 = 60;
const LEAST_GARDEN_M2 = 200;
const LEAST_PIER_M2 = 150;
/** A pier drawn as a line, if it is not one finger of a marina. */
const LONG_PIER_M = 60;
const PIER_HALF_M = 2;

/**
 * In the order they are painted. The last two are the shore: water over any land, piers over water.
 * The numbers are what `detail` says of a pitch.
 */
const KINDS = ['grass', 'wood', 'sand', 'dirt', 'paving', 'parking', 'play', 'pitch'];
const LETTERS = {
  grass: 'G',
  wood: 'T',
  sand: 'B',
  dirt: 'D',
  paving: 'S',
  parking: 'C',
  play: 'Y',
  pitch: 'F',
  water: 'W',
  pond: 'L',
  pier: 'P',
};
const SPORTS = {
  tennis: 1,
  pickleball: 1,
  basketball: 2,
  baseball: 3,
  softball: 3,
  soccer: 4,
  american_football: 4,
  football: 4,
  field_hockey: 4,
  rugby: 4,
};
const GREEN = {
  leisure: new Set([
    'park',
    'garden',
    'golf_course',
    'dog_park',
    'nature_reserve',
    'recreation_ground',
  ]),
  landuse: new Set([
    'grass',
    'recreation_ground',
    'cemetery',
    'village_green',
    'flowerbed',
    'meadow',
  ]),
  natural: new Set(['grassland', 'wetland', 'heath']),
};
/** Parks by name only: a square is paved, whatever the trees on it are called. */
const PAVED_PARK = /plaza|union square|promenade|terminal/i;
const GREEN_PLAZA = /alta plaza/i;

function kindOf(tags) {
  if (tags.leisure === 'pitch') return 'pitch';
  if (tags.leisure === 'playground' || tags.leisure === 'track') return 'play';
  if (tags.amenity === 'parking') {
    return (tags.parking ?? 'surface') === 'surface' ? 'parking' : null;
  }
  if (tags.highway !== undefined) {
    return tags.area === 'yes' || tags.type === 'multipolygon' ? 'paving' : null;
  }
  if (tags.natural === 'water') return /creek/i.test(tags.name ?? '') ? 'water' : 'pond';
  if (tags.natural === 'sand' || tags.natural === 'beach') return 'sand';
  if (tags.natural === 'bare_rock') return 'dirt';
  if (/^(wood|scrub)$/.test(tags.natural ?? '') || tags.landuse === 'forest') return 'wood';
  if (/^(construction|brownfield|greenfield|railway)$/.test(tags.landuse ?? '')) return 'dirt';
  if (tags.place === 'square' && tags.leisure !== 'park') return 'paving';
  // A common in the middle of town is a square, and one with a lawn on it is an airfield of old.
  if (tags.leisure === 'common') {
    return tags.landuse === 'grass' || tags.surface === 'grass' ? 'grass' : 'paving';
  }
  // The tide goes in and out of Crissy Marsh, and the map of the shore stops at the beach.
  if (tags.wetland === 'tidalflat' && tags.tidal === 'yes') return 'water';
  if (tags.leisure === 'park' && PAVED_PARK.test(tags.name ?? '') && !GREEN_PLAZA.test(tags.name)) {
    return 'paving';
  }
  if (Object.entries(GREEN).some(([key, values]) => values.has(tags[key]))) return 'grass';
  return null;
}

const rad = Math.PI / 180;
/** Decimetres in the model's frame. Everything below is in those. */
const place = ({ lat, lon }) => [
  Math.round((EARTH_M * lon * rad - ORIGIN.x) * 10),
  Math.round((EARTH_M * Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2)) - ORIGIN.y) * 10),
];
const DM = 10 / SCALE;
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

function areaOf(ring) {
  return ring.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = ring[(i + 1) % ring.length];
    return sum + (x * nextY - nextX * y) / 2;
  }, 0);
}

/** Leaves out the corners that a line within {@link SLACK_M} can do without. */
function plainer(line) {
  if (line.length < 3) return line;
  const [first] = line;
  const last = line[line.length - 1];
  const length = Math.hypot(last[0] - first[0], last[1] - first[1]);
  let worst = 0;
  let at = 0;
  line.forEach(([x, y], i) => {
    const away =
      length === 0
        ? Math.hypot(x - first[0], y - first[1])
        : Math.abs((last[0] - first[0]) * (y - first[1]) - (last[1] - first[1]) * (x - first[0])) /
          length;
    if (away > worst) [worst, at] = [away, i];
  });
  if (worst <= SLACK_M * DM) return [first, last];
  return [...plainer(line.slice(0, at + 1)).slice(0, -1), ...plainer(line.slice(at))];
}

const plainerRing = (ring) => plainer([...ring, ring[0]]).slice(0, -1);

/** Lines that go on from each other, end to end, as one. */
function joined(lines) {
  const left = lines.filter((line) => line.length > 1).map((line) => [...line]);
  const whole = [];
  while (left.length > 0) {
    let line = left.pop();
    for (let found = true; found && !same(line[0], line[line.length - 1]);) {
      found = false;
      for (let i = 0; i < left.length && !found; i += 1) {
        const other = left[i];
        const end = line[line.length - 1];
        if (same(other[0], end)) line = [...line, ...other.slice(1)];
        else if (same(other[other.length - 1], end)) line = [...line, ...other.reverse().slice(1)];
        else if (same(other[other.length - 1], line[0])) line = [...other, ...line.slice(1)];
        else if (same(other[0], line[0])) line = [...other.reverse(), ...line.slice(1)];
        else continue;
        left.splice(i, 1);
        found = true;
      }
    }
    whole.push(line);
  }
  return whole;
}

function ringsOf(element) {
  const lines =
    element.type === 'way'
      ? [element.geometry.map(place)]
      : element.members
          .filter(({ type, geometry }) => type === 'way' && geometry)
          .map(({ geometry }) => geometry.map(place));
  return joined(lines)
    .filter((line) => line.length > 3 && same(line[0], line[line.length - 1]))
    .map((line) => line.slice(0, -1));
}

const shoreOf = (elements) =>
  joinedOneWay(
    elements
      .filter(({ type, tags }) => type === 'way' && tags?.natural === 'coastline')
      .map(({ geometry }) => geometry.map(place)),
  );

/**
 * The Bay as one shape. The map has only its edge, with the land on the left all the way, from far
 * down the east shore round to the Golden Gate; the way back is over the sea, well off the model.
 */
function bayOf(elements) {
  const shore = shoreOf(elements);
  const mainland = shore.find((line) => !same(line[0], line[line.length - 1]));
  if (
    mainland === undefined ||
    shore.filter((line) => line !== mainland).some((l) => areaOf(l) < 0)
  ) {
    throw new Error(
      'The shore is not one line any more. Look at the coastline ways in the answer.',
    );
  }
  return closedAtSea(mainland);
}

const FAR = 200_000;
function closedAtSea(shore) {
  const [start] = shore;
  const end = shore[shore.length - 1];
  return [...shore, [end[0] - FAR, end[1]], [end[0] - FAR, FAR], [FAR, FAR], [FAR, start[1]]];
}

/**
 * Beside the freeway the shore crosses the county line eighty metres short of where the bank of the
 * land to the airport has it, and that bank stood in the water like a wall. These two corners of it
 * become three, and the shores meet.
 */
const BANK = Object.freeze({
  from: [
    [22077, -105680],
    [22642, -105145],
  ],
  to: [
    [23445, -105710],
    [23445, -105255],
    [23167, -104617],
  ],
});
function withBank(line) {
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 5;
  const at = line.findIndex((corner) => near(corner, BANK.from[0]));
  if (at < 0 || !near(line[at + 1], BANK.from[1]))
    throw new Error('The shore by the freeway has moved.');
  return [...line.slice(0, at), ...BANK.to, ...line.slice(at + 2)];
}

/** The Bay as it is in the file, with its shore carried on from both of its ends. */
function longerBay(bay, elements) {
  const [first] = bay;
  const shore = bay.slice(0, -4);
  const last = shore[shore.length - 1];
  const lines = shoreOf(elements);
  const reach = (corner) => lines.map((line) => [line, line.findIndex((at) => same(at, corner))]);
  const [before] = reach(first).flatMap(([line, at]) => (at < 0 ? [] : [line.slice(0, at + 1)]));
  const [after] = reach(last).flatMap(([line, at]) => (at < 0 ? [] : [line.slice(at)]));
  if (before === undefined || after === undefined) {
    throw new Error('The shore does not go on from the file. Look at the coastline in the answer.');
  }
  return closedAtSea([
    ...withBank(plainer(before)).slice(0, -1),
    ...shore,
    ...plainer(after).slice(1),
  ]);
}

/** As {@link joined}, but no line may be turned round, because which side is wet depends on it. */
function joinedOneWay(lines) {
  const left = lines.map((line) => [...line]);
  const whole = [];
  while (left.length > 0) {
    let line = left.pop();
    for (;;) {
      const next = left.findIndex((other) => same(other[0], line[line.length - 1]));
      const before = left.findIndex((other) => same(other[other.length - 1], line[0]));
      if (next >= 0) line = [...line, ...left.splice(next, 1)[0].slice(1)];
      else if (before >= 0) line = [...left.splice(before, 1)[0], ...line.slice(1)];
      else break;
    }
    whole.push(line);
  }
  return whole;
}

/** A plank walk that is only a line on the map, as wide as two people passing. */
function wideOf(line) {
  const half = PIER_HALF_M * DM;
  const side = (sign) =>
    line.map(([x, y], i) => {
      const [fromX, fromY] = line[Math.max(0, i - 1)];
      const [toX, toY] = line[Math.min(line.length - 1, i + 1)];
      const length = Math.hypot(toX - fromX, toY - fromY) || 1;
      return [
        Math.round(x - (sign * half * (toY - fromY)) / length),
        Math.round(y + (sign * half * (toX - fromX)) / length),
      ];
    });
  return [...side(1), ...side(-1).reverse()];
}

function piersOf(elements) {
  return elements.flatMap((element) => {
    if (!/^(pier|breakwater)$/.test(element.tags?.man_made ?? '')) return [];
    const rings = ringsOf(element);
    if (rings.length > 0) {
      const size = Math.max(...rings.map((ring) => Math.abs(areaOf(ring)))) / DM ** 2;
      return size < LEAST_PIER_M2 ? [] : [rings];
    }
    if (element.type !== 'way') return [];
    const line = plainer(element.geometry.map(place));
    const length = line
      .slice(1)
      .reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i][0], y - line[i][1]), 0);
    return length < LONG_PIER_M * DM ? [] : [[wideOf(line)]];
  });
}

async function answer() {
  if (saved !== undefined) return JSON.parse(await readFile(saved, 'utf8'));
  const response = await fetch(SERVER, {
    method: 'POST',
    headers: {
      'user-agent': 'map-tool/1.0',
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: `data=${encodeURIComponent(QUERY)}`,
  });
  if (!response.ok) throw new Error(`The map server said ${response.status}.`);
  return response.json();
}

const { elements, osm3s } = await answer();
elements.sort((a, b) => a.id - b.id);

/**
 * The square in front of City Hall, which the map has only the gardens and playgrounds of. Its
 * corners are out in the streets round it.
 */
const CITY_HALL_SQUARE = [
  { lat: 37.77837, lon: -122.41981 },
  { lat: 37.77855, lon: -122.41836 },
  { lat: 37.78018, lon: -122.41868 },
  { lat: 37.78, lon: -122.42013 },
].map(place);

/**
 * The forecourt round three sides of St Mary's Cathedral. The map calls it parking at the kerb,
 * which is otherwise left out, and it would be back yards with no houses.
 */
const CATHEDRAL_COURT = 547_204_366;

const isRingKept = (ring, { minX, maxX, minY, maxY }) => {
  const xs = ring.map(([x]) => x / 10);
  const ys = ring.map(([, y]) => y / 10);
  return (
    Math.max(...xs) > minX &&
    Math.min(...xs) < maxX &&
    Math.max(...ys) > minY &&
    Math.min(...ys) < maxY
  );
};
const FIRST_KEPT = { ...KEPT, maxX: FIRST_EDGE_X, minY: FIRST_FOOT_Y };
/** Whether a shape has a ring that the first go kept, in which case it is in the file. */
const isInFile = (rings) => rings.some((ring) => isRingKept(ring, FIRST_KEPT));

/**
 * The decks of the shopping centre at Masonic and Geary. Many storeys of parking are a house to the
 * map, and are left out as houses are; but the model has none here, and they would be back yards.
 */
const DECKS = new Set([581_937_740, 1_343_562_514]);
const kindOfPlace = ({ id, tags = {} }) => {
  if (id === CATHEDRAL_COURT) return 'paving';
  return DECKS.has(id) ? 'parking' : kindOf(tags);
};

const land = elements.flatMap((element) => {
  const tags = element.tags ?? {};
  const kind = kindOfPlace(element);
  if (kind === null) return [];
  const rings = ringsOf(element);
  const size = Math.max(0, ...rings.map((ring) => Math.abs(areaOf(ring)))) / DM ** 2;
  if (size < (tags.leisure === 'garden' ? LEAST_GARDEN_M2 : LEAST_M2)) return [];
  const [sport = ''] = (tags.sport ?? '').split(';');
  // One pitch each, so that each can have lines of its own.
  const shapes = kind === 'pitch' ? rings.map((ring) => [ring]) : [rings];
  return shapes.map((shape) => ({ kind, size, detail: SPORTS[sport] ?? 0, rings: shape }));
});
const shapes = [
  ...(isSouth ? [] : [{ kind: 'paving', detail: 0, rings: [CITY_HALL_SQUARE] }]),
  // The big ones first: a lawn in a wood in a park.
  ...land
    .filter(({ kind }) => KINDS.includes(kind))
    .sort((a, b) => {
      // Lawns lie in squares as well as squares in parks; what is marked out lies on all of them.
      const rank = ({ kind }) => Math.max(KINDS.indexOf('paving'), KINDS.indexOf(kind));
      return rank(a) - rank(b) || b.size - a.size;
    }),
  ...land.filter(({ kind }) => kind === 'pond'),
  ...(isSouth ? [] : [{ kind: 'water', detail: 0, rings: [bayOf(elements)] }]),
  ...land.filter(({ kind }) => kind === 'water'),
  ...piersOf(elements).map((rings) => ({ kind: 'pier', detail: 0, rings })),
];

const written = (rings) =>
  rings
    .map((ring) =>
      ring
        .flatMap(([x, y], i) => {
          const [fromX, fromY] = ring[i - 1] ?? [0, 0];
          return [x - fromX, y - fromY];
        })
        .join(' '),
    )
    .join(' / ');

const keptOf = (rings, box) =>
  rings
    .map(plainerRing)
    .filter((ring) => ring.length > 2)
    .filter((ring) => isRingKept(ring, box));

function lineOf({ kind, detail, rings }, box = KEPT) {
  const kept = keptOf(rings, box);
  return kept.length === 0 ? null : `${LETTERS[kind]} ${detail} ${written(kept)}`;
}

/** What a line of the file says, for a new one to find its place among them. */
function readLine(line) {
  const [letter, , ...rest] = line.split(' ');
  const rings = rest
    .join(' ')
    .split(' / ')
    .map((text) => {
      const steps = text.split(' ').map(Number);
      let [x, y] = [0, 0];
      return Array.from({ length: steps.length / 2 }, (_, n) => {
        x += steps[n * 2];
        y += steps[n * 2 + 1];
        return [x, y];
      });
    });
  return {
    letter,
    rings,
    size: Math.max(...rings.map((ring) => Math.abs(areaOf(ring)))) / DM ** 2,
  };
}

/** The lines of the file with the new ones in between, in the order that `shapes` has. */
async function withSouth() {
  const had = (await readFile(OUTPUT, 'utf8')).trimEnd().split('\n');
  if (had.some((line) => line.startsWith('# South'))) {
    throw new Error('The south is in the file. Take the file as it was before, then ask again.');
  }
  const order = [...KINDS.slice(KINDS.indexOf('paving')), 'pond', 'water', 'pier'];
  const rankOf = (letter) =>
    order.findIndex((kind, n) => LETTERS[kind] === letter || (n === 0 && /[GTBDS]/.test(letter)));
  const all = had
    .filter((line) => !line.startsWith('#'))
    .map((line) => ({ line, ...readLine(line) }));
  const bay = all.findIndex(({ letter }) => letter === 'W');
  all[bay] = { ...all[bay], line: `W 0 ${written([longerBay(all[bay].rings[0], elements)])}` };
  let [added, longer] = [0, 0];
  for (const shape of shapes) {
    if (isInFile(shape.rings)) {
      // A park with a part of its own farther south gets that part.
      const [old, now] = [lineOf(shape, FIRST_KEPT), lineOf(shape)];
      const at = old === now ? -1 : all.findIndex(({ line }) => line === old);
      if (at < 0) continue;
      all[at] = { ...all[at], line: now };
      longer += 1;
      continue;
    }
    const line = lineOf(shape);
    if (line === null) continue;
    const { letter, size } = readLine(line);
    const rank = rankOf(letter);
    const isPainted = rank < order.indexOf('pond');
    const next = all.findIndex((other) => {
      const by = rankOf(other.letter) - rank;
      return by > 0 || (by === 0 && isPainted && other.size < size);
    });
    all.splice(next < 0 ? all.length : next, 0, { line, letter, size });
    added += 1;
  }
  console.log(`${added} shapes more, ${longer} with a part more`);
  const heads = had.filter((line) => line.startsWith('#'));
  return [
    ...heads,
    `# South of the first go, in between: as of ${osm3s.timestamp_osm_base}.`,
    ...all.map(({ line }) => line),
  ];
}

const lines = isSouth
  ? await withSouth()
  : shapes.map((shape) => lineOf(shape)).filter((line) => line !== null);
const head = [
  '# What the ground of San Francisco is. Map data (c) OpenStreetMap contributors, ODbL.',
  `# As of ${osm3s.timestamp_osm_base}. Written by scripts/sf-land-use.mjs, read by world/sf-land-use.ts.`,
];
await mkdir(dirname(OUTPUT), { recursive: true });
await writeFile(OUTPUT, `${[...(isSouth ? [] : head), ...lines].join('\n')}\n`);
console.log(
  `${lines.length} shapes, ${(Buffer.byteLength(lines.join('\n')) / 1024).toFixed(0)} KB`,
);
