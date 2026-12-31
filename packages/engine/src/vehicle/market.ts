/**
 * Who sells what this week, and what they say to an offer.
 *
 * Nothing about it is stored: a day and a seed make the same adverts every time. Each vehicle
 * has a rhythm of its own, some days up for sale and some days gone, and with every return
 * another seller, another corner and another price.
 */

import type { PersonId } from '../people/cast-ids.js';
import { FOR_SALE, usedModel, type UsedModel } from './used-models.js';

export interface Seller {
  readonly person: PersonId;
  readonly name: string;
  /** How far below the price they would go, and how they take being asked. */
  readonly temper: 'soft' | 'fair' | 'proud';
}

const seller = (temper: Seller['temper'], person: PersonId, name: string): Seller => ({
  person,
  name,
  temper,
});
const SELLERS: readonly Seller[] = [
  seller('soft', 'skater', 'Roo'),
  seller('fair', 'fogWatcher', 'Agnes'),
  seller('proud', 'nimby', 'Barbara'),
  seller('fair', 'muralist', 'Xochi'),
  seller('soft', 'dogWalker', 'Wes'),
  seller('proud', 'vinylSeller', 'Cornelius'),
  seller('proud', 'robotaxiHater', 'Frank'),
  seller('soft', 'plantDealer', 'Fern'),
  seller('fair', 'newcomer', 'Hana'),
  seller('fair', 'tourist', 'Lars'),
];

/** Near a kerb where somebody might sell a car. The exact place is found once they are met. */
export interface Corner {
  readonly name: string;
  readonly x: number;
  readonly z: number;
}

const corner = (name: string, x: number, z: number): Corner => ({ name, x, z });
export const CORNERS: readonly Corner[] = [
  corner('SoMa', 1123, 187),
  corner('Mission', 252, 1745),
  corner('South Park', 1906, -69),
  corner('Potrero Hill', 1818, 2101),
  corner('Dogpatch', 2636, 2346),
  corner('Inner Mission', 393, 2413),
  corner('Hayes Valley', -619, 354),
  corner('Nob Hill', 314, -1427),
  corner('Castro', -1498, 2168),
  corner('Lower Haight', -1120, 911),
  corner('Russian Hill', 331, -2139),
  corner('Alamo Square', -1507, 243),
  corner('North Beach', 1026, -2584),
  corner('Noe Valley', -953, 3047),
  corner('Pacific Heights', -1973, -1104),
  corner('Bernal Heights', 279, 4426),
  corner('Marina', -1657, -2751),
  corner('Haight', -2739, 1167),
];
/** The cheap ones are sold in the middle of town, where whoever needs one gets to on foot. */
const NEAR_CORNERS = 7;
const CHEAP_DOLLARS = 300;

/** A round of a vehicle, days: up for sale for the first few of them, then gone. */
const ROUND_DAYS = 6;
const SHORTEST_STAY = 3;
/** From the first morning and until somebody has had time to earn it. */
const FIRST_CAR = 'beige';
const FIRST_BICYCLE = 'granny';
const FIRST_DAYS = 9;

export interface Listing {
  /** The vehicle and its round, so an old answer never belongs to a new advert. */
  readonly key: string;
  readonly model: UsedModel;
  readonly seller: Seller;
  readonly corner: Corner;
  readonly asking: number;
  /** What they would really take. Never shown. */
  readonly lowest: number;
  /** Days it has been up. */
  readonly sinceDays: number;
}

/** 0 to 1, the same for the same three numbers. */
export function dice(seed: number, a: number, b: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(a + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) ^ Math.imul(b + 1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 13), 0x297a2d39);
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
}

const pick = <T>(list: readonly T[], at: number): T => {
  const found = list[Math.min(list.length - 1, Math.floor(at * list.length))];
  if (found === undefined) throw new Error('nothing to pick from');
  return found;
};

const toFive = (dollars: number): number => Math.max(5, Math.round(dollars / 5) * 5);
const WILL_DROP = { soft: 0.72, fair: 0.82, proud: 0.92 };

function listingOf(model: UsedModel, index: number, day: number, seed: number): Listing | null {
  const phase = Math.floor(dice(seed, index, 7) * ROUND_DAYS);
  const round = Math.floor((day + phase) / ROUND_DAYS);
  const into = (day + phase) % ROUND_DAYS;
  const stay = SHORTEST_STAY + Math.floor(dice(seed, index, round * 16 + 1) * 3);
  const isFirst = (model.id === FIRST_CAR || model.id === FIRST_BICYCLE) && day < FIRST_DAYS;
  if (into >= stay && !isFirst) return null;
  const of = (what: number): number => dice(seed, index, round * 16 + what);
  const seller = pick(SELLERS, of(2));
  const near = model.dollars <= CHEAP_DOLLARS ? CORNERS.slice(0, NEAR_CORNERS) : CORNERS;
  const asking = toFive(model.dollars * (0.94 + of(4) * 0.18));
  return {
    key: `${model.id}-${String(round)}`,
    model,
    seller,
    corner: pick(near, of(3)),
    asking,
    lowest: toFive(asking * WILL_DROP[seller.temper]),
    sinceDays: Math.min(into, day),
  };
}

/**
 * Everything up for sale on a day, the newest first.
 *
 * @param gone Vehicles there is only one of, and somebody has it.
 */
export function listingsOn(day: number, seed: number, gone: ReadonlySet<string>): Listing[] {
  const at = Math.max(0, Math.floor(day));
  const taken = new Set<PersonId>();
  const corners = new Set<Corner>();
  const list: Listing[] = [];
  for (const [index, model] of FOR_SALE.entries()) {
    const listing = listingOf(model, index, at, seed);
    if (listing === null) continue;
    // Nobody stands on two corners, and no corner has two sellers.
    let { corner, seller } = listing;
    if (corners.has(corner)) corner = CORNERS.find((one) => !corners.has(one)) ?? corner;
    if (taken.has(seller.person)) {
      seller = SELLERS.find((one) => !taken.has(one.person)) ?? seller;
    }
    corners.add(corner);
    taken.add(seller.person);
    const lowest = toFive(listing.asking * WILL_DROP[seller.temper]);
    list.push({ ...listing, corner, seller, lowest });
  }
  // Only now, or everybody else would move up a corner.
  const left = list.filter(({ model }) => !gone.has(model.id));
  return left.sort((a, b) => a.sinceDays - b.sinceDays || a.asking - b.asking);
}

// --- Haggling -----------------------------------------------------------------------------------

export interface Answer {
  readonly kind: 'yes' | 'no' | 'counter';
  /** What it costs now. After a no that is what it cost before. */
  readonly dollars: number;
  readonly says: string;
}

const YES = {
  soft: ['ok sure', 'yes. please. today'],
  fair: ['Deal.', 'Fine. Bring cash.'],
  proud: ['Acceptable.', 'Very well. Clean shoes, please.'],
};
const COUNTER = {
  soft: ['could you do $? my roommate is reading this', 'hmm. $ and i throw in the mats'],
  fair: ['Meet me at $.', '$ and we never speak of the smell.'],
  proud: ['$. That is me being kind.', 'I will hear $.'],
};
const NO = {
  soft: ['aw. no', 'that is what i paid for the air freshener'],
  fair: ['No.', 'The tyres alone are worth that. Two of them.'],
  proud: ['I am going to pretend I did not read that.', 'No. And I told my wife.'],
};

/** One offer each. After that it is what they said, or the price on the card. */
export function answerTo(listing: Listing, offer: number, roll = 0.5): Answer {
  const { asking, lowest, seller } = listing;
  const { temper } = seller;
  const say = (lines: readonly string[], dollars: number): string =>
    pick(lines, roll).replace('$', `$${String(dollars)}`);
  if (offer >= asking) return { kind: 'yes', dollars: asking, says: say(YES[temper], asking) };
  if (offer >= lowest) return { kind: 'yes', dollars: offer, says: say(YES[temper], offer) };
  if (offer < lowest * 0.7) return { kind: 'no', dollars: asking, says: say(NO[temper], asking) };
  const meets = Math.min(asking, Math.max(lowest, toFive((offer + asking) / 2)));
  return { kind: 'counter', dollars: meets, says: say(COUNTER[temper], meets) };
}

/** What can be offered with one press, from cheeky to polite. */
export const offersFor = (listing: Listing): readonly number[] => {
  const all = [0.5, 0.7, 0.85, 1].map((part) => toFive(listing.asking * part));
  return [...new Set(all)];
};

/** What somebody gives for it afterwards. Never as much as it cost, whatever it cost. */
export function resaleOf(modelId: string, paidDollars: number): number {
  const model = usedModel(modelId);
  if (model === null || paidDollars <= 5) return 0;
  return Math.min(toFive(model.dollars * 0.62), toFive(paidDollars * 0.75), paidDollars - 5);
}

const MONTHS =
  'january february march april may june july august september october november december'.split(
    ' ',
  );

/** Days since the new year, of the card's "Monday 4 January, morning". */
export function dayOfCard(when: string): number | null {
  const [, date, month] = /(\d+) ([a-z]+)/i.exec(when) ?? [];
  const at = MONTHS.indexOf((month ?? '').toLowerCase());
  if (at < 0) return null;
  return Math.round((Date.UTC(2027, at, Number(date)) - Date.UTC(2027, 0, 1)) / 86_400_000);
}
