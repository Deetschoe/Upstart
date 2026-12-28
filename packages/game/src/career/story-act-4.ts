/** Act 4, Runway: something has to go, and then somebody new is standing on the pavement. */

import { GAVE_EVENINGS, GAVE_PAY, GAVE_SPACE, KEPT_BADGE } from './flags.js';
import type { Effects, Scene, SceneReply } from './scenes.js';

const LAST_PAGE: Effects['page'] = {
  title: 'San Francisco',
  lines: [
    'The airport bus has left. Hana has a suitcase, a laptop and a visitor badge.',
    'You told her three places that see anybody who walks in. She asked which one is the good one.',
    'You said it depends who is on the stairs.',
  ],
};

/** Whatever the rent is, these two can always go. */
const EITHER_WAY: readonly SceneReply[] = [
  {
    say: 'My pay.',
    answer: ['You told the others it was fine. You said it in the voice you use for fine.'],
    effects: {
      flags: [GAVE_PAY],
      business: { morale: 4 },
      next: [{ scene: 'without-pay', inDays: 4 }],
    },
  },
  {
    say: 'The evenings.',
    answer: ['There were seven of them a week. It turns out they were holding something up.'],
    effects: {
      flags: [GAVE_EVENINGS],
      business: { morale: -4 },
      next: [{ scene: 'without-evenings', inDays: 4 }],
    },
  },
];

export const ACT_4: readonly Scene[] = Object.freeze<Scene[]>([
  {
    id: 'runway',
    who: 'ines',
    where: { at: 'page', title: 'Something has to go' },
    when: { stage: 'tight', renting: true },
    lines: [
      'You did the sum twice, on two different pieces of paper. It is the same sum.',
      'There are three things on the table that cost something. You can keep two.',
    ],
    replies: [
      {
        say: 'The space. We go back to the kitchen.',
        answer: ['It took one trip. That was the sad part. The sign is above the sink now.'],
        effects: {
          flags: [GAVE_SPACE],
          business: { morale: -8 },
          next: [{ scene: 'without-space', inDays: 4 }],
        },
      },
      ...EITHER_WAY,
    ],
  },
  {
    id: 'runway-kitchen',
    who: 'ines',
    where: { at: 'page', title: 'Something has to go' },
    when: { stage: 'tight', renting: false },
    lines: [
      'You did the sum twice, on two different pieces of paper. It is the same sum.',
      'There is no space to give up. It is a kitchen, and it has soup in it. That leaves two things.',
    ],
    replies: EITHER_WAY,
  },
  {
    id: 'without-space',
    who: 'theo',
    where: { at: 'phone' },
    when: { stage: 'running', flags: [GAVE_SPACE] },
    follows: true,
    lines: [
      'Theo, Politely Busy. I hear you work in a kitchen. We make a calendar that says no, and today it told me to help you.',
      'There is a bench outside ours. It has internet if you lean left.',
    ],
    effects: { business: { morale: 4 } },
  },
  {
    id: 'without-pay',
    who: 'dolores',
    where: { at: 'phone' },
    when: { stage: 'running', flags: [GAVE_PAY] },
    follows: true,
    lines: [
      'Dolores. You are buying the noodles with the red price on them. I know what that means, I raised four people.',
      'There is $60 under your door. It is for food with a black price on it. Do not thank me, I hate it.',
    ],
    effects: { dollars: 60, dollarsFor: 'Under the door, from Dolores' },
  },
  {
    id: 'without-evenings',
    who: 'gus',
    where: { at: 'phone' },
    when: { stage: 'running', flags: [GAVE_EVENINGS] },
    follows: true,
    lines: [
      'Dear neighbor. I hear no heels, and it is eleven. Then I hear heels, and it is four.',
      'I closed at six for forty-one years. The bicycles were still broken in the morning. They waited. Regards, Gus.',
    ],
    replies: [
      {
        say: 'Home by six on Sunday. I promise.',
        answer: ['I shall listen for it. Regards, Gus.'],
        effects: { people: { gus: 1 }, business: { morale: 8, customers: -1 } },
      },
      {
        say: 'After this month, Gus.',
        answer: ['I had a sign for that as well. I threw it out. Regards.'],
        effects: { people: { gus: -1 }, business: { product: 5 } },
      },
    ],
  },

  // How it went, from somebody who was there.
  {
    id: 'after-profitable',
    who: 'june',
    where: { at: 'phone' },
    when: { stage: 'over', ending: 'profitable' },
    lines: [
      'June. I hear you make money by selling a thing for more than it costs. In this town. People are coming to look at it.',
    ],
    effects: { companies: { 'second-ticket': 2 } },
  },
  {
    id: 'after-acquired',
    who: 'walt',
    where: { at: 'phone' },
    when: { stage: 'over', ending: 'acquired' },
    lines: [
      "Walt. Saw your sign go past on a trolley. I made them carry it the right way up. It's a good sign.",
    ],
    effects: { companies: { 'tenor-grid': 2 } },
  },
  {
    id: 'after-small',
    who: 'gus',
    where: { at: 'phone' },
    when: { stage: 'over', ending: 'small' },
    lines: [
      'Dear neighbor. A shop that stays the size of its door. I had one. People asked when I would open a second. I said, when I am two people. Regards, Gus.',
    ],
    effects: { people: { gus: 1 } },
  },
  {
    id: 'after-shut',
    who: 'mara',
    where: { at: 'phone' },
    when: { stage: 'over', ending: 'shut' },
    lines: [
      'Mara. I heard. The desk is where it was. So is the tape.',
      'Everybody here has closed something. Desmond had a circus. Ask him. Actually, do not ask him.',
    ],
    effects: { people: { mara: 2, desmond: 1 }, companies: { 'parcel-theory': 2 } },
  },

  // The first page again, from the other side.
  {
    id: 'hana-badge',
    who: 'hana',
    where: { at: 'door', companyId: 'parcel-theory' },
    when: { stage: 'over', flags: [KEPT_BADGE] },
    goal: 'Somebody with a suitcase is standing outside Piano By Noon.',
    goalShort: 'A suitcase outside Piano By Noon',
    lines: [
      "Sorry. Hi. Is this the right building? They invited me. It says they've moved. It doesn't say where.",
      "I'm Hana. I have an interview at ten. I think I had an interview at ten.",
    ],
    replies: [
      {
        say: 'Give her the badge from the second drawer.',
        answer: ["VISITOR. That's me. Is it yours?", "It's very clean."],
        effects: { page: LAST_PAGE },
      },
      {
        say: 'Give her the badge, and carry the suitcase.',
        answer: [
          "You don't have to. Oh. It's books. I'm so sorry, it's all books.",
          'Does everybody here just know where the stairs are?',
        ],
        effects: { skills: { operations: 2 }, page: LAST_PAGE },
      },
    ],
  },
  {
    id: 'hana-paper',
    who: 'hana',
    where: { at: 'door', companyId: 'parcel-theory' },
    when: { stage: 'over', without: [KEPT_BADGE] },
    goal: 'Somebody with a suitcase is standing outside Piano By Noon.',
    goalShort: 'A suitcase outside Piano By Noon',
    lines: [
      "Sorry. Hi. Is this the right building? They invited me. It says they've moved. It doesn't say where.",
      "I'm Hana. They won't let me in to ask. You need a badge to ask about the badge.",
    ],
    replies: [
      {
        say: 'Write VISITOR on a card and give it to her.',
        answer: [
          'Will that work?',
          'It has a bit of soup on it. Thank you. It looks more real with the soup.',
        ],
        effects: { page: LAST_PAGE },
      },
      {
        say: 'Write her name on it instead.',
        answer: [
          'It just says Hana.',
          'Nobody spelled it right all day. All right. I am going in.',
        ],
        effects: { skills: { people: 2 }, page: LAST_PAGE },
      },
    ],
  },
]);
