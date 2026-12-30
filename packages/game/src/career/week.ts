/** Going to bed: the day turns, every seventh night the food is paid for, and every fourth of those the rent. */

import { dateOf, DAYS_A_WEEK, nextRentDay, weekdayOf, weekOf } from './calendar.js';
import { CAST } from './cast.js';
import { BED_FACTS, LIVING_DOLLARS, settleWeek } from './economy.js';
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
  const warning = rentWarning(next);
  return warning === null
    ? next
    : withMessage(next, { from: CAST.dolores.name, text: warning, to: 'home' });
}

/** A week ahead and on the day itself, to whoever cannot pay. Less is a trap, more is nagging. */
function rentWarning({ day, bed, dollars }: CareerState): string | null {
  const { rentDollars } = BED_FACTS[bed];
  if (dollars >= rentDollars) return null;
  switch (nextRentDay(day) - day) {
    case 0:
      return `It's Sunday. ${money(rentDollars)} tonight or you are out of the room, and I hear you have ${money(dollars)}. I hear everything, the walls are thin.`;
    case DAYS_A_WEEK:
      return `The rent is next Sunday. ${money(rentDollars)}. You have a week and ${money(dollars)}.`;
    default:
      return null;
  }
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
    `The room is yours until ${dateOf(nextRentDay(state.day))}. By then it is ${money(BED_FACTS[state.bed].rentDollars)}, or you are out. Food is ${money(LIVING_DOLLARS)} every Sunday.`,
  ];
}

function payWeek(state: CareerState, isInCell: boolean): CareerState {
  const bill = settleWeek(state, state.day === nextRentDay(state.day));
  const earned = earnedSince(state, state.day - DAYS_A_WEEK + 1);
  const home = state.home + (bill.short > 0 ? SHORT_HOME : PAID_HOME);
  const paid: CareerState = {
    ...withMoney(state, -bill.paid, bill.rent > 0 ? 'Rent and food' : 'Food'),
    owed: bill.owed,
    bed: bill.bed,
    home: Math.min(HIGHEST_REPUTATION, Math.max(LOWEST_REPUTATION, home)),
  };
  const lines = [
    bill.rent > 0
      ? `You made ${money(earned)} this week. Rent was ${money(bill.rent)} and food ${money(bill.living)}.`
      : `You made ${money(earned)}. Food was ${money(bill.living)}.`,
  ];
  if (bill.short > 0) {
    lines.push(`You were ${money(bill.short)} short. Dolores wrote it on the fridge.`);
    if (bill.isPutOut) {
      lines.push(
        bill.bed === state.bed
          ? 'There is nowhere to put you out to from the couch, so it is still yours.'
          : `You are out of the room. Your things are on ${BED_FACTS[bill.bed].name}. ${BED_FACTS[bill.bed].line}`,
      );
    }
    lines.push(
      bill.isPutOut && bill.bed !== state.bed
        ? 'A quarter of every pay goes towards it. Once it is paid you may have a room again.'
        : 'A quarter of every pay goes towards it.',
    );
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

/** "Rent, $1,000, on Sunday 31 January." While it is close, or while it is not covered. */
export function rentNote(state: CareerState): string {
  const due = nextRentDay(state.day);
  const when = due === state.day ? 'tonight' : `on ${dateOf(due)}`;
  return `Rent, ${money(BED_FACTS[state.bed].rentDollars)}, ${when}.`;
}
