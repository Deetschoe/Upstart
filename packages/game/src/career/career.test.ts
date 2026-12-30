/** Whole careers through the buttons a player has. */

import type { PhoneApp, PhonePage, WorkResult } from '@upstart/engine';
import { CAREER_SCHEMA_VERSION } from '@upstart/shared';
import { describe, expect, it } from 'vitest';

import { createCareer, type Career } from './career.js';
import { CITY, memoryStorage } from './fixture.js';
import { CAREER_SAVE_KEY } from './save.js';
import { newCareer, type CareerState } from './state.js';
import { DISCLAIMER } from './world.js';

/** A career that is already somewhere. */
function careerAt(state: Partial<CareerState>, catalogue = CITY): Career {
  const whole = {
    version: CAREER_SCHEMA_VERSION,
    ...newCareer(1),
    scenes: { arrival: 1 },
    ...state,
  };
  const storage = memoryStorage({ [CAREER_SAVE_KEY]: JSON.stringify(whole) });
  return createCareer({ storage, catalogue });
}
function pageOf(career: Career, app: PhoneApp): PhonePage {
  const page = career.phone().find((one) => one.app === app);
  if (!page) throw new Error(`The phone has no ${app}.`);
  return page;
}
const actionsIn = (career: Career, app: PhoneApp) =>
  pageOf(career, app).rows.flatMap(({ actions }) => actions);
function closePage(career: Career): string {
  const page = career.page();
  const [choice] = page?.choices ?? [];
  if (!page || !choice) throw new Error('There is no page to close.');
  career.act(choice.id);
  return page.title;
}
function talkAt(career: Career, companyId: string, choice: number | null = 0) {
  const person = career.office(companyId).people.find(({ place }) => place === 'reception');
  if (!person) throw new Error(`Nobody is at the desk of ${companyId}.`);
  career.heard(person.talkId, choice);
  return person;
}
function workAt(career: Career, companyId: string, score = 0.9, more: Partial<WorkResult> = {}) {
  const { work, noWork } = career.office(companyId);
  if (!work) throw new Error(noWork);
  career.begin(work.shiftId);
  return career.finish({
    shiftId: work.shiftId,
    finished: true,
    score,
    detail: 'delivered 2 of 2',
    ...more,
  });
}

describe('the first three days', () => {
  it('has nothing to read after a first night in a cell, and the bill after a seventh', () => {
    const first = careerAt({ day: 1, dollars: -30 });
    first.sleep(true);
    expect(first.page()).toBeNull();
    expect(first.card()?.when).toBe('Tuesday 5 January, morning');

    const seventh = careerAt({ day: 7, dollars: 600 });
    seventh.sleep(true);
    expect(seventh.page()?.title).toBe('Week 1');
    expect(JSON.stringify(seventh.page())).not.toContain('Sleep');
  });

  it('lead from the pavement to a job, some money and a bed', () => {
    const career = createCareer({ storage: memoryStorage(), catalogue: CITY, seed: 3 });
    // Day one: arrive, walk to an employer, a short talk, a shift, pay, home.
    expect(closePage(career)).toBe('San Francisco');
    expect(career.page()).toBeNull();
    expect(career.card()).toEqual({
      when: 'Monday 4 January, morning',
      goal: 'Walk into Piano By Noon and ask Mara for work.',
      note: 'Rent, $1,000, on Sunday 31 January.',
      dollars: 240,
      target: { kind: 'company', companyId: 'parcel-theory' },
      short: 'Ask Mara, Piano By Noon',
      isNews: false,
      day: { weekday: 'Monday', date: 4, slot: 0 },
      rent: { dollars: 1000, inDays: 27, by: 'Sunday 31 January' },
    });
    expect(career.door('parcel-theory')).toEqual({ open: true, missing: [] });
    career.visited('parcel-theory');
    expect(career.office('parcel-theory').work).toBeNull();
    expect(career.office('parcel-theory').noWork).toContain('Mara');
    const mara = talkAt(career, 'parcel-theory');
    expect(mara.name).toBe('Mara');
    expect(mara.says.length).toBeLessThanOrEqual(4);
    expect(career.card()?.goal).toBe('Work a shift at Piano By Noon.');
    const feedback = workAt(career, 'parcel-theory');
    expect(feedback.paidDollars).toBeGreaterThan(75);
    expect(feedback.says).not.toBe('');
    expect(career.card()).toMatchObject({
      when: 'Monday 4 January, afternoon',
      goal: 'Go home and sleep, or stay for another shift.',
      target: { kind: 'home' },
    });
    // The code of the street door, from the morning, and what the room costs.
    expect(pageOf(career, 'messages').unread).toBe(2);
    expect(career.sleepPrompt()).toBe('to end Monday early');
    career.sleep();
    expect(closePage(career)).toBe('Monday is over');

    // Day two: twice, and that is three good shifts by day three.
    expect(career.card()?.when).toBe('Tuesday 5 January, morning');
    workAt(career, 'parcel-theory');
    const third = workAt(career, 'parcel-theory');
    expect(third.changes).toContain('Support is open to you: $130 a shift');
    expect(pageOf(career, 'messages').rows[0]?.target).toMatchObject({ kind: 'company' });
    career.sleep();
    expect(career.page()).toBeNull();

    // Day three: a better job, and a door that was shut.
    expect(career.card()?.goal).toMatch(
      /^Ask .+ about work: (Support|Small fixes), \$130 a shift\.$/,
    );
    expect(career.door('tenor-grid').open).toBe(true);
    talkAt(career, 'second-ticket');
    expect(workAt(career, 'second-ticket').paidDollars).toBeGreaterThan(110);
    expect(career.summary()).toMatchObject({ day: 3, role: 'Support', owed: 0 });
  });

  it('say no to somebody who turns the job down, and ask again', () => {
    const career = careerAt({});
    talkAt(career, 'parcel-theory', 1);
    expect(career.summary().role).toBe('No job yet');
    expect(talkAt(career, 'parcel-theory').says[0]).toBe('You again. Good.');
    expect(career.summary().role).toBe('Errands and ops');
  });
});

describe('an interview', () => {
  const ready: Partial<CareerState> = {
    shifts: 5,
    good: 5,
    skills: { builder: 9, people: 0, operations: 0 },
    jobs: { 'parcel-theory': 'errands' },
  };
  const deskOf = (career: Career, companyId: string) =>
    career.office(companyId).people.find(({ place }) => place === 'reception');

  it('takes part of the day, asks two questions and opens the job everywhere', () => {
    let passed = 0;
    // Both answers to both questions, over some days: one good one is enough, none is not.
    for (const answers of [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ]) {
      const career = careerAt(ready);
      const offer = talkAt(career, 'halfstack');
      expect(offer.replies[0]?.say).toBe('I have time now. (takes the morning)');
      expect(career.card()).toMatchObject({
        when: 'Monday 4 January, afternoon',
        goal: 'Priya is waiting for an answer.',
      });
      for (const answer of answers) talkAt(career, 'halfstack', answer);
      if (career.summary().role === 'Junior builder') {
        passed += 1;
        expect(deskOf(career, 'old-salt-robotics')?.says.join(' ')).toContain('$190');
      } else {
        expect(deskOf(career, 'halfstack')?.says.join(' ')).toContain('interview');
      }
    }
    expect(passed).toBe(3);
  });

  it('is a stamp on the phone, with one step lit', () => {
    const jobAt = (career: Career, companyId: string) =>
      pageOf(career, 'jobs').rows.find(({ job }) => job?.companyId === companyId)?.job;
    const lit = (career: Career, companyId: string) =>
      jobAt(career, companyId)?.steps.filter(({ state }) => state === 'now') ?? [];
    const career = careerAt(ready);
    expect(jobAt(career, 'parcel-theory')?.stamp).toBe('hired');
    expect(jobAt(career, 'halfstack')?.stamp).toBe('interview');
    expect(lit(career, 'halfstack')).toMatchObject([{ icon: 'pin' }]);
    talkAt(career, 'halfstack');
    expect(jobAt(career, 'halfstack')?.stamp).toBe('applied');
    expect(lit(career, 'halfstack')).toMatchObject([{ icon: 'talk' }]);
    const turnedDown = careerAt({ ...ready, flags: ['turned-down:halfstack'] });
    expect(jobAt(turnedDown, 'halfstack')?.stamp).toBe('refused');
  });

  it('is in office hours, and over when the day is', () => {
    const late = careerAt({ ...ready, slot: 2 });
    expect(deskOf(late, 'halfstack')?.replies).toEqual([]);
    const career = careerAt(ready);
    talkAt(career, 'halfstack');
    career.sleep();
    expect(deskOf(career, 'halfstack')?.says.join(' ')).toContain('There is an interview');
  });
});

describe('the end of a week', () => {
  it('is paid for when there is enough', () => {
    const career = careerAt({ day: 7, dollars: 700 });
    career.sleep();
    expect(career.page()?.lines).toEqual(['You made $0. Food was $150.', '$550 left.']);
    expect(career.bed?.()).toBe('plain');
  });

  it('leaves the bed when there is not', () => {
    const career = careerAt({ day: 7, dollars: 100 });
    career.sleep();
    expect(career.page()?.lines.join(' ')).toContain('$50 short');
    expect(career.summary()).toMatchObject({ dollars: 0, owed: 50 });
    expect(career.bed?.()).toBe('plain');
  });
});

describe('the end of a month', () => {
  it('is paid for when there is enough', () => {
    const career = careerAt({ day: 28, dollars: 1200 });
    career.sleep();
    expect(career.page()?.lines).toEqual([
      'You made $0 this week. Rent was $1,000 and food $150.',
      '$50 left.',
    ]);
    expect(career.bed?.()).toBe('plain');
  });

  it('puts the player out of the room when there is not, and there is a way back', () => {
    const career = careerAt({ day: 28, dollars: 990, jobs: { 'parcel-theory': 'errands' } });
    career.sleep();
    expect(career.page()?.lines.join(' ')).toContain('out of the room');
    expect(career.summary()).toMatchObject({ dollars: 0, owed: 160 });
    expect(career.bed?.()).toBe('bad');
    closePage(career);
    const blocked = actionsIn(career, 'bank').map((action) => action.blocked);
    expect(blocked.every((why) => why !== null && why !== '')).toBe(true);
    for (let day = 0; day < 5; day += 1) {
      for (let i = 0; i < 3; i += 1) workAt(career, 'parcel-theory', 1);
      career.sleep();
    }
    career.act('pay-all');
    expect(career.summary().owed).toBe(0);
    career.act('move-up');
    career.act('move-up');
    expect(career.bed?.()).toBe('plain');
  });

  it('is announced a week ahead and on the day to whoever cannot pay, and to nobody else', () => {
    const written = (day: number, dollars: number): string => {
      const career = careerAt({ day, dollars });
      career.sleep();
      return pageOf(career, 'messages')
        .rows.map(({ text }) => text)
        .join(' ');
    };
    expect(written(20, 500)).toContain('next Sunday. $1,000');
    expect(written(27, 100)).toContain('$1,000 tonight');
    expect(written(27, 1000)).not.toContain('tonight');
    expect(written(6, 100)).not.toContain('tonight');
  });

  it('never ends the game', () => {
    const career = careerAt({ dollars: 0 });
    for (let day = 0; day < 60; day += 1) {
      career.sleep();
      while (career.page()) closePage(career);
    }
    expect(career.summary().day).toBe(61);
    talkAt(career, 'parcel-theory');
    expect(workAt(career, 'parcel-theory', 1).paidDollars).toBe(90);
  });
});

describe('the phone', () => {
  it('has the disclaimer on every row of a real company', () => {
    const career = careerAt({
      good: 40,
      shifts: 40,
      skills: { builder: 99, people: 99, operations: 99 },
      companies: { halfstack: 10, 'parcel-theory': 10, 'second-ticket': 10 },
      people: { mara: 10 },
      flags: ['interview-passed'],
      goodBy: { senior: 15 },
      jobs: { 'example-two': 'junior' },
    });
    const real = CITY.companies.filter(({ kind }) => kind === 'real').map(({ name }) => name);
    let seen = 0;
    for (const app of ['jobs', 'map'] as const) {
      for (const { title, text } of pageOf(career, app).rows) {
        const isReal = real.some((name) => title.endsWith(name));
        expect(text.includes(DISCLAIMER), title).toBe(isReal);
        if (isReal) seen += 1;
      }
    }
    expect(seen).toBeGreaterThan(3);
  });

  it('shows nobody who left, and nobody hiring who is not', () => {
    const career = careerAt({ good: 40, companies: { halfstack: 9 } });
    const titles = career.phone().flatMap(({ rows }) => rows.map(({ title }) => title));
    expect(titles.some((title) => title.includes('Example Gone'))).toBe(false);
    expect(pageOf(career, 'jobs').rows.some(({ title }) => title.includes('Example Full'))).toBe(
      false,
    );
  });

  it('has the same id on no two rows, in any app', () => {
    const career = careerAt({ day: 7, dollars: 0, owed: 0 });
    career.sleep();
    for (const { rows } of career.phone()) {
      expect(new Set(rows.map(({ id }) => id)).size).toBe(rows.length);
    }
  });

  it('does nothing when a blocked button is pressed anyway', () => {
    const career = careerAt({ slot: 3, dollars: 0, owed: 50, bed: 'couch', good: 9 });
    const blocked = career
      .phone()
      .flatMap(({ rows }) => rows.flatMap(({ actions }) => actions))
      .filter((action) => action.blocked !== null);
    expect(blocked.length).toBeGreaterThan(4);
    const before = career.summary();
    const { revision } = career;
    for (const { id } of [...blocked, { id: 'nonsense' }, { id: 'page:nobody:1' }]) career.act(id);
    expect(career.summary()).toEqual(before);
    expect(career.revision).toBe(revision);
  });

  it('teaches a little to whoever practises, for part of the day', () => {
    const career = careerAt({ skills: { builder: 7, people: 0, operations: 0 } });
    career.act('practise');
    expect(career.page()?.lines).toContain('Builder 1 → 2');
    expect(career.card()?.when).toContain('afternoon');
  });

  it('has one conversation for each person, which says what its row says', () => {
    const career = careerAt({ day: 7, dollars: 0, shifts: 6 });
    career.sleep();
    const { rows } = pageOf(career, 'messages');
    expect(rows.length).toBeGreaterThan(1);
    for (const { text, title, talk } of rows) {
      expect(talk?.id).toBe(title);
      expect(text.startsWith(talk?.lines[0]?.text ?? 'nothing')).toBe(true);
    }
  });

  it('marks a message as read', () => {
    const career = careerAt({ shifts: 1 });
    const [message] = pageOf(career, 'messages').rows;
    expect(message?.unread).toBe(true);
    const before = pageOf(career, 'messages').unread;
    career.read(message?.id ?? '');
    expect(pageOf(career, 'messages').unread).toBe(before - 1);
    expect(pageOf(career, 'messages').rows[0]?.unread).toBe(false);
  });
});

describe('the way to a company', () => {
  it('goes by the sofa at Friday Leftovers and through the bank', () => {
    const career = careerAt({
      day: 15,
      shifts: 20,
      good: 20,
      dollars: 3400,
      jobs: { 'parcel-theory': 'errands' },
    });
    const talkTo = (choice: number) => {
      const ines = career
        .office('halfstack')
        .people.find(({ talkId }) => talkId.startsWith('scene:'));
      expect(ines?.name).toBe('Ines');
      career.heard(ines?.talkId ?? '', choice);
    };
    expect(career.card()?.target).toEqual({ kind: 'company', companyId: 'halfstack' });
    talkTo(0);
    expect(pageOf(career, 'calendar').rows.some(({ text }) => text.includes('Ines'))).toBe(true);
    const found = () => actionsIn(career, 'jobs').filter(({ id }) => id.startsWith('found:'))[0];
    expect(found()?.blocked).toContain('cofounder');
    for (let i = 0; i < 3; i += 1) career.sleep();
    talkTo(0);
    expect(found()?.blocked).toBeNull();
    career.act(found()?.id ?? '');
    expect(career.summary()).toMatchObject({ dollars: 1400, company: 'Nine Doors' });
    expect(closePage(career)).toBe('Nine Doors');
    expect(pageOf(career, 'company').rows[0]?.meta).toBe('$2,000');
    expect(found()).toBeUndefined();
  });
});

describe('the director', () => {
  it('counts and tells every change, and saves it', () => {
    const storage = memoryStorage();
    const career = createCareer({ storage, catalogue: CITY });
    let heard = 0;
    const stop = career.watch(() => {
      heard += 1;
    });
    const { revision } = career;
    closePage(career);
    expect(heard).toBe(1);
    expect(career.revision).toBeGreaterThan(revision);
    stop();
    talkAt(career, 'parcel-theory');
    expect(heard).toBe(1);
    const again = createCareer({ storage, catalogue: CITY });
    expect(again.summary()).toEqual(career.summary());
    expect(again.office('parcel-theory')).toEqual(career.office('parcel-theory'));
  });

  it('pays for a shift once', () => {
    const career = careerAt({ jobs: { 'parcel-theory': 'errands' } });
    const shiftId = career.office('parcel-theory').work?.shiftId ?? '';
    const result = { shiftId, finished: true, score: 1, detail: '' };
    career.begin(shiftId);
    expect(career.finish(result).paidDollars).toBe(90);
    expect(career.finish(result)).toMatchObject({ paidDollars: 0, changes: [] });
    expect(career.summary().dollars).toBe(330);
  });

  it('forgets everything when somebody starts over, with other luck', () => {
    const career = careerAt({ day: 30, dollars: 5000, jobs: { halfstack: 'senior' } });
    career.startOver();
    expect(career.summary()).toMatchObject({ day: 1, dollars: 240, role: 'No job yet' });
    expect(career.page()?.title).toBe('San Francisco');
  });

  it('ignores talk from an earlier moment', () => {
    const career = careerAt({});
    const before = career.office('parcel-theory').people[0]?.talkId ?? '';
    talkAt(career, 'parcel-theory');
    const summary = career.summary();
    career.heard(before, 0);
    career.heard('desk:nowhere:x', 0);
    expect(career.summary()).toEqual(summary);
  });

  it('puts a different person at each desk of one office', () => {
    const career = careerAt({ day: 16, good: 12, shifts: 12 });
    for (const { id } of CITY.companies) {
      const people = career.office(id).people.map((person) => person.id);
      expect(new Set(people).size).toBe(people.length);
    }
  });

  it('stands people beside a door who wait outside it', () => {
    const career = createCareer({
      storage: null,
      catalogue: CITY,
      scenes: (['mara', 'ines'] as const).map((who) => ({
        id: who,
        who,
        where: { at: 'door', companyId: 'halfstack' },
        when: {},
        lines: ['Hello.'],
      })),
    });
    const [left, right] = career.outdoors();
    const door = CITY.buildings.find(({ id }) => id === 'halfstack-house')?.door;
    if (!left || !right || !door) throw new Error('Nobody is waiting.');
    expect(left.z).toBeGreaterThan(door.z);
    expect(Math.sign(left.x - door.x)).toBe(-Math.sign(right.x - door.x));
    career.heard(left.talkId, null);
    expect(career.outdoors()).toHaveLength(1);
  });
});

describe('a fine from the police', () => {
  it('may leave less than nothing, and the next pay makes it good', () => {
    const career = careerAt({ dollars: 20, goodBy: { errands: 1 } });
    career.moved(-50, 'Fine, San Francisco Police');
    expect(career.dollars).toBe(-30);
    expect(career.card()?.dollars).toBe(-30);
    career.moved(100, 'Made in the city');
    expect(career.dollars).toBe(70);
  });

  it('is no way round the rent', () => {
    const until = (dollars: number): Career => {
      const career = careerAt({ day: 28, slot: 0, dollars, bed: 'bunk' });
      career.sleep();
      return career;
    };
    const rich = until(2000);
    expect(rich.dollars).toBeLessThan(2000);
    // Nothing is taken from somebody who has less than nothing: all of it is owed.
    const broke = until(-30);
    expect(broke.dollars).toBe(-30);
    expect(broke.summary().owed).toBe(2000 - rich.dollars);
  });
});
