/** Act 2, Employee: two evenings nobody can get right, and a lift that goes further up. */

import {
  HEARD,
  HELPED_COLIN,
  HELPED_DESMOND,
  HELPED_NOBODY,
  KEPT_THURSDAY,
  SAID_NOTHING,
  STAYED_PUT,
  TOOK_CARD,
  WENT_WITH_GUS,
} from './flags.js';
import { COFOUNDER, INTERVIEWED } from './ladder.js';
import type { Scene, SceneWhere } from './scenes.js';

const SOFA: SceneWhere = { at: 'company', companyId: 'halfstack', place: 'lounge' };

export const ACT_2: readonly Scene[] = Object.freeze<Scene[]>([
  // First in the act: whoever has found the sofa is sent there before anywhere else.
  {
    id: 'ines-hello',
    who: 'ines',
    where: SOFA,
    when: { goodShifts: 10, fromDay: 15 },
    goal: 'Somebody on the sofa at Friday Leftovers has a question.',
    goalShort: 'The sofa at Friday Leftovers',
    lines: [
      'You read things. I can tell, you read the sign on the door. Nobody reads the sign.',
      "I'm Ines. I have half an idea and nobody who will tell me which half.",
    ],
    replies: [
      {
        say: 'Tell me the idea.',
        answer: [
          'Not here. Everything said in this room gets finished by Priya.',
          "Come back in three days. I'll have drawn it.",
        ],
        effects: { people: { ines: 2 }, next: [{ scene: 'ines-idea', inDays: 3 }] },
      },
      {
        say: 'Which half is it?',
        answer: ['See, that. That is the question.', 'Give me three days. Same sofa.'],
        effects: { people: { ines: 3 }, next: [{ scene: 'ines-idea', inDays: 3 }] },
      },
    ],
  },
  {
    id: 'ines-idea',
    who: 'ines',
    where: SOFA,
    when: {},
    follows: true,
    goal: 'Ines has drawn it. She is on the sofa at Friday Leftovers.',
    goalShort: 'Ines, at Friday Leftovers',
    lines: [
      'All right. This box is people who need something. This box is people who have it.',
      'I have not drawn the arrow. The arrow is the company.',
    ],
    replies: [
      {
        say: 'Give me the pen.',
        answer: [
          'That is a terrible arrow.',
          "No, leave it. I'd do this with you. When there's money for it, and not before. Three thousand, say.",
        ],
        effects: { takesSlot: true, people: { ines: 3 }, flags: [COFOUNDER] },
      },
      {
        say: 'I have to be somewhere.',
        answer: ["It's a drawing. It keeps."],
        effects: { next: [{ scene: 'ines-again', inDays: 1 }] },
      },
    ],
  },
  {
    id: 'ines-again',
    who: 'ines',
    where: SOFA,
    when: {},
    follows: true,
    goal: 'Ines is still on the sofa at Friday Leftovers, with the drawing.',
    goalShort: 'Ines, at Friday Leftovers',
    lines: ['Still no arrow. I tried a dotted one. It looked like we were not sure.'],
    replies: [
      {
        say: 'Give me the pen.',
        answer: [
          'Solid line. Brave.',
          "I'd do this with you. When there's three thousand dollars in the bank, and not before.",
        ],
        effects: { takesSlot: true, people: { ines: 3 }, flags: [COFOUNDER] },
      },
      {
        say: 'Not today either.',
        answer: ['Then I will be here, being unsure.'],
        effects: { next: [{ scene: 'ines-again', inDays: 1 }] },
      },
    ],
  },

  // The first evening: a harp and a pharmacy.
  {
    id: 'same-evening',
    who: 'desmond',
    where: { at: 'page', title: 'Two messages, 17:52' },
    when: { fromDay: 9, goodShifts: 4, slots: ['evening'] },
    lines: [
      "Desmond, Piano By Noon: \"Harp. Third floor. School concert at seven, and she's nine, and it's her first. I can't do the stairs alone.\"",
      'Colin, Forty Unread: "The pharmacy\'s mail is down and people are asking us where their medicine is. It\'s me and 140 of them."',
      'They are at opposite ends of town. They both wrote "only if you can".',
    ],
    replies: [
      {
        say: 'Carry the harp.',
        answer: [
          '81 centimetres. You left some skin on the second landing.',
          'She played one piece, twice, because she liked it. Colin finished at four in the morning.',
        ],
        effects: {
          takesSlot: true,
          people: { desmond: 3, colin: -1 },
          flags: [HELPED_DESMOND],
          next: [
            { scene: 'harp-carried', inDays: 2 },
            { scene: 'queue-alone', inDays: 3 },
          ],
        },
      },
      {
        say: 'Sit down next to Colin.',
        answer: [
          '140 people. One of them only wanted to say thank you, and you both looked at it for a while.',
          'The harp went up on the outside, on a rope. The concert began at eight.',
        ],
        effects: {
          takesSlot: true,
          people: { colin: 3, desmond: -1 },
          flags: [HELPED_COLIN],
          next: [
            { scene: 'queue-shared', inDays: 2 },
            { scene: 'harp-rope', inDays: 3 },
          ],
        },
      },
      {
        say: 'Tell them both you cannot.',
        answer: ['"No problem", wrote both of them, at the same minute.'],
        effects: {
          people: { colin: -1, desmond: -1 },
          skills: { builder: 3 },
          flags: [HELPED_NOBODY],
          next: [
            { scene: 'queue-alone', inDays: 2 },
            { scene: 'harp-rope', inDays: 3 },
          ],
        },
      },
    ],
  },
  {
    id: 'harp-carried',
    who: 'desmond',
    where: { at: 'company', companyId: 'parcel-theory', place: 'desk' },
    when: {},
    follows: true,
    lines: [
      'Her mother sent cake. It has a harp on it. Or a gate.',
      "I wrote you a list. Every door I know, how wide, which way it opens. It's four pages. Nobody ever asked before.",
    ],
    replies: [
      {
        say: 'People would pay for this list.',
        answer: [
          'For doors?',
          'Everybody has a sofa, Desmond. That is what you just said to yourself. I saw it.',
        ],
        effects: { flags: [HEARD.doors], people: { desmond: 1 } },
      },
      {
        say: 'I will learn it by heart.',
        answer: ['Start with Pine Street. Pine Street lies.'],
        effects: { skills: { operations: 5 } },
      },
    ],
  },
  {
    id: 'harp-rope',
    who: 'desmond',
    where: { at: 'phone' },
    when: {},
    follows: true,
    lines: [
      "Desmond. It's fine about the harp. One string went. She says that note was no good anyway.",
      "I've stopped putting you down for stairs. No hard feelings. It's just a list.",
    ],
    replies: [
      {
        say: 'Put me back on the list.',
        answer: ["In pencil. How wide is a door, usually? Right. It isn't. That's the whole job."],
        effects: { people: { desmond: 2 }, flags: [HEARD.doors] },
      },
      {
        say: 'That is fair.',
        answer: ['It is, yes.'],
        effects: { skills: { people: 2 } },
      },
    ],
  },
  {
    id: 'queue-shared',
    who: 'colin',
    where: { at: 'company', companyId: 'second-ticket', place: 'desk' },
    when: {},
    follows: true,
    lines: [
      'Everybody got their medicine. I counted twice. Then I went home and counted again.',
      'You know what it was? Forty of them had been told "tomorrow" by somebody. Four different somebodies.',
    ],
    replies: [
      {
        say: 'Is the word written down anywhere?',
        answer: [
          'No. "Tomorrow" is not a field.',
          "It should be a field. I'd use that. I'd marry that.",
        ],
        effects: { flags: [HEARD.promises], people: { colin: 1 } },
      },
      {
        say: 'You should have today off.',
        answer: ['June said that as well. I am having it. This is it.'],
        effects: { people: { june: 1, colin: 1 }, skills: { people: 3 } },
      },
    ],
  },
  {
    id: 'queue-alone',
    who: 'colin',
    where: { at: 'phone' },
    when: {},
    follows: true,
    lines: [
      'Colin. We got through the pharmacy. 140, and I only cried at the nice one.',
      'Not writing to make you feel bad. June said it might read like that. Does it read like that?',
    ],
    replies: [
      {
        say: 'A little. What went wrong?',
        answer: [
          'Everybody had been promised "tomorrow". Nobody had written down by whom. Anyway. Coffee.',
        ],
        effects: { people: { colin: 2 }, flags: [HEARD.promises] },
      },
      {
        say: 'Not at all.',
        answer: ['Oh, good. It was meant to, slightly.'],
        effects: { skills: { people: 2 } },
      },
    ],
  },

  // Up.
  {
    id: 'walt-card',
    who: 'walt',
    where: { at: 'door', companyId: 'tenor-grid' },
    when: { goodShifts: 8, skills: { builder: 2 }, fromDay: 10 },
    goal: 'Walt is outside Tenor Grid, looking for you.',
    goalShort: 'Walt, outside Tenor Grid',
    lines: [
      "There you are. You're the one who reads the board by the lift. All of it. People don't, they just press.",
      'They want somebody up there who reads before they type. $190 a shift. I said I know one. This opens nine.',
    ],
    replies: [
      {
        say: 'Take the card.',
        answer: [
          "It's warm because I've had it in my hand since eight.",
          'Nine is the one with carpet. Wipe your feet, they notice.',
        ],
        effects: {
          people: { walt: 2 },
          flags: [TOOK_CARD, INTERVIEWED],
          hire: { companyId: 'tenor-grid', role: 'junior' },
          next: [{ scene: 'nine', inDays: 3 }],
        },
      },
      {
        say: 'I would miss the people on one.',
        answer: [
          "I've been on one for thirty years. Nobody's ever put it like that.",
          "I'll tell June. She'll pretend she isn't pleased.",
        ],
        effects: {
          people: { walt: 1, june: 2, mara: 1 },
          flags: [STAYED_PUT],
          next: [{ scene: 'june-pleased', inDays: 1 }],
        },
      },
    ],
  },
  {
    id: 'nine',
    who: 'walt',
    where: { at: 'company', companyId: 'tenor-grid', place: 'reception' },
    when: {},
    follows: true,
    lines: [
      'So? What is on nine?',
      'I have worked here thirty years, and I have to ask a person who has been here three weeks.',
    ],
    replies: [
      {
        say: 'Desks. And one very good window.',
        answer: ['I knew it. My wife said a pool.'],
        effects: { people: { walt: 2 } },
      },
      {
        say: 'Come up and see. I have a card.',
        answer: [
          'You can see the ferries from up there. All of them. They look like they know what they are doing.',
          'I was only gone nine minutes. Nobody came in. I would like to say I minded.',
        ],
        effects: { people: { walt: 4 }, companies: { 'tenor-grid': -1 } },
      },
    ],
  },
  {
    id: 'june-pleased',
    who: 'june',
    where: { at: 'phone' },
    when: {},
    follows: true,
    lines: [
      'June. I hear you turned down carpet. That is a very poor decision. There is cake at three.',
    ],
  },

  // The second evening: a deadline and an airport.
  {
    id: 'before-thursday',
    who: 'priya',
    where: { at: 'phone' },
    when: { fromDay: 12, goodShifts: 6, after: ['gus-letter'] },
    lines: [
      'Priya, Friday Leftovers. A clinic has software that is 80% done and opens in three days. I asked who reads things, and three people said you.',
      '$190 up front. It is the two of us and it has to be both of us. Which end do you want?',
    ],
    replies: [
      {
        say: 'The end with the bugs.',
        answer: ['A person after my own heart. The other end also has bugs.'],
        effects: {
          dollars: 190,
          dollarsFor: 'Half of a clinic',
          skills: { builder: 3 },
          next: [{ scene: 'thursday', inDays: 3 }],
        },
      },
      {
        say: 'The end with the people.',
        answer: [
          'Then you call the clinic. They answer with "What now". They are nice after that.',
        ],
        effects: {
          dollars: 190,
          dollarsFor: 'Half of a clinic',
          skills: { people: 3 },
          next: [{ scene: 'thursday', inDays: 3 }],
        },
      },
    ],
  },
  {
    id: 'thursday',
    who: 'gus',
    where: { at: 'page', title: 'The day the clinic opens' },
    when: { slots: ['afternoon', 'evening'] },
    follows: true,
    lines: [
      'Priya: "Six hours, and four things left. Two each. I have ordered the bad noodles."',
      'Gus: "Dear neighbor. My brother is ill in Tucson and I fly today. I have not been on an aeroplane since they stopped giving you the little knife. I would be glad of company as far as the gate. I do not say this lightly, I say it on a telephone. Regards, Gus."',
    ],
    replies: [
      {
        say: 'Go to the airport with Gus. ($24 for the train)',
        answer: [
          'He wore a tie. He told the man at security about the knife. The man had a grandfather, so that took a while.',
          'At the gate he shook your hand, went four steps, came back, and shook it again.',
          'Priya did four things. The clinic opened with three of them.',
        ],
        effects: {
          takesSlot: true,
          dollars: -24,
          dollarsFor: 'Two to the airport, one back',
          people: { gus: 4, priya: -2 },
          companies: { halfstack: -2 },
          flags: [WENT_WITH_GUS],
          next: [
            { scene: 'gus-tucson', inDays: 3 },
            { scene: 'priya-three', inDays: 2 },
          ],
        },
      },
      {
        say: 'Stay with Priya.',
        answer: [
          'Four things, at 17:58. The clinic wrote "What now", and then a heart.',
          'Your phone says: "It is quite all right. I have asked a policeman which gate. Regards, Gus."',
        ],
        effects: {
          takesSlot: true,
          people: { priya: 3, gus: -2 },
          companies: { halfstack: 2 },
          flags: [KEPT_THURSDAY],
          next: [
            { scene: 'gus-policeman', inDays: 3 },
            { scene: 'priya-four', inDays: 2 },
          ],
        },
      },
      {
        say: 'Turn the phone over.',
        answer: ['It buzzed twice against the table. Then it was just a table.'],
        effects: {
          people: { priya: -2, gus: -3 },
          companies: { halfstack: -1 },
          flags: [SAID_NOTHING],
          next: [
            { scene: 'gus-policeman', inDays: 3 },
            { scene: 'priya-three', inDays: 2 },
          ],
        },
      },
    ],
  },
  {
    id: 'gus-tucson',
    who: 'gus',
    where: { at: 'phone' },
    when: {},
    follows: true,
    lines: [
      'Dear neighbor. My brother is better. He was well enough to complain about the soup.',
      'I telephoned four offices about his papers. Four machines asked me to describe my problem in a few words. I have never in my life had a problem in a few words. Regards, Gus.',
    ],
    replies: [
      {
        say: 'What would you have wanted?',
        answer: [
          'A person who picks up and says their name. The rest I can do myself.',
          'I would pay for that. I have never said this about a telephone. Regards, Gus.',
        ],
        effects: { people: { gus: 1 }, flags: [HEARD.call] },
      },
      {
        say: 'Glad about the soup.',
        answer: ['He says thank you. He says it was a terrible soup. Regards, Gus, and Leopold.'],
        effects: { people: { gus: 2 } },
      },
    ],
  },
  {
    id: 'gus-policeman',
    who: 'gus',
    where: { at: 'phone' },
    when: {},
    follows: true,
    lines: [
      'Dear neighbor. My brother is better, thank you for asking. You did not ask. I put it in for completeness.',
      'The policeman was called Raymond. He came as far as the gate. Regards, Gus.',
    ],
    replies: [
      {
        say: 'I should have come.',
        answer: [
          'You had work. I had forty-one years of it. I know what it says to one.',
          'It says "just today". Regards, Gus.',
        ],
        effects: { people: { gus: 2 } },
      },
      {
        say: 'Good man, Raymond.',
        answer: ['He writes back. Regards, Gus.'],
        effects: { skills: { people: 2 } },
      },
    ],
  },
  {
    id: 'priya-three',
    who: 'priya',
    where: { at: 'phone' },
    when: {},
    follows: true,
    lines: [
      'Priya. Three out of four. The fourth was the button that prints prescriptions, so a nurse has been writing them by hand. She has lovely writing.',
      "I'm not angry. I've moved you from pen to pencil.",
    ],
    replies: [
      {
        say: 'I will do the fourth now.',
        answer: [
          'Done, and it works. The nurse sent a note. It took me a minute, I had forgotten notes.',
        ],
        effects: { takesSlot: true, people: { priya: 2 }, companies: { halfstack: 1 } },
      },
      {
        say: 'I had to choose.',
        answer: ['I know. So did I, at 17:58. That is all I am saying.'],
        effects: { people: { priya: 1 } },
      },
    ],
  },
  {
    id: 'priya-four',
    who: 'priya',
    where: { at: 'company', companyId: 'halfstack', place: 'reception' },
    when: {},
    follows: true,
    lines: [
      'Four out of four. I have not had four out of four since I came here.',
      'You know what took the longest? Nobody at the clinic could say what the thing was for. They were all sure somebody else knew.',
    ],
    replies: [
      {
        say: 'Somebody should have asked on day one.',
        answer: ['Somebody should sell that. "Day One". No. Awful name. Good thing, though.'],
        effects: { flags: [HEARD.halves], people: { priya: 1 } },
      },
      {
        say: 'Are there noodles left?',
        answer: ['There are always noodles left. That is how you know they are the bad ones.'],
        effects: { people: { priya: 2 } },
      },
    ],
  },
]);
