import { describe, expect, it } from 'vitest';

import { createWanted, MOST_STARS, WANTED, type Ending, type Wanted } from './rules.js';
import { createWantedStore } from './store.js';

const STEP_S = 0.1;

/** Runs the clock, and says how and when it ended. */
function run(
  wanted: Wanted,
  seconds: number,
  isSeen: (atS: number) => boolean,
): { readonly how: Ending; readonly atS: number } | null {
  for (let atS = 0; atS < seconds; atS += STEP_S) {
    const how = wanted.step(STEP_S, isSeen(atS));
    if (how !== null) return { how, atS };
  }
  return null;
}

const always = (): boolean => true;
const never = (): boolean => false;

/** A new crime every time the last one has been written down. */
function commit(wanted: Wanted, count: number): void {
  for (let i = 0; i < count; i += 1) {
    wanted.report('knockout');
    wanted.step(WANTED.crimeEveryS, true);
  }
}

describe('being wanted', () => {
  it('shows a star at once and sends nobody for half a minute', () => {
    const wanted = createWanted();
    expect(wanted.phase).toBe('clear');
    expect(wanted.report('carjacking')).toBe(true);
    expect(wanted.stars).toBe(1);
    expect(wanted.phase).toBe('called');
    run(wanted, WANTED.arriveS - 1, always);
    expect(wanted.phase).toBe('called');
    run(wanted, 2, always);
    expect(wanted.phase).toBe('chase');
  });

  it('counts one crash once, however many bumps it was', () => {
    const wanted = createWanted();
    expect(wanted.report('crash')).toBe(true);
    expect(wanted.report('crash')).toBe(false);
    expect(wanted.report('runOver')).toBe(false);
    wanted.step(WANTED.crimeEveryS, true);
    expect(wanted.report('runOver')).toBe(true);
    expect(wanted.stars).toBe(2);
  });

  it('takes an officer more to heart than the rest, and not every punch of three', () => {
    const wanted = createWanted();
    wanted.report('knockout');
    expect(wanted.report('officer')).toBe(true);
    expect(wanted.report('officer')).toBe(false);
    expect(wanted.stars).toBe(2);
  });

  it('never goes past four', () => {
    const wanted = createWanted();
    commit(wanted, 9);
    expect(wanted.stars).toBe(MOST_STARS);
  });

  it('adds a star for every minute in their sight', () => {
    const wanted = createWanted();
    wanted.report('crash');
    run(wanted, WANTED.arriveS + WANTED.climbS - 1, always);
    expect(wanted.stars).toBe(1);
    run(wanted, 2, always);
    expect(wanted.stars).toBe(2);
    run(wanted, WANTED.climbS + 1, always);
    expect(wanted.stars).toBe(3);
  });

  it('adds none while they are looking in the wrong place', () => {
    const wanted = createWanted();
    wanted.report('crash');
    run(wanted, WANTED.leastS - 2, never);
    expect(wanted.stars).toBe(1);
    expect(wanted.phase).toBe('searching');
  });

  it('lets nobody away inside two minutes, and then does', () => {
    const wanted = createWanted();
    wanted.report('crash');
    const end = run(wanted, 400, never);
    expect(end?.how).toBe('away');
    expect(end?.atS).toBeGreaterThan(WANTED.leastS - 1);
    expect(end?.atS).toBeLessThan(WANTED.leastS + 1);
    expect(wanted.phase).toBe('clear');
  });

  it('starts the count again when they are found', () => {
    const wanted = createWanted();
    wanted.report('crash');
    const end = run(wanted, 400, (atS) => atS > 115 && atS < 125);
    expect(end?.how).toBe('away');
    expect(end?.atS).toBeGreaterThan(125 + (WANTED.loseS[1] ?? 0) - 1);
  });

  it('blinks only after more than a lamp post has been in the way', () => {
    const wanted = createWanted();
    wanted.report('crash');
    run(wanted, WANTED.arriveS + 1, always);
    run(wanted, WANTED.blinkAfterS - 0.5, never);
    expect(wanted.phase).toBe('chase');
    run(wanted, 1, never);
    expect(wanted.phase).toBe('searching');
    wanted.step(STEP_S, true);
    expect(wanted.phase).toBe('chase');
  });

  it('fades by five minutes for somebody they keep half losing', () => {
    const wanted = createWanted();
    wanted.report('crash');
    // Seen for one second in every ten: never lost, and never long enough for more stars.
    const end = run(wanted, 600, (atS) => atS % 10 < 1);
    expect(end?.how).toBe('faded');
    expect(end?.atS).toBeGreaterThan(WANTED.mostS - 2);
  });

  it('is certain at four stars, hidden or not', () => {
    for (const isSeen of [always, never]) {
      const wanted = createWanted();
      commit(wanted, MOST_STARS);
      const end = run(wanted, 600, isSeen);
      expect(end?.how).toBe('caught');
      expect(end?.atS).toBeLessThan(WANTED.certainS + 1);
    }
  });

  it('is over inside about five minutes whatever the player does', () => {
    for (const seenShare of [0, 0.05, 0.3, 0.6, 1]) {
      const wanted = createWanted();
      wanted.report('crash');
      const end = run(wanted, 900, (atS) => atS % 20 < seenShare * 20);
      expect(end).not.toBeNull();
      expect(end?.atS).toBeLessThan(WANTED.mostS + WANTED.certainS);
    }
  });

  it('ends once when they are caught, and starts clean afterwards', () => {
    const wanted = createWanted();
    expect(wanted.arrest()).toBe(false);
    commit(wanted, 3);
    expect(wanted.arrest()).toBe(true);
    expect(wanted.arrest()).toBe(false);
    expect(wanted.stars).toBe(0);
    expect(wanted.report('crash')).toBe(true);
    expect(wanted.stars).toBe(1);
    expect(wanted.phase).toBe('called');
  });

  it('stands still when no time goes by', () => {
    const wanted = createWanted();
    commit(wanted, 2);
    const { sinceS } = wanted;
    for (let i = 0; i < 1000; i += 1) wanted.step(0, false);
    expect(wanted.sinceS).toBe(sinceS);
    expect(wanted.stars).toBe(2);
  });
});

describe('being wanted across a reload', () => {
  function shelf(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
    const kept = new Map<string, string>();
    return {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => void kept.set(key, value),
      removeItem: (key) => void kept.delete(key),
    };
  }

  it('keeps the stars and sends them out again', () => {
    const storage = shelf();
    const before = createWanted();
    commit(before, 3);
    run(before, 60, never);
    createWantedStore(storage, 'free').save(before.save(), 1000);

    const record = createWantedStore(storage, 'free').load(61_000);
    expect(record?.stars).toBe(3);
    const after = createWanted();
    if (record !== null) after.restore(record);
    expect(after.stars).toBe(3);
    expect(after.phase).toBe('called');
  });

  it('belongs to one mode, and is forgotten in a while', () => {
    const storage = shelf();
    createWantedStore(storage, 'free').save({ stars: 2, sinceS: 40 }, 0);
    expect(createWantedStore(storage, 'career').load(1000)).toBeNull();
    expect(createWantedStore(storage, 'free').load(1000)).not.toBeNull();
    expect(createWantedStore(storage, 'free').load(3_600_000)).toBeNull();
  });

  it('is gone from the shelf once it is over', () => {
    const storage = shelf();
    const store = createWantedStore(storage, 'free');
    store.save({ stars: 2, sinceS: 40 }, 0);
    store.save(createWanted().save(), 10);
    expect(storage.getItem('upstart.wanted')).toBeNull();
  });

  it('makes nothing of what it cannot read', () => {
    for (const text of ['', '{', 'null', '{"stars":9}', '{"stars":2,"sinceS":"x"}']) {
      const storage = shelf();
      storage.setItem('upstart.wanted', text);
      expect(createWantedStore(storage, 'free').load(0)).toBeNull();
    }
  });
});
