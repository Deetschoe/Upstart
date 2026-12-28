#!/usr/bin/env node
/**
 * Writes down which house numbers are where on the streets of the San Francisco model, so that the
 * game's map can find an address without asking anybody.
 *
 * Two lists of the city's own, both public domain (Open Data Commons PDDL, DataSF, City and County
 * of San Francisco), and both fetched whole:
 *
 * - "Streets - Active and Retired", 3psu-pn9h: every stretch of street between two corners, with
 *   the numbers it may have on its left and on its right.
 * - "San Francisco Addresses - Enterprise Addressing System", 3mea-di5p: the numbers there really
 *   are. A block whose numbers may run to 1099 often stops at 1060, so a number placed by the first
 *   list alone is up to half a block out. Of the second only a few points a side are kept, those
 *   that a straight line between the others would miss.
 *
 * Writes `content/sf/addresses.txt`, which is committed. A line with a letter in it is a street,
 * and the lines of nothing but numbers under it are its stretches, parts apart by a space: the left
 * side, the right side, each as `number:at` with commas between, `at` in hundredths of the stretch
 * and every number after the first as the step from the one before; then its corners in decimetres
 * of the engine's own frame, x and z, as such steps too. A side with nothing on it is a single `-`.
 * Read by `world/sf-addresses.ts`.
 *
 *   node scripts/sf-addresses.mjs [streets.json addresses.csv]    from disk, or fetched anew
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT = join(ROOT, 'content/sf/addresses.txt');
const STREETS = 'https://data.sf.gov/resource/3psu-pn9h.json?$limit=50000';
const ADDRESSES =
  'https://data.sf.gov/resource/3mea-di5p.csv?$select=address_number,cnn,longitude,latitude&$limit=500000';

/** The model's zero in web mercator, as `sf-ways.mjs` found it. */
const ORIGIN = { x: -13_627_020.152, y: 4_548_809.86 };
const EARTH_M = 6_378_137;
const { transform, engineBounds } = JSON.parse(
  await readFile(join(ROOT, 'content/georef/san_francisco_california_usa.json'), 'utf8'),
);

/** Streets nobody lives on, and those only on paper. */
const LEFT_OUT = /FREEWAY|PAPER|_TI$|_YBI$/;
const NOT_A_STREET = new Set(['RAMP', 'HWY', 'XING']);
/** A stretch is straight enough when no corner of it is further off than this. */
const SLACK_M = 0.6;
/** A narrow house, which is as near as a number has to be. */
const PLACE_SLACK_M = 6;

const round10 = (value) => Math.round(value * 10);

function toEngine([lon, lat]) {
  const rad = Math.PI / 180;
  const x = EARTH_M * lon * rad - ORIGIN.x;
  const y = EARTH_M * Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2)) - ORIGIN.y;
  const { horizontalScale: s, offsetX, offsetZ } = transform;
  return [x * s + offsetX, -y * s + offsetZ];
}

const isInside = ([x, z]) =>
  x > engineBounds.minX && x < engineBounds.maxX && z > engineBounds.minZ && z < engineBounds.maxZ;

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
  HL: 'Hill',
  // Only Stockton's has houses, on the street that goes over it.
  TUNL: 'St',
};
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
  return said === undefined || words.at(-1) === said
    ? words.join(' ')
    : `${words.join(' ')} ${said}`;
}

/** Leaves out the corners a straight line does as well without. */
function thin(points) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let worst = 0;
  let at = 0;
  points.forEach(([x, z], i) => {
    const off = Math.abs((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / long;
    if (off > worst) [worst, at] = [off, i];
  });
  if (worst <= SLACK_M) return [a, b];
  return [...thin(points.slice(0, at + 1)), ...thin(points.slice(at)).slice(1)];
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
  const [streets, addresses] = process.argv.slice(2);
  if (streets !== undefined && addresses !== undefined) {
    return [JSON.parse(await readFile(streets, 'utf8')), await readFile(addresses, 'utf8')];
  }
  const get = async (url) => {
    const response = await fetch(url, { headers: { 'user-agent': 'map-tool/1.0' } });
    if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
    return response;
  };
  return [await (await get(STREETS)).json(), await (await get(ADDRESSES)).text()];
}

const [segments, csv] = await read();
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

const streets = new Map();
let stretches = 0;
for (const segment of segments) {
  const { active, layer = '', st_type: type, line } = segment;
  if (!active || LEFT_OUT.test(layer) || NOT_A_STREET.has(type) || line === undefined) continue;
  const points = line.coordinates.map(toEngine);
  if (!points.some(isInside)) continue;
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
  const steps = thin(points).map(([x, z]) => [round10(x), round10(z)]);
  const line2 = steps.flatMap(([x, z], i) => {
    const [fromX, fromZ] = steps[i - 1] ?? [0, 0];
    return [x - fromX, z - fromZ];
  });
  const name = nameOf(segment);
  if (!streets.has(name)) streets.set(name, []);
  streets.get(name).push({
    from: Math.min(...sides.filter(([, to]) => to > 0).map(([from]) => from)),
    text: [...sideText, ...line2].join(' '),
  });
  stretches += 1;
}

const text = [
  '# House numbers of San Francisco streets. DataSF 3psu-pn9h and 3mea-di5p, Open Data Commons PDDL.',
  '# Written by scripts/sf-addresses.mjs, read by world/sf-addresses.ts.',
  ...[...streets]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .flatMap(([name, list]) => [
      name,
      ...list.sort((a, b) => a.from - b.from).map(({ text }) => text),
    ]),
  '',
].join('\n');
await writeFile(OUTPUT, text);
console.log(
  `${streets.size} streets, ${stretches} stretches, ${(Buffer.byteLength(text) / 1024).toFixed(0)} KB`,
);
