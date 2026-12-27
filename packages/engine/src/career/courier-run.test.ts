import { describe, expect, it } from 'vitest';

import type { CourierJob } from './contract.js';
import { createCourierRun, dropWithin, DROP_REACH_M } from './courier-run.js';

const spot = (id: string, x: number) => ({ kind: 'spot', id, name: id, x, z: 0 }) as const;
const JOB: CourierJob = {
  kind: 'courier',
  shiftId: 'round-1',
  companyId: 'parcel-theory',
  title: 'A round',
  brief: 'Three doors.',
  payDollars: 90,
  timeS: 100,
  drops: [
    { id: 'a', item: 'two monitors', target: spot('pier', 0), todo: 'Set them up by the window.' },
    { id: 'b', item: 'a router', target: spot('loft', 100), todo: 'Plug it in.' },
    { id: 'c', item: 'a plant', target: spot('loft', 100), todo: 'Water it.' },
  ],
};
const placeOf = (drop: CourierJob['drops'][number]) =>
  drop.target.kind === 'spot' ? drop.target : null;

describe('a courier round', () => {
  it('is perfect when everything arrives in time, in any order', () => {
    const run = createCourierRun(JOB);
    run.step(60);
    expect(run.deliver('c')).toBe(true);
    expect(run.deliver('c')).toBe(false);
    expect(run.carried.map(({ id }) => id)).toEqual(['a', 'b']);
    run.deliver('a');
    expect(run.result).toBeNull();
    run.deliver('b');
    expect(run.result).toEqual({
      shiftId: 'round-1',
      finished: true,
      score: 1,
      detail: 'delivered 3 of 3',
    });
  });

  it('takes a late one for half', () => {
    const run = createCourierRun(JOB);
    run.deliver('a');
    run.deliver('b');
    run.step(110);
    expect(run.leftS).toBeLessThan(0);
    run.deliver('c');
    expect(run.result?.finished).toBe(true);
    expect(run.result?.score).toBeCloseTo(2.5 / 3);
    expect(run.result?.detail).toBe('delivered 3 of 3, 1 late');
  });

  it('stops waiting in the end', () => {
    const run = createCourierRun(JOB);
    run.deliver('a');
    run.step(149);
    expect(run.result).toBeNull();
    run.step(2);
    expect(run.result).toMatchObject({ finished: false, detail: 'delivered 1 of 3' });
    expect(run.deliver('b')).toBe(false);
  });

  it('is unfinished when given up', () => {
    expect(createCourierRun(JOB).leave()).toMatchObject({ finished: false, score: 0 });
  });

  it('hands over at the right door and only from close by', () => {
    const { drops } = JOB;
    expect(dropWithin(drops, { x: DROP_REACH_M + 1, z: 0 }, placeOf)).toBeNull();
    expect(dropWithin(drops, { x: 1, z: 1 }, placeOf)?.id).toBe('a');
    expect(dropWithin(drops, { x: 99, z: 0 }, placeOf)?.id).toBe('b');
    expect(dropWithin(drops.slice(2), { x: 99, z: 0 }, placeOf)?.id).toBe('c');
    expect(dropWithin(drops, { x: 0, z: 0 }, () => null)).toBeNull();
  });
});
