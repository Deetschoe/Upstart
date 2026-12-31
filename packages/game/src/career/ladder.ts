/**
 * The ladder: every job there is, what it pays, what it opens with, who hires for it and which
 * doors stay shut until then. All of it is data. To retune the career, change it here and run
 * `sim.test.ts`, which plays it six hundred times.
 */

import type { WorkKind } from '@upstart/engine';
import { CLOSED_AT_NIGHT, type CompanyRecord, type OfficeTemplate } from '@upstart/shared';

import type { Weekday } from './calendar.js';
import type { Need } from './needs.js';

export const ROLE_IDS = Object.freeze([
  'errands',
  'support',
  'trial',
  'junior',
  'senior',
  'lead',
] as const);
export type RoleId = (typeof ROLE_IDS)[number];

export interface Role {
  readonly level: 1 | 2 | 3 | 4 | 5;
  readonly title: string;
  /** In the middle of a sentence: "we are also looking for somebody for errands". */
  readonly forWhat: string;
  /** A perfect shift. */
  readonly payDollars: number;
  /** Taken in turn. */
  readonly work: readonly WorkKind[];
  readonly needs: Need;
}

/** Says that somebody passed an interview, once and for every company. */
export const INTERVIEWED = 'interview-passed';
/** Good senior shifts that add up to a finished project, for whoever has no other. */
export const PROJECT_SHIFTS = 15;
/** Says that the story gave the player a finished project of another kind. */
export const PROJECT = 'project-finished';

export const ROLES: Readonly<Record<RoleId, Role>> = Object.freeze({
  errands: {
    level: 1,
    title: 'Errands and ops',
    forWhat: 'somebody for errands',
    payDollars: 90,
    work: ['courier'],
    needs: {},
  },
  support: {
    level: 2,
    title: 'Support',
    forWhat: 'somebody for the support queue',
    payDollars: 130,
    work: ['support'],
    needs: { goodShifts: 3 },
  },
  // Same level as support, for people who would rather read changes than mail. It is how builder
  // gets to 2 before anybody calls the player one.
  trial: {
    level: 2,
    title: 'Small fixes',
    forWhat: 'somebody for small fixes',
    payDollars: 130,
    work: ['review'],
    needs: { goodShifts: 3 },
  },
  junior: {
    level: 3,
    title: 'Junior builder',
    forWhat: 'a junior builder',
    payDollars: 190,
    work: ['review'],
    needs: { skills: { builder: 2 }, flags: [INTERVIEWED] },
  },
  senior: {
    level: 4,
    title: 'Senior builder',
    forWhat: 'a senior builder',
    payDollars: 320,
    work: ['review'],
    needs: { skills: { builder: 4 }, vouched: true },
  },
  lead: {
    level: 5,
    title: 'Lead',
    forWhat: 'somebody to lead',
    payDollars: 500,
    work: ['review', 'review', 'support'],
    needs: { reputation: 30, project: true },
  },
});

type Words = Pick<Role, 'title' | 'forWhat'>;

/**
 * The same ladder in a white coat. What a shift pays and what it takes to get it is the same as
 * anywhere, so a save says `junior` and only the badge says what that is called here.
 */
const IN_A_LAB: Readonly<Record<RoleId, Words>> = Object.freeze({
  errands: { title: 'Sample runner', forWhat: 'somebody to carry samples' },
  support: { title: 'Lab coordinator', forWhat: 'somebody to run the lab desk' },
  trial: { title: 'Lab assistant', forWhat: 'a pair of steady hands' },
  junior: { title: 'Research associate', forWhat: 'a research associate' },
  senior: { title: 'Scientist', forWhat: 'a scientist' },
  lead: { title: 'Principal scientist', forWhat: 'somebody to lead the science' },
});

export const isLab = ({ template }: Pick<CompanyRecord, 'template'>): boolean =>
  template === 'wet-lab';

/** What a job is called at this company. */
export function wordsFor(company: Pick<CompanyRecord, 'template'>, role: RoleId): Words {
  return isLab(company) ? IN_A_LAB[role] : ROLES[role];
}

/** Who hires for what. The kind of office says it: a boat robot needs no support queue. */
const HIRES: Readonly<Record<OfficeTemplate, readonly RoleId[]>> = Object.freeze({
  'startup-floor': ['errands', 'support', 'junior'],
  'shared-desk': ['errands', 'support'],
  loft: ['trial', 'junior', 'senior'],
  lab: ['errands', 'junior', 'senior'],
  'wet-lab': ['errands', 'support', 'junior', 'senior'],
  tower: ['support', 'senior', 'lead'],
});

/** A company whose own listing says it is not hiring is not hiring here either. */
export function rolesAt(company: CompanyRecord): readonly RoleId[] {
  return company.hiring === false || company.withdrawn ? [] : HIRES[company.template];
}

/** Doors that take more than walking in. Being hired behind one opens it for good. */
const TOWER_DOOR: Need = Object.freeze({ goodShifts: 3 });
const LANDMARK_DOOR: Need = Object.freeze({ goodShifts: 3, reputation: 4 });

export function doorNeeds(company: CompanyRecord): Need {
  if (company.tier === 'landmark') return LANDMARK_DOOR;
  return company.template === 'tower' ? TOWER_DOOR : {};
}

/** Where everybody starts, if it is on the map. */
export const FIRST_EMPLOYER = 'parcel-theory';

/** Boxes and complaints do not stop at six, or on a Sunday. Everybody else does. */
const ALWAYS_OPEN: readonly string[] = Object.freeze(['parcel-theory', 'second-ticket']);
const CLOSED_ON: readonly Weekday[] = Object.freeze(['Saturday', 'Sunday']);

/** Why there is no work at this hour, ready to read, or `null` when there is. */
export function closedFor(
  company: CompanyRecord,
  weekday: Weekday,
  slot: 0 | 1 | 2 | 3,
): string | null {
  const isAlwaysOpen = ALWAYS_OPEN.includes(company.id);
  if (slot === 3) {
    // The night before a day off is not over at eight.
    return isAlwaysOpen || !['Friday', 'Saturday'].includes(weekday)
      ? CLOSED_AT_NIGHT
      : 'Closed for the night, and tomorrow. Opens on Monday.';
  }
  if (isAlwaysOpen) return null;
  if (CLOSED_ON.includes(weekday))
    return 'There is no work here at the weekend. Come back on Monday.';
  if (slot < 2) return null;
  return weekday === 'Friday'
    ? 'That was the week here. Come back on Monday.'
    : 'That is it for today here. Come back tomorrow morning.';
}

/** What it takes to start a company. */
export const FOUNDING_SAVINGS = 3000;
export const COFOUNDER = 'cofounder-met';
export const FOUNDING_NEEDS: Need = Object.freeze({
  dollars: FOUNDING_SAVINGS,
  flags: [COFOUNDER],
  owes: false,
});
