/**
 * The phone's pages. Every row is something that is so: an hour that exists, a job somebody
 * would give, money that moved. Nothing is there to look busy.
 */

import type {
  ActionLook,
  CareerTarget,
  JobStamp,
  PhoneAction,
  PhoneJob,
  PhonePage,
  PhoneRow,
  PhoneRowLook,
  PhoneTalk,
} from '@upstart/engine';
import { CLOSED_AT_NIGHT, type CompanyRecord } from '@upstart/shared';

import {
  DAY_SPENT,
  dateOf,
  nextFoodDay,
  nextRentDay,
  shortDateOf,
  weekdayOf,
  whenOf,
} from './calendar.js';
import { frontOf, senderOf } from './cast.js';
import { BED_FACTS, betterBed, LIVING_DOLLARS, moveUpDollars } from './economy.js';
import type { FounderStage } from './founder.js';
import { bestJob, doorOf, isTurnedDown, openingsFor, type Opening } from './hiring.js';
import { noWorkAt, shiftAt, type WorkBook } from './jobs.js';
import { isLab, ROLE_IDS, ROLES, wordsFor, type RoleId } from './ladder.js';
import { lockedLook, money } from './needs.js';
import { personOf, replyBlocked, replyLabel, type Scene, type SceneReply } from './scenes.js';
import { isFreeWork, waits, type CareerState, type Message } from './state.js';
import { DISCLAIMER, sentence, type World } from './world.js';

/** Ids of what can be pressed. `career.ts` does what they say. */
export const PRACTISE = 'practise';
export const PAY_SOME = 'pay-some';
export const PAY_ALL = 'pay-all';
export const MOVE_UP = 'move-up';
export const ANSWER = 'answer:';

/** One press of the smaller button. */
export const PAY_SOME_DOLLARS = 50;

const OPENINGS_A_ROLE = 3;
const LABS_LISTED = 3;
const PLACES_ON_MAP = 20;
const LINES_IN_BANK = 14;
const DAYS_AHEAD = 6;

/** What the work is, without its name: carrying, answering, building, deciding. */
export const ROLE_ICONS: Readonly<Record<RoleId, PhoneRowLook['icon']>> = Object.freeze({
  errands: 'parcel',
  support: 'talk',
  trial: 'laptop',
  junior: 'laptop',
  senior: 'laptop',
  lead: 'star',
});

/** In a lab the work is at a bench. Carrying and answering are the same anywhere. */
export function iconFor(company: CompanyRecord, role: RoleId): PhoneRowLook['icon'] {
  const icon = ROLE_ICONS[role];
  return icon === 'laptop' && isLab(company) ? 'flask' : icon;
}

export interface PhoneContext {
  readonly state: CareerState;
  readonly world: World;
  readonly book: WorkBook;
  readonly scenes: readonly Scene[];
  readonly founder: FounderStage;
}

const company = (id: string): CareerTarget => ({ kind: 'company', companyId: id });

function row(fields: Pick<PhoneRow, 'id' | 'title' | 'text'> & Partial<PhoneRow>): PhoneRow {
  return { meta: null, unread: false, target: null, actions: [], ...fields };
}

export function phonePages(context: PhoneContext): readonly PhonePage[] {
  const { state, world, founder } = context;
  // No days, no rent and no home: there would be nothing true to put on the other pages.
  if (isFreeWork(state)) return [jobsPage(context), messagesPage(context), mapPage(context)];
  const own = founder.page(state, world);
  return [
    messagesPage(context),
    jobsPage(context),
    mapPage(context),
    bankPage(state),
    calendarPage(context),
    ...(own ? [own] : []),
  ];
}

function messagesPage({ state, world, scenes }: PhoneContext): PhonePage {
  const rows = [...state.messages].reverse().map((message) =>
    row({
      id: message.id,
      title: message.from,
      text: message.text + answerTo(message, scenes),
      meta: isFreeWork(state) ? null : shortDateOf(message.day),
      unread: !message.read || waits(message),
      target: targetOf(world, message.to),
      actions: actionsOf(state, message, scenes),
      look: { icon: 'person' },
      talk: talkOf(message, scenes),
    }),
  );
  const unread = rows.filter((one) => one.unread).length;
  return {
    app: 'messages',
    title: 'Messages',
    summary: unread === 0 ? 'All read' : `${unread} new`,
    empty: 'Nobody has this number yet.',
    unread,
    rows,
  };
}

function targetOf(world: World, to: string | null): CareerTarget | null {
  if (to === 'home') return { kind: 'home' };
  return to !== null && world.company(to) ? company(to) : null;
}

const sceneOf = ({ scene }: Message, scenes: readonly Scene[]): Scene | undefined =>
  scenes.find(({ id }) => id === scene);

function answered(message: Message, scenes: readonly Scene[]): SceneReply | undefined {
  const { answer } = message;
  return answer === null ? undefined : sceneOf(message, scenes)?.replies?.[answer];
}

/** One conversation for each person, however many different things they write about. */
function talkOf(message: Message, scenes: readonly Scene[]): PhoneTalk {
  const { from, text } = message;
  const who = senderOf(from);
  const reply = answered(message, scenes);
  const [name = from, ...where] = from.split(', ');
  return {
    id: from,
    name,
    who: who?.id ?? null,
    role: where.join(', ') || (who?.role ?? ''),
    lines: [
      { isMine: false, text },
      ...(reply ? [{ isMine: true, text: reply.say }] : []),
      ...(reply?.answer ?? []).map((said) => ({ isMine: false, text: said })),
    ],
  };
}

function answerTo(message: Message, scenes: readonly Scene[]): string {
  const reply = answered(message, scenes);
  return reply ? `\nYou: ${reply.say}\n${reply.answer.join(' ')}`.trimEnd() : '';
}

function actionsOf(
  state: CareerState,
  message: Message,
  scenes: readonly Scene[],
): readonly PhoneAction[] {
  const scene = waits(message) ? sceneOf(message, scenes) : undefined;
  return (scene?.replies ?? []).map((reply, index) => ({
    id: `${ANSWER}${message.scene}:${index}`,
    label: replyLabel(state, reply),
    blocked: replyBlocked(state, reply),
    look: replyLook(state, reply),
  }));
}

/** What an answer is known to cost before it is given. What it leads to is not. */
function replyLook(state: CareerState, { say, effects }: SceneReply): ActionLook {
  const cost = -(effects?.dollars ?? 0);
  const isLate = effects?.takesSlot === true;
  const isBlocked = replyBlocked(state, { say, answer: [], ...(effects ? { effects } : {}) });
  return {
    icon: isBlocked === null ? 'send' : 'lock',
    short: say,
    marks: [
      ...(isLate ? [{ icon: 'clock' as const }] : []),
      ...(cost > 0 ? [{ icon: 'coin' as const, text: money(cost) }] : []),
    ],
  };
}

type Step = PhoneJob['steps'][number];
const step = (icon: Step['icon'], says: string): Omit<Step, 'state'> => ({ icon, says });
/** Everything before the one at `now` is done with. */
const stepsFrom = (now: number, all: readonly Omit<Step, 'state'>[]): readonly Step[] =>
  all.map((one, at) => ({ ...one, state: at < now ? 'done' : at === now ? 'now' : 'next' }));

function ownJob(
  role: RoleId,
  where: CompanyRecord,
  closed: string | null,
  isNight: boolean,
): PhoneJob {
  const { title } = wordsFor(where, role);
  const { payDollars } = ROLES[role];
  const icon = iconFor(where, role);
  const day = [
    step('pin', `Go to ${where.name}.`),
    step(icon, `Sit down at the ${isLab(where) ? 'bench' : 'desk'} with the lamp.`),
    step('coin', `${money(payDollars)} for a good shift.`),
  ];
  return {
    companyId: where.id,
    role: title,
    icon,
    payDollars,
    stamp: 'hired',
    steps: stepsFrom(0, closed === null ? day : [step(isNight ? 'moon' : 'clock', closed), ...day]),
    ...(isNight && closed !== null ? { isNight } : {}),
  };
}

function openJob(state: CareerState, opening: Opening): PhoneJob {
  // Whoever is at the front still says yes. There is no interview, and no work before the morning.
  const isNight = state.slot >= DAY_SPENT;
  const { company: where, role, missing, interview } = opening;
  const { title } = wordsFor(where, role);
  const { payDollars } = ROLES[role];
  const isAsked = state.interview?.companyId === where.id;
  const stamp: JobStamp = isAsked
    ? 'applied'
    : interview
      ? isTurnedDown(state, where.id)
        ? 'refused'
        : 'interview'
      : missing.length > 0
        ? 'locked'
        : 'open';
  const isLocked = stamp === 'locked';
  const steps = [
    ...(isLocked ? [step('lock', missing.join(' '))] : []),
    ...(isNight && interview ? [step('moon', CLOSED_AT_NIGHT)] : []),
    step('pin', `Go to ${where.name}.`),
    step('person', `Ask ${frontOf(where).name} at the front desk.`),
    ...(interview ? [step('talk', 'An interview: two questions.')] : []),
    step('check', 'The desk is yours.'),
    ...(isNight && !interview ? [step('moon', CLOSED_AT_NIGHT)] : []),
  ];
  return {
    companyId: where.id,
    role: title,
    icon: iconFor(where, role),
    payDollars,
    stamp,
    steps: stepsFrom(isAsked ? 2 : 0, steps),
    ...(isNight ? { isNight } : {}),
  };
}

function jobsPage(context: PhoneContext): PhonePage {
  const { state, world, founder } = context;
  const start = founder.offer(state, world);
  const mine = Object.entries(state.jobs).flatMap(([id, role]) => {
    const where = world.company(id);
    if (!where) return [];
    const shift = shiftAt(state, world, context.book, where);
    const text = shift
      ? `On your ${isLab(where) ? 'bench' : 'desk'}: ${shift.title}.`
      : (noWorkAt(state, where) ?? '');
    return [
      row({
        id: `job-${id}`,
        title: `${wordsFor(where, role).title}, ${where.name}`,
        text: withDisclaimer(text, where),
        meta: money(ROLES[role].payDollars),
        target: company(id),
        look: { icon: iconFor(where, role), short: where.name },
        job: ownJob(role, where, shift ? null : noWorkAt(state, where), state.slot >= DAY_SPENT),
      }),
    ];
  });
  const rows = [
    ...(start ? [start] : []),
    ...mine,
    ...withLabs(state, world, advertised(state, world)).map((opening) =>
      openingRow(state, opening),
    ),
    // Without days it would be skill for nothing, as fast as somebody can press a button.
    ...(isFreeWork(state) ? [] : [practiceRow(state)]),
  ];
  const best = bestJob(state);
  return {
    app: 'jobs',
    title: 'Jobs',
    summary: best ? `Best so far: ${titleOf(world, best)}` : 'Looking for work',
    empty: 'Nothing today.',
    unread: 0,
    rows,
  };
}

/** The jobs worth reading about: what is open and pays as well as now, and the next one that is not. */
export function advertised(state: CareerState, world: World): readonly Opening[] {
  const best = bestJob(state);
  const level = best ? ROLES[best.role].level : 1;
  const open: Opening[] = [];
  let locked: Opening | undefined;
  for (const role of ROLE_IDS) {
    if (ROLES[role].level < level) continue;
    const openings = openingsFor(state, world, role);
    if (openings.some((one) => one.missing.length === 0 || one.interview)) {
      open.unshift(...openings.slice(0, OPENINGS_A_ROLE));
    } else {
      locked ??= openings[0];
    }
  }
  return locked ? [...open, locked] : open;
}

/** The best job there is in a lab too, so that whoever asks for one on the phone finds some. */
function withLabs(
  state: CareerState,
  world: World,
  listed: readonly Opening[],
): readonly Opening[] {
  const lacking = LABS_LISTED - listed.filter(({ company }) => isLab(company)).length;
  const roles = [...new Set(listed.map(({ role }) => role))];
  const known = new Set(listed.map(({ company }) => company.id));
  const [best = []] = roles
    .map((role) =>
      openingsFor(state, world, role).filter(
        ({ company, missing, interview }) =>
          isLab(company) && !known.has(company.id) && (missing.length === 0 || interview),
      ),
    )
    .filter((openings) => openings.length > 0);
  return [...listed, ...best.slice(0, Math.max(0, lacking))];
}

/** What the player's job is called where they have it. */
export function titleOf(
  world: World,
  { companyId, role }: { readonly companyId: string; readonly role: RoleId },
): string {
  const where = world.company(companyId);
  return (where ? wordsFor(where, role) : ROLES[role]).title;
}

function openingRow(state: CareerState, opening: Opening): PhoneRow {
  const { company: where, role, missing, interview } = opening;
  const front = frontOf(where).name;
  const text = interview
    ? `${sentence(where.line)} There is an interview first. Ask ${front} at the front desk.`
    : missing.length > 0
      ? missing.join(' ')
      : `${sentence(where.line)} Ask ${front} at the front desk.`;
  return row({
    id: `opening-${where.id}-${role}`,
    title: `${wordsFor(where, role).title}, ${where.name}`,
    text: withDisclaimer(text, where),
    meta: money(ROLES[role].payDollars),
    target: company(where.id),
    look:
      missing.length > 0 && !interview
        ? // The padlock is in the place of the picture that says which job it is.
          lockedLook(wordsFor(where, role).title, missing)
        : { icon: iconFor(where, role), short: where.name },
    job: openJob(state, opening),
  });
}

export function withDisclaimer(text: string, { kind }: CompanyRecord): string {
  return kind === 'real' ? `${text} ${DISCLAIMER}` : text;
}

function practiceRow(state: CareerState): PhoneRow {
  return row({
    id: PRACTISE,
    title: 'Practise on your laptop',
    text: 'A small program that nobody asked for. No pay, a little builder.',
    actions: [{ id: PRACTISE, label: 'Practise', blocked: practiceBlocked(state) }],
    look: { icon: 'laptop', short: 'Practise' },
  });
}

export function practiceBlocked(state: CareerState): string | null {
  if (state.slot >= DAY_SPENT) return 'The day is used up. Sleep first.';
  if (BED_FACTS[state.bed].practice === 0) return 'Not on the couch. It needs a table.';
  return null;
}

function mapPage({ state, world }: PhoneContext): PhonePage {
  const listed = world.companies
    .filter(
      ({ id, kind, tier }) =>
        kind === 'invented' ||
        tier !== 'standard' ||
        Object.hasOwn(state.jobs, id) ||
        state.visited.includes(id),
    )
    .map((where) => ({ where, first: placeOrder(state, where) }))
    .sort((a, b) => a.first - b.first)
    .slice(0, PLACES_ON_MAP);
  return {
    app: 'map',
    title: 'Map',
    summary: `${listed.filter(({ where }) => doorOf(state, where, world.nameOf).open).length} open to you`,
    empty: 'Nothing on it.',
    unread: 0,
    rows: [
      row({
        id: 'place-home',
        title: 'Home',
        // Nobody pays rent in Free Roam, so there is nothing to say about the bed there.
        text: isFreeWork(state) ? 'Valencia Street, third floor.' : BED_FACTS[state.bed].line,
        target: { kind: 'home' },
        look: { icon: 'rent' },
      }),
      ...listed.map(({ where }) => {
        const door = doorOf(state, where, world.nameOf);
        return row({
          id: `place-${where.id}`,
          title: where.name,
          text: withDisclaimer(door.open ? sentence(where.line) : door.missing.join(' '), where),
          meta: door.open ? (Object.hasOwn(state.jobs, where.id) ? 'work' : null) : 'locked',
          target: company(where.id),
          look: door.open
            ? { icon: Object.hasOwn(state.jobs, where.id) ? 'work' : 'pin' }
            : lockedLook(where.name, door.missing),
        });
      }),
    ],
  };
}

/** Work first, then where the player has been, then the rest as it comes. */
function placeOrder(state: CareerState, { id, kind }: CompanyRecord): number {
  if (Object.hasOwn(state.jobs, id)) return 0;
  if (state.visited.includes(id)) return 1;
  return kind === 'invented' ? 2 : 3;
}

function bankPage(state: CareerState): PhonePage {
  const bed = BED_FACTS[state.bed];
  const rentDay = nextRentDay(state.day);
  const rows = [
    row({
      id: 'bank-rent',
      title: 'Rent',
      text: `For ${bed.name}. Due when you go to bed on ${dateOf(rentDay)}.`,
      meta: money(-bed.rentDollars),
      look: {
        icon: 'rent',
        short: shortDateOf(rentDay),
        bar: { has: Math.max(0, state.dollars), of: bed.rentDollars },
      },
    }),
    row({
      id: 'bank-food',
      title: 'Food',
      text: 'For a week. Due when you go to bed on Sunday.',
      meta: money(-LIVING_DOLLARS),
      look: {
        icon: 'cafe',
        short: 'Sunday',
        bar: { has: Math.max(0, state.dollars), of: LIVING_DOLLARS },
      },
    }),
  ];
  if (state.owed > 0) {
    const broke = state.dollars <= 0 ? 'There is nothing in the account.' : null;
    rows.push(
      row({
        id: 'bank-owed',
        title: 'What you owe',
        text: 'A quarter of every pay goes towards it. More is welcome.',
        meta: money(-state.owed),
        look: { icon: 'bank', short: 'Owed' },
        actions: [
          {
            id: PAY_SOME,
            label: `Pay ${money(Math.min(PAY_SOME_DOLLARS, state.owed))}`,
            blocked: broke,
          },
          {
            id: PAY_ALL,
            label: 'Pay all of it',
            blocked:
              state.dollars < state.owed
                ? `You have ${money(state.dollars)} of ${money(state.owed)}.`
                : null,
          },
        ],
      }),
    );
  }
  const next = betterBed(state.bed);
  if (next) {
    rows.push(
      row({
        id: 'bank-bed',
        title: `Move to ${BED_FACTS[next].name}`,
        text: `${BED_FACTS[next].line} ${money(BED_FACTS[next].rentDollars)} a month, the difference up front.`,
        meta: money(-moveUpDollars(state.bed)),
        look: { icon: 'bed', short: 'Better room' },
        actions: [{ id: MOVE_UP, label: 'Move', blocked: moveBlocked(state) }],
      }),
    );
  }
  return {
    app: 'bank',
    title: 'Bank',
    summary:
      state.owed > 0
        ? `${money(state.dollars)}, and ${money(state.owed)} owed`
        : money(state.dollars),
    empty: 'Nothing has moved yet.',
    unread: 0,
    rows: [
      ...rows,
      ...state.ledger
        .map((line, index) =>
          row({
            id: `ledger-${index}`,
            title: line.text,
            text: dateOf(line.day),
            meta: line.dollars > 0 ? `+${money(line.dollars)}` : money(line.dollars),
            look: { icon: 'coin' },
          }),
        )
        .reverse()
        .slice(0, LINES_IN_BANK),
    ],
  };
}

export function moveBlocked(state: CareerState): string | null {
  if (state.owed > 0) return `First what you owe: ${money(state.owed)}.`;
  const cost = moveUpDollars(state.bed);
  return state.dollars < cost ? `Costs ${money(cost)}. You have ${money(state.dollars)}.` : null;
}

function calendarPage({ state, scenes }: PhoneContext): PhonePage {
  const [rentDay, foodDay] = [nextRentDay(state.day), nextFoodDay(state.day)];
  const { rentDollars } = BED_FACTS[state.bed];
  const appointments = Object.entries(state.coming).flatMap(([id, day]) => {
    const scene = scenes.find((one) => one.id === id);
    return scene?.goal !== undefined && day > state.day
      ? [{ day, text: `${personOf(scene).name} is expecting you.` }]
      : [];
  });
  const days = Array.from({ length: DAYS_AHEAD + 1 }, (_, index) => state.day + index);
  return {
    app: 'calendar',
    title: 'Calendar',
    summary: whenOf(state.day, state.slot),
    empty: 'Nothing planned.',
    unread: 0,
    rows: days.map((day) => {
      const isRent = day === rentDay;
      const isFood = day === foodDay;
      const things = [
        ...(day === state.day ? [slotsLeft(state.slot)] : []),
        ...appointments.filter((one) => one.day === day).map(({ text }) => text),
        ...(isRent ? [`Rent, ${money(rentDollars)}.`] : []),
        ...(isFood ? [`Food, ${money(LIVING_DOLLARS)}.`] : []),
      ];
      const isExpected = appointments.some((one) => one.day === day);
      const weekend = weekdayOf(day) === 'Saturday' || weekdayOf(day) === 'Sunday';
      return row({
        id: `day-${day}`,
        title: dateOf(day),
        text: things.join(' ') || (weekend ? 'Most offices are closed.' : 'Nothing planned.'),
        meta:
          isRent || isFood
            ? money(-(isRent ? rentDollars : 0) - (isFood ? LIVING_DOLLARS : 0))
            : day === state.day
              ? 'today'
              : null,
        look: {
          icon: isRent ? 'rent' : isExpected ? 'person' : day === state.day ? 'pin' : 'calendar',
          short: shortDateOf(day),
          ...(day === state.day
            ? // Filled in as they are used up, like the holes in the card's stub.
              { bar: { has: Math.min(DAY_SPENT, state.slot), of: DAY_SPENT } }
            : {}),
        },
      });
    }),
  };
}

function slotsLeft(slot: number): string {
  const left = DAY_SPENT - slot;
  if (left === 0) return 'All used up. Time to sleep.';
  return left === 1
    ? 'The evening is left.'
    : left === 2
      ? 'Two parts of the day left.'
      : 'All of the day is left.';
}
