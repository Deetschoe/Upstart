#!/usr/bin/env node
/**
 * Writes down what the streets of San Francisco are called, where they run and which house numbers
 * are where on them, so that the game can say which street somebody is on and find an address
 * without asking anybody.
 *
 * Four lists of the city's own, all public domain (Open Data Commons PDDL, DataSF, City and County
 * of San Francisco), and all fetched whole:
 *
 * - "Streets - Active and Retired", 3psu-pn9h: every stretch of street between two corners, with
 *   the numbers it may have on its left and on its right.
 * - "San Francisco Addresses - Enterprise Addressing System", 3mea-di5p: the numbers there really
 *   are. A block whose numbers may run to 1099 often stops at 1060, so a number placed by the first
 *   list alone is up to half a block out. Of the second only a few points a side are kept, those
 *   that a straight line between the others would miss.
 * - "Recreation and Parks Properties", gtr9-ntp6: the outlines of the parks.
 * - "Analysis Neighborhoods", j2bu-swwd: of it only the
 *   Presidio, which is a national park and not the city's.
 *
 * Writes six files, which are committed, for the city from the ocean to the bay and from the
 * northern piers to where the land to the airport begins.
 *
 * `content/sf/addresses.txt` is the numbers inside the model, `content/sf/addresses-outer.txt`
 * those round it and `content/sf/addresses-south.txt` those south of Precita Avenue and `content/sf/addresses-far-south.txt` those south of Glen Park, in one form. A line with a letter in it is a street,
 * and the lines of nothing but numbers under it are its stretches, parts apart by a space: the left
 * side, the right side, each as `number:at` with commas between, `at` in hundredths of the stretch
 * and every number after the first as the step from the one before; then its corners in decimetres
 * of the engine's own frame, x and z, as such steps too. A side with nothing on it is a single `-`.
 * Read by `world/sf-addresses.ts`.
 *
 * `content/sf/street-names.txt` is the names alone, small enough to be there from the start. A line
 * with a letter in it is a street, one that starts with `~` a park or a place, and one that starts
 * with `#` and a number a freeway. Under each are its lines: first how large a street it is, as the
 * city counts it (2 major, 3 arterial, 4 collector, 5 residential, 6 anything less; 0 for an
 * outline), as a letter from a for 0 to g for 6, then its corners in metres, each as the step from
 * the one before, to the base of 36: all of it is fetched at the start. What lies south of Glen Park
 * is in `content/sf/street-names-south.txt`, in the same form. Every stretch that goes on
 * into the next under the same name is one line with it. Read by `names/street-book.ts`.
 *
 *   node scripts/sf-addresses.mjs [streets.json addresses.csv parks.json areas.json]
 *
 * With files it reads them, and without it fetches them anew.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CONTENT = join(ROOT, 'content/sf');
const STREETS = 'https://data.sf.gov/resource/3psu-pn9h.json?$limit=50000';
const ADDRESSES =
  'https://data.sf.gov/resource/3mea-di5p.csv?$select=address_number,cnn,longitude,latitude&$limit=500000';
const PARKS =
  'https://data.sf.gov/resource/gtr9-ntp6.json?$select=property_name,acres,shape&$limit=2000';
const AREAS = 'https://data.sf.gov/resource/j2bu-swwd.json?nhood=Presidio';

/** The model's zero in web mercator, as `sf-ways.mjs` found it. */
const ORIGIN = { x: -13_627_020.152, y: 4_548_809.86 };
const EARTH_M = 6_378_137;
const { transform, engineBounds } = JSON.parse(
  await readFile(join(ROOT, 'content/georef/san_francisco_california_usa.json'), 'utf8'),
);

/** Streets nobody lives on, and those only on paper. */
const LEFT_OUT = /FREEWAY|PAPER|_TI$|_YBI$/;
const NOT_A_STREET = new Set(['RAMP', 'XING']);
/** The one along the ocean is a street with houses, whatever it is called. */
const isStreet = ({ street, st_type: type }) =>
  !NOT_A_STREET.has(type) && (type !== 'HWY' || street === 'GREAT');
/** A stretch is straight enough when no corner of it is further off than this. */
const SLACK_M = 0.6;
/** A narrow house, which is as near as a number has to be. */
const PLACE_SLACK_M = 6;

function toEngine([lon, lat]) {
  const rad = Math.PI / 180;
  const x = EARTH_M * lon * rad - ORIGIN.x;
  const y = EARTH_M * Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2)) - ORIGIN.y;
  const { horizontalScale: s, offsetX, offsetZ } = transform;
  return [x * s + offsetX, -y * s + offsetZ];
}

const within = ({ minX, maxX, minZ, maxZ }, [x, z]) => x > minX && x < maxX && z > minZ && z < maxZ;
const isInside = (point) => within(engineBounds, point);
/** What there is to walk on round the model: the ocean, the bay, the piers, and the whole south, down to the county line. */
const AROUND = Object.freeze({ minX: -8600, maxX: 5400, minZ: -6200, maxZ: 7872 });
const isAround = (point) => within(AROUND, point);
/** What lies past here, as far as the county line, is in lists of its own, so that each stays small. */
const FAR_SOUTH_Z = 5300;
const isFarSouth = (points) => !points.some((point) => isAround(point) && point[1] < FAR_SOUTH_Z);

const TYPES = {
  ST: 'St',
  AVE: 'Ave',
  BLVD: 'Blvd',
  DR: 'Dr',
  WAY: 'Way',
  CT: 'Ct',
  LN: 'Ln',
  RD: 'Rd',
  PL: 'Pl',
  TER: 'Ter',
  ALY: 'Aly',
  CIR: 'Cir',
  LOOP: 'Loop',
  PARK: 'Park',
  PLZ: 'Plaza',
  ROW: 'Row',
  WALK: 'Walk',
  STPS: 'Steps',
  STWY: 'Stairway',
  PSGE: 'Passage',
  PATH: 'Path',
  HWY: 'Hwy',
  HL: 'Hill',
  // Only Stockton's has houses, on the street that goes over it.
  TUNL: 'St',
};
/** The lake has a new name, and the list does not say so yet. */
const RENAMED = { 'Stow Lake': 'Blue Heron Lake' };
/** Written without their sign in the list. */
const SPELT = { OFARRELL: "O'Farrell", OSHAUGHNESSY: "O'Shaughnessy", OREILLY: "O'Reilly" };

function nameOf({ street, st_type: type }) {
  const words = street
    .replace(/^0/, '')
    .split(' ')
    .map((word) =>
      /^\d/.test(word)
        ? word.toLowerCase()
        : (SPELT[word] ??
          word.toLowerCase().replace(/^(mc)?([a-z])/, (_, mc, first) => {
            return (mc ? 'Mc' : '') + first.toUpperCase();
          })),
    );
  const said = TYPES[type];
  const plain = words.join(' ');
  const name = RENAMED[plain] ?? plain;
  return said === undefined || words.at(-1) === said ? name : `${name} ${said}`;
}

/** Leaves out the corners a straight line does as well without. */
function thin(points, slackM = SLACK_M) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let worst = 0;
  let at = 0;
  points.forEach(([x, z], i) => {
    const off = Math.abs((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / long;
    if (off > worst) [worst, at] = [off, i];
  });
  if (worst <= slackM) return [a, b];
  return [...thin(points.slice(0, at + 1), slackM), ...thin(points.slice(at), slackM).slice(1)];
}

/** How far along a line a point is, from 0 to 1, and which side of it: more than 0 is the right. */
function alongOf(points, [x, z]) {
  let long = 0;
  let best = { offM: Infinity, m: 0, side: 0 };
  points.slice(1).forEach((b, i) => {
    const a = points[i];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const m = Math.hypot(dx, dz) || 1;
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (m * m)));
    const offM = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
    if (offM < best.offM) {
      best = { offM, m: long + m * t, side: dx * (z - a[1]) - dz * (x - a[0]) };
    }
    long += m;
  });
  return { t: best.m / long, side: best.side };
}

/**
 * Which number is where on one side, as few points as will do: `[number, hundredths]`, the first
 * and last number of the side always among them.
 *
 * Numbers go up along a street, at whatever pace the lots were cut: the seven Painted Ladies have
 * 710 to 722 on half a block that could go up to 798. So the houses there are taken as they come,
 * neighbours that seem to run backwards are put on one spot, and what a straight line between two
 * points already says is left out.
 */
function anchors(from, to, houses, lengthM) {
  if (from === to) return [[from, Math.round((houses[0]?.t ?? 0.5) * 100)]];
  const byNumber = new Map();
  for (const { number, t } of houses) byNumber.set(number, [...(byNumber.get(number) ?? []), t]);
  const runs = [];
  for (const [number, ts] of [...byNumber].sort(([a], [b]) => a - b)) {
    runs.push({ numbers: [number], t: ts.reduce((sum, t) => sum + t, 0) / ts.length });
    while (runs.length > 1 && runs.at(-1).t < runs.at(-2).t) {
      const [b, a] = [runs.pop(), runs.pop()];
      const numbers = [...a.numbers, ...b.numbers];
      const t = (a.t * a.numbers.length + b.t * b.numbers.length) / numbers.length;
      runs.push({ numbers, t });
    }
  }
  const known = runs.flatMap(({ numbers, t }) => numbers.map((number) => [number, t]));
  // Before the first house and past the last one the lots are taken to be of the usual size.
  const pace = 1 / (to - from);
  const [first, last] = [known[0] ?? [from, 0], known.at(-1) ?? [to, 1]];
  if (first[0] > from) known.unshift([from, Math.max(0, first[1] - (first[0] - from) * pace)]);
  if (last[0] < to) known.push([to, Math.min(1, last[1] + (to - last[0]) * pace)]);
  if (known.length === 0) known.push([from, 0], [to, 1]);
  if (known[0][0] !== from) known.unshift([from, 0]);
  if (known.at(-1)[0] !== to) known.push([to, 1]);

  const slack = PLACE_SLACK_M / lengthM;
  const few = (list) => {
    const [a, b] = [list[0], list.at(-1)];
    let [worst, at] = [slack, 0];
    list.forEach(([number, t], i) => {
      const said = a[1] + ((b[1] - a[1]) * (number - a[0])) / (b[0] - a[0] || 1);
      if (Math.abs(said - t) > worst) [worst, at] = [Math.abs(said - t), i];
    });
    return at === 0 ? [a, b] : [...few(list.slice(0, at + 1)), ...few(list.slice(at)).slice(1)];
  };
  return few(known).map(([number, t]) => [number, Math.round(t * 100)]);
}

async function read() {
  const files = process.argv.slice(2);
  const get = async (url, i) => {
    if (files[i] !== undefined) return readFile(files[i], 'utf8');
    const response = await fetch(url, { headers: { 'user-agent': 'map-tool/1.0' } });
    if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
    return response.text();
  };
  const [streets, csv, parks, areas] = await Promise.all(
    [STREETS, ADDRESSES, PARKS, AREAS].map(get),
  );
  return [JSON.parse(streets), csv, JSON.parse(parks), JSON.parse(areas)];
}

/** Corners as the step from the one before, in whole units of `perM` to the metre. */
function steps(points, perM) {
  const whole = points.map(([x, z]) => [Math.round(x * perM), Math.round(z * perM)]);
  return whole.flatMap(([x, z], i) => {
    const [fromX, fromZ] = whole[i - 1] ?? [0, 0];
    return i > 0 && x === fromX && z === fromZ ? [] : [x - fromX, z - fromZ];
  });
}

/** A letter for the size, a for 0, and the steps to the base of 36, with no space before a minus. */
const packed = (size, list) =>
  String.fromCharCode(97 + size) +
  list.map((n) => (n < 0 ? n.toString(36) : ` ${n.toString(36)}`)).join('');

const byName = ([a], [b]) => (a < b ? -1 : 1);

async function save(file, head, lines) {
  const text = [...head.map((line) => `# ${line}`), ...lines, ''].join('\n');
  await writeFile(join(CONTENT, file), text);
  console.log(`${file}: ${(Buffer.byteLength(text) / 1000).toFixed(0)} kB`);
}

const [segments, csv, parks, areas] = await read();

// ---------------------------------------------------------------- the house numbers

const housesOf = new Map();
const [head, ...rows] = csv.split('\n').map((row) => row.replaceAll('"', '').split(','));
const column = Object.fromEntries(head.map((name, i) => [name.trim(), i]));
for (const row of rows) {
  const cnn = Number(row[column.cnn]);
  const number = Number(row[column.address_number]);
  if (!cnn || !number) continue;
  if (!housesOf.has(cnn)) housesOf.set(cnn, []);
  const at = toEngine([Number(row[column.longitude]), Number(row[column.latitude])]);
  housesOf.get(cnn).push({ number, at });
}

const [inside, outside, south, farSouth] = [new Map(), new Map(), new Map(), new Map()];
/** Between Cesar Chavez and Precita, and in the Sunset below the reservoir. */
const SOUTH_Z = 3300;
for (const segment of segments) {
  const { active, layer = '', line } = segment;
  if (!active || LEFT_OUT.test(layer) || !isStreet(segment) || line === undefined) continue;
  const points = line.coordinates.map(toEngine);
  if (!points.some(isAround)) continue;
  const isSouth = points.every(([, z]) => z > SOUTH_Z);
  const round = isFarSouth(points) ? farSouth : isSouth ? south : outside;
  const streets = points.some(isInside) ? inside : round;
  const range = (from, to) => [Number(from) || 0, Number(to) || 0].sort((a, b) => a - b);
  const sides = [
    range(segment.lf_fadd, segment.lf_toadd),
    range(segment.rt_fadd, segment.rt_toadd),
  ];
  if (sides.every(([, to]) => to === 0)) continue;
  const houses = (housesOf.get(Number(segment.cnn)) ?? []).map(({ number, at }) => {
    return { number, ...alongOf(points, at) };
  });
  const lengthM = points
    .slice(1)
    .reduce((sum, b, i) => sum + Math.hypot(b[0] - points[i][0], b[1] - points[i][1]), 0);
  const sideText = sides.map(([from, to], right) => {
    if (to === 0) return '-';
    const there = houses.filter(
      ({ number, side }) =>
        number >= from && number <= to && number % 2 === to % 2 && side > 0 === (right === 1),
    );
    return anchors(from, to, there, lengthM)
      .map(([number, at], i, all) => `${number - (all[i - 1]?.[0] ?? 0)}:${at}`)
      .join(',');
  });
  const name = nameOf(segment);
  if (!streets.has(name)) streets.set(name, []);
  streets.get(name).push({
    from: Math.min(...sides.filter(([, to]) => to > 0).map(([from]) => from)),
    text: [...sideText, ...steps(thin(points), 10)].join(' '),
  });
}

for (const [file, streets] of [
  ['addresses.txt', inside],
  ['addresses-outer.txt', outside],
  ['addresses-south.txt', south],
  ['addresses-far-south.txt', farSouth],
]) {
  await save(
    file,
    [
      'House numbers of San Francisco streets. DataSF 3psu-pn9h and 3mea-di5p, Open Data Commons PDDL.',
      'Written by scripts/sf-addresses.mjs, read by world/sf-addresses.ts.',
    ],
    [...streets]
      .sort(byName)
      .flatMap(([name, list]) => [
        name,
        ...list.sort((a, b) => a.from - b.from).map(({ text }) => text),
      ]),
  );
}

// ---------------------------------------------------------------- the names

/** Ways into a hospital or a yard, car parks, two lanes of a port, and what has no name at all. */
const NOT_A_NAME =
  /^UNNAMED|ACCESS|EASEMENT|PARKING|^PUBLIC PARK$|TUNNEL$|^SERVICE$|LONG BRIDGE VARA|^FIFTH$|^SIXTH$|^PIER|RAMP|OVERPASS|UNDERPASS/;
/** Lines somebody drew for a street that was never made, and the lanes of a car park. */
const NOT_THERE = /PAPER|_TI$|_YBI$|UPROW|PARKING/;
/** A corner this far off its street is not missed on a sign or a map. */
const NAME_SLACK_M = 3;
const OUTLINE_SLACK_M = 20;
/** Under this a park is a few benches. */
const PARK_ACRES = 1.4;

const lengthOf = (points) =>
  points.slice(1).reduce((m, b, i) => m + Math.hypot(b[0] - points[i][0], b[1] - points[i][1]), 0);

/** Which way a line leaves the end of it that is at `key`. */
function leaving(points, isStart) {
  const [a, b] = isStart ? points : [points.at(-1), points.at(-2)];
  const m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / m, (b[1] - a[1]) / m];
}

/** The same for an outline, whose ends are one point: from there to the furthest corner and back. */
function thinRing(ring, slackM) {
  const away = ring.map(([x, z]) => Math.hypot(x - ring[0][0], z - ring[0][1]));
  const far = away.indexOf(Math.max(...away));
  const [there, back] = [ring.slice(0, far + 1), ring.slice(far)];
  return [...thin(there, slackM), ...thin(back, slackM).slice(1, -1)];
}

const keyOf = ([x, z]) => `${Math.round(x)} ${Math.round(z)}`;

/** Lines that go on into one another, put together: the straightest way on, at every corner. */
function joined(list) {
  const open = list.map(({ points, size }) => ({ points, by: [[size, lengthOf(points)]] }));
  for (;;) {
    const ends = new Map();
    for (const line of open) {
      for (const isStart of [true, false]) {
        const key = keyOf(isStart ? line.points[0] : line.points.at(-1));
        if (!ends.has(key)) ends.set(key, []);
        ends.get(key).push({ line, isStart });
      }
    }
    let best = null;
    for (const there of ends.values()) {
      there.forEach((a, i) => {
        for (const b of there.slice(i + 1)) {
          if (a.line === b.line) continue;
          const [ax, az] = leaving(a.line.points, a.isStart);
          const [bx, bz] = leaving(b.line.points, b.isStart);
          const straight = -(ax * bx + az * bz);
          if (straight > (best?.straight ?? 0)) best = { a, b, straight };
        }
      });
    }
    if (best === null) break;
    const { a, b } = best;
    const first = a.isStart ? [...a.line.points].reverse() : a.line.points;
    const then = b.isStart ? b.line.points : [...b.line.points].reverse();
    a.line.points = [...first, ...then.slice(1)];
    a.line.by.push(...b.line.by);
    open.splice(open.indexOf(b.line), 1);
  }
  return open.map(({ points, by }) => {
    const metres = new Map();
    for (const [size, m] of by) metres.set(size, (metres.get(size) ?? 0) + m);
    return { points, size: [...metres].sort((a, b) => b[1] - a[1])[0][0] };
  });
}

const [names, farNames] = [new Map(), new Map()];
for (const segment of segments) {
  const { active, layer = '', line, street, st_type: type, classcode } = segment;
  if (!active || line === undefined || NOT_THERE.test(layer) || type === 'RAMP') continue;
  const points = line.coordinates.map(toEngine);
  if (points.length < 2 || !points.some(isAround)) continue;
  const freeway = /^(?:HWY |I-)(\d+)(?: |$)/.exec(street)?.[1];
  if (freeway === undefined && (!isStreet(segment) || type === 'VLY' || NOT_A_NAME.test(street))) {
    continue;
  }
  if (freeway !== undefined && / TO | RAMP/.test(street)) continue;
  const name = freeway === undefined ? nameOf(segment) : `#${freeway}`;
  const known = Number(classcode);
  const size = freeway === undefined ? (known >= 2 && known <= 5 ? known : 6) : 1;
  const list = isFarSouth(points) ? farNames : names;
  if (!list.has(name)) list.set(name, []);
  list.get(name).push({ points, size });
}

/** What people say, where the list has a file name, and the seven sections of one park. */
const SAID = Object.freeze([
  [/^Golden Gate Park.*$/i, 'Golden Gate Park'],
  [/^Mission Dolores Park$/, 'Dolores Park'],
  [/^Yacht Harbor and Marina Green$/, 'Marina Green'],
  [/^Telegraph Hill.*$/, 'Pioneer Park'],
  [/^Collis P /, ''],
  [/^Father Alfred /, ''],
  [/^Joseph L Alioto.*$/, 'Civic Center Plaza'],
  [/^UN Plaza$/, 'United Nations Plaza'],
  [/^Interior Greenbelt$/, 'Mount Sutro'],
  [/^John McLaren Park$/, 'McLaren Park'],
  [/^Bay View Park$/, 'Bayview Park'],
  [/ Rec Center$/, ' Playground'],
]);
const parkName = (name) => SAID.reduce((said, [from, to]) => said.replace(from, to), name);
/** On another island, beside a road, or a name nobody would know it by. */
const NOT_A_PARK =
  /^Rowing|^Clipper Cove|^Buckeye|^Treasure|^Signal|^Panorama|^Chapel|^Willow|^Rocky|^Cityside|^Hawk|^Park Presidio|^\d/;
const [places, farPlaces] = [new Map(), new Map()];
const outlined = (name, { coordinates }) => {
  for (const [outline] of coordinates) {
    const points = thinRing(outline.map(toEngine), OUTLINE_SLACK_M);
    if (points.length < 3 || !points.some(isAround)) continue;
    const list = isFarSouth(points) ? farPlaces : places;
    if (!list.has(name)) list.set(name, []);
    list.get(name).push(packed(0, steps(points, 1)));
  }
};
for (const { property_name: name, acres, shape } of parks) {
  if (shape === undefined || Number(acres) < PARK_ACRES || NOT_A_PARK.test(name)) continue;
  outlined(`~${parkName(name)}`, shape);
}
for (const { nhood, the_geom: shape } of areas) {
  if (nhood === 'Presidio') outlined('~The Presidio', shape);
}

for (const [file, streets, parkLines] of [
  ['street-names.txt', names, places],
  ['street-names-south.txt', farNames, farPlaces],
]) {
  await save(
    file,
    [
      'Names of San Francisco streets and parks. DataSF 3psu-pn9h, gtr9-ntp6 and j2bu-swwd, Open Data Commons PDDL.',
      'Written by scripts/sf-addresses.mjs, read by names/street-book.ts.',
    ],
    [
      ...[...streets].sort(byName).flatMap(([name, list]) => [
        name,
        ...joined(list)
          .sort((a, b) => lengthOf(b.points) - lengthOf(a.points))
          .map(({ points, size }) => packed(size, steps(thin(points, NAME_SLACK_M), 1))),
      ]),
      ...[...parkLines].sort(byName).flatMap(([name, list]) => [name, ...list]),
    ],
  );
}
