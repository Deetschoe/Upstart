import { describe, expect, it } from 'vitest';

import { MODE_NAMES, loadFigures, modeEntries, type MenuProgress } from './main-menu.js';

describe('loadFigures', () => {
  it('shows megabytes and a percentage when both are known', () => {
    expect(loadFigures({ label: '', loadedBytes: 31_400_000, totalBytes: 84_000_000 })).toEqual({
      fraction: 31_400_000 / 84_000_000,
      text: '31 of 84 MB, 37%',
    });
  });

  it('never says 100% early', () => {
    const { text } = loadFigures({ label: '', loadedBytes: 83_900_000, totalBytes: 84_000_000 });
    expect(text).toBe('84 of 84 MB, 99%');
  });

  it('claims no more than it was told', () => {
    expect(loadFigures({ label: '', loadedBytes: 5_000_000 })).toEqual({
      fraction: null,
      text: '5 MB',
    });
    expect(loadFigures({ label: '' })).toEqual({ fraction: null, text: '' });
    expect(loadFigures({ label: '', fraction: Number.NaN }).fraction).toBeNull();
    expect(loadFigures({ label: '', fraction: 0.5 }).text).toBe('50%');
  });
});

const NEW: MenuProgress = { career: null, story: null, isFreeRoamOpen: false };

describe('modeEntries', () => {
  it('offers Story Mode and Online Mode, and the older story after them', () => {
    expect(modeEntries(NEW).map(({ label }) => label)).toEqual([
      'Story Mode',
      'Online Mode',
      'Neighborhood story',
    ]);
    expect(MODE_NAMES.free).toBe('Online Mode');
  });

  it('says what makes each one different, short enough for one line', () => {
    const open = modeEntries({ ...NEW, isFreeRoamOpen: true });
    const [career, free, story] = open;
    expect(career?.description).toMatch(/\$240/);
    expect(story?.description).toBe('A story in 13 chapters. It starts in the Mission');
    expect(free?.description).toMatch(/whole city and no missions/);
    for (const { description } of [...open, ...modeEntries(NEW)]) {
      expect(description.length).toBeLessThan(56);
    }
  });

  it('locks only Online Mode, and says how to open it', () => {
    const [career, free, story] = modeEntries(NEW);
    expect([career?.isLocked, story?.isLocked, free?.isLocked]).toEqual([false, false, true]);
    expect(free?.description).toMatch(/first pay in Story Mode/);
    expect(modeEntries({ ...NEW, isFreeRoamOpen: true })[1]?.isLocked).toBe(false);
  });

  it('shows where both stories would go on', () => {
    const [career, , story] = modeEntries({
      career: { when: 'Wednesday 13 January, afternoon', standing: 'Junior builder, $1,412' },
      story: { chapter: 'Works on my machine', number: 3 },
      isFreeRoamOpen: true,
    });
    expect(career).toMatchObject({
      label: 'Continue Story Mode',
      description: 'Wednesday 13 January, afternoon. Junior builder, $1,412',
    });
    expect(story).toMatchObject({
      label: 'Continue neighborhood story',
      description: 'Chapter 3 of 13: Works on my machine',
    });
  });
});
