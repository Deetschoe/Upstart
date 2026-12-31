/** What the airport sells, over which counter, and what is said about it. */

import { BAR, CAFE, LOST_SPOT, pierShops, RENTAL_SPOT, SHOP_FRONTS } from './hall-plan.js';
import { CASE_SPOT, SHOWS, YOGA_SPOT } from './museum.js';
import type { Terminal } from './terminals.js';

/** What becomes of it: eaten where it is bought, put in the bag, taken home, or only said. */
export type Gives = 'meal' | 'coffee' | 'drink' | 'keepsake' | 'word';

interface Ware {
  /** After `Press E`. */
  readonly prompt: string;
  readonly cost: number;
  readonly gives: Gives;
  /** One after the other, as often as somebody comes back. */
  readonly says: readonly string[];
}

export interface Counter extends Ware {
  readonly id: string;
  /** Where somebody stands who wants something. */
  readonly a: number;
  readonly b: number;
  readonly reachM: number;
}

const ware = (thing: string, cost: number, gives: Gives, ...says: string[]): Ware =>
  Object.freeze({
    prompt: `to buy ${thing}, $${String(cost)}`,
    cost,
    gives,
    says: Object.freeze(says),
  });

const NEWS = ware(
  'trail mix',
  9,
  'meal',
  'Mostly raisins. The one cashew was very good.',
  'You read the front page while you chew. It is an ad.',
);
const COFFEE = ware(
  'a coffee',
  7,
  'coffee',
  '"Name?" Something else is on the cup.',
  '"Oat is standard. Milk is extra."',
);
const BOOK = ware(
  'a book',
  28,
  'keepsake',
  '"Fail Upwards", 412 pages. You read the last one. It worked out.',
  '"Think Like a River". You are eleven percent calmer.',
  '"Meditations", now with an app.',
);
const LOAF = ware(
  'a sandwich',
  16,
  'meal',
  'They can hear that crust in the next terminal.',
  'The starter is older than the airline.',
);
const GLOBE = ware(
  'a snow globe',
  19,
  'keepsake',
  'The Golden Gate Bridge. You shake it, and it is fog.',
  'Another one. This one is only fog.',
);
const WINE = ware(
  'a drink',
  18,
  'drink',
  '"It is always five at gate one."',
  '"Window seat? Then have the small one."',
);
const LOST: Ware = Object.freeze({
  prompt: 'to ask for your bag',
  cost: 0,
  gives: 'word',
  says: Object.freeze([
    '"Your bag is in Denver. It says it likes it there."',
    '"Black, with wheels? We have four hundred. Tell me about its personality."',
    '"It went round eleven times. Then it gave up."',
    '"You did not check a bag? Then it is doing very well."',
  ]),
});
const RENT: Ware = Object.freeze({
  prompt: 'to ask for a car',
  cost: 0,
  gives: 'word',
  says: Object.freeze([
    '"Compact, midsize, or whatever is left?" Nothing is left.',
    '"We have insurance. We could sell you just the insurance."',
    '"The last one drove off by itself. It does that now."',
  ]),
});
const YOGA: Ware = Object.freeze({
  prompt: 'to breathe',
  cost: 0,
  gives: 'word',
  says: Object.freeze([
    'In for four. Out for four. Your gate has changed.',
    'You are a mountain. The mountain has a middle seat.',
    'Nobody has thought about work for nine seconds. It is a record here.',
  ]),
});

const HALL_WARES = [NEWS, COFFEE, BOOK] as const;

/** Every counter in a terminal that somebody can stand at. */
export function countersOf(t: Terminal): readonly Counter[] {
  const at = (id: string, a: number, b: number, what: Ware, reachM = 1.9): Counter =>
    Object.freeze({ id, a, b, reachM, ...what });
  const mid = (from: number, to: number): number => (from + to) / 2;
  return Object.freeze([
    ...SHOP_FRONTS.map(([a0, a1], n) =>
      at(`hall-${String(n)}`, mid(a0, a1) + 1, 27.6, HALL_WARES[n] ?? NEWS),
    ),
    at('cafe', CAFE.a1 + 0.9, mid(CAFE.b0, CAFE.b1) + 1, LOAF),
    ...pierShops(t).map((plan, n) =>
      at(`pier-${String(n)}`, plan.a1 + 0.9, mid(plan.b0, plan.b1) + 1.6, n === 0 ? GLOBE : NEWS),
    ),
    at('bar', BAR.a0 - 0.9, mid(BAR.b0, BAR.b1) + 0.8, WINE, 2.2),
    at('yoga', YOGA_SPOT.a, YOGA_SPOT.b, YOGA, 1.3),
    at('museum', CASE_SPOT.a, CASE_SPOT.b, {
      prompt: 'to read the label',
      cost: 0,
      gives: 'word',
      says: SHOWS[t.id].says,
    }),
    ...(t.hasClaim
      ? [
          at('lost', LOST_SPOT.a, LOST_SPOT.b, LOST, 2.4),
          at('rental', RENTAL_SPOT.a, RENTAL_SPOT.b, RENT, 2.4),
        ]
      : []),
  ]);
}
