import { describe, expect, it } from 'vitest';

import { readTradeText } from './trade-text.js';

const TICKET = [
  '? Bo, 5 | Where is it?',
  '= Here. | He has it.',
  '~ Somewhere. | Hm.',
  'x No. | Oh.',
];
const FILE = [
  'trade food',
  '',
  '# for whoever writes it',
  'works | It is noon.',
  'again | You again.',
  'offer support | We need somebody for the mail.',
  'ask | Hot or cold? | Hot. | Yes. | Cold. | No.',
  'after courier | {what} arrived.',
  'need some-place | It is about soup.',
  'review food-menu 2 | No onions | Dot | She said so. | There are none.',
  '+ note.ts | print(a | b) | Bigger. | She can read it.',
  '- note.ts | cut(note) | Shorter. | "Allergic t". | note',
  'support food-mail 3 | A fish | Mail about fish.',
  ...TICKET,
  ...TICKET,
  'courier food-lunch 1 | Do not tilt | Lunch.',
  'client | a soup | Slowly.',
  'home | a spoon | In the drawer.',
];
const read = (lines: readonly string[]) => readTradeText('food', lines.join('\n'));

describe('the text of a trade', () => {
  // `a | b` in the code of a card would be taken for two parts, so it has to be caught.
  const whole = FILE.map((line) => line.replace('a | b', 'a, b'));

  it('is read line by line', () => {
    const text = read(whole);
    expect(text.works).toEqual(['It is noon.']);
    expect(text.again).toEqual(['You again.']);
    expect(text.offers).toEqual({ support: 'We need somebody for the mail.' });
    expect(text.questions).toEqual([
      {
        asks: 'Hot or cold?',
        well: { say: 'Hot.', answer: 'Yes.' },
        poorly: { say: 'Cold.', answer: 'No.' },
      },
    ]);
    expect(text.after).toEqual({ review: [], support: [], courier: ['{what} arrived.'] });
    expect(text.needs.get('some-place')).toBe('It is about soup.');
    expect(text.review[0]).toMatchObject({ id: 'food-menu', level: 2, title: 'No onions' });
    expect(text.review[0]?.cards).toEqual([
      {
        file: 'note.ts',
        plus: 'print(a, b)',
        says: 'Bigger.',
        why: 'She can read it.',
        good: true,
      },
      {
        file: 'note.ts',
        plus: 'cut(note)',
        says: 'Shorter.',
        why: '"Allergic t".',
        good: false,
        minus: 'note',
      },
    ]);
    expect(text.courier[0]?.drops).toEqual([
      { to: 'client', item: 'a soup', todo: 'Slowly.' },
      { to: 'home-office', item: 'a spoon', todo: 'In the drawer.' },
    ]);
  });

  it('deals the answers, so that the best one is not always in the same place', () => {
    const [shift] = read(whole).support;
    expect(shift?.tickets.map(({ id }) => id)).toEqual(['food-mail-1', 'food-mail-2']);
    const places = shift?.tickets.map(({ answers }) =>
      answers.findIndex(({ quality }) => quality === 'best'),
    );
    expect(new Set(places).size).toBe(2);
  });

  it.each([
    ['another trade', 0, 'trade games', 'not the text of food'],
    ['a page of the host', 0, '<!doctype html>', 'not the text of food'],
    ['a part too many', 10, '+ a.ts | x | y | z | w | v', 'line 11 has too many parts'],
    ['a part too few', 6, 'ask | Hot or cold? | Hot.', 'line 7 has too many parts, or too few'],
    ['a level nobody has', 12, 'support food-mail 9 | A | B', 'line 13'],
    ['a line before its shift', 3, '+ a.ts | x | y | z', 'line 4'],
    ['a worst answer first', 14, 'x No. | Oh.', 'line 15'],
    ['a word nobody knows', 4, 'sings | La.', 'line 5'],
  ])('is not used at all with %s in it', (_, at, line, says) => {
    expect(() => read(whole.map((was, i) => (i === at ? line : was)))).toThrow(says);
  });

  it('is not used with a question that lacks an answer', () => {
    expect(() => read(whole.filter((_, i) => i !== 20))).toThrow('three answers');
  });
});
