/**
 * What a week costs, and what happens when it cannot be paid.
 *
 * Money is whole dollars and never below nothing. What is missing is owed instead, the room gets
 * worse and cheaper, and a quarter of every pay goes towards it. The way down is short and has a
 * floor; the way up is always open. None of it ends the career.
 */

export const STARTING_CASH = 240;
export const LIVING_DOLLARS = 150;

export const BEDS = Object.freeze(['bay', 'room', 'bunk', 'couch'] as const);
export type Bed = (typeof BEDS)[number];

export interface BedFacts {
  readonly name: string;
  readonly rentDollars: number;
  /** What an evening of practice there is worth, of a whole one. */
  readonly practice: number;
  readonly line: string;
  /** How the room is drawn. */
  readonly looks: 'good' | 'plain' | 'bad';
}

/**
 * The couch costs so little that two bad shifts a week cover it: somebody who keeps turning up
 * gets out of debt whatever their scores are.
 */
export const BED_FACTS: Readonly<Record<Bed, BedFacts>> = Object.freeze({
  bay: {
    name: 'the whole flat',
    rentDollars: 550,
    practice: 1.5,
    line: 'A bay window, a bath with a view and a table. The table is only a table.',
    looks: 'good',
  },
  room: {
    name: 'your own room',
    rentDollars: 350,
    practice: 1,
    line: 'A bed, a bay window and a desk that is also the wardrobe.',
    looks: 'plain',
  },
  bunk: {
    name: 'a bunk in the front room',
    rentDollars: 180,
    practice: 0.5,
    line: 'Four bunks, three alarms. Practice counts half.',
    looks: 'bad',
  },
  couch: {
    name: 'the couch by the window',
    rentDollars: 70,
    practice: 0,
    line: 'It is a short couch. There is nowhere to practise.',
    looks: 'bad',
  },
});

/** Of every pay, for as long as anything is owed. */
export const DEBT_SHARE = 0.25;

export interface Purse {
  readonly dollars: number;
  readonly owed: number;
  readonly bed: Bed;
}

export function weekDollars(bed: Bed): number {
  return BED_FACTS[bed].rentDollars + LIVING_DOLLARS;
}

export interface WeekBill extends Purse {
  readonly rent: number;
  readonly living: number;
  readonly paid: number;
  readonly short: number;
}

/** The end of a week. Food first, then rent, then whatever is left over goes on the slate. */
export function settleWeek(purse: Purse): WeekBill {
  const rent = BED_FACTS[purse.bed].rentDollars;
  const due = rent + LIVING_DOLLARS;
  const paid = Math.max(0, Math.min(due, purse.dollars));
  const short = due - paid;
  return {
    rent,
    living: LIVING_DOLLARS,
    paid,
    short,
    dollars: purse.dollars - paid,
    owed: purse.owed + short,
    bed: short > 0 ? worse(purse.bed) : purse.bed,
  };
}

function worse(bed: Bed): Bed {
  return BEDS[Math.min(BEDS.length - 1, BEDS.indexOf(bed) + 1)] ?? bed;
}

export function betterBed(bed: Bed): Bed | null {
  return BEDS[BEDS.indexOf(bed) - 1] ?? null;
}

/** Pay comes in, and the slate takes its share. */
export function takePay(purse: Purse, dollars: number): Purse & { readonly toDebt: number } {
  const toDebt = Math.min(purse.owed, Math.round(dollars * DEBT_SHARE));
  return {
    bed: purse.bed,
    dollars: purse.dollars + dollars - toDebt,
    owed: purse.owed - toDebt,
    toDebt,
  };
}

/** Pays off what there is money for, up to `dollars`. */
export function payDebt(purse: Purse, dollars = purse.owed): Purse & { readonly paid: number } {
  const paid = Math.max(0, Math.min(purse.owed, purse.dollars, Math.floor(dollars)));
  return { bed: purse.bed, dollars: purse.dollars - paid, owed: purse.owed - paid, paid };
}

/** What moving up costs today: the difference in rent, in advance. */
export function moveUpDollars(bed: Bed): number {
  const next = betterBed(bed);
  return next ? BED_FACTS[next].rentDollars - BED_FACTS[bed].rentDollars : 0;
}

/** The least anybody goes home with, of a whole shift's pay. They were there, after all. */
const PAY_FLOOR = 0.35;
/** Of that, for a shift walked out of. */
const WALKED_OUT = 0.4;

/** What a shift really pays. */
export function payFor(payDollars: number, score: number, finished: boolean): number {
  const share = PAY_FLOOR + (1 - PAY_FLOOR) * score;
  return Math.round(payDollars * share * (finished ? 1 : WALKED_OUT));
}
