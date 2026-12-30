/** The card at the top left: one thing to do next, and one thing worth knowing. */

import type { CareerCard, CareerTarget } from '@upstart/engine';

import { CLOSED_AT_NIGHT } from '@upstart/shared';

import {
  dateOf,
  DAY_SPENT,
  dayOfMonth,
  nextRentDay,
  slotOf,
  weekdayOf,
  whenOf,
} from './calendar.js';
import { frontOf } from './cast.js';
import { BED_FACTS } from './economy.js';
import { canFound, hoursBlocked } from './founder.js';
import { bestJob } from './hiring.js';
import { noWorkAt, shiftAt } from './jobs.js';
import { ROLES, wordsFor } from './ladder.js';
import { missing, money } from './needs.js';
import { advertised, practiceBlocked, titleOf, type PhoneContext } from './phone.js';
import { endingOf, isAtStage } from './business.js';
import { openScenes, type Scene } from './scenes.js';
import { isFreeWork, type CareerState } from './state.js';
import { rentNote } from './week.js';
import type { World } from './world.js';

interface Goal {
  readonly goal: string;
  /** What fits beside a picture of where it is. */
  readonly short: string;
  readonly target: CareerTarget | null;
}

const RENT_IS_CLOSE_DAYS = 7;

/** `lately` is what just changed, and is worth more than any other note while it is fresh. */
export function careerCard(context: PhoneContext, lately: string | null): CareerCard | null {
  const { state } = context;
  if (isFreeWork(state)) return freeWorkCard(context, lately);
  return {
    when: whenOf(state.day, state.slot),
    dollars: state.dollars,
    note: lately ?? noteFor(context),
    isNews: lately !== null,
    day: { weekday: weekdayOf(state.day), date: dayOfMonth(state.day), slot: state.slot },
    rent: {
      dollars: BED_FACTS[state.bed].rentDollars,
      inDays: nextRentDay(state.day) - state.day,
      by: dateOf(nextRentDay(state.day)),
    },
    ...goalFor(context),
  };
}

/** Nothing at all until the player has been inside somewhere. Free Roam is not about work. */
function freeWorkCard(context: PhoneContext, lately: string | null): CareerCard | null {
  const { state, world } = context;
  const best = bestJob(state);
  if (!best && state.visited.length === 0) return null;
  const been = advertised(state, world).find(
    ({ company, missing: words }) => words.length === 0 && state.visited.includes(company.id),
  );
  const first: Goal = been
    ? {
        goal: `Ask ${frontOf(been.company).name} at ${been.company.name} about work.`,
        short: `Ask ${frontOf(been.company).name}, ${been.company.name}`,
        target: at(been.company.id),
      }
    : {
        goal: 'Ask for work at a front desk. Errands are open to anybody.',
        short: 'Ask at a front desk',
        target: null,
      };
  return {
    when: best ? titleOf(world, best) : 'No job yet',
    dollars: state.dollars,
    note: lately ?? nextLock(context),
    isNews: lately !== null,
    ...(interviewGoal(context) ??
      (state.slot >= DAY_SPENT ? NIGHT : null) ??
      (best ? workGoal(context) : null) ??
      first),
  };
}

const at = (companyId: string): CareerTarget => ({ kind: 'company', companyId });
const HOME: CareerTarget = Object.freeze({ kind: 'home' });
const SLEEP: Goal = Object.freeze({ goal: 'Go home and sleep.', short: 'Sleep', target: HOME });

/** Free Roam has a clock, so its night has an end that can be named. */
const NIGHT: Goal = Object.freeze({ goal: CLOSED_AT_NIGHT, short: 'Sleep', target: HOME });

function goalFor(context: PhoneContext): Goal {
  const { state } = context;
  const interview = interviewGoal(context);
  if (interview) return interview;
  if (state.slot >= DAY_SPENT) return { ...SLEEP };
  if (Object.keys(state.jobs).length === 0) {
    // With a company of one's own, not having a job is not the first thing to solve.
    const own = state.founded && (storyGoal(context) ?? companyGoal(state));
    return own ?? firstJob(context);
  }
  // One shift, some money and a bed is a whole first day. More is up to the player.
  if (state.day === 1 && state.shifts > 0) {
    return { ...SLEEP, goal: 'Go home and sleep, or stay for another shift.' };
  }
  const story = storyGoal(context);
  if (story) return story;
  if (canFound(state)) {
    return {
      goal: 'Start your company. It is on your phone, under Jobs.',
      short: 'Start your company',
      target: null,
    };
  }
  const work = workGoal(context);
  if (work) return work;
  return practiceBlocked(state) === null
    ? { ...SLEEP, goal: 'No work now. Practise on your laptop, or go home and sleep.' }
    : { ...SLEEP, goal: 'No work now. Go home and sleep.' };
}

function interviewGoal({ state, world }: PhoneContext): Goal | null {
  const company = state.interview && world.company(state.interview.companyId);
  return company
    ? {
        goal: `${frontOf(company).name} is waiting for an answer.`,
        short: `Answer ${frontOf(company).name}`,
        target: at(company.id),
      }
    : null;
}

/** Something better that is open now, or a shift where the player works already. */
function workGoal(context: PhoneContext): Goal | null {
  const { state, world, book } = context;
  const best = bestJob(state);
  const step = advertised(state, world).find(
    ({ company, role, missing: words, interview }) =>
      (words.length === 0 || interview) &&
      ROLES[role].level > (best ? ROLES[best.role].level : 0) &&
      noHoursReason(context, company.id) === null,
  );
  if (step) {
    const { title } = wordsFor(step.company, step.role);
    const { payDollars } = ROLES[step.role];
    return {
      goal: `Ask ${frontOf(step.company).name} at ${step.company.name} about work: ${title}, ${money(payDollars)} a shift.`,
      short: `Ask ${frontOf(step.company).name}: ${title}, ${money(payDollars)}`,
      target: at(step.company.id),
    };
  }
  const [work] = Object.entries(state.jobs)
    .sort(([, a], [, b]) => ROLES[b].payDollars - ROLES[a].payDollars)
    .flatMap(([id]) => {
      const company = world.company(id);
      const shift = company && shiftAt(state, world, book, company);
      return company && shift ? [{ company, shift }] : [];
    });
  return work
    ? {
        goal: `Work a shift at ${work.company.name}.`,
        short: `Shift at ${work.company.name}`,
        target: at(work.company.id),
      }
    : null;
}

/** Closed, whoever asks. Having no desk there yet does not count. */
function noHoursReason({ state, world }: PhoneContext, companyId: string): string | null {
  const company = world.company(companyId);
  if (!company) return 'It is not there.';
  return noWorkAt({ ...state, jobs: { [companyId]: 'errands' } }, company);
}

function firstJob({ state, world }: PhoneContext): Goal {
  // Later on this is somebody who lost a job, and there may be better than where they began.
  const [opening] = advertised(state, world).filter(({ missing: words }) => words.length === 0);
  const company = state.shifts === 0 ? world.firstEmployer : (opening?.company ?? null);
  if (!company) {
    return { goal: 'Walk around and ask for work.', short: 'Ask for work', target: null };
  }
  return {
    goal: `Walk into ${company.name} and ask ${frontOf(company).name} for work.`,
    short: `Ask ${frontOf(company).name}, ${company.name}`,
    target: at(company.id),
  };
}

/** For somebody whose company is all they do, or did. `null` when it is time to look for a job. */
function companyGoal(state: CareerState): Goal | null {
  const { founded } = state;
  if (!founded) return null;
  if (isAtStage(founded, 'running')) {
    return hoursBlocked(state) === null
      ? {
          goal: `Work on ${founded.name}. It is on your phone, under Company.`,
          short: `Work on ${founded.name}`,
          target: null,
        }
      : { ...SLEEP, goal: `Enough of ${founded.name} for one week. Go home and sleep.` };
  }
  const ending = endingOf(founded);
  return ending === null || ending === 'shut'
    ? null
    : { goal: 'Nothing has to be done today.', short: 'A free day', target: null };
}

function storyGoal({ state, world, scenes }: PhoneContext): Goal | null {
  const open = openScenes(state, scenes);
  // The last scenes go ahead of what was left lying: they only open once, at the very end.
  const isLast = (scene: Scene): boolean => scene.when.stage === 'over';
  for (const scene of [...open.filter(isLast), ...open.filter((other) => !isLast(other))]) {
    const target = sceneTarget(world, scene);
    if (scene.goal !== undefined && target) {
      return { goal: scene.goal, short: scene.goalShort ?? scene.goal, target };
    }
  }
  return null;
}

function sceneTarget(world: World, { id, where, who }: Scene): CareerTarget | null {
  switch (where.at) {
    case 'company':
    case 'door': {
      const company = world.company(where.companyId) ?? world.standIn();
      return company && at(company.id);
    }
    case 'spot':
      return { kind: 'spot', id, name: world.nameOf(who), x: where.x, z: where.z };
    case 'phone':
    case 'page':
      return null;
  }
}

function noteFor(context: PhoneContext): string | null {
  const { state } = context;
  const rentIn = nextRentDay(state.day) - state.day;
  if (state.shifts === 0) return rentNote(state);
  if (rentIn <= RENT_IS_CLOSE_DAYS && state.dollars < BED_FACTS[state.bed].rentDollars) {
    return rentNote(state);
  }
  return nextLock(context) ?? (slotOf(state.slot) === 'evening' ? rentNote(state) : null);
}

/** The next kind of job that is still locked, and what it is waiting for. */
function nextLock({ state, world }: PhoneContext): string | null {
  const next = advertised(state, world).find(
    (opening) => opening.missing.length > 0 && !opening.interview,
  );
  if (!next) return null;
  const { needs } = ROLES[next.role];
  const { title } = wordsFor(next.company, next.role);
  return `Next, ${title}: ${missing(state, needs, world.nameOf)[0] ?? ''}`.trimEnd();
}
