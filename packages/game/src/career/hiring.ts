/**
 * The talk at the front desk: who is this, is there work, and what is still missing for more.
 *
 * Nothing here changes the career by being said. Each reply carries what it leads to, and the
 * director applies the one that was picked.
 */

import type { CareerDoor, WorkJob } from '@upstart/engine';
import { leastHeard, type CompanyRecord } from '@upstart/shared';

import { endingOf, nudged } from './business.js';
import { slotOf, weekdayOf, weekOf } from './calendar.js';
import { frontOf } from './cast.js';
import { pick, roll, shuffled } from './chance.js';
import { KEPT_JOB, QUIT } from './flags.js';
import {
  closedFor,
  doorNeeds,
  INTERVIEWED,
  isLab,
  ROLES,
  rolesAt,
  wordsFor,
  type RoleId,
} from './ladder.js';
import { isMet, missing, money, type NameOf } from './needs.js';
import { hasFlag, isFreeWork, spendSlot, withFlag, type CareerState } from './state.js';
import type { Question, TradeText } from './work/trade-text.js';
import { sentence, type World } from './world.js';

export interface DeskReply {
  readonly say: string;
  readonly answer: readonly string[];
  readonly then: (state: CareerState) => CareerState;
}
export interface DeskTalk {
  /** Different whenever something different is being said. */
  readonly id: string;
  readonly says: readonly string[];
  readonly replies: readonly DeskReply[];
}

interface Welcome {
  /** To somebody who has never been here. */
  readonly first: readonly string[];
  /** Said when the job is taken. */
  readonly hired: readonly string[];
  /** To somebody who works here. */
  readonly works: readonly string[];
}

/** The invented companies, who may be as odd as they like. */
const WELCOMES: Readonly<Record<string, Welcome>> = Object.freeze({
  'parcel-theory': {
    first: [
      "You've got a laptop and a visitor badge. Those are both things I've had to deliver.",
      'Mara. If it fits in a van, somebody else does it. We do the rest.',
    ],
    hired: [
      'Good. The desk with the lamp and the green mat is yours. The lamp stays on. Nobody knows how to turn it off.',
      "Today's round is already on it. Walk or drive, I don't mind, as long as it gets there.",
    ],
    works: [
      'A harp came in. Not for you. I just wanted somebody to know.',
      'Mind the canoe.',
      "Everything on that shelf is late or early. Nothing's ever been on time long enough to shelve.",
    ],
  },
  'second-ticket': {
    first: [
      'Forty Unread. We answer the mail for companies that would rather not.',
      'June. I have read the word "urgent" forty times today and it is not even lunch.',
    ],
    hired: [
      'Take the headset without the bite marks.',
      'People are mostly nice if you answer the question they asked. Start there.',
    ],
    works: [
      'Somebody wrote in to say they fixed it themselves. I printed it out.',
      'If they write in capitals, their keyboard is broken or their day is. Same answer.',
      'The queue is short. Nobody say it out loud.',
    ],
  },
  halfstack: {
    first: [
      'Friday Leftovers. People start things. Then they call us.',
      'Priya. We have eleven to-do apps in here and not one of them has ever been to-done.',
    ],
    hired: [
      'Read before you change anything. Then read it again and change less.',
      'The desk with the lamp on. The chair goes down on its own. You get used to it.',
    ],
    works: [
      'I found a comment that says "sorry". Eight years old. No code under it.',
      'Somebody started this one on a boat. You can tell where the weather changed.',
      'It builds. I would not stand near it.',
    ],
  },
  'tenor-grid': {
    first: [
      'Tenor Grid. We tell the power grid what tomorrow looks like. It rarely thanks us.',
      'Walt. You may sign in with that pen. It is the one that works.',
    ],
    hired: [
      'Your badge does the elevator, your floor and, for some reason, the kitchen on six.',
      'When the lights are on, that is us. Nobody calls about that.',
    ],
    works: [
      'It will be windy on Thursday. We have known since Sunday.',
      'Everybody put the kettle on at once yesterday. We saw it from here.',
      'Quiet day. In this business that is a review.',
    ],
  },
  'old-salt-robotics': {
    first: [
      'Old Salt. We build robots that clean boats. The boats have not complained.',
      "Kiko. Don't lean on that one. It thinks everything's a hull.",
    ],
    hired: [
      "Boots are by the door. They're all left boots. We're working on it.",
      'If it beeps twice, step back. If it beeps three times, you stepped the wrong way.',
    ],
    works: [
      'Number four did a whole ferry last night. Wrong ferry. Very clean, though.',
      'Salt gets into everything. That is the job and also the business plan.',
      "She's charging. Give her a minute.",
    ],
  },
  'slow-lantern': {
    first: [
      'Politely Busy. We make a calendar that says no.',
      "Theo. You don't have an appointment. That's fine. Neither does anybody, that's the product.",
    ],
    hired: [
      'You start now, or a little after now. We are not strict about now.',
      'Lunch is an hour. It has been known to defend itself.',
    ],
    works: [
      'The calendar turned down its own launch party. We were very proud.',
      "I had a meeting at ten. It's gone. I don't ask.",
      'Somebody wants a version that says maybe. We told them no.',
    ],
  },
});

/** Everybody else. Friendly, short, and nothing that could be taken for a fact about anybody. */
const PLAIN: readonly Omit<Welcome, 'first'>[] = Object.freeze([
  {
    hired: ['Good to have you. Your desk is through there, with the lamp on. The work is on it.'],
    works: ['Morning, or whatever it is by now. Your desk is free.', 'You know the way.'],
  },
  {
    hired: ['That was quick. The desk with the lamp on is yours. It was a plant once, the lamp.'],
    works: ['There is coffee. It was good an hour ago.', 'The lamp is doing well. Thank you.'],
  },
  {
    hired: ["Then you're with us. The desk with the good lamp is yours."],
    works: ['The good lamp is still yours.', 'Quiet so far. Go ahead.'],
  },
]);

/** Whoever sits in front of a glass wall with benches behind it. As little a fact as the others. */
const PLAIN_LAB: readonly Omit<Welcome, 'first'>[] = Object.freeze([
  {
    hired: [
      'Good to have you. Coats are on the hooks. The bench with the lamp and the duck is yours.',
      'The duck was here before us. We think it was here before the building.',
    ],
    works: [
      'Your bench is free. The duck has kept it for you.',
      'The hum is the freezers. You only have to worry when it stops.',
      'Lunch is on this side of the glass. It is the one rule everybody can recite.',
    ],
  },
  {
    hired: [
      'Then you are with us. Closed shoes, a coat, and no coffee past the glass.',
      'Your bench is the one with the lamp on. Everything on it has a label. That was me.',
    ],
    works: [
      'Take a coat. Not the one with the badge that says Greg. Nobody has met Greg.',
      'The robot has been at it since four. It has asked for nothing.',
      'Something worked last night. They are doing it again before they tell anybody.',
    ],
  },
  {
    hired: ['That was quick. In here that is a compliment and also a warning. The lamp is on.'],
    works: [
      'Freezer three is singing again. We have grown fond of it.',
      'If somebody runs past you, let them. It will be the ice.',
      'Nothing has bubbled over today. I am writing down the time.',
    ],
  },
]);

const OFFERS: Readonly<Record<RoleId, string>> = Object.freeze({
  errands: 'We need somebody for errands. Things have to get from here to there.',
  support: 'We need somebody who reads a message to the end before answering it.',
  trial: 'There is a pile of small changes, and somebody has to read them before they go out.',
  junior: 'We could use a junior builder. You read what comes in and decide what goes out.',
  senior: 'We want a senior builder. The changes are bigger, and so is what they can break.',
  lead: 'We need somebody to lead. It is the same work, and it is your name on it.',
});

/** The jobs that somebody can have today are offered on one floor after the other. */
const LAB_OFFERS: Readonly<Record<RoleId, string | readonly string[]>> = Object.freeze({
  errands: [
    'We need somebody who carries boxes that must not be late, or warm, or upside down.',
    'We need somebody to fetch things. They are small and cold, and people cry when they are lost.',
    'We need somebody with good shoes. Science is mostly waiting for a delivery.',
  ],
  support: [
    'We need somebody for the lab desk. Everybody here is clever and nobody has a calendar.',
    'We need somebody who answers the lab. It writes at night, and it never says which freezer.',
  ],
  trial: [
    'We need a pair of steady hands. The robot has one, and it is busy.',
    'We need somebody who can do the same thing ninety-six times and mean it every time.',
  ],
  junior: 'We could use a research associate. Most of it is reading a step twice before doing it.',
  senior: 'We want a scientist. You decide what is tried next, and what has been tried enough.',
  lead: 'We need somebody to lead the science. You say what is true, and then you sign it.',
});

const QUESTIONS: readonly Question[] = Object.freeze([
  {
    asks: 'A change looks right, and you do not understand it. What do you do?',
    well: { say: 'I ask whoever wrote it.', answer: 'Good. They usually find it themselves then.' },
    poorly: {
      say: 'It looks right, so it goes in.',
      answer: 'It did look right. They always do.',
    },
  },
  {
    asks: 'It is Friday, five to six, and somebody wants to ship. What do you say?',
    well: { say: 'Monday.', answer: 'One word. I have been in meetings about that word.' },
    poorly: {
      say: 'If they are quick.',
      answer: 'They are always quick. It is Saturday that takes long.',
    },
  },
  {
    asks: 'Tell me about something you broke.',
    well: {
      say: 'I deleted the wrong folder. Now I count to three first.',
      answer: 'Three is a good number. I use five.',
    },
    poorly: { say: "I don't really break things.", answer: 'Not yet. All right.' },
  },
  {
    asks: 'You have two hours, and it needs a day. What now?',
    well: {
      say: 'I say so in the first ten minutes.',
      answer: 'That is the most useful ten minutes of the day.',
    },
    poorly: {
      say: 'I type faster.',
      answer: 'I can hear that keyboard from here, and it frightens me.',
    },
  },
  {
    asks: 'What do you do with a warning nobody has looked at for a year?',
    well: { say: 'Look at it.', answer: 'You would be the first. I mean that kindly.' },
    poorly: { say: 'It has been fine for a year.', answer: 'So had the roof.' },
  },
]);
const LAB_QUESTIONS: readonly Question[] = Object.freeze([
  {
    asks: 'It worked on the first try. What do you do?',
    well: {
      say: 'I do it again.',
      answer: 'Yes. Everybody says champagne. It is never champagne.',
    },
    poorly: { say: 'I tell everybody.', answer: 'They will ask if you did it again.' },
  },
  {
    asks: 'There is a tube on your bench with no label. It looks like water.',
    well: {
      say: 'Then I do not know what it is, and it goes.',
      answer: 'We had somebody who tasted one. He is fine. He works in sales.',
    },
    poorly: {
      say: 'If it looks like water, it is water.',
      answer: 'So does nearly everything here.',
    },
  },
  {
    asks: 'You notice at five that you skipped step three this morning.',
    well: {
      say: 'I write it down, and start again tomorrow.',
      answer: 'That is a day lost. The other way it is a month.',
    },
    poorly: {
      say: 'The other eight steps were very good.',
      answer: 'They were. It is now a very good something else.',
    },
  },
  {
    asks: 'A freezer alarm goes off, and it is not your freezer.',
    well: { say: 'It is now.', answer: 'You can start. I mean, one more question.' },
    poorly: {
      say: 'I look for whoever it belongs to.',
      answer: 'He is in Lisbon. They are always in Lisbon.',
    },
  },
  {
    asks: 'What is a control for?',
    well: {
      say: 'So that I know what nothing looks like.',
      answer: 'I am going to put that on the wall.',
    },
    poorly: { say: 'To be on the safe side.', answer: 'That is a railing.' },
  },
]);
const QUESTIONS_ASKED = 2;

/** What a job costs a company whose founder had said there would be no job. */
const BACK_MORALE = -12;

function backAtWork(state: CareerState): CareerState {
  const { founded } = state;
  if (!founded || !hasFlag(state, QUIT) || endingOf(founded) !== null) return state;
  return {
    ...state,
    founded: nudged(founded, { morale: BACK_MORALE }).founded,
    flags: [...state.flags.filter((flag) => flag !== QUIT), KEPT_JOB],
  };
}

const TURNED_DOWN = 'turned-down:';

/** An interview there went wrong, and there has been no other since. */
export const isTurnedDown = (state: CareerState, companyId: string): boolean =>
  hasFlag(state, TURNED_DOWN + companyId);

const askedAgain = (state: CareerState, companyId: string): CareerState => ({
  ...state,
  flags: state.flags.filter((flag) => flag !== TURNED_DOWN + companyId),
});

const same = (state: CareerState): CareerState => state;

/** What the desk knows beside the state: all of it may be missing. */
export interface DeskKnows {
  readonly trade?: TradeText | null;
  /** What lies on the player's desk here. */
  readonly job?: WorkJob | null;
  /** When each line was last said at any front desk. */
  readonly said?: ReadonlyMap<string, number>;
}
export const NOTHING_SAID: ReadonlyMap<string, number> = new Map();

/** All there is when nothing of the trade could be fetched. */
const KNOWN: readonly string[] = Object.freeze(['You again. Good.']);
/** A lab has nothing to fetch, so these are for every one of them. */
const KNOWN_LAB: readonly string[] = Object.freeze([
  'You again. Good. Hands where I can see them, and then washed.',
  'Back already. The cells have doubled since. You look the same.',
  'Hello again. Everything on this side of the glass can be touched. That is the whole tour.',
  'You came back. Most samples do not.',
  'There you are. Somebody asked whether you were a control. I said that I would find out.',
]);
/** What follows the pay in a new offer. */
const PAY: readonly string[] = Object.freeze([
  'a shift, paid the same day.',
  'a shift. You have it the same day.',
  'a shift. You do not have to wait for the end of the month.',
  'a shift, and nobody asks what you spend it on.',
]);
/** The offer in one breath, for whoever has heard it. The pay goes in front. */
const STILL_OPEN: readonly string[] = Object.freeze([
  'a shift, as I said. It is still open.',
  'a shift. Nobody has taken it. I have not told many people.',
  'a shift, the same day, and the lamp on the desk is on.',
]);
const NOT_LOOKING: readonly string[] = Object.freeze([
  'We are not looking for anybody at the moment. Have a look around.',
  'There is no job here just now. There are chairs, and people who like to be asked things.',
  'We are full. It is a strange thing to say in a room this size.',
  'Nothing open today. Walk around as long as you like. It makes us look busy.',
]);
const SIT_DOWN: readonly string[] = Object.freeze([
  'Sit down. The good chair is the other one, but this one is fine.',
  'Sit wherever you like. That was not the first question.',
  'Good. I will read them out, and you say what you would really do.',
]);
/** To somebody who did not get the job. Nobody rubs it in. */
const NOT_LAST_TIME: readonly string[] = Object.freeze([
  'You came back. Most people send a mail about it instead.',
  'Good to see you. The questions are different on other days, for what it is worth.',
  'You again. I still think about one of your answers. The good one.',
]);
const FIRST_WORDS: readonly ((name: string) => string)[] = Object.freeze([
  (name) => `Hello. This is ${name}.`,
  (name) => `${name}. You found the right floor. That is the hard part.`,
  (name) => `Come in. ${name}, if anybody asks you where you are.`,
  (name) => `Welcome to ${name}. The badge printer is sulking, so just say your name.`,
  (name) => `You are at ${name}. I say that a lot. Today I mean you.`,
]);

const OFFER_OF: Readonly<Partial<Record<RoleId, 'errands' | 'support' | 'build'>>> = Object.freeze({
  errands: 'errands',
  support: 'support',
  trial: 'build',
  junior: 'build',
});
function offersOf(
  company: CompanyRecord,
  role: RoleId,
  trade: TradeText | null,
): readonly string[] {
  if (isLab(company)) return [LAB_OFFERS[role]].flat();
  const of = OFFER_OF[role];
  return [(of && trade?.offers[of]) ?? OFFERS[role]];
}

/** What whoever is at the front desk has to say to this player just now. */
export function deskTalk(
  state: CareerState,
  company: CompanyRecord,
  nameOf: NameOf,
  { trade = null, job = null, said = NOTHING_SAID }: DeskKnows = {},
): DeskTalk {
  const { interview } = state;
  if (interview?.companyId === company.id) return questionTalk(state, company, trade, said);

  const welcome = WELCOMES[company.id] ?? {
    ...(pick(isLab(company) ? PLAIN_LAB : PLAIN, 0, 'plain', company.id) ?? {
      hired: [],
      works: [],
    }),
    first: [
      (pick(FIRST_WORDS, 0, 'first words', company.id) ?? String)(company.name),
      sentence(company.line),
    ],
  };
  const current = state.jobs[company.id];
  const isKnown = Object.hasOwn(state.people, frontOf(company).key);
  /** What was not said for longest, here or at any other desk. */
  const turn = (lines: readonly string[]): string =>
    leastHeard(lines, said, (line) =>
      roll(state.seed, 'hello', company.id, state.day, state.slot, line),
    ) ?? 'Hello.';
  let greeting = welcome.first;
  if (current) {
    // The brief is on the desk as well, so once is enough here.
    const brief = job && !said.has(job.brief) ? [job.brief] : [];
    greeting = [turn([...welcome.works, ...(trade?.works ?? [])]), ...brief];
  } else if (isTurnedDown(state, company.id)) {
    greeting = [turn(NOT_LAST_TIME)];
  } else if (isKnown) {
    greeting = [turn(isLab(company) ? KNOWN_LAB : (trade?.again ?? KNOWN))];
  }
  const roles = rolesAt(company);
  if (roles.length === 0) {
    return {
      id: `desk:${company.id}:full`,
      says: [...greeting, turn(NOT_LOOKING)],
      replies: [],
    };
  }
  const now = current ? ROLES[current].level : 0;
  const above = roles.filter((id) => ROLES[id].level > now);
  const best = above.filter((id) => isMet(state, ROLES[id].needs)).at(-1);
  const forInterview = above.find((id) => wantsInterview(state, id, nameOf));
  // Being asked in is worth more than a job somebody could have had yesterday.
  const isStepUp = !best || (forInterview && ROLES[forInterview].level > ROLES[best].level);
  if (forInterview && isStepUp)
    return interviewOffer(state, company, forInterview, greeting, { trade, said }, turn);
  if (best) {
    const pay = money(ROLES[best].payDollars);
    const offers = offersOf(company, best, trade);
    const isOld = isKnown && offers.some((line) => said.has(line));
    return {
      id: `desk:${company.id}:${best}`,
      says: [
        ...greeting,
        ...(isOld
          ? [turn(STILL_OPEN.map((line) => `${pay} ${line}`))]
          : [turn(offers), turn(PAY.map((line) => `${pay} ${line}`))]),
      ],
      replies: [
        {
          say: current ? "I'd like that." : "I'll take it.",
          // What the company needs it for is in the brief, which is the next thing to be read.
          answer: welcome.hired,
          then: (before) => backAtWork({ ...before, jobs: { ...before.jobs, [company.id]: best } }),
        },
        { say: 'Not today.', answer: ['All right. It will still be here.'], then: same },
      ],
    };
  }
  const [locked] = above;
  const wanted = locked
    ? [
        `We are also looking for ${wordsFor(company, locked).forWhat}.`,
        ...missing(state, ROLES[locked].needs, nameOf),
      ]
    : [];
  // Whoever comes to work every morning has heard it, until something about it changes.
  const isNews = !current || wanted.some((line) => !said.has(line));
  return {
    id: `desk:${company.id}:${locked ?? 'top'}:${now}`,
    says: isNews ? [...greeting, ...wanted] : greeting,
    replies: [],
  };
}

export interface Opening {
  readonly company: CompanyRecord;
  readonly role: RoleId;
  /** What is still missing, ready to read. Empty when they would say yes today. */
  readonly missing: readonly string[];
  /** All there but the interview, and this is a place that gives one. */
  readonly interview: boolean;
}

/** The best-paid job the player has now, or `null`. */
export function bestJob(
  state: CareerState,
): { readonly companyId: string; readonly role: RoleId } | null {
  const [best] = Object.entries(state.jobs).sort(([, a], [, b]) => ROLES[b].level - ROLES[a].level);
  return best ? { companyId: best[0], role: best[1] } : null;
}

/**
 * Who hires for a role, invented companies first and the rest in this week's order. Somewhere
 * the player already does that or better is left out, and so is a door that would not open.
 */
export function openingsFor(state: CareerState, world: World, role: RoleId): readonly Opening[] {
  const lacks = missing(state, ROLES[role].needs, world.nameOf);
  const interview = wantsInterview(state, role, world.nameOf);
  const week = weekOf(state.day);
  return (
    world.companies
      .filter((company) => {
        const current = state.jobs[company.id];
        return (
          rolesAt(company).includes(role) &&
          (current === undefined || ROLES[current].level < ROLES[role].level) &&
          doorOf(state, company, world.nameOf).open
        );
      })
      // By name and not by place in the list, so one going away does not reshuffle the others.
      .map((company) => ({
        company,
        at: company.kind === 'invented' ? -1 : roll(state.seed, 'week', week, company.id),
      }))
      .sort((a, b) => a.at - b.at)
      .map(({ company }) => ({ company, role, missing: lacks, interview }))
  );
}

/** Whether a company's door opens for this player. Whoever works there has a key. */
export function doorOf(state: CareerState, company: CompanyRecord, nameOf: NameOf): CareerDoor {
  const words = Object.hasOwn(state.jobs, company.id)
    ? []
    : missing(state, doorNeeds(company), nameOf);
  return { open: words.length === 0, missing: words };
}

/** Everything there but the interview. */
export function wantsInterview(state: CareerState, role: RoleId, nameOf: NameOf): boolean {
  const { needs } = ROLES[role];
  return (
    (needs.flags ?? []).includes(INTERVIEWED) &&
    !hasFlag(state, INTERVIEWED) &&
    missing(withFlag(state, INTERVIEWED), needs, nameOf).length === 0
  );
}

/** Why there is no work at this company now, or `null`. */
export function closedNow(state: CareerState, company: CompanyRecord): string | null {
  const { slot } = state;
  const part = slot === 0 || slot === 1 || slot === 2 ? slot : 3;
  // In Free Roam every day is followed by a working one.
  return closedFor(company, isFreeWork(state) ? 'Monday' : weekdayOf(state.day), part);
}

function interviewOffer(
  state: CareerState,
  company: CompanyRecord,
  role: RoleId,
  greeting: readonly string[],
  { trade, said }: { readonly trade: TradeText | null; readonly said: ReadonlyMap<string, number> },
  turn: (lines: readonly string[]) => string,
): DeskTalk {
  const offers = offersOf(company, role, trade);
  const id = `desk:${company.id}:interview`;
  const says = [
    ...greeting,
    ...(offers.some((line) => said.has(line)) ? [] : [turn(offers)]),
    'There is an interview. Two questions, no whiteboard.',
  ];
  if (closedNow(state, company) !== null) {
    return {
      id: `${id}:closed`,
      says: [...says, 'Come by in office hours for that.'],
      replies: [],
    };
  }
  const part = slotOf(state.slot) ?? 'evening';
  return {
    id,
    says,
    replies: [
      {
        say: isFreeWork(state) ? 'I have time now.' : `I have time now. (takes the ${part})`,
        answer: [turn(SIT_DOWN)],
        then: (before) =>
          spendSlot({
            ...askedAgain(before, company.id),
            interview: {
              companyId: company.id,
              role,
              asked: 0,
              well: 0,
              questions: questionsFor(before, company, trade, said).map(({ asks }) => asks),
            },
          }),
      },
      { say: 'Another day.', answer: ['Take your time. The questions keep.'], then: same },
    ],
  };
}

/**
 * What the interview is made of: a question only this trade would ask, and then an ordinary one.
 * Those that somebody else asked lately come last.
 */
function questionsFor(
  state: CareerState,
  company: CompanyRecord,
  trade: TradeText | null,
  said: ReadonlyMap<string, number>,
): readonly Question[] {
  const dealt = (questions: readonly Question[]): readonly Question[] =>
    [...shuffled(questions, state.seed, 'questions', company.id, state.day)].sort(
      (a, b) => (said.get(a.asks) ?? 0) - (said.get(b.asks) ?? 0),
    );
  const questions = isLab(company)
    ? dealt(LAB_QUESTIONS)
    : [...dealt(trade?.questions ?? []).slice(0, 1), ...dealt(QUESTIONS)];
  return questions.slice(0, QUESTIONS_ASKED);
}

/** The one that is next. They were chosen at the start: the text of the trade may come later. */
function nextQuestion(
  state: CareerState,
  company: CompanyRecord,
  trade: TradeText | null,
  said: ReadonlyMap<string, number>,
): Question | undefined {
  const { asked = 0, questions: chosen } = state.interview ?? {};
  if (!chosen) return questionsFor(state, company, trade, said)[asked];
  const all = [...(trade?.questions ?? []), ...(isLab(company) ? LAB_QUESTIONS : QUESTIONS)];
  // After a reload without a connection the trade's own is not there, and another one has to do.
  return (
    all.find(({ asks }) => asks === chosen[asked]) ?? all.find(({ asks }) => !chosen.includes(asks))
  );
}

function questionTalk(
  state: CareerState,
  company: CompanyRecord,
  trade: TradeText | null,
  said: ReadonlyMap<string, number>,
): DeskTalk {
  const { interview } = state;
  const asked = interview?.asked ?? 0;
  const well = interview?.well ?? 0;
  const role = interview?.role ?? 'junior';
  const question = nextQuestion(state, company, trade, said);
  if (!question) return { id: `ask:${company.id}`, says: ['That was all.'], replies: [] };
  const last = asked + 1 >= QUESTIONS_ASKED;

  const reply = (option: Question['well'], isGood: boolean): DeskReply => {
    const total = well + (isGood ? 1 : 0);
    // One good answer in two is enough. Everybody has a sentence they would like back.
    const passed = total > 0;
    const verdict = passed
      ? [
          `That was all. ${money(ROLES[role].payDollars)} a shift, and your ${isLab(company) ? 'bench' : 'desk'} is ready.`,
        ]
      : ["That was all. Not this time. Sleep on it and ask me again, I'm at this desk every day."];
    return {
      say: option.say,
      answer: last ? [option.answer, ...verdict] : [option.answer, 'One more.'],
      then: (before) => {
        if (!last) {
          return {
            ...before,
            interview: {
              ...before.interview,
              companyId: company.id,
              role,
              asked: asked + 1,
              well: total,
            },
          };
        }
        const after = { ...before, interview: null };
        return passed
          ? withFlag({ ...after, jobs: { ...after.jobs, [company.id]: role } }, INTERVIEWED)
          : withFlag(after, TURNED_DOWN + company.id);
      },
    };
  };
  const good = reply(question.well, true);
  const poor = reply(question.poorly, false);
  const swapped = shuffled([good, poor], state.seed, 'order', company.id, state.day, asked);
  // By the question too: after a reload the trade's own may arrive while another is being asked.
  const key = Math.floor(roll(0, 'question', question.asks) * 1e6);
  return {
    id: `ask:${company.id}:${asked}:${key}`,
    says: [question.asks],
    replies: swapped,
  };
}
