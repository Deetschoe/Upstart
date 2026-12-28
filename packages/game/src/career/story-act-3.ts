/** Act 3, Founder: leaving, and asking people in a way that lets them say no. */

import {
  COLIN_CAME,
  FIRST_HALF,
  FIRST_PARCEL,
  FIRST_TICKET,
  HELPED_COLIN,
  HELPED_DESMOND,
  HELPED_NOBODY,
  KEPT_JOB,
  QUIT,
  SAID_NOTHING,
  STAYED_PUT,
  TOOK_CARD,
  WENT_WITH_GUS,
} from './flags.js';
import type { Scene } from './scenes.js';

export const ACT_3: readonly Scene[] = Object.freeze<Scene[]>([
  {
    id: 'two-jobs',
    who: 'dolores',
    where: { at: 'page', title: 'Two jobs' },
    when: { stage: 'running', employed: true },
    lines: [
      'On Tuesday you answered one of them with the name of the other.',
      'Only the company: $400 a week. The job pays more, and needs you there.',
    ],
    replies: [
      {
        say: 'Hand in the badge.',
        answer: [
          'It went into a drawer with eleven others. Somebody said "Good luck" and meant it, and somebody said "Can I have your chair".',
        ],
        effects: { leaveAll: true, flags: [QUIT], business: { morale: 6 } },
      },
      {
        say: 'Keep both, for now.',
        answer: ['"For now" is a long word. Your cofounder wrote it on the wall with the date.'],
        effects: { flags: [KEPT_JOB], business: { morale: -6 } },
      },
    ],
  },
  {
    id: 'left-parcel',
    who: 'mara',
    where: { at: 'phone' },
    when: { stage: 'running', flags: [QUIT, FIRST_PARCEL] },
    lines: [
      'Mara. The desk with the tape on it is free. I have not told anybody. If it goes wrong, it is still free.',
    ],
    effects: { people: { mara: 1 } },
  },
  {
    id: 'left-ticket',
    who: 'june',
    where: { at: 'phone' },
    when: { stage: 'running', flags: [QUIT, FIRST_TICKET] },
    lines: [
      'June. Mrs Abelard asks where you went. I told her. She says a company needs a kettle, and she knows somebody.',
    ],
    effects: { people: { june: 1 } },
  },
  {
    id: 'left-half',
    who: 'priya',
    where: { at: 'phone' },
    when: { stage: 'running', flags: [QUIT, FIRST_HALF] },
    lines: [
      'Priya. You left a note in every file about what it is for. I have never seen that. I read them all. It took an evening. It was a nice evening.',
    ],
    effects: { people: { priya: 1 } },
  },
  {
    id: 'kept-both',
    who: 'dolores',
    where: { at: 'phone' },
    when: { stage: 'running', flags: [KEPT_JOB] },
    lines: [
      'Dolores. You came in at one and left at six. The bed is asking about you.',
      'I put soup outside the door. Which door, I leave to you.',
    ],
  },

  // Colin. Asked badly he says yes to be nice, and he knows that about himself.
  {
    id: 'colin-asks',
    who: 'colin',
    where: { at: 'company', companyId: 'second-ticket', place: 'desk' },
    when: { stage: 'running', flags: [HELPED_COLIN] },
    goal: 'Colin at Forty Unread has heard about your company.',
    goalShort: 'Colin, at Forty Unread',
    lines: [
      "You're going to ask me something. You've got the face. You had it with the pharmacy.",
      "Only I say yes to people. It's a condition. So ask it properly.",
    ],
    replies: [
      {
        say: 'It pays less, and it may be gone by summer.',
        answer: [
          'That is the worst offer I have ever had.',
          "Yes. No, wait, I'm checking. Yes. That one's mine.",
        ],
        effects: {
          flags: [COLIN_CAME],
          people: { colin: 2, june: -1 },
          business: { morale: 5, customers: 1 },
          next: [{ scene: 'colin-day-one', inDays: 5 }],
        },
      },
      {
        say: 'It will be fun, and I would really like you there.',
        answer: [
          'Yes! Of course. See, there it goes.',
          "That was me being polite. I'll stay here. Ask June if she has a shop for you, she's in a good mood.",
        ],
        effects: { people: { colin: -1 }, business: { customers: 1 } },
      },
      {
        say: 'Stay. You are good at this.',
        answer: [
          "Nobody's told me to stay anywhere before. They just don't mention leaving.",
          'I will send you people. The ones who say please.',
        ],
        effects: { people: { colin: 2, june: 1 }, business: { customers: 3 } },
      },
    ],
  },
  {
    id: 'colin-day-one',
    who: 'colin',
    where: { at: 'phone' },
    when: { stage: 'running' },
    follows: true,
    lines: [
      'First day. I answered the phone with the old name, then the new name, then mine. They said "all three of you, then". I think we have a customer.',
    ],
    effects: { business: { customers: 1 } },
  },
  {
    id: 'colin-stays',
    who: 'colin',
    where: { at: 'company', companyId: 'second-ticket', place: 'desk' },
    when: { stage: 'running', without: [HELPED_COLIN] },
    lines: [
      "Before you ask: no. I'd be answering your mail on my own at four in the morning. I've done that one.",
      'I hope it goes well. I really do. I checked.',
    ],
    replies: [
      {
        say: 'You are right. I was not there.',
        answer: ['Well. You are now. Here, this shop needs somebody. Tell them Colin.'],
        effects: { people: { colin: 2 }, business: { customers: 1 } },
      },
      {
        say: 'What would you do first?',
        answer: ['Write down what you promise. Then promise less.'],
        effects: { business: { heard: 2 } },
      },
    ],
  },
  {
    id: 'desmond-asked',
    who: 'desmond',
    where: { at: 'company', companyId: 'parcel-theory', place: 'desk' },
    when: { stage: 'running', flags: [HELPED_DESMOND] },
    lines: [
      "Don't ask me to come. I've got the keys here. You can't take keys to a new place, they're for the old one.",
      'But I have a van on Saturdays. And I know everybody who ever got a sofa stuck.',
    ],
    replies: [
      {
        say: 'Introduce me to the sofas.',
        answer: [
          'Three of them say yes. One of them is still in the stairwell. She has put a lamp on it.',
        ],
        effects: { people: { desmond: 1 }, business: { customers: 3, morale: -3 } },
      },
      {
        say: 'Lend us the van and show us how you ask.',
        answer: [
          '"What\'s the biggest thing you own?" That\'s all I say. Then I stand there.',
          'You stood there for a whole Saturday. It works.',
        ],
        effects: { business: { heard: 4, morale: 3 } },
      },
    ],
  },
  {
    id: 'both-remember',
    who: 'desmond',
    where: { at: 'phone' },
    when: { stage: 'running', flags: [HELPED_NOBODY] },
    lines: [
      'Desmond. Heard you have a company. Colin and me are having a drink on Thursday, we got to know each other over a harp. Come if you can. "Only if you can." That is a joke we have.',
    ],
    effects: { business: { morale: 3 } },
  },
  {
    id: 'june-shops',
    who: 'june',
    where: { at: 'phone' },
    when: { stage: 'running', flags: [STAYED_PUT] },
    lines: [
      'June. Three of our shops are too small for us. They are the nice ones. I gave them your name. You stayed when there was carpet, I do not forget carpet.',
    ],
    effects: { business: { customers: 3 } },
  },
  {
    id: 'walt-nine',
    who: 'walt',
    where: { at: 'phone' },
    when: { stage: 'running', flags: [TOOK_CARD] },
    lines: [
      'Walt. Heard two of them on nine, by the good window, talking about your company. I don\'t listen. They said "before it gets expensive". Anyway. Ferries are late.',
    ],
    effects: { business: { heard: 1 } },
  },

  // Gus, one way and the other.
  {
    id: 'gus-sign',
    who: 'gus',
    where: { at: 'door', companyId: 'halfstack' },
    when: { stage: 'running', flags: [WENT_WITH_GUS] },
    goal: 'Gus is outside Friday Leftovers with something under his arm.',
    goalShort: 'Gus, outside Friday Leftovers',
    lines: [
      'Good day, neighbor. I have painted you a sign. A company without a sign is a rumour.',
      'I have left the hours open. In my shop it said "Usually". Nobody ever complained.',
    ],
    replies: [
      {
        say: 'Put "Usually".',
        answer: [
          'Two people have already stopped to read it. One came back. That is a business. Regards, Gus.',
        ],
        effects: { people: { gus: 1 }, business: { customers: 2, morale: 4 } },
      },
      {
        say: 'Put "Always". We need the money.',
        answer: ['Hm.', 'I will paint it. I will not oil it. Regards.'],
        effects: { people: { gus: -1 }, business: { customers: 5, morale: -6 } },
      },
    ],
  },
  {
    id: 'gus-invoice',
    who: 'gus',
    where: { at: 'phone' },
    when: { stage: 'running', without: [WENT_WITH_GUS] },
    lines: [
      'Dear Sir or Madam. I understand you have founded a company. I enclose my congratulations, and the name of a sign painter.',
      'He is not as good as I am. Regards, A. Gus.',
    ],
    replies: [
      {
        say: 'Dear Gus. I would rather have yours.',
        answer: ['It has been drying since Tuesday. I was only waiting to be asked. Regards, Gus.'],
        effects: { people: { gus: 2 }, business: { customers: 1 } },
      },
      {
        say: 'Thank you for the tip.',
        answer: ['You are welcome. His name is Raymond as well. Regards.'],
        effects: { business: { customers: 1, morale: -2 } },
      },
    ],
  },
  {
    id: 'phone-over',
    who: 'priya',
    where: { at: 'phone' },
    when: { stage: 'running', flags: [SAID_NOTHING] },
    lines: [
      'Priya. Congratulations on the company. One piece of advice from a person who once waited for a reply: reply.',
    ],
    effects: { business: { heard: 1 } },
  },
]);
