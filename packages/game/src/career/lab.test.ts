/** What is different in a white coat, and that nothing else is. */

import type { WorkJob } from '@upstart/engine';
import type { CompanyRecord } from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import { createCareer } from './career.js';
import { CITY, memoryStorage } from './fixture.js';
import { deskTalk } from './hiring.js';
import { settleShift, shiftAt, type WorkBook } from './jobs.js';
import { ROLE_IDS, ROLES, rolesAt, wordsFor, type RoleId } from './ladder.js';
import { writeCareer } from './save.js';
import { startupOffers } from './startups.js';
import { newCareer, type CareerState } from './state.js';
import {
  courierShifts,
  labCourierShifts,
  labReviewShifts,
  labSupportShifts,
  reviewShifts,
  supportShifts,
} from './work/index.js';
import { createWorld } from './world.js';

const book: WorkBook = {
  review: reviewShifts,
  support: supportShifts,
  courier: courierShifts,
  lab: { review: labReviewShifts, support: labSupportShifts, courier: labCourierShifts },
};
const [office] = CITY.companies;
if (!office) throw new Error('The city of the tests is empty.');
const labOf = (id: string): CompanyRecord => ({
  ...office,
  id,
  name: `Example ${id}`,
  template: 'wet-lab',
});
const lab = labOf('lab-a');
const city = {
  ...CITY,
  companies: [...CITY.companies, lab, labOf('lab-b'), labOf('lab-c'), labOf('lab-d')],
};
const world = createWorld(city);
const start = newCareer(1);
const at = (role: RoleId, companyId = lab.id): CareerState => ({
  ...start,
  jobs: { [companyId]: role },
});

/** So many good days in a row at one desk. */
function workFor(state: CareerState, company: CompanyRecord, count: number) {
  const jobs: WorkJob[] = [];
  let now = state;
  for (let i = 0; i < count; i += 1) {
    const job = shiftAt(now, world, book, company);
    if (!job) throw new Error(`No shift at ${company.name}.`);
    jobs.push(job);
    const result = { shiftId: job.shiftId, finished: true, score: 0.9, detail: 'did it' };
    now = { ...settleShift(now, world, job, result).state, slot: 0 };
  }
  return { state: now, titles: jobs.map(({ title }) => title) };
}
const titlesOf = (shifts: readonly { readonly title: string }[]): readonly string[] =>
  shifts.map(({ title }) => title);

describe('a job in a lab', () => {
  it('has a name of its own on every step, and is the same step', () => {
    const titles = ROLE_IDS.map((role) => wordsFor(lab, role).title);
    expect(new Set(titles).size).toBe(ROLE_IDS.length);
    for (const role of ROLE_IDS) {
      expect(wordsFor(lab, role).title).not.toBe(ROLES[role].title);
      expect(wordsFor(office, role).title).toBe(ROLES[role].title);
    }
    expect(rolesAt(lab)).toEqual(['errands', 'support', 'junior', 'senior']);
  });

  it.each([
    ['errands' as const, titlesOf(labCourierShifts)],
    ['support' as const, titlesOf(labSupportShifts)],
    ['trial' as const, titlesOf(labReviewShifts)],
  ])('is lab work, another piece of it every day (%s)', (role, own) => {
    const { titles } = workFor(at(role), lab, 5);
    expect(new Set(titles).size).toBe(5);
    for (const title of titles) expect(own).toContain(title);
  });

  it('changes nothing about the work anywhere else', () => {
    const [title] = workFor(at('errands', office.id), office, 1).titles;
    expect(titlesOf(courierShifts)).toContain(title);
  });

  it('is in the bank under its own name, and the save is the same shape as ever', () => {
    const { state } = workFor(at('errands'), lab, 1);
    expect(state.ledger.some(({ text }) => text.startsWith('Sample runner, '))).toBe(true);
    expect(state.jobs).toEqual({ [lab.id]: 'errands' });
    expect(Object.keys(state).sort()).toEqual(Object.keys(start).sort());
  });
});

describe('a lab that is looking for somebody', () => {
  it('says so in its own words', () => {
    const says = (template: CompanyRecord['template']): string =>
      deskTalk(start, { ...lab, template }, world.nameOf).says.join(' ');
    expect(says('wet-lab')).not.toBe(says('startup-floor'));
    expect(says('wet-lab')).toContain(`$${String(ROLES.errands.payDollars)} a shift`);
  });

  it('asks what an office would not', () => {
    const sitting: CareerState = {
      ...start,
      interview: { companyId: lab.id, role: 'junior', asked: 0, well: 0 },
    };
    const asks = (day: number, template: CompanyRecord['template']): string =>
      deskTalk({ ...sitting, day }, { ...lab, template }, world.nameOf).says.join(' ');
    const days = Array.from({ length: 30 }, (_, i) => i + 1);
    const inOffices = new Set(days.map((day) => asks(day, 'startup-floor')));
    expect(days.filter((day) => inOffices.has(asks(day, 'wet-lab')))).toEqual([]);
  });

  it('has a flask where an office has a laptop', () => {
    const offer = (state: CareerState) =>
      startupOffers(state, world).find(({ companyId }) => companyId === lab.id);
    expect(offer(at('junior'))).toMatchObject({ icon: 'flask', role: 'Research associate' });
    expect(offer(start)).toMatchObject({ icon: 'parcel', role: 'Sample runner' });
  });

  it('is among the jobs on the phone, and there are always a few of them', () => {
    const career = createCareer({ storage: memoryStorage(), catalogue: city });
    const rows = career.phone().find(({ app }) => app === 'jobs')?.rows ?? [];
    const labs = rows.filter(({ job }) => job?.companyId.startsWith('lab-') === true);
    expect(labs.length).toBeGreaterThanOrEqual(3);
    expect(new Set(rows.map(({ id }) => id)).size).toBe(rows.length);
    for (const { title } of labs) expect(title).toMatch(/^Sample runner, Example lab-/);
  });

  it('keeps the work of whoever has a job there on a bench, not on a desk', () => {
    const workAt = (company: CompanyRecord): string => {
      const storage = memoryStorage();
      writeCareer(storage, at('errands', company.id));
      const rows = createCareer({ storage, catalogue: city }).phone();
      const jobs = rows.find(({ app }) => app === 'jobs')?.rows ?? [];
      return jobs.find(({ id }) => id === `job-${company.id}`)?.text ?? '';
    };
    expect(workAt(lab)).toMatch(/^On your bench: /);
    expect(workAt(office)).toMatch(/^On your desk: /);
  });
});
