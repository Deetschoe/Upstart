/**
 * Which day it is. Three slots a day, seven days a week, and no clock on the wall.
 *
 * A career counts days from one, and day one is Monday 4 January 2027. Nothing here asks what
 * time it is outside: the date is worked out from the day's number, the same way every time.
 */

import type { DaySlot } from '@upstart/engine';

export const DAY_SLOTS: readonly DaySlot[] = Object.freeze(['morning', 'afternoon', 'evening']);
/** What `slot` counts up to. Three means that all of the day has been used. */
export const DAY_SPENT = DAY_SLOTS.length;
export const DAYS_A_WEEK = 7;
/** Four whole weeks, so that the rent is always due on a Sunday. The first is 31 January. */
export const DAYS_A_MONTH = 28;

export type Weekday =
  'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
export const WEEKDAYS: readonly Weekday[] = Object.freeze([
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]);
const MONTHS: readonly string[] = Object.freeze([
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]);

const DAY_MS = 86_400_000;
const FIRST_DAY_MS = Date.UTC(2027, 0, 4);

export function weekdayOf(day: number): Weekday {
  return WEEKDAYS[(day - 1) % DAYS_A_WEEK] ?? 'Monday';
}

/** The 4 of "Monday 4 January". */
export function dayOfMonth(day: number): number {
  return new Date(FIRST_DAY_MS + (day - 1) * DAY_MS).getUTCDate();
}

/** "Monday 4 January". */
export function dateOf(day: number): string {
  const date = new Date(FIRST_DAY_MS + (day - 1) * DAY_MS);
  return `${weekdayOf(day)} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()] ?? ''}`;
}

/** "Tue 5", for the right-hand side of a row. */
export function shortDateOf(day: number): string {
  const date = new Date(FIRST_DAY_MS + (day - 1) * DAY_MS);
  return `${weekdayOf(day).slice(0, 3)} ${date.getUTCDate()}`;
}

/** The slot by its number, or `null` once the day is spent. */
export function slotOf(slot: number): DaySlot | null {
  return DAY_SLOTS[slot] ?? null;
}

/** "Monday 4 January, morning". */
export function whenOf(day: number, slot: number): string {
  return `${dateOf(day)}, ${slotOf(slot) ?? 'night'}`;
}

/** The week a day belongs to, from one. */
export function weekOf(day: number): number {
  return Math.ceil(day / DAYS_A_WEEK);
}

/** The next day on which food is paid for, today included. */
export function nextFoodDay(day: number): number {
  return weekOf(day) * DAYS_A_WEEK;
}

/** The next day on which rent falls due, today included. */
export function nextRentDay(day: number): number {
  return Math.ceil(day / DAYS_A_MONTH) * DAYS_A_MONTH;
}
