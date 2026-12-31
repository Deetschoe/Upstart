import { describe, expect, it } from 'vitest';

import { FED_UP, fadeAnnoyance, linesHere, replyTo, soundOf, type Listener } from './greeting.js';

const plain: Listener = { mood: 'neutral', annoyance: 0, grudge: false };
const rolls = [0, 0.2, 0.4, 0.6, 0.8, 0.99];

describe('replyTo', () => {
  it('nobody is offended by a hello unless they were hit', () => {
    for (const mood of ['happy', 'neutral', 'angry'] as const) {
      for (const roll of rolls) {
        expect(replyTo('friendly', { ...plain, mood }, roll).answer).not.toBe('offended');
      }
    }
    expect(replyTo('friendly', { ...plain, grudge: true }, 0.9).answer).toBe('offended');
  });

  it('a hello calms somebody who is slightly annoyed', () => {
    const { answer, annoyance } = replyTo('friendly', { ...plain, annoyance: 0.4 }, 0.5);
    expect(answer).toBe('nod');
    expect(annoyance).toBeLessThan(0.1);
  });

  it('is too late for somebody who is fed up, and still helps', () => {
    const { answer, annoyance } = replyTo('friendly', { ...plain, annoyance: 0.9 }, 0.5);
    expect(answer).toBe('ignore');
    expect(annoyance).toBeLessThan(FED_UP);
  });

  it('cheek can make a happy person laugh once, and wears thin', () => {
    let who: Listener = { ...plain, mood: 'happy' };
    const answers: string[] = [];
    for (let time = 0; time < 5; time += 1) {
      const { answer, annoyance } = replyTo('cheeky', who, 0.4);
      answers.push(answer);
      who = { ...who, annoyance };
    }
    expect(answers[0]).toBe('laugh');
    expect(answers.at(-1)).toBe('offended');
    expect(who.annoyance).toBeLessThanOrEqual(1);
  });

  it('an angry person takes it badly nearly every time', () => {
    const answers = rolls.map(
      (roll) => replyTo('cheeky', { ...plain, mood: 'angry' }, roll).answer,
    );
    expect(answers.filter((answer) => answer === 'offended')).toHaveLength(5);
  });
});

describe('fadeAnnoyance', () => {
  it('forgets in a minute or two and never goes below nothing', () => {
    expect(fadeAnnoyance(1, 45)).toBeCloseTo(0.5);
    expect(fadeAnnoyance(0.1, 60)).toBe(0);
  });
});

describe('soundOf', () => {
  it('has something to say for every answer and every roll, and not always the same', () => {
    for (const answer of ['wave', 'nod', 'laugh', 'ignore', 'offended', 'busy'] as const) {
      const heard = new Set([0, 0.3, 0.6, 0.99, 1].map((roll) => soundOf(answer, roll)));
      expect(heard.has('')).toBe(false);
      expect(heard.size).toBeGreaterThan(1);
    }
  });
});

describe('linesHere', () => {
  const staged = { id: 'ticketAgent', at: { x: 0, z: 0, headingRad: 0 } } as const;
  const says = ['Coffee? It is on its way.'];

  it('is what the room gave them to say, and not what they say at their other job', () => {
    expect(linesHere({ ...staged, y: -120, serves: true, says })).toBe(says);
  });

  it('leaves the street, the silent and the question of a story alone', () => {
    expect(linesHere(null)).toBeNull();
    expect(linesHere({ ...staged, says })).toBeNull();
    expect(linesHere({ ...staged, y: -120 })).toBeNull();
    expect(linesHere({ ...staged, y: -120, says, replies: [] })).toBeNull();
  });
});
