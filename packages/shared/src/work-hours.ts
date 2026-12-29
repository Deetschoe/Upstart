/**
 * The hours in which work can be begun. The rules ask it before they hand out a shift, and the
 * engine before it opens a laptop or lights an office, so there is one place that says it.
 *
 * It is only about beginning. What was begun at five to twelve is finished and paid for.
 */

export const WORK_OPENS_HOUR = 8;
/** The end of the day itself. */
export const WORK_CLOSES_HOUR = 24;

const MINUTES_PER_DAY = 1440;

/** @param minutes Minutes past midnight on the clock in the city. Whole days are taken off. */
export function isWorkHour(minutes: number): boolean {
  const hour = (((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY) / 60;
  return hour >= WORK_OPENS_HOUR && hour < WORK_CLOSES_HOUR;
}

/** The one line there is about it. */
export const CLOSED_AT_NIGHT = `Closed for the night. Opens at ${WORK_OPENS_HOUR}.`;
