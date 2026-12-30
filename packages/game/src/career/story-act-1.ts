/** Act 1, Visitor: three possible first employers, three different first weeks, one rent. */

import { FIRST_HALF, FIRST_PARCEL, FIRST_TICKET, HEARD, KEPT_BADGE, RENT_SHORT } from './flags.js';
import type { Scene } from './scenes.js';

const FIRST_WEEKS_END = 14;

/** On the first morning, before anybody can stand at the door without it. */
export const DOOR_CODE: Scene = Object.freeze<Scene>({
  id: 'door-code',
  who: 'dolores',
  where: { at: 'phone', to: 'home' },
  when: {},
  lines: ['Dolores. The door is 1234. Third floor, top of the stairs.'],
});

export const ACT_1: readonly Scene[] = Object.freeze<Scene[]>([
  {
    id: 'arrival',
    who: 'dolores',
    where: { at: 'page', title: 'San Francisco' },
    when: {},
    // One line, because the street behind it says the rest: his door, the way to walk, the card.
    lines: ['The airport bus has left. You have a laptop and a visitor badge.'],
  },
  DOOR_CODE,
  {
    id: 'house-rules',
    who: 'dolores',
    where: { at: 'phone' },
    when: { shifts: 1 },
    lines: [
      "It's Dolores, from the house. The room is $1,000 a month. Food is $150, every Sunday night.",
      'If you cannot, say nothing, I will know. Then you are out of the room. There is a couch.',
    ],
  },
  // Friday Leftovers lets nobody start with errands, so the way in without a single shift is this.
  {
    id: 'halfstack-trial',
    who: 'priya',
    where: { at: 'company', companyId: 'halfstack', place: 'reception' },
    when: {
      untilShifts: 0,
      weekdays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      slots: ['morning', 'afternoon'],
    },
    lines: [
      'Priya. We finish software that other people started. This one stops in the middle of a word.',
      "There's a trial first, and it isn't paid. I complained about that once. I got a very nice answer from myself.",
    ],
    replies: [
      {
        say: 'Show me the word.',
        answer: [
          'It was "temporar". You left it in and wrote down why. Good.',
          'Small fixes, $130 a shift. Start whenever the chair stops spinning.',
        ],
        effects: {
          takesSlot: true,
          people: { priya: 1 },
          skills: { builder: 2 },
          hire: { companyId: 'halfstack', role: 'trial' },
        },
      },
      {
        say: 'I need to be paid today.',
        answer: [
          'That is the best reason there is. Ask Mara at Piano By Noon. Tell her I still have the ladder.',
        ],
        effects: { people: { priya: 1, mara: 1 } },
      },
    ],
  },

  // Piano By Noon: a week of stairs.
  {
    id: 'first-parcel',
    who: 'desmond',
    where: { at: 'company', companyId: 'parcel-theory', place: 'desk' },
    when: {
      hiredAt: 'parcel-theory',
      shifts: 1,
      fromDay: 2,
      untilDay: FIRST_WEEKS_END,
      without: [FIRST_TICKET, FIRST_HALF],
    },
    lines: [
      'Desmond. That badge of yours. I moved those people out. Eleven trips, and they left the plant.',
      "Now I've got a harp for a third floor. The stairs are 81 centimetres. The harp doesn't know yet.",
    ],
    replies: [
      {
        say: 'How do you know they are 81?',
        answer: [
          "I've been stuck in them. I know every door in this city I've been stuck in.",
          "It's all in my head. When I'm on holiday, nobody here can deliver a wardrobe.",
        ],
        effects: {
          flags: [FIRST_PARCEL, HEARD.doors],
          people: { desmond: 2 },
          next: [{ scene: 'parcel-saturday', inDays: 2 }],
        },
      },
      {
        say: 'Take the feet off and go in backwards.',
        answer: ['Huh.', "You've carried things. Next time you hold the bottom."],
        effects: {
          flags: [FIRST_PARCEL],
          people: { desmond: 1 },
          skills: { operations: 4 },
          next: [{ scene: 'parcel-saturday', inDays: 2 }],
        },
      },
    ],
  },
  {
    id: 'parcel-saturday',
    who: 'mara',
    where: { at: 'phone' },
    when: {},
    follows: true,
    lines: [
      'Mara. Somebody is moving out and somebody is moving in. Same flat, same hour. I need a person on the landing.',
      '$70, cash, and you will hear some things.',
    ],
    replies: [
      {
        say: 'I am the landing.',
        answer: ['They swapped sofas in the end. Neither of them noticed. Nobody say anything.'],
        effects: {
          takesSlot: true,
          dollars: 70,
          dollarsFor: 'Being a landing',
          people: { mara: 1 },
        },
      },
      {
        say: 'Not for $70.',
        answer: ['Fair. I would not either, and I am doing it.'],
        effects: { skills: { people: 2 } },
      },
    ],
  },

  // Forty Unread: a week of other people's kettles.
  {
    id: 'first-ticket',
    who: 'colin',
    where: { at: 'company', companyId: 'second-ticket', place: 'desk' },
    when: {
      hiredAt: 'second-ticket',
      shifts: 1,
      fromDay: 2,
      untilDay: FIRST_WEEKS_END,
      without: [FIRST_PARCEL, FIRST_HALF],
    },
    lines: [
      'Colin. This is Mrs Abelard. She has written every day since October. It is about a kettle.',
      'Eleven of us have answered her. Politely. Nobody has sent the kettle.',
    ],
    replies: [
      {
        say: 'Who promised her one?',
        answer: [
          'I looked. All eleven of us.',
          "Every shop we answer for is like that. The promise is in there somewhere. It just isn't anybody's.",
        ],
        effects: {
          flags: [FIRST_TICKET, HEARD.promises],
          people: { colin: 2 },
          next: [{ scene: 'ticket-night', inDays: 2 }],
        },
      },
      {
        say: 'Send the nice template.',
        answer: ['She has a folder of those. She grades them.', 'You got a B.'],
        effects: {
          flags: [FIRST_TICKET],
          people: { june: 1 },
          skills: { people: 4 },
          next: [{ scene: 'ticket-night', inDays: 2 }],
        },
      },
    ],
  },
  {
    id: 'ticket-night',
    who: 'june',
    where: { at: 'phone' },
    when: {},
    follows: true,
    lines: [
      'June. A shop sent its birthday discount to everybody at once. 3,000 people, and nobody has one today.',
      '$70 for the rest of the day. Bring something to eat. Something quiet.',
    ],
    replies: [
      {
        say: 'I will bring soup.',
        answer: [
          'I said quiet. Fine. We are down to nine, and two of those really have a birthday.',
        ],
        effects: {
          takesSlot: true,
          dollars: 70,
          dollarsFor: 'Three thousand birthdays',
          people: { june: 1 },
        },
      },
      {
        say: 'I have looked at a screen all week.',
        answer: ['Then go outside. It is like a screen, but nobody wants anything.'],
        effects: { skills: { operations: 2 } },
      },
    ],
  },

  // Friday Leftovers: a week inside somebody else's sentence.
  {
    id: 'first-half',
    who: 'priya',
    where: { at: 'company', companyId: 'halfstack', place: 'reception' },
    when: {
      hiredAt: 'halfstack',
      shifts: 1,
      fromDay: 2,
      untilDay: FIRST_WEEKS_END,
      without: [FIRST_PARCEL, FIRST_TICKET],
    },
    lines: [
      'This button says "Do not press, ask Tomas". There is no Tomas. There has been no Tomas for three years.',
      'The client wants it finished by Friday. They do not know what it is either.',
    ],
    replies: [
      {
        say: 'Then let us find Tomas.',
        answer: [
          'He keeps bees now. He said it was for printing labels, and he sounded so relieved.',
          'Every job here is this. We are paid to build it. What takes the time is finding out what it was.',
        ],
        effects: {
          flags: [FIRST_HALF, HEARD.halves],
          people: { priya: 2 },
          next: [{ scene: 'half-invoice', inDays: 2 }],
        },
      },
      {
        say: 'I am going to press it.',
        answer: ['Somewhere a printer started.', "Good. Now it's a feature. Write that down."],
        effects: {
          flags: [FIRST_HALF],
          people: { priya: 1 },
          skills: { builder: 4 },
          next: [{ scene: 'half-invoice', inDays: 2 }],
        },
      },
    ],
  },
  {
    id: 'half-invoice',
    who: 'priya',
    where: { at: 'phone' },
    when: {},
    follows: true,
    lines: [
      'Priya. The label people paid. They also asked if the printer can stop.',
      '$70 if you go and look at it. It is a real printer. I am sorry.',
    ],
    replies: [
      {
        say: 'I will talk to the printer.',
        answer: ['You turned it off and on. They want to send you flowers. I said money.'],
        effects: {
          takesSlot: true,
          dollars: 70,
          dollarsFor: 'Talking to a printer',
          people: { priya: 1 },
        },
      },
      {
        say: 'I do not do printers.',
        answer: ['Nobody does printers. That is how they got like this.'],
        effects: { skills: { builder: 2 } },
      },
    ],
  },

  {
    id: 'laundry-badge',
    who: 'dolores',
    where: { at: 'phone' },
    when: { fromDay: 4, shifts: 1 },
    lines: [
      'Dolores. There was a badge in your washing. VISITOR. It came out cleaner than the shirt.',
      'Bin or drawer?',
    ],
    replies: [
      {
        say: 'Drawer. Somebody may need it.',
        answer: ['Nobody has ever needed one of those. Second drawer, under the batteries.'],
        effects: { flags: [KEPT_BADGE] },
      },
      {
        say: 'Bin. I work here now.',
        answer: ['Good. That is a sentence with rent in it.'],
        effects: { home: 1 },
      },
    ],
  },
  {
    id: 'rent-paid',
    who: 'dolores',
    where: { at: 'phone' },
    when: { fromDay: 8, untilDay: 10, shifts: 1, owes: false, without: [RENT_SHORT] },
    lines: [
      'You paid for the food on Sunday, all of it, without a speech. The man before you did a speech.',
      'There is a garage under the house. I mention it. I do not know why I mention it.',
    ],
  },
  {
    id: 'rent-short',
    who: 'dolores',
    where: { at: 'phone' },
    when: { fromDay: 8, untilDay: 10, shifts: 1, owes: true },
    lines: ['It is on the fridge now. Do not take it personally. The fridge has everybody on it.'],
    effects: { flags: [RENT_SHORT] },
  },
  {
    id: 'gus-letter',
    who: 'gus',
    where: { at: 'phone' },
    when: { fromDay: 9, shifts: 3 },
    lines: [
      'Dear neighbor. This is Gus. We have not met. Dolores gave me your number, as she says you do not walk on your heels.',
      'I am above you since Friday. I repaired bicycles for forty-one years. I am now repairing a drawer. Regards, Gus.',
    ],
    replies: [
      {
        say: 'Dear Gus. Welcome to the ceiling. Regards.',
        answer: ['A person who signs. I had given up. Regards, Gus.'],
        effects: { people: { gus: 2 } },
      },
      {
        say: 'who is this',
        answer: ['It is Gus. It says so twice. I shall write larger. Regards, Gus.'],
        effects: { people: { gus: -1 } },
      },
    ],
  },
]);
