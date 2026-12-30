import { describe, expect, it } from 'vitest';

import type { JobStamp, PhoneRow } from './contract.js';
import { onlyOf, shelve, sortsIn } from './phone-jobs.js';

function row(id: string, stamp: JobStamp | null): PhoneRow {
  const plain: PhoneRow = {
    id,
    title: id,
    text: '',
    meta: null,
    unread: false,
    target: null,
    actions: [],
  };
  if (stamp === null) return plain;
  const job = {
    companyId: id,
    role: 'Engineer',
    stamp,
    payDollars: 100,
    isNight: false,
    steps: [],
  };
  return { ...plain, job: { ...job, icon: 'work' } };
}

describe('the shelves of the Jobs app', () => {
  it('have the work of the player first, whatever the rules said before it', () => {
    const { mine, others } = shelve([row('found', null), row('open', 'open'), row('own', 'hired')]);
    expect(mine.map(({ id }) => id)).toEqual(['own']);
    expect(others.map(({ id }) => id)).toEqual(['found', 'open']);
  });

  it('have what is under way before what could be', () => {
    const rows = [row('a', 'open'), row('b', 'locked'), row('c', 'applied'), row('d', 'interview')];
    expect(shelve(rows).others.map(({ id }) => id)).toEqual(['c', 'd', 'a', 'b']);
    expect(shelve(rows).mine).toEqual([]);
  });
});

describe('the pictures over the jobs', () => {
  const sorts = { bench: 'science', other: 'science', till: 'money' } as const;
  const typeOf = (id: string): (typeof sorts)[keyof typeof sorts] | undefined =>
    id === 'bench' || id === 'other' || id === 'till' ? sorts[id] : undefined;
  const rows = [row('found', null), row('bench', 'open'), row('till', 'locked')];

  it('are of the companies that are there, and are gone when they would all say the same', () => {
    expect(sortsIn(rows, typeOf)).toEqual(['science', 'money']);
    expect(sortsIn([row('bench', 'open'), row('other', 'open')], typeOf)).toEqual([]);
  });

  it('leave the jobs of one sort, and everything when none is pressed', () => {
    expect(onlyOf(rows, 'science', typeOf).map(({ id }) => id)).toEqual(['bench']);
    expect(onlyOf(rows, null, typeOf)).toEqual(rows);
  });
});
