import { describe, expect, it } from 'vitest';
import { personById } from './cast.js';
import { reply, topic, type Person } from './person.js';
import { createMemory, startTalk, type Talk } from './talk.js';

const gus = personById('gus');
const person: Person = {
  ...gus,
  voice: {
    ...gus.voice,
    first: ['Hello.', 'I am Test.'],
    again: ['You again.'],
    bye: ['Bye.'],
    grudge: ['You hit me.'],
    topics: [
      topic(
        'ask',
        ['Do you like fog?'],
        [reply('Yes.', ['Good.'], 'likes-fog'), reply('No.', ['Shame.'])],
      ),
      topic('later', ['You like fog, you said.'], undefined, 'likes-fog'),
      topic('plain', ['Nice day.']),
    ],
  },
};

const setting = { drunk: false, night: false, random: () => 0 };

function storage(): Pick<Storage, 'getItem' | 'setItem'> {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
  };
}

function listen(talk: Talk, answers: readonly number[] = []): string[] {
  const lines = [talk.moment.text];
  let turn = 0;
  for (let step = 0; step < 50; step += 1) {
    const choice = talk.moment.choices.length > 0 ? (answers[turn++] ?? 1) : undefined;
    if (!talk.next(choice)) return lines;
    lines.push(talk.moment.text);
  }
  throw new Error('It never ended.');
}

describe('a talk', () => {
  it('introduces itself once, asks, answers and says goodbye', () => {
    const known = createMemory(null).of('gus');
    const lines = listen(startTalk(person, known, setting), [0, 1]);
    expect(lines).toEqual(['Hello.', 'I am Test.', 'Do you like fog?', 'Good.', 'Bye.']);
    const later = { ...setting, random: () => 0.5 };
    expect(startTalk(person, known, later).moment.text).toBe('You again.');
  });

  it('brings up what was said, in the next talk and not in this one', () => {
    const known = createMemory(null).of('gus');
    const first = listen(startTalk(person, known, setting), [0, 0, 0, 0, 0]);
    expect(first).not.toContain('You like fog, you said.');
    expect(listen(startTalk(person, known, setting), [1])).toContain('You like fog, you said.');
  });

  it('opens with the grudge, once', () => {
    const known = createMemory(null).of('gus');
    known.grudge = 'car';
    const talk = startTalk(person, known, setting);
    expect(talk.moment).toMatchObject({ text: 'You hit me.', cross: true });
    expect(known.grudge).toBeNull();
  });

  it('says staged lines exactly, and nothing else', () => {
    const talk = startTalk(person, createMemory(null).of('gus'), {
      ...setting,
      says: ['One.', 'Two.'],
    });
    expect(listen(talk)).toEqual(['One.', 'Two.']);
  });

  it('keeps its introduction and its news for somebody who left before hearing them', () => {
    const known = createMemory(null).of('gus');
    startTalk(person, known, { ...setting, says: ['Welcome.'] }).next();
    startTalk(person, known, setting);
    expect(known).toMatchObject({ met: 0, told: [] });
    expect(listen(startTalk(person, known, setting), [0, 1]).slice(0, 3)).toEqual([
      'Hello.',
      'I am Test.',
      'Do you like fog?',
    ]);
    expect(known).toMatchObject({ met: 1, told: ['ask'] });
  });

  it('never runs dry', () => {
    const known = createMemory(null).of('gus');
    for (let visit = 0; visit < 12; visit += 1) {
      expect(listen(startTalk(person, known, setting), [0, 0, 0, 0]).length).toBeGreaterThan(2);
    }
  });
});

describe('memory', () => {
  it('survives a reload', () => {
    const disk = storage();
    const before = createMemory(disk);
    before.of('gus').grudge = 'bike';
    before.of('gus').knows.push('likes-fog');
    before.save();
    expect(createMemory(disk).of('gus')).toMatchObject({ grudge: 'bike', knows: ['likes-fog'] });
  });

  it('keeps nothing of people who were only walked past', () => {
    const disk = storage();
    const memory = createMemory(disk);
    memory.of('lupe');
    memory.of('gus').met = 1;
    memory.save();
    expect(Object.keys(JSON.parse(disk.getItem('grandfun.people') ?? '').people)).toEqual(['gus']);
  });

  it('shrugs off nonsense and a disk that will not be written', () => {
    const memory = createMemory({
      getItem: () => '{"people":{"gus":{"met":"often","told":[3],"grudge":"cheese"}}}',
      setItem: () => {
        throw new Error('full');
      },
    });
    expect(memory.of('gus')).toEqual({ met: 0, told: [], knows: [], grudge: null });
    expect(() => {
      memory.save();
    }).not.toThrow();
    expect(createMemory({ getItem: () => '{{', setItem: () => undefined }).of('gus').met).toBe(0);
  });
});
