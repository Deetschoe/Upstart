import { describe, expect, it } from 'vitest';
import type { Choices } from './company.js';
import {
  chaptersFinished,
  EMPTY_STORY_SAVE,
  loadStorySave,
  parseStorySave,
  STORY_SAVE_KEY,
  STORY_SAVE_VERSION,
  writeStorySave,
} from './story-save.js';
import { CHAPTERS } from './story-script.js';

const IDS = ['one', 'two', 'three'];
const text = (value: object): string => JSON.stringify({ version: STORY_SAVE_VERSION, ...value });

describe('reading a story save', () => {
  it('returns what was written', () => {
    const choices: Choices = { product: 'whichfog', split: 'mine', ending: 'sell' };
    const save = { chapter: 2, finished: true, best: { one: 41.5 }, choices, endings: ['sell'] };
    let stored = '';
    const storage = {
      getItem: () => stored,
      setItem: (key: string, value: string) => {
        expect(key).toBe(STORY_SAVE_KEY);
        stored = value;
      },
    };
    writeStorySave(storage, save, IDS);
    expect(loadStorySave(storage, IDS)).toEqual(save);
    // A chapter put in before it does not change which one it is.
    expect(loadStorySave(storage, ['zero', ...IDS]).chapter).toBe(3);
  });

  it.each([null, '', '{', 'null', '[]', '7', '{"chapter":1}', '{"version":99,"chapter":1}'])(
    'starts over from %j',
    (stored) => {
      expect(parseStorySave(stored, IDS)).toEqual(EMPTY_STORY_SAVE);
    },
  );

  it.each([-1, 1, '1', 'four', null])('does not resume chapter %j', (chapter) => {
    expect(parseStorySave(text({ chapter }), IDS).chapter).toBe(0);
  });

  it('keeps the good times and drops the rest', () => {
    const best = { one: 12, two: -4, three: 'fast', four: 9 };
    expect(parseStorySave(text({ chapter: 'two', best }), IDS)).toEqual({
      chapter: 1,
      finished: false,
      best: { one: 12 },
      choices: {},
      endings: [],
    });
  });

  it('drops decisions nobody could have made, and keeps the others', () => {
    const save = parseStorySave(
      text({
        chapter: 'two',
        choices: { product: 'regards', money: 'crypto', hire: 7, coffee: 'yes' },
        endings: ['split', 'moon', 'together'],
      }),
      IDS,
    );
    expect(save.choices).toEqual({ product: 'regards' });
    expect(save.endings).toEqual(['together', 'split']);
  });
});

describe('a save from an older story', () => {
  const ids = CHAPTERS.map(({ id }) => id);
  const old = (chapter: number, finished = false): string =>
    JSON.stringify({ version: 1, chapter, finished, best: { morning: 40, party: 200 } });

  it.each([
    [0, 'six-dollars'],
    [1, 'first-site'],
    [2, 'co-founder'],
    [3, 'co-founder'],
    [4, 'server'],
    [5, 'money'],
    [6, 'hiring'],
    [7, 'party'],
  ])('resumes number %i at "%s"', (chapter, id) => {
    expect(ids[parseStorySave(old(chapter), ids).chapter]).toBe(id);
  });

  it.each([
    ['morning', 'six-dollars'],
    ['shopping', 'six-dollars'],
    ['shipping', 'first-site'],
    ['dining', 'first-site'],
    ['blueprint', 'co-founder'],
    ['gus', 'co-founder'],
    ['tamales', 'server'],
    ['invites', 'customers'],
    ['waymore', 'copycat'],
    ['tasting', 'money'],
    ['planning', 'hiring'],
    ['party', 'party'],
    ['flight', 'hundred'],
  ])('resumes "%s" at "%s", with an allowance', (chapter, id) => {
    const save = parseStorySave(
      JSON.stringify({ version: 2, chapter, finished: false, best: { party: 9 } }),
      ids,
    );
    expect(ids[save.chapter]).toBe(id);
    expect(save).toMatchObject({ migrated: true, best: {}, choices: {} });
  });

  it('offers what is new to a player who had finished', () => {
    const save = parseStorySave(old(0, true), ids);
    expect(ids[save.chapter]).toBe('six-dollars');
    expect(save).toMatchObject({ finished: true, best: {} });
  });

  it.each([-1, 8, 1.5])('starts over from number %d', (chapter) => {
    expect(parseStorySave(old(chapter), ids).chapter).toBe(0);
  });
});

describe('how many chapters are done', () => {
  it('is what is behind the player, and does not shrink on starting over', () => {
    expect(chaptersFinished(EMPTY_STORY_SAVE, IDS)).toBe(0);
    expect(chaptersFinished({ ...EMPTY_STORY_SAVE, chapter: 1 }, IDS)).toBe(1);
    expect(chaptersFinished({ ...EMPTY_STORY_SAVE, best: { two: 9 } }, IDS)).toBe(2);
    expect(chaptersFinished({ ...EMPTY_STORY_SAVE, finished: true }, IDS)).toBe(3);
  });
});
