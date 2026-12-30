/** Gus's Community Market, on the corner of 4th and Channel: the plan of the shop. */

import type { CafePlan } from '../places/cafe-plan.js';
import type { Ware } from '../places/catalogue.js';
import { CREAM, GREEN, GUS_ART } from './art.js';
import { FRONT_COLOURS, GUS_OWN_FRONT } from './front.js';
import { furnishHall, HALL, HALL_LIGHT, HALL_PIECES, TILL } from './hall.js';
import { GUS_FRONT } from './site.js';
import { createVisit } from './visit.js';
import { GROCERIES } from './wares.js';

export const GUS_MARKET: CafePlan = Object.freeze({
  id: 'gus-market',
  name: "Gus's Community Market",
  size: HALL,
  ambient: HALL_LIGHT.ambient,
  lamps: HALL_LIGHT.lamps,
  counter: Object.freeze({ ...TILL.pay, reachM: 1.35 }),
  counterPrompt: 'to pay',
  staff: Object.freeze([
    {
      id: 'gus',
      ...TILL.cashier,
      headingRad: Math.PI / 2,
      says: Object.freeze([
        'We round up. It is easier for everybody.',
        'That one was cheaper when you came in.',
        'Bags are four dollars. Air is included in the bag.',
      ]),
    },
    {
      id: 'plantDealer',
      x: -0.5,
      z: 13.7,
      headingRad: Math.PI,
      says: Object.freeze([
        'You may smell the cheese. Smelling is free until noon.',
        'Half a sandwich. Nobody has ever asked after the other half.',
      ]),
    },
  ] as const),
  guests: Object.freeze([
    {
      id: 'office1',
      ...TILL.behind,
      headingRad: Math.PI,
      says: Object.freeze(['I only came in for an egg.', 'I put the olive back. I have a family.']),
    },
    {
      id: 'investor',
      x: 4.6,
      z: 13.6,
      headingRad: 2.1,
      hands: 'look-up',
      says: Object.freeze(['I am looking at the ones on the top shelf. Only looking.']),
    },
    {
      id: 'newcomer',
      x: -1.6,
      z: 5.75,
      headingRad: 2.27,
      hands: 'photograph',
      says: Object.freeze(['Is it real? The tomato. Is it for eating?']),
    },
    {
      id: 'biohacker',
      x: -3.1,
      z: 9.1,
      headingRad: -1.9,
      hands: 'arms-crossed',
      says: Object.freeze(['Bread is a luxury. So is everything else in here.']),
    },
  ] as const),
  tagline: 'You pay for the light in here.',
  menu: Object.freeze(
    GROCERIES.map(({ name, dollars, fate }): Ware => ({
      item: fate === 'drink' ? 'drink' : 'food',
      name,
      line: '',
      price: dollars,
    })),
  ),
  front: Object.freeze({
    width: GUS_FRONT.widthM,
    ...FRONT_COLOURS,
    awning: null,
    posts: 2,
    planters: false,
    propped: true,
    own: GUS_OWN_FRONT,
    sign: { ink: CREAM, ground: GREEN },
    lettering: 'hand',
  } as const),
  art: GUS_ART,
  furnish: furnishHall,
  furnishMore: HALL_PIECES,
  selfService: createVisit,
});
