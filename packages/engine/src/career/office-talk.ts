/**
 * What is said in an office: at the front desk, and by whoever sits near enough to be talked to.
 *
 * Everything said about a company itself comes from its record. The rest is about the room and the
 * trade, both of which are ours. The text of a trade is fetched when somebody walks in; until it is
 * there, the record has to do.
 */

import { leastHeard, tradeOf, type CompanyRecord, type CompanyTrade } from '@upstart/shared';

import type { StagedPerson } from '../runtime/world-layer.js';
import type { OfficeState } from './contract.js';
import { seedOf } from './offices.js';
import { TRADE_TALKS, type Desk, type Exchange, type TradeTalk } from './talk/trade-talk.js';

type Reply = NonNullable<StagedPerson['replies']>[number];
type Standing = NonNullable<OfficeState['standing']>;
/** Lines, answers and a role that are asked for when somebody stops, and not before. */
type Spoken = Required<Pick<StagedPerson, 'says' | 'replies' | 'role'>> & { onHeard(): void };

const sentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

/** About the room, which is ours, and never about what the company does in it. */
const LAB_REPLIES: readonly Reply[] = Object.freeze([
  {
    say: 'What is that humming?',
    answer: [
      'The freezers. Minus eighty, day and night.',
      'You stop hearing it. Then you go home.',
    ],
  },
]);

/** Only what the record says. Where it says nothing, so does whoever is asked. */
export function companyReplies(company: CompanyRecord): readonly Reply[] {
  const { line, audience, hiring, kind } = company;
  const real = kind === 'real';
  let jobs = 'I would check their website.';
  if (hiring === true) {
    jobs = real ? 'Their public listing said so when we looked. Check it is still up.' : 'We are.';
  } else if (hiring === false) {
    jobs = real ? 'Not going by the public listing when we looked.' : 'Not at the moment.';
  } else if (!real) {
    jobs = 'Nobody has told me either way.';
  }
  return [
    { say: 'What does the company do?', answer: [sentence(line)] },
    { say: 'Who is it for?', answer: [sentence(`It's for ${audience}`)] },
    { say: 'Is it hiring?', answer: [jobs] },
    ...(company.template === 'wet-lab' ? LAB_REPLIES : []),
  ];
}

const SIZES: Readonly<Record<CompanyRecord['size'], readonly string[]>> = Object.freeze({
  '1-10': ['Ten at most. If one of us is ill, it is a public holiday.'],
  '11-50': ['Somewhere under fifty. I still know all the birthdays.'],
  '51-200': ['More than fifty. I know the birthdays of the ones who bring cake.'],
  '201-1000': ['Hundreds, in all. These are the ones who came in today.'],
  '1000+': ['Over a thousand, all told. We take turns with the chairs.'],
});

/** What the numbers of the record sound like from behind the desk. */
function aboutTheRoom({ floor, size, template }: CompanyRecord): readonly Reply[] {
  let up = 'You can hear the street from here. We call that market research.';
  if (floor >= 20) up = 'You can see the weather before it happens. Your ears get used to it.';
  else if (floor >= 5) up = 'You can see who is early. And who is on the way back down for coffee.';
  else if (floor >= 2) up = 'Low enough for the stairs. High enough to say that we take them.';
  const answer =
    template === 'shared-desk' ? [up, 'And the table is shared. That is our pen, though.'] : [up];
  return [
    { say: 'How many of you are there?', answer: SIZES[size] },
    { say: `How is it on floor ${String(floor)}?`, answer },
  ];
}

// -- Things anybody at a front desk would say ----------------------------------------------------

const WELCOMES: readonly string[] = Object.freeze([
  'This is {name}.',
  'You have found {name}. Floor {floor}.',
  '{name}, yes. You are in the right place.',
  'Hello. {name}. The sign is on the wall, but everybody asks.',
  'Come in, the elevator does not wait. This is {name}.',
  '{name}. We made the door this heavy on purpose.',
  'Somebody new. Good. This is {name}.',
  'Floor {floor}, {name}. Shoes are fine.',
]);

type Hour = 'early' | 'morning' | 'lunch' | 'afternoon' | 'evening' | 'night';
const HOURS: Readonly<Record<Hour, readonly string[]>> = Object.freeze({
  early: [
    'You are early. The lights are still thinking about it.',
    'Good morning. I have the only key and the only cup.',
  ],
  morning: [
    'Good morning. The coffee is at its best for eleven more minutes.',
    'Morning. They are all here, and three of them are awake.',
    'Good morning. The first meeting is about the second one.',
  ],
  lunch: [
    'It is lunchtime. If it smells of soup, that is the meeting room.',
    'They are at lunch. Those who are not are looking at yours.',
  ],
  afternoon: [
    'Good afternoon. The biscuits came at two. They left at two.',
    'Afternoon. It is the quiet hour. Do not say the word "quick".',
    'Good afternoon. Somebody has opened a window, and now there is a vote.',
  ],
  evening: [
    'Good evening. They said "five minutes". That was at five.',
    'Evening. Whoever is still here has either a deadline or no kitchen.',
  ],
  night: [
    'It is late. The plant and I have started talking.',
    'Up at this hour too? The elevator is slower at night. So am I.',
  ],
});

const BACK: Readonly<Record<Exclude<Standing, 'new'>, readonly string[]>> = Object.freeze({
  known: [
    'You have been here before. The plant remembers you.',
    'Back again. I have stopped writing your name in pencil.',
    'You know the way. Most people walk into the cupboard once.',
  ],
  works: [
    'Your desk is where you left it. The good chair is not.',
    'You work here. You do not have to knock, and you did it so nicely.',
    'There you are. Somebody asked for you. I said you were thinking.',
  ],
  'turned-down': [
    'I remember you. It was a no, and it was not my idea.',
    'You came back after a no. That is on the good list.',
    'About the other day: they still quote one of your answers. Kindly.',
  ],
});

/** Some of whoever sits anywhere, in any trade. */
const ANYBODY: readonly Desk[] = Object.freeze([
  [
    "A founder's friend",
    'I came to say hello, in March. Now I have a chair and a login.',
    'We met at a wedding. He said "an idea". I should have gone back to the cake.',
  ],
  [
    'The plant person',
    'It is called Gerald. He gets water on Tuesdays, and an update on Fridays.',
    'He has a new leaf. I have written to all of them. Two answered.',
  ],
  [
    'Only here for the wifi',
    'I do not work here. Please go on. Everybody else does.',
    'Somebody gave me a sweater with the logo. I think it has happened.',
  ],
  [
    'On a call, muted',
    'I have been on mute for an hour. I made two very good points.',
    'They asked me something. I nodded. The camera is off.',
  ],
  [
    'First week',
    'I know where the toilet is and who has the keys. I am nearly senior.',
    'I have asked everybody their name twice. The third time I will move away.',
  ],
  [
    'Fixes the printer',
    'It is not broken. It is waiting for somebody to be kind.',
    'Somebody printed 90 pages, and one was theirs. I read the rest at lunch.',
  ],
]);

function hourOf(minutes: number): Hour {
  const hour = minutes / 60;
  if (hour < 5 || hour >= 22) return 'night';
  if (hour < 8) return 'early';
  if (hour < 11.5) return 'morning';
  if (hour < 13.5) return 'lunch';
  return hour < 17.5 ? 'afternoon' : 'evening';
}

/** With one from the record that makes four, which is what fits on a small screen. */
const FROM_THE_TRADE = 3;
const ASK_FIRST: readonly string[] = Object.freeze([
  'What does the company do?',
  'So what is it that you do here?',
  'Explain it to me as if I had just walked in.',
]);

/** One conversation. `lines` is what counts as heard once it is over. */
interface Made {
  readonly says: readonly string[];
  readonly replies: readonly Reply[];
  readonly lines: readonly string[];
}

export interface OfficeTalk {
  /** Fetches what is said in a trade, if nobody has yet. Without it the record has to do. */
  prepare(company: CompanyRecord): void;
  /** Whoever answers questions at the front. */
  guide(company: CompanyRecord, standing?: Standing): Spoken;
  /** The `index`th person at a desk. */
  sitter(company: CompanyRecord, index: number): Spoken;
}

export function createOfficeTalk(
  /** Minutes past midnight, by the sky. */
  minutes: () => number,
  talks: typeof TRADE_TALKS = TRADE_TALKS,
): OfficeTalk {
  const texts = new Map<CompanyTrade, TradeTalk>();
  const asked = new Set<CompanyTrade>();
  /** Whatever was said anywhere, and when. It is what keeps two offices from opening alike. */
  const heard = new Map<string, number>();
  const greeted = new Set<string>();
  let turn = 0;

  const next = (lines: readonly string[], company: CompanyRecord): string =>
    leastHeard(lines, heard, (line) => seedOf(`${company.id} ${line}`)) ?? '';
  const talkOf = (company: CompanyRecord): TradeTalk | undefined => texts.get(tradeOf(company));

  /** Asked for by whoever stages them, so it is made when somebody stops and not before. */
  function spoken(
    company: CompanyRecord,
    role: () => string,
    make: (talk: TradeTalk | undefined) => Made,
    whenHeard: () => void,
  ): Spoken {
    let now: Made | null = null;
    let madeOf: TradeTalk | undefined;
    const current = (): Made => {
      const talk = talkOf(company);
      if (now === null || madeOf !== talk) now = make(talk);
      madeOf = talk;
      return now;
    };
    return {
      get role() {
        return role();
      },
      get says() {
        return current().says;
      },
      get replies() {
        return current().replies;
      },
      onHeard: () => {
        turn += 1;
        for (const line of now?.lines ?? []) heard.set(line, turn);
        now = null;
        whenHeard();
      },
    };
  }

  /** One thing from the record, and what nobody has asked for the longest time. */
  function questions(company: CompanyRecord, talk: TradeTalk): readonly Reply[] {
    const [what, ...rest] = [...companyReplies(company), ...aboutTheRoom(company)];
    const facts = [
      ...(what === undefined ? [] : [{ ...what, say: next(ASK_FIRST, company) }]),
      ...rest,
    ];
    // Whoever has just come in wants to know what this is. After that it is one of many.
    const fact = greeted.has(company.id)
      ? next(
          facts.map(({ say }) => say),
          company,
        )
      : facts[0]?.say;
    const [, ...own] = talk.own[company.id] ?? [''];
    const chosen: Exchange[] = own.filter(([ask]) => !heard.has(ask)).slice(0, 2);
    const all = [...own, ...talk.asks];
    while (chosen.length < FROM_THE_TRADE) {
      const left = all.filter((one) => !chosen.includes(one));
      const ask = next(
        left.map(([one]) => one),
        company,
      );
      const one = left.find(([say]) => say === ask);
      if (one === undefined) break;
      chosen.push(one);
    }
    return [
      ...facts.filter(({ say }) => say === fact),
      ...chosen.map(([say, ...answer]) => ({ say, answer })),
    ];
  }

  function opening(
    company: CompanyRecord,
    standing: Standing,
    talk: TradeTalk | undefined,
  ): readonly string[] {
    const isBack = greeted.has(company.id);
    const first = standing === 'new' ? WELCOMES : BACK[standing];
    const hour = HOURS[hourOf(minutes())];
    if (talk === undefined) return [next(isBack ? hour : first, company)];
    const own = talk.own[company.id]?.[0];
    // Its own comes first, and then takes its turn with those of the trade.
    const greets = own === undefined ? talk.greets : [...talk.greets, own];
    const greet = own !== undefined && !heard.has(own) ? own : next(greets, company);
    if (!isBack) return [next(first, company), greet];
    return turn % 2 === 0 ? [next(hour, company), greet] : [greet];
  }

  const filled = (line: string, { name, floor }: CompanyRecord): string =>
    // "Gap Inc." brings a full stop of its own.
    line
      .replace(/\{name\}(\.?)/, (_, stop: string) => (name.endsWith('.') ? name : name + stop))
      .replace('{floor}', String(floor));

  return {
    prepare(company) {
      const trade = tradeOf(company);
      if (asked.has(trade)) return;
      asked.add(trade);
      talks[trade]().then(
        ({ TALK }) => texts.set(trade, TALK),
        // Tried again the next time somebody comes in.
        () => asked.delete(trade),
      );
    },

    guide: (company, standing = 'new') =>
      spoken(
        company,
        () => 'Shows people round',
        (talk) => {
          const lines = opening(company, standing, talk);
          const replies = talk === undefined ? companyReplies(company) : questions(company, talk);
          return {
            says: lines.map((line) => filled(line, company)),
            replies,
            lines: [...lines, ...replies.map(({ say }) => say)],
          };
        },
        () => greeted.add(company.id),
      ),

    sitter(company, index) {
      const start = seedOf(company.id);
      let talked = 0;
      const deskOf = (talk: TradeTalk | undefined): Desk | undefined => {
        if (talk === undefined) return undefined;
        // One in three could be sitting in any office at all.
        if (index % 3 === 2) return ANYBODY[(start + index) % ANYBODY.length];
        const seated = talk.desks
          .map((desk) => ({ desk, order: seedOf(`${company.id} ${desk[0]}`) }))
          .sort((a, b) => a.order - b.order);
        return seated[(index - Math.floor(index / 3)) % seated.length]?.desk;
      };
      return spoken(
        company,
        () => deskOf(talkOf(company))?.[0] ?? 'At work',
        (talk) => {
          const [, ...lines] = deskOf(talk) ?? [''];
          // Once the desk has been talked about they are like anybody, and then it is new again.
          const isDone = talked % (lines.length + 1) === lines.length;
          const says = isDone ? [] : [next(lines, company)];
          return { says, replies: [], lines: says };
        },
        () => {
          talked += 1;
        },
      );
    },
  };
}
