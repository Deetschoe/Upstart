/**
 * What a week and a month cost, and what happens when they cannot be paid.
 *
 * Food is paid for every Sunday and the rent every fourth one. What is missing is owed, and a quarter of
 * every pay goes towards it. Whoever is short of the rent is put out of the room, onto the couch
 * by the window, and may have a room again once nothing is owed. None of it ends the career.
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
 * Rent is for a month. The couch costs so little that a few bad shifts a week cover it: somebody who
 * keeps turning up gets out of debt whatever their scores are.
 */
export const BED_FACTS: Readonly<Record<Bed, BedFacts>> = Object.freeze({
  bay: {
    name: 'the whole flat',
    rentDollars: 1600,
    practice: 1.5,
    line: 'A bay window, a bath with a view and a table. The table is only a table.',
    looks: 'good',
  },
  room: {
    name: 'your own room',
    rentDollars: 1000,
    practice: 1,
    line: 'A bed, a bay window and a desk that is also the wardrobe.',
    looks: 'plain',
  },
  bunk: {
    name: 'a bunk in the front room',
    rentDollars: 500,
    practice: 0.5,
    line: 'Four bunks, three alarms. Practice counts half.',
    looks: 'bad',
  },
  couch: {
    name: 'the couch by the window',
    rentDollars: 200,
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

export interface WeekBill extends Purse {
  /** Nothing in the weeks between. */
  readonly rent: number;
  readonly living: number;
  readonly paid: number;
  readonly short: number;
  readonly isPutOut: boolean;
}

/**
 * The end of a week. The rent first, where it is due, so that nobody loses the room over a dinner;
 * then food; and what there is no money for goes on the slate.
 */
export function settleWeek(purse: Purse, isRentDue: boolean): WeekBill {
  const rent = isRentDue ? BED_FACTS[purse.bed].rentDollars : 0;
  const isPutOut = purse.dollars < rent;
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
    bed: isPutOut ? 'couch' : purse.bed,
    isPutOut,
  };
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

/** What a shift really pays. Whoever leaves before they have done anything was not there. */
export function payFor(payDollars: number, score: number, finished: boolean): number {
  if (!finished && score <= 0) return 0;
  const share = PAY_FLOOR + (1 - PAY_FLOOR) * score;
  return Math.round(payDollars * share * (finished ? 1 : WALKED_OUT));
}
