/**
 * Street addresses, as a key to compare and as a line to show.
 *
 * The registry is typed in by hand: "548 Market St Pmb 12", "548 MARKET STREET #300" and "548
 * Market" are one front door. A key keeps the number, the street and its kind, and drops the rest.
 */

const NUMBER_WORDS: ReadonlyMap<string, string> = new Map([
  ['one', '1'],
  ['two', '2'],
  ['three', '3'],
  ['four', '4'],
  ['five', '5'],
]);

const ORDINAL_WORDS: ReadonlyMap<string, string> = new Map([
  ['first', '1st'],
  ['second', '2nd'],
  ['third', '3rd'],
  ['fourth', '4th'],
  ['fifth', '5th'],
  ['sixth', '6th'],
  ['seventh', '7th'],
  ['eighth', '8th'],
  ['ninth', '9th'],
  ['tenth', '10th'],
  ['eleventh', '11th'],
  ['twelfth', '12th'],
]);

const KINDS: ReadonlyMap<string, string> = new Map([
  ['street', 'st'],
  ['str', 'st'],
  ['st', 'st'],
  ['avenue', 'ave'],
  ['ave', 'ave'],
  ['av', 'ave'],
  ['boulevard', 'blvd'],
  ['blvd', 'blvd'],
  ['lane', 'ln'],
  ['ln', 'ln'],
  ['plaza', 'plz'],
  ['plz', 'plz'],
  ['center', 'ctr'],
  ['centre', 'ctr'],
  ['ctr', 'ctr'],
  ['drive', 'dr'],
  ['dr', 'dr'],
  ['place', 'pl'],
  ['pl', 'pl'],
  ['road', 'rd'],
  ['rd', 'rd'],
  ['way', 'way'],
  ['alley', 'aly'],
  ['aly', 'aly'],
  ['court', 'ct'],
  ['ct', 'ct'],
  ['terrace', 'ter'],
  ['ter', 'ter'],
]);

/** Everything from the first of these on is about a door inside the building. */
const INSIDE =
  /(?:#|\b(?:suite|ste|unit|floor|fl|flr|apt|apartment|room|rm|pmb|box|bldg|building|mailbox|no)\b).*$/;

/** The number, the street and its kind: `548 market st`. `null` when it is not a street address. */
export function addressKey(address: string): string | null {
  const first = address.toLowerCase().replaceAll('.', '').split(',')[0] ?? '';
  const words = first
    .replace(INSIDE, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '');
  const said = words[0] ?? '';
  const number = NUMBER_WORDS.get(said) ?? said;
  // "181A Fremont" is at 181.
  if (!/^\d+[a-z]?$/.test(number)) return null;
  const rest = words.slice(1).map((word) => ORDINAL_WORDS.get(word) ?? word);
  // "100-110 Main" is at the first number.
  if (/^\d+$/.test(rest[0] ?? '')) rest.shift();
  // "101 A Clay St" is half of number 101.
  if (rest.length > 2 && /^[a-z]$/.test(rest[0] ?? '')) rest.shift();
  const kindAt = (index: number): string | undefined => KINDS.get(rest[index] ?? '');
  // The last kind is the one that counts, and never the first word: "Avenue of the Palms".
  let at = rest.length - 1;
  while (at > 0 && kindAt(at) === undefined) at -= 1;
  const kind = at > 0 ? kindAt(at) : undefined;
  let end = at > 0 ? at : rest.length;
  // "535 Mission Street St" says it twice, and "1160 Battery St E" is on Battery Street.
  const isNoise = (index: number): boolean =>
    /^[nesw]$/.test(rest[index] ?? '') || (kind !== undefined && kindAt(index) === kind);
  while (end > 1 && isNoise(end - 1)) end -= 1;
  const street = rest.slice(0, end);
  if (street.length === 0) return null;
  // Whoever leaves the kind out means a street.
  return [String(parseInt(number, 10)), ...street, kind ?? 'st'].join(' ');
}

/** A key as an id: `548-market-st`. */
export function addressId(key: string): string {
  return key.replaceAll(' ', '-');
}
