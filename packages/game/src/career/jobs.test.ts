import type { WorkJob, WorkKind } from '@upstart/engine';
import type { CompanyRecord } from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import { payFor } from './economy.js';
import { CITY } from './fixture.js';
import {
  calledBy,
  FURTHEST_DROP_M,
  noWorkAt,
  settleShift,
  shiftAt,
  type WorkBook,
} from './jobs.js';
import type { RoleId } from './ladder.js';
import { newCareer, type CareerState } from './state.js';
import { courierShifts, reviewShifts, supportShifts } from './work/index.js';
import { createWorld } from './world.js';

const world = createWorld(CITY);
const book: WorkBook = { review: reviewShifts, support: supportShifts, courier: courierShifts };

function companyOf(id: string): CompanyRecord {
  const company = world.company(id);
  if (!company) throw new Error(`There is no ${id}.`);
  return company;
}
const hired = (companyId: string, role: RoleId, seed = 1): CareerState => ({
  ...newCareer(seed),
  jobs: { [companyId]: role },
});
function shift(state: CareerState, companyId: string): WorkJob {
  const job = shiftAt(state, world, book, companyOf(companyId));
  if (!job) throw new Error(`No shift at ${companyId}.`);
  return job;
}
const result = (job: WorkJob, score: number, finished = true) => ({
  shiftId: job.shiftId,
  finished,
  score,
  detail: 'helped 5 of 6 customers',
});

/** Works so many shifts at one desk, always on a Monday morning. */
function workFor(state: CareerState, companyId: string, count: number, score = 0.9) {
  const jobs: WorkJob[] = [];
  let now = state;
  for (let i = 0; i < count; i += 1) {
    const job = shift(now, companyId);
    jobs.push(job);
    now = { ...settleShift(now, world, job, result(job, score)).state, slot: 0 };
  }
  return { jobs, state: now };
}

describe('the shift on the desk', () => {
  it.each<[WorkKind, string, RoleId]>([
    ['courier', 'parcel-theory', 'errands'],
    ['support', 'second-ticket', 'support'],
    ['review', 'halfstack', 'trial'],
  ])('is new every time for as long as there is new %s work', (kind, companyId, role) => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const { jobs } = workFor(hired(companyId, role, seed), companyId, 7);
      expect(jobs.every((job) => job.kind === kind)).toBe(true);
      expect(new Set(jobs.map(({ title }) => title)).size).toBe(7);
      expect(new Set(jobs.map(({ shiftId }) => shiftId)).size).toBe(7);
    }
  });

  it('goes on after everything has been done once, with new shift ids', () => {
    const { jobs } = workFor(hired('parcel-theory', 'errands'), 'parcel-theory', 30);
    expect(new Set(jobs.map(({ shiftId }) => shiftId)).size).toBe(30);
    expect(jobs[11]?.title).toBe(jobs[0]?.title);
  });

  it('is the same however often somebody looks', () => {
    const state = hired('parcel-theory', 'errands');
    expect(shift(state, 'parcel-theory')).toEqual(shift(state, 'parcel-theory'));
  });

  it('begins with easy work', () => {
    const { jobs } = workFor(hired('parcel-theory', 'errands'), 'parcel-theory', 3);
    const levels = jobs.map(({ title }) => courierShifts.find((one) => one.title === title)?.level);
    expect(levels).toEqual([1, 1, 1]);
  });

  it('is not there in the evening or at the weekend, but for boxes and mail', () => {
    const at = (day: number, slot: number) => ({ ...newCareer(1), day, slot, jobs: ALL });
    const ALL = { 'parcel-theory': 'errands', halfstack: 'trial' } as const;
    const [boxes, loft] = [companyOf('parcel-theory'), companyOf('halfstack')];
    expect(noWorkAt(at(1, 1), loft)).toBeNull();
    expect(noWorkAt(at(1, 2), loft)).toMatch(/tomorrow/);
    expect(noWorkAt(at(5, 2), loft)).toMatch(/Monday/);
    expect(noWorkAt(at(6, 0), loft)).toMatch(/Monday/);
    expect(noWorkAt(at(6, 2), boxes)).toBeNull();
    expect(noWorkAt(at(6, 3), boxes)).toMatch(/Opens at 8/);
    expect(noWorkAt(at(6, 3), loft)).toMatch(/Monday/);
  });

  it('is only for whoever works there', () => {
    expect(shiftAt(newCareer(1), world, book, companyOf('halfstack'))).toBeNull();
    expect(noWorkAt(newCareer(1), companyOf('halfstack'))).toMatch(/Priya/);
  });
});

describe('a round', () => {
  it('leads to real doors, near enough, and to no door twice while there are others', () => {
    const doors = new Map(CITY.buildings.map(({ id, door }) => [id, door]));
    for (const companyId of ['parcel-theory', 'old-salt-robotics']) {
      const from = doors.get(companyOf(companyId).buildingId);
      const { jobs } = workFor(hired(companyId, 'errands'), companyId, courierShifts.length);
      for (const job of jobs) {
        if (job.kind !== 'courier') throw new Error('That is not a round.');
        const away = job.drops.flatMap(({ target }) => {
          if (target.kind === 'home') throw new Error('Nobody delivers to the bed.');
          if (target.kind === 'spot') return [{ x: target.x, z: target.z }];
          if (target.companyId === companyId) return [];
          const door = doors.get(companyOf(target.companyId).buildingId);
          return door ? [door] : [];
        });
        expect(away.length).toBeGreaterThan(0);
        for (const door of away) {
          const m = Math.hypot(door.x - (from?.x ?? 0), door.z - (from?.z ?? 0));
          expect(m).toBeLessThanOrEqual(FURTHEST_DROP_M);
        }
        expect(new Set(away.map(({ x, z }) => `${x},${z}`)).size).toBe(away.length);
        expect(new Set(job.drops.map(({ id }) => id)).size).toBe(job.drops.length);
      }
    }
  });
});

describe('after a shift', () => {
  const state = hired('parcel-theory', 'errands');
  const job = shift(state, 'parcel-theory');

  it('pays by score, takes a part of the day and changes what people think', () => {
    const { state: after, feedback } = settleShift(state, world, job, result(job, 1));
    expect(feedback.paidDollars).toBe(90);
    expect(after).toMatchObject({ dollars: 330, slot: 1, shifts: 1, good: 1 });
    expect(after.companies['parcel-theory']).toBe(2);
    expect(after.people['mara']).toBe(2);
    expect(feedback.changes).toContain('Piano By Noon trusts you more');
    expect(after.ledger.at(-1)).toMatchObject({
      dollars: 90,
      text: 'Errands and ops, Piano By Noon',
    });
  });

  it('is not fooled by a score that is not one', () => {
    for (const score of [Number.NaN, Infinity, -3]) {
      const { feedback } = settleShift(state, world, job, result(job, score));
      expect(feedback.paidDollars).toBe(payFor(90, 0, true));
    }
    expect(settleShift(state, world, job, result(job, 9)).feedback.paidDollars).toBe(90);
  });

  it('says something about this shift and no other', () => {
    const { jobs } = workFor(hired('second-ticket', 'support'), 'second-ticket', 5);
    for (const one of jobs) {
      if (one.kind !== 'support') throw new Error('That is not a queue.');
      const { says } = settleShift(state, world, one, result(one, 0.95)).feedback;
      const about = [`${one.tickets.length} people`, ...one.tickets.map(({ from }) => from)];
      expect(about.some((word) => says.includes(word))).toBe(true);
    }
    const { says } = settleShift(state, world, job, result(job, 0.95)).feedback;
    if (job.kind !== 'courier') throw new Error('That is not a round.');
    const things = job.drops.map(({ item }) => item.toLowerCase());
    expect(things.some((item) => says.toLowerCase().includes(item))).toBe(true);
  });

  it('does not say the same after two shifts', () => {
    const said = new Map<string, number>();
    let last = '';
    let now = state;
    for (let i = 1; i <= 12; i += 1) {
      const one = shift(now, 'parcel-theory');
      const settled = settleShift(now, world, one, result(one, 1), null, said);
      expect(settled.said).not.toBe(last);
      last = settled.said;
      said.set(last, i);
      now = { ...settled.state, slot: 0 };
    }
  });

  it('knows a name from a job', () => {
    const names = ['Theo, 3:41 pm', 'Mrs Tanaka', 'Dr. Weiss', 'Dot, 81'].map(calledBy);
    expect(names).toEqual(['Theo', 'Mrs Tanaka', 'Dr. Weiss', 'Dot']);
    for (const nobody of ['Trading floor', 'An assistant', 'Lost, literally', 'Shop', 'HR', 'P.']) {
      expect(calledBy(nobody)).toBeNull();
    }
  });

  it('pays nothing to whoever leaves before the first thing is done', () => {
    const { state: after, feedback } = settleShift(state, world, job, result(job, 0, false));
    expect(feedback.paidDollars).toBe(0);
    expect(after.dollars).toBe(state.dollars);
    expect(settleShift(state, world, job, result(job, 0.3, false)).feedback.paidDollars).toBe(
      payFor(90, 0.3, false),
    );
    expect(payFor(90, 0.3, false)).toBeGreaterThan(0);
  });

  it('takes a quarter for the slate and says so', () => {
    const { state: after, feedback } = settleShift(
      { ...state, owed: 100 },
      world,
      job,
      result(job, 1),
    );
    expect(after.owed).toBe(77);
    expect(after.dollars).toBe(240 + 90 - 23);
    expect(feedback.changes).toContain('$23 went to what you owe');
  });

  it('says what has just opened', () => {
    const { state: after, feedback } = settleShift(
      { ...state, good: 2 },
      world,
      job,
      result(job, 1),
    );
    expect(after.good).toBe(3);
    expect(feedback.changes).toContain('Support is open to you: $130 a shift');
  });

  it('costs the desk after enough bad ones, but not the way back', () => {
    let now = state;
    for (let i = 0; i < 3 && now.jobs['parcel-theory']; i += 1) {
      const next = shift(now, 'parcel-theory');
      now = { ...settleShift(now, world, next, result(next, 0, false)).state, slot: 0 };
    }
    expect(now.jobs).toEqual({});
    expect(now.companies['parcel-theory']).toBe(-1);
    expect(now.messages.at(-1)?.to).toBe('parcel-theory');
  });

  it('never ends in a falling-out with a real company', () => {
    let now = hired('example-two', 'errands');
    for (let i = 0; i < 8; i += 1) {
      const next = shift(now, 'example-two');
      now = { ...settleShift(now, world, next, result(next, 0, false)).state, slot: 0 };
    }
    expect(now.jobs['example-two']).toBe('errands');
    expect(now.companies['example-two']).toBe(0);
  });
});
