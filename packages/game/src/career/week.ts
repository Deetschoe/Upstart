/** Going to bed: the day turns, and every seventh night the week is paid for. */

import { dateOf, DAYS_A_WEEK, nextRentDay, weekdayOf, weekOf } from './calendar.js';
import { CAST } from './cast.js';
import { BED_FACTS, settleWeek, weekDollars } from './economy.js';
import type { FounderStage } from './founder.js';
import { money } from './needs.js';
import { HIGHEST_REPUTATION, LOWEST_REPUTATION } from './reputation.js';
import { withMessage, withMoney, withNotice, type CareerState } from './state.js';
import type { World } from './world.js';

/** Money that was the player's before. Nobody made it. */
export const GIVEN_BACK = 'Given back';

/** What the house thinks of a week that was paid, and of one that was not. */
const PAID_HOME = 1;
const SHORT_HOME = -2;

/** @param isInCell Somebody else said good night. What is to be read is read in the street. */
export function sleepOn(
  state: CareerState,
  world: World,
  founder: FounderStage,
  isInCell = false,
): CareerState {
  const { day } = state;
  let next = founder.endDay(state, world);
  if (day % DAYS_A_WEEK === 0) {
    next = founder.endWeek(payWeek(next, isInCell), world);
  } else if (day === 1 && !isInCell) {
    next = withNotice(next, {
      title: 'Monday is over',
      lines: firstNight(state),
      button: 'Good morning',
    });
  }
  next = { ...next, day: day + 1, slot: 0, interview: null };
  // One day's warning. Less is a trap, more is nagging.
  const due = weekDollars(next.bed);
  if (next.day === nextRentDay(next.day) && next.dollars < due) {
    next = withMessage(next, {
      from: CAST.dolores.name,
      text: `It's Sunday. ${money(due)} tonight, and I hear you have ${money(next.dollars)}. I hear everything, the walls are thin.`,
      to: 'home',
    });
  }
  return next;
}

function earnedSince(state: CareerState, day: number): number {
  return state.ledger
    .filter((line) => line.day >= day && line.dollars > 0 && line.text !== GIVEN_BACK)
    .reduce((sum, { dollars }) => sum + dollars, 0);
}

function firstNight(state: CareerState): readonly string[] {
  const earned = earnedSince(state, 1);
  return [
    earned > 0
      ? `You made ${money(earned)} today, in a city where you know hardly anybody.`
      : 'You did not find work today. The city did not seem to mind.',
    `The room is yours until Sunday. Then it is ${money(weekDollars(state.bed))}, with food.`,
  ];
}

function payWeek(state: CareerState, isInCell: boolean): CareerState {
  const bill = settleWeek(state);
  const earned = earnedSince(state, state.day - DAYS_A_WEEK + 1);
  const home = state.home + (bill.short > 0 ? SHORT_HOME : PAID_HOME);
  const paid: CareerState = {
    ...withMoney(state, -bill.paid, 'Rent and food'),
    owed: bill.owed,
    bed: bill.bed,
    home: Math.min(HIGHEST_REPUTATION, Math.max(LOWEST_REPUTATION, home)),
  };
  const lines = [
    `You made ${money(earned)}. Rent was ${money(bill.rent)} and food ${money(bill.living)}.`,
  ];
  if (bill.short > 0) {
    lines.push(`You were ${money(bill.short)} short. Dolores wrote it on the fridge.`);
    lines.push(
      bill.bed === state.bed
        ? 'There is no smaller bed than this one, so it is still yours.'
        : `Your things are somewhere else now: ${BED_FACTS[bill.bed].name}. ${BED_FACTS[bill.bed].line}`,
    );
    lines.push('It costs less there. A quarter of every pay goes towards the rest.');
  } else {
    lines.push(
      `${money(bill.dollars)} left${bill.owed > 0 ? `, and ${money(bill.owed)} owed` : ''}.`,
    );
  }
  const title = `Week ${weekOf(state.day)}`;
  return withNotice(paid, isInCell ? { title, lines } : { title, lines, button: 'Good morning' });
}

/** For the prompt at the bed. */
export function sleepPromptOf({ day, slot }: CareerState): string {
  return `to end ${weekdayOf(day)}${slot < 2 ? ' early' : ''}`;
}

/** "Rent and food, $500, on Sunday 10 January." While it is close, or while it is not covered. */
export function rentNote(state: CareerState): string {
  const due = nextRentDay(state.day);
  const when = due === state.day ? 'tonight' : `on ${dateOf(due)}`;
  return `Rent and food, ${money(weekDollars(state.bed))}, ${when}.`;
}
