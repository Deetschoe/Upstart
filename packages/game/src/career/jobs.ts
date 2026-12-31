/**
 * Which shift is waiting at which desk, and what comes of having worked it.
 *
 * An offer is worked out from the save, never rolled: the same morning at the same desk always
 * has the same shift on it, however often somebody looks. Work that has not been done yet comes
 * first, so the first shifts of each kind are all different, as many as there are templates.
 */

import type { CourierDrop, WorkFeedback, WorkJob, WorkKind, WorkResult } from '@upstart/engine';
import type { CompanyRecord } from '@upstart/shared';

import { frontOf } from './cast.js';
import { pick, roll, shuffled } from './chance.js';
import { payFor, takePay } from './economy.js';
import { closedNow } from './hiring.js';
import { isLab, ROLE_IDS, ROLES, wordsFor, type RoleId } from './ladder.js';
import { isMet, money } from './needs.js';
import {
  afterShift,
  changed,
  LETS_GO_AT,
  reputationFor,
  SECOND_CHANCE,
  standingWith,
} from './reputation.js';
import {
  GOOD_SCORE,
  GREAT_SCORE,
  learned,
  pointsFor,
  skillChanges,
  SKILL_OF_WORK,
} from './skills.js';
import { spendSlot, withMessage, withMoney, type CareerState } from './state.js';
import type { TradeText } from './work/trade-text.js';
import type {
  CourierDropTemplate,
  CourierTemplate,
  TemplateOf,
  WorkTemplate,
} from './work/types.js';
import { sentence, type World } from './world.js';

type Shifts = { readonly [Kind in WorkKind]: readonly TemplateOf[Kind][] };
/** Everything there is to do, by kind, and what there is instead where the desks are benches. */
export type WorkBook = Shifts & {
  readonly lab?: Shifts;
  /** What a company's own trade has to give, once that has been fetched. */
  readonly trade?: (company: CompanyRecord) => TradeText | null;
};

/** The text of the trade a company is in. A bench has work of its own, whatever is on the sign. */
export const tradeAt = (book: WorkBook, company: CompanyRecord): TradeText | null =>
  isLab(company) ? null : (book.trade?.(company) ?? null);

/** How far from the employer a delivery may go, and how near it had better not be. */
export const FURTHEST_DROP_M = 900;
const NEAREST_DROP_M = 25;
/** Drops are dealt from this many of the nearest doors: a round is a walk, not an expedition. */
const DROP_CHOICES = 6;
/** Every so many shifts of one kind, the next level of it is on the desk. */
const SHIFTS_A_LEVEL = 3;

/** The shift waiting at the player's desk here, or `null` when there is none now. */
export function shiftAt(
  state: CareerState,
  world: World,
  book: WorkBook,
  company: CompanyRecord,
): WorkJob | null {
  const roleId = state.jobs[company.id];
  if (roleId === undefined || noWorkAt(state, company) !== null) return null;
  const role = ROLES[roleId];
  const kind = role.work[state.shifts % role.work.length] ?? 'courier';
  const templates: readonly WorkTemplate[] = (isLab(company) ? (book.lab ?? book) : book)[kind];
  const trade = tradeAt(book, company);
  const own: readonly WorkTemplate[] = trade?.[kind] ?? [];
  const template = nextTemplate(state, templates, own, kind, role.level);
  if (!template) return null;
  const base = {
    shiftId: `${state.shifts + 1}-${company.id}-${template.id}`,
    companyId: company.id,
    title: template.title,
    brief: own.includes(template) ? `${template.brief} ${needOf(trade, company)}` : template.brief,
    payDollars: role.payDollars,
  };
  if ('cards' in template) {
    const { client, batteryS, cardS, cards, shipped } = template;
    return { ...base, kind: 'review', client, batteryS, cardS, cards, shipped };
  }
  if ('tickets' in template) {
    const { timeS, patienceS, tickets } = template;
    return { ...base, kind: 'support', timeS, patienceS, tickets };
  }
  return {
    ...base,
    kind: 'courier',
    timeS: template.timeS,
    drops: dropsFor(state, world, company, template),
  };
}

/** What this company in particular wants it for. The record says who it is all for, at the least. */
function needOf(trade: TradeText | null, company: CompanyRecord): string {
  return trade?.needs.get(company.id) ?? sentence(`It is for ${company.audience}`);
}

/** Why nobody has work for the player here now, or `null`. */
export function noWorkAt(state: CareerState, company: CompanyRecord): string | null {
  const closed = closedNow(state, company);
  if (closed !== null) return closed;
  return Object.hasOwn(state.jobs, company.id)
    ? null
    : `None of these ${isLab(company) ? 'benches' : 'desks'} is yours. Ask ${frontOf(company).name} at the front.`;
}

/** So many different shifts there are at every level before one comes round again. */
const DIFFERENT_SHIFTS = 5;

/**
 * New before old, the company's own trade before anything else that is as new, and as close to the
 * player's level as there is. Harder ones are for whoever gets that far, and only come early where
 * there would be fewer than five to go round.
 */
function nextTemplate(
  state: CareerState,
  all: readonly WorkTemplate[],
  own: readonly WorkTemplate[],
  kind: WorkKind,
  roleLevel: number,
): WorkTemplate | null {
  const level = Math.min(
    5,
    Math.max(roleLevel, 1 + Math.floor(state.kinds[kind] / SHIFTS_A_LEVEL)),
  );
  let hardest = level;
  const within = (): readonly WorkTemplate[] => all.filter((one) => one.level <= hardest);
  while (hardest < 5 && within().length < DIFFERENT_SHIFTS) hardest += 1;
  const templates = [...own.filter((one) => one.level <= hardest), ...within()];
  const other = (template: WorkTemplate): number => (own.includes(template) ? 0 : 1);
  const reach = (template: WorkTemplate): number =>
    template.level > level ? 10 + template.level - level : level - template.level;
  const [first, ...rest] = templates;
  if (!first) return null;
  return rest.reduce((best, template) => {
    const order =
      (state.work[template.id] ?? 0) - (state.work[best.id] ?? 0) ||
      other(template) - other(best) ||
      reach(template) - reach(best) ||
      roll(state.seed, 'work', template.id) - roll(state.seed, 'work', best.id);
    return order < 0 ? template : best;
  }, first);
}

/** Turns "to a client" into a door. No door twice in one round, as far as there are doors. */
function dropsFor(
  state: CareerState,
  world: World,
  company: CompanyRecord,
  template: CourierTemplate,
): readonly CourierDrop[] {
  const inReach = ({ m }: { readonly m: number }): boolean =>
    m >= NEAREST_DROP_M && m <= FURTHEST_DROP_M;
  const key = [state.shifts, company.id, template.id] as const;
  const clients = shuffled(
    world.near(company).filter(inReach).slice(0, DROP_CHOICES),
    state.seed,
    'client',
    ...key,
  );
  const doors = shuffled(
    world.buildingsNear(company).filter(inReach).slice(0, DROP_CHOICES),
    state.seed,
    'door',
    ...key,
  );
  const used = new Set<string>();
  const home: CourierDrop['target'] = { kind: 'company', companyId: company.id };

  const targetOf = ({ to }: CourierDropTemplate): CourierDrop['target'] => {
    if (to === 'home-office') return home;
    const client =
      to === 'client' ? clients.find(({ it }) => !used.has(it.buildingId))?.it : undefined;
    if (client) {
      used.add(client.buildingId);
      return { kind: 'company', companyId: client.id };
    }
    // No company close by, or none left: any front desk will sign for a parcel.
    const door = (doors.find(({ it }) => !used.has(it.id)) ?? doors[0])?.it;
    if (!door) return home;
    used.add(door.id);
    return { kind: 'spot', id: door.id, name: door.name, x: door.door.x, z: door.door.z };
  };

  return template.drops.map((drop, index) => ({
    id: `drop-${index + 1}`,
    item: drop.item,
    todo: drop.todo,
    target: targetOf(drop),
  }));
}

/** Which template a shift was made from. */
function templateIdOf(job: WorkJob): string {
  const [number = ''] = job.shiftId.split('-', 1);
  return job.shiftId.slice(number.length + 1 + job.companyId.length + 1);
}

export interface Settled {
  readonly state: CareerState;
  readonly feedback: WorkFeedback;
}

/** Pays for a shift and lets everybody who saw it have their opinion. */
export function settleShift(
  before: CareerState,
  world: World,
  job: WorkJob,
  result: WorkResult,
  trade: TradeText | null = null,
): Settled {
  const score = Number.isFinite(result.score) ? Math.min(1, Math.max(0, result.score)) : 0;
  const good = result.finished && score >= GOOD_SCORE;
  const company = world.company(job.companyId);
  const roleId = before.jobs[job.companyId] ?? 'errands';
  const name = company?.name ?? world.nameOf(job.companyId);
  const pay = payFor(job.payDollars, score, result.finished);
  const { toDebt, owed } = takePay(before, pay);

  let state = withMoney(
    before,
    pay,
    `${(company ? wordsFor(company, roleId) : ROLES[roleId]).title}, ${name}`,
  );
  if (toDebt > 0) state = withMoney({ ...state, owed }, -toDebt, 'Towards what you owe');
  const skill = SKILL_OF_WORK[job.kind];
  const by = reputationFor(score, result.finished);
  state = {
    ...state,
    skills: learned(state.skills, skill, pointsFor(score, result.finished)),
    companies: afterShift(state.companies, job.companyId, by, company?.kind === 'real'),
    people: company ? changed(state.people, frontOf(company).key, by) : state.people,
    shifts: state.shifts + 1,
    good: state.good + (good ? 1 : 0),
    goodBy: good ? { ...state.goodBy, [roleId]: (state.goodBy[roleId] ?? 0) + 1 } : state.goodBy,
    kinds: { ...state.kinds, [job.kind]: state.kinds[job.kind] + 1 },
    work: { ...state.work, [templateIdOf(job)]: state.shifts + 1 },
  };
  const changes = [...skillChanges(before.skills, state.skills)];
  const trust =
    standingWith(state.companies, job.companyId) - standingWith(before.companies, job.companyId);
  if (trust !== 0) changes.push(`${name} trusts you ${trust > 0 ? 'more' : 'less'}`);
  if (toDebt > 0) changes.push(`${money(toDebt)} went to what you owe`);

  if (company?.kind === 'invented' && standingWith(state.companies, job.companyId) <= LETS_GO_AT) {
    const { [job.companyId]: _, ...jobs } = state.jobs;
    state = {
      ...state,
      jobs,
      companies: { ...state.companies, [job.companyId]: SECOND_CHANCE },
    };
    changes.push(`${name} gave your desk to somebody else`);
    state = withMessage(state, {
      from: frontOf(company).name,
      text: "We'll leave it there for now. Come by when you want to try again. I mean that.",
      to: company.id,
    });
  }
  for (const opened of newlyOpen(before, state)) {
    changes.push(
      `${ROLES[opened].title} is open to you: ${money(ROLES[opened].payDollars)} a shift`,
    );
  }
  return {
    state: spendSlot(state),
    feedback: {
      paidDollars: pay,
      says:
        (good && tradeSays(before, job, trade)) || whatCameOfIt(before, world, job, result, score),
      changes,
    },
  };
}

/** Kinds of job whose lock went while nobody was looking. */
export function newlyOpen(before: CareerState, after: CareerState): readonly RoleId[] {
  return ROLE_IDS.filter((id) => !isMet(before, ROLES[id].needs) && isMet(after, ROLES[id].needs));
}

/** Something that can be said in the singular: "nine soups is there" is not how they talk. */
const oneThing = (drops: readonly { readonly item: string }[]): string =>
  drops.find(({ item }) => /^(an?|one) /.test(item))?.item.split(',')[0] ?? 'the parcel';

/** Every other good shift is remembered the way they would in that trade. */
function tradeSays(state: CareerState, job: WorkJob, trade: TradeText | null): string {
  const isOwn = trade?.[job.kind].some(({ id }) => id === templateIdOf(job)) === true;
  if (!isOwn || state.kinds[job.kind] % 2 === 1) return '';
  const line = pick(trade.after[job.kind], state.seed, 'after', job.shiftId) ?? '';
  const asked =
    job.kind === 'support' ? pick(job.tickets, state.seed, 'ticket', job.shiftId) : null;
  const who = job.kind === 'review' ? job.client : (asked?.from.split(',')[0] ?? 'Somebody');
  const what = job.kind === 'courier' ? oneThing(job.drops) : job.title;
  const count = job.kind === 'support' ? job.tickets.length : 1;
  return upper(
    line.replace('{who}', who).replace('{what}', what).replace('{count}', String(count)),
  );
}

/**
 * What it meant for the people it was done for, by name. The panel has already said how many of
 * how many, so this does not count again; it only picks up what stood out.
 */
function whatCameOfIt(
  state: CareerState,
  world: World,
  job: WorkJob,
  { finished, detail }: WorkResult,
  score: number,
): string {
  const one = (lines: readonly string[]): string =>
    pick(lines, state.seed, 'after', job.shiftId) ?? '';
  switch (job.kind) {
    case 'courier': {
      // Bringing something back to the office is nobody's good deed, if there was another door.
      const drop =
        job.drops
          .filter(({ target }) => target.kind !== 'company' || target.companyId !== job.companyId)
          .at(-1) ?? job.drops.at(-1);
      const item = drop?.item ?? 'the last parcel';
      const place = drop ? placeName(world, drop) : 'the last door';
      if (!finished) return one([`Somebody else is out with ${item} now.`]);
      if (score >= GREAT_SCORE) {
        return one([
          `${place} rang to say thank you for ${item}. Nobody ever rings to say thank you.`,
          `${upper(item)}, right place, right way up.`,
          `${place} has ${item}, and time left to look at it.`,
        ]);
      }
      return score >= GOOD_SCORE
        ? one([
            `One stop had to wait a little. ${place} is on the list of people who did not mind.`,
            'A few minutes over. The list has ticks on it, which is what a list wants.',
          ])
        : one([
            'The rest goes out again tomorrow, with a note that says sorry.',
            'Part of it is still on the shelf by the door. The shelf is used to it.',
          ]);
    }
    case 'support': {
      // Some sign with the hour or the weather as well: "Theo, 3:41 pm".
      const sender = pick(job.tickets, state.seed, 'ticket', job.shiftId)?.from;
      const from = sender?.split(',')[0] ?? 'Somebody';
      const count = job.tickets.length;
      const hasLost = detail.includes('gave up');
      if (!finished) return `${count} people wrote in, and somebody else has the queue now.`;
      if (score >= GREAT_SCORE) {
        return one([
          `${from} wrote back just to say it worked.`,
          `${count} people wrote in, and ${from} used the word "lovely".`,
        ]);
      }
      if (hasLost && score >= GOOD_SCORE) {
        return 'The rest got a proper answer. Whoever gave up will write again, in capitals.';
      }
      return score >= GOOD_SCORE
        ? one([
            `${count} people wrote in. Most of them can get on with their day.`,
            `Of ${count} people, one or two will write again. That is a normal number.`,
          ])
        : one([
            `${count} people wrote in. Some of them are still typing.`,
            `The queue of ${count} is mostly still a queue.`,
          ]);
    }
    case 'review': {
      if (!finished) return `${job.client} gets the rest of it from somebody else.`;
      if (detail.includes('battery')) {
        return `${job.client} got the first part of it. Bring the charger next time.`;
      }
      if (score >= GREAT_SCORE) {
        return one([
          `${job.client} shipped it and had a quiet evening.`,
          `${job.client} asked who read it this time.`,
        ]);
      }
      return score >= GOOD_SCORE
        ? one([
            `${job.client} found one more thing after you. Only one.`,
            `${job.client} shipped it, and is watching it a little.`,
          ])
        : one([
            `${job.client} took it back out again an hour later.`,
            `${job.client} has questions. They are good questions.`,
          ]);
    }
  }
}

function placeName(world: World, { target }: CourierDrop): string {
  if (target.kind === 'company') return world.nameOf(target.companyId);
  return target.kind === 'spot' ? target.name : 'The house';
}

function upper(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
