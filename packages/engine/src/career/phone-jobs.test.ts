import { describe, expect, it } from 'vitest';

import type { JobStamp, PhoneRow } from './contract.js';
import { shelve } from './phone-jobs.js';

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
