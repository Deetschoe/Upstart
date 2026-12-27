import { describe, expect, it } from 'vitest';

import { MODE_NAMES, loadFigures, modeEntries } from './main-menu.js';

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

describe('modeEntries', () => {
  it('offers the story and the city, and no third thing', () => {
    expect(modeEntries(null).map(({ label }) => label)).toEqual(['Story Mode', 'Free Roam']);
    expect(MODE_NAMES.free).toBe('Free Roam');
  });

  it('says what makes each one different, short enough for one line', () => {
    const [story, free] = modeEntries(null);
    expect(story?.description).toBe('A story in 13 chapters. It starts in the Mission');
    expect(free?.description).toMatch(/whole city and no missions/);
    for (const { description } of modeEntries(null)) {
      expect(description.length).toBeLessThan(56);
    }
  });

  it('shows the chapter that would be continued', () => {
    const [story] = modeEntries({ chapter: 'Works on my machine', number: 3 });
    expect(story).toMatchObject({
      label: 'Continue Story Mode',
      description: 'Chapter 3 of 13: Works on my machine',
    });
  });
});
