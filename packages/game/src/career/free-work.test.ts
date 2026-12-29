/** Work in Free Roam: the same jobs and the same ladder, without days, rent or a story. */

import { CLOSED_AT_NIGHT } from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import { createCareer, type Career } from './career.js';
import { CITY, memoryStorage } from './fixture.js';
import { CAREER_SAVE_KEY, FREE_WORK_SAVE_KEY } from './save.js';

const free = (storage = memoryStorage(), isNight = (): boolean => false): Career =>
  createCareer({ storage, catalogue: CITY, seed: 3, freeWork: true, isNight });

function hire(career: Career, companyId: string): void {
  const person = career.office(companyId).people.find(({ place }) => place === 'reception');
  if (!person) throw new Error(`Nobody is at the desk of ${companyId}.`);
  career.heard(person.talkId, 0);
}
function shift(career: Career, companyId: string): number {
  const { work, noWork } = career.office(companyId);
  if (!work) throw new Error(noWork);
  career.begin(work.shiftId);
  return career.finish({
    shiftId: work.shiftId,
    finished: true,
    score: 0.9,
    detail: 'delivered 2 of 2',
  }).paidDollars;
}

describe('work in free roam', () => {
  it('has no goal, page or bed until somebody asks for work', () => {
    const career = free();
    expect(career.page()).toBeNull();
    expect(career.phone().map(({ app }) => app)).toEqual(['jobs', 'messages', 'map']);
  });

  it('pays for shift after shift, never on a weekend and never asking for rent', () => {
    const career = free();
    const before = career.dollars;
    hire(career, 'parcel-theory');
    let paid = 0;
    for (let i = 0; i < 12; i += 1) paid += shift(career, 'parcel-theory');
    expect(paid).toBeGreaterThanOrEqual(12 * 90 * 0.5);
    expect(career.dollars).toBe(before + paid);
  });

  it('opens better paid work once the first shifts are done', () => {
    const career = free();
    const locked = CITY.companies.filter(
      ({ id, withdrawn }) => !withdrawn && !career.door(id).open,
    );
    expect(locked.length).toBeGreaterThan(0);
    hire(career, 'parcel-theory');
    for (let i = 0; i < 3; i += 1) shift(career, 'parcel-theory');
    expect(locked.some(({ id }) => career.door(id).open)).toBe(true);
  });

  it('begins nothing at night, says when it opens, and pays what was begun before', () => {
    let night = false;
    const career = free(memoryStorage(), () => night);
    hire(career, 'parcel-theory');
    const { work } = career.office('parcel-theory');
    if (!work) throw new Error('There is no shift by day.');
    career.begin(work.shiftId);
    const byDay = career.revision;

    night = true;
    expect(career.revision).toBeGreaterThan(byDay);
    expect(career.isNight?.()).toBe(true);
    const { work: none, noWork } = career.office('parcel-theory');
    expect(none).toBeNull();
    expect(noWork).toBe(CLOSED_AT_NIGHT);
    const jobs = career.phone().find(({ app }) => app === 'jobs')?.rows ?? [];
    expect(jobs.length).toBeGreaterThan(1);
    expect(jobs.every(({ job }) => job?.isNight === true)).toBe(true);

    const { paidDollars } = career.finish({
      shiftId: work.shiftId,
      finished: true,
      score: 0.9,
      detail: 'delivered 2 of 2',
    });
    expect(paidDollars).toBeGreaterThan(0);

    night = false;
    expect(career.office('parcel-theory').work).not.toBeNull();
    expect(career.isNight?.()).toBe(false);
  });

  it('tells the door code once, and leads home', () => {
    const storage = memoryStorage();
    const messages = (career: Career) =>
      career.phone().find(({ app }) => app === 'messages')?.rows ?? [];
    expect(messages(free(storage)).map(({ text }) => text.includes('1234'))).toEqual([true]);
    const [first] = messages(free(storage));
    expect(first?.target).toEqual({ kind: 'home' });
    expect(messages(free(storage))).toHaveLength(1);
  });

  it('keeps its own save and leaves the career alone', () => {
    const storage = memoryStorage();
    const career = free(storage);
    hire(career, 'parcel-theory');
    shift(career, 'parcel-theory');
    expect(storage.getItem(CAREER_SAVE_KEY)).toBeNull();
    expect(storage.getItem(FREE_WORK_SAVE_KEY)).not.toBeNull();
    expect(free(storage).office('parcel-theory').work).not.toBeNull();
  });
});
