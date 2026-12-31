/**
 * Where an address is, worked out here from a list of house numbers and never asked of anybody.
 *
 * The list, `content/sf/addresses.txt`, is written by `scripts/sf-addresses.mjs` from two open sets
 * of the city, which also describes it. For each stretch of street between two corners it has the
 * first and last number on either side and where on the stretch those are, so a number is a matter
 * of dividing. What stands there is the game's own model, whose houses are not all the city's: the
 * front is found by walking from the middle of the street towards the side the number is on.
 */

import { STAND_M } from '../places/doors.js';
import { nameFit, plainWords } from './fuzzy.js';

export const ADDRESSES_URL = '/content/sf/addresses.txt';
/** The rest of the city, round the model. Written in the same way. */
export const OUTER_ADDRESSES_URL = '/content/sf/addresses-outer.txt';
/** And what lies south of that, from Bernal Heights to Glen Park. */
export const SOUTH_ADDRESSES_URL = '/content/sf/addresses-south.txt';
/** From there to the line of the county. */
export const FAR_SOUTH_ADDRESSES_URL = '/content/sf/addresses-far-south.txt';

/** A place on a street, before it is known what is built there. */
export interface StreetSpot {
  /** "1025 Steiner St", "Steiner St" or "16th St & Valencia St". */
  readonly label: string;
  /** On the middle of the street, engine metres. */
  readonly x: number;
  readonly z: number;
  /** From the house to the street, the way its door looks. Left out for a street or a corner. */
  readonly outRad?: number;
  /** 0 to 1, how well what was typed fits. */
  readonly fit: number;
}

export interface AddressAnswer {
  /** The best first. */
  readonly spots: readonly StreetSpot[];
  /** An address, as far as one can tell, of a street or a number that the model does not have. */
  readonly isOutside: boolean;
}

export interface AddressBook {
  /** @param near Which part of a long street is meant, and which of two equal ones comes first. */
  find(text: string, near: { readonly x: number; readonly z: number }): AddressAnswer;
}

/** What the ground is, for finding the front of a house. */
export interface FrontGround {
  heightAt(x: number, z: number): number;
  isRoad(x: number, z: number): boolean;
  /** A wall that the heights do not know of. */
  isBlocked?(x: number, z: number): boolean;
}

export interface Front {
  /** On the pavement, where somebody stands who rings. */
  readonly x: number;
  readonly z: number;
  /** Out of the house. */
  readonly headingRad: number;
}

interface Side {
  readonly from: number;
  readonly to: number;
  /** Numbers, going up, and how far along the stretch each is, 0 to 1. The rest lies between. */
  readonly known: readonly (readonly [number: number, at: number])[];
}

interface Stretch {
  readonly left: Side | null;
  readonly right: Side | null;
  readonly points: readonly { readonly x: number; readonly z: number }[];
  readonly lengthM: number;
}

interface Street {
  readonly name: string;
  readonly words: readonly string[];
  readonly type: string;
  readonly lines: readonly string[];
  stretches?: readonly Stretch[];
}

const TYPES: Readonly<Record<string, string>> = Object.freeze({
  st: 'st',
  str: 'st',
  street: 'st',
  ave: 'ave',
  av: 'ave',
  avenue: 'ave',
  blvd: 'blvd',
  boulevard: 'blvd',
  dr: 'dr',
  drive: 'dr',
  way: 'way',
  ct: 'ct',
  court: 'ct',
  ln: 'ln',
  lane: 'ln',
  rd: 'rd',
  road: 'rd',
  pl: 'pl',
  place: 'pl',
  ter: 'ter',
  terrace: 'ter',
  aly: 'aly',
  alley: 'aly',
  cir: 'cir',
  circle: 'cir',
  plaza: 'plaza',
  plz: 'plaza',
  hwy: 'hwy',
  highway: 'hwy',
});
const TYPE_WORDS = Object.freeze(Object.keys(TYPES));

const ORDINALS: readonly string[] = Object.freeze(
  (
    'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth ' +
    'fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'
  ).split(' '),
);

/** The words of an address after which nothing says where it is. */
const REST = /,.*$|\s(?:apt|apartment|unit|suite|ste|floor|fl)\b.*$|\s#.*$/iu;
const TOWN = /\s(?:san francisco|sf|ca|california|usa|\d{5}(?:-\d{4})?)\s*$/iu;
const AND = /\s+(?:and|at)\s+|\s*[&/]\s*/iu;

const FIT_LEAST = 0.45;
const MOST_SPOTS = 6;
/** Off the end of a street, a number this much further on is still the last house. */
const PAST_THE_LAST = 60;
const CORNER_M = 16;

const ordinal = (n: number): string => {
  const ends = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${ends}`;
};

function wordsOf(text: string): string[] {
  const words = plainWords(text).map((word) => {
    const spelled = ORDINALS.indexOf(word);
    return spelled >= 0 ? ordinal(spelled + 1) : word;
  });
  // "St Josephs", and "S Van Ness".
  if (words.length > 1 && words[0] === 'st' && TYPES[words[1]!] === undefined) words[0] = 'saint';
  if (words.length > 2 && words[0] === 's') words[0] = 'south';
  if (words.length > 1 && words[0] === 'the') words.shift();
  return words;
}

/** The name and the kind of a street apart: "van ness" and "ave". */
function parts(words: readonly string[]): {
  readonly name: readonly string[];
  readonly type: string;
} {
  const last = words.at(-1) ?? '';
  const type = words.length > 1 ? (TYPES[last] ?? '') : '';
  return { name: type === '' ? words : words.slice(0, -1), type };
}

function readSide(text: string | undefined): Side | null {
  if (text === undefined || text === '-') return null;
  let number = 0;
  const known = text.split(',').map((pair) => {
    const [step = 0, at = 0] = pair.split(':').map(Number);
    number += step;
    return [number, at / 100] as const;
  });
  return { from: known[0]?.[0] ?? 0, to: known.at(-1)?.[0] ?? 0, known };
}

function readStretch(line: string): Stretch {
  const [leftText, rightText, ...numbers] = line.split(' ');
  const left = readSide(leftText);
  const right = readSide(rightText);
  const points: { x: number; z: number }[] = [];
  let [x, z, lengthM] = [0, 0, 0];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    const [dx, dz] = [Number(numbers[i]) / 10, Number(numbers[i + 1]) / 10];
    if (i > 0) lengthM += Math.hypot(dx, dz);
    points.push({ x: (x += dx), z: (z += dz) });
  }
  return { left, right, points, lengthM };
}

function stretchesOf(street: Street): readonly Stretch[] {
  return (street.stretches ??= street.lines.map(readStretch));
}

/** The point at a part of the way along, and which way the stretch runs there. */
function pointAt(
  { points, lengthM }: Stretch,
  part: number,
): { readonly x: number; readonly z: number; readonly dx: number; readonly dz: number } {
  let leftM = Math.min(1, Math.max(0, part)) * lengthM;
  let [dx, dz] = [0, 1];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const m = Math.hypot(b.x - a.x, b.z - a.z);
    if (m < 0.01) continue;
    [dx, dz] = [(b.x - a.x) / m, (b.z - a.z) / m];
    if (leftM <= m || i === points.length - 1) {
      const on = Math.min(leftM, m);
      return { x: a.x + dx * on, z: a.z + dz * on, dx, dz };
    }
    leftM -= m;
  }
  return { ...(points[0] ?? { x: 0, z: 0 }), dx, dz };
}

/** How far along its stretch a number is. */
function partOf({ known }: Side, number: number): number {
  let before = known[0] ?? ([0, 0.5] as const);
  for (const next of known) {
    if (number <= next[0]) {
      const part = (number - before[0]) / Math.max(1, next[0] - before[0]);
      return before[1] + Math.max(0, part) * (next[1] - before[1]);
    }
    before = next;
  }
  return before[1];
}

/** Not on the corner itself, where a front would be the wrong street's. */
const CORNER_PART = 0.06;

function houseOn(street: Street, number: number): Omit<StreetSpot, 'fit'> | null {
  let best: { readonly side: Side; readonly isRight: boolean; readonly stretch: Stretch } | null =
    null;
  let bestOff = Infinity;
  for (const stretch of stretchesOf(street)) {
    for (const [side, isRight] of [
      [stretch.left, false],
      [stretch.right, true],
    ] as const) {
      if (side === null) continue;
      const pastEnd = Math.max(side.from - number, number - side.to, 0);
      // Even and odd numbers face each other. The other side is better than another block.
      const off = pastEnd + (side.from % 2 === number % 2 ? 0 : 0.5);
      if (off < bestOff) [best, bestOff] = [{ side, isRight, stretch }, off];
    }
  }
  if (best === null || bestOff > PAST_THE_LAST) return null;
  const { side, isRight, stretch } = best;
  const along = partOf(side, number);
  const at = pointAt(stretch, Math.min(1 - CORNER_PART, Math.max(CORNER_PART, along)));
  // +x is east and +z south, so somebody walking along (dx, dz) has (-dz, dx) at their right hand.
  const [sideX, sideZ] = isRight ? [-at.dz, at.dx] : [at.dz, -at.dx];
  return {
    label: `${number} ${street.name}`,
    x: at.x,
    z: at.z,
    outRad: Math.atan2(-sideX, -sideZ),
  };
}

/** Where a street comes nearest to somewhere. */
function nearestOn(street: Street, x: number, z: number): { x: number; z: number; awayM: number } {
  let best = { x: 0, z: 0, awayM: Infinity };
  for (const { points } of stretchesOf(street)) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const part = Math.min(
        1,
        Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / Math.max(0.01, dx * dx + dz * dz)),
      );
      const at = { x: a.x + dx * part, z: a.z + dz * part };
      const awayM = Math.hypot(at.x - x, at.z - z);
      if (awayM < best.awayM) best = { ...at, awayM };
    }
  }
  return best;
}

function cornerOf(a: Street, b: Street, near: { readonly x: number; readonly z: number }) {
  let best: { x: number; z: number; nearM: number } | null = null;
  for (const { points } of stretchesOf(a)) {
    for (const end of [points[0], points.at(-1)]) {
      if (end === undefined || nearestOn(b, end.x, end.z).awayM > CORNER_M) continue;
      const nearM = Math.hypot(end.x - near.x, end.z - near.z);
      if (best === null || nearM < best.nearM) best = { x: end.x, z: end.z, nearM };
    }
  }
  return best;
}

/** Reads the whole list once, or both lists one after the other. Its stretches are only read of the streets somebody asks for. */
export function createAddressBook(text: string): AddressBook {
  const streets = new Map<string, Street & { readonly lines: string[] }>();
  let lines: string[] = [];
  for (const line of text.split('\n')) {
    if (line === '' || line.startsWith('#')) continue;
    if (!/[A-Za-z]/.test(line)) {
      lines.push(line);
      continue;
    }
    // A street that leaves the model goes on in the other list.
    let street = streets.get(line);
    if (street === undefined) {
      const { name, type } = parts(wordsOf(line));
      street = { name: line, words: name, type, lines: [] };
      streets.set(line, street);
    }
    ({ lines } = street);
  }

  function streetsLike(
    words: readonly string[],
  ): { readonly street: Street; readonly fit: number }[] {
    const { name, type } = parts(words);
    const last = name.at(-1) ?? '';
    // "steiner s" is somebody on the way to "steiner street".
    const isTyping =
      type === '' && name.length > 1 && TYPE_WORDS.some((word) => word.startsWith(last));
    return [...streets.values()]
      .map((street) => {
        const whole = nameFit(name, street.words);
        const begun = isTyping ? nameFit(name.slice(0, -1), street.words) * 0.98 : 0;
        const isOther = type !== '' && street.type !== type;
        return { street, fit: Math.max(whole, begun) * (isOther ? 0.8 : 1) };
      })
      .filter(({ fit }) => fit >= FIT_LEAST)
      .sort((a, b) => b.fit - a.fit);
  }

  return {
    find(typed, near) {
      let said = ` ${typed.replace(REST, '')} `;
      while (TOWN.test(said)) said = `${said.replace(TOWN, '')} `;
      const none: AddressAnswer = { spots: [], isOutside: false };

      const [first, second] = said.split(AND).map(wordsOf);
      if (first !== undefined && second !== undefined && first.length > 0 && second.length > 0) {
        const others = streetsLike(second).slice(0, 4);
        const spots = streetsLike(first)
          .slice(0, 4)
          .flatMap((a) =>
            others.flatMap((b): readonly StreetSpot[] => {
              const at = a.street === b.street ? null : cornerOf(a.street, b.street, near);
              const label = `${a.street.name} & ${b.street.name}`;
              return at === null ? [] : [{ label, x: at.x, z: at.z, fit: Math.min(a.fit, b.fit) }];
            }),
          );
        spots.sort((a, b) => b.fit - a.fit);
        return { spots: spots.slice(0, 2), isOutside: false };
      }

      const words = wordsOf(said);
      const numbered = /^(\d{1,5})[a-z]?$/.exec(words[0] ?? '');
      if (numbered === null) {
        if (words.length === 0 || words.join('').length < 2) return none;
        return {
          spots: streetsLike(words)
            .slice(0, 3)
            .map(({ street, fit }) => {
              const { x, z } = nearestOn(street, near.x, near.z);
              return { label: street.name, x, z, fit };
            }),
          isOutside: false,
        };
      }
      const rest = words.slice(1);
      if (rest.length === 0) return none;
      // "1067 the" and "1067 st josephs" are cleaned up as a name of their own.
      const likely = streetsLike(wordsOf(rest.join(' ')));
      const bestFit = likely[0]?.fit ?? 0;
      const spots = likely
        .map(({ street, fit }) => ({ house: houseOn(street, Number(numbered[1])), fit }))
        .flatMap(({ house, fit }) => (house === null ? [] : [{ ...house, fit }]))
        // Another street that sounds a little like it is no answer to a number this one lacks.
        .filter(({ fit }) => fit > bestFit - 0.15)
        .sort(
          (a, b) =>
            b.fit - a.fit ||
            Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(b.x - near.x, b.z - near.z),
        )
        .slice(0, MOST_SPOTS);
      const isName = rest.join('').length >= 4;
      return { spots, isOutside: spots.length === 0 && isName };
    },
  };
}

/** The first step of the walk to a front, and how far a house may be from the middle of a street. */
const FRONT_STEP_M = 0.5;
const FRONT_NEAR_M = 3;
const FRONT_FAR_M = 26;
/** Higher than a kerb or a step up, lower than a ground floor. */
const WALL_RISE_M = 1.6;
/** Where no house is: in the middle of a usual pavement. */
const NO_WALL_M = 2;

/** The pavement in front of an address, or the middle of the street where it has none. */
export function frontOf(spot: StreetSpot, ground: FrontGround): Front {
  const { x, z, outRad } = spot;
  if (outRad === undefined) return { x, z, headingRad: 0 };
  const [sin, cos] = [Math.sin(outRad), Math.cos(outRad)];
  let before = ground.heightAt(x, z);
  let roadM = FRONT_NEAR_M;
  for (let away = FRONT_STEP_M; away <= FRONT_FAR_M; away += FRONT_STEP_M) {
    const [atX, atZ] = [x - sin * away, z - cos * away];
    if (ground.isRoad(atX, atZ)) roadM = away;
    const y = ground.heightAt(atX, atZ);
    const isWall = y - before > WALL_RISE_M || ground.isBlocked?.(atX, atZ) === true;
    if (isWall && away >= FRONT_NEAR_M) {
      // A wall far behind the kerb is another street's, or the back of a yard.
      const backM = Math.max(roadM + FRONT_STEP_M, away - STAND_M);
      return { x: x - sin * backM, z: z - cos * backM, headingRad: outRad };
    }
    before = y;
  }
  const backM = roadM + NO_WALL_M;
  return { x: x - sin * backM, z: z - cos * backM, headingRad: outRad };
}

let book: Promise<AddressBook> | null = null;

async function textAt(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return response.text();
}

/** Fetched the first time somebody searches, and once. A failure is forgotten, to be tried again. */
export function loadAddressBook(): Promise<AddressBook> {
  const urls = [ADDRESSES_URL, OUTER_ADDRESSES_URL, SOUTH_ADDRESSES_URL, FAR_SOUTH_ADDRESSES_URL];
  book ??= Promise.all(urls.map(textAt))
    .then((texts) => createAddressBook(texts.join('\n')))
    .catch((error: unknown) => {
      book = null;
      throw error;
    });
  return book;
}
