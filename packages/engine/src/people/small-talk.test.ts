import { describe, expect, it } from 'vitest';

import { answerTo, topicOf } from './small-talk.js';

const STRANGER = { name: null, hasNoTime: false };

describe('what somebody hears', () => {
  it.each([
    ['hey', 'hello'],
    ['Hiii!', 'hello'],
    ['hey, how are you?', 'how'],
    ['hi, where is the park?', 'where'],
    ["what's your name?", 'name'],
    ['what’s up', 'how'],
    ['are you hiring', 'work'],
    ['thx', 'thanks'],
    ['bye', 'bye'],
    ['you are stupid', 'rude'],
    ['is this thing on?', 'question'],
    ['the bridge is red', 'other'],
    // A word inside another is not that word.
    ['this shine', 'other'],
  ] as const)('%s is about %s', (text, topic) => {
    expect(topicOf(text)).toBe(topic);
  });
});

describe('what they say back', () => {
  const LINES = [
    'hey',
    'how are you',
    'name?',
    'who are you',
    'where',
    'job',
    'rent',
    'taco',
    'fog',
  ];

  it('is always something, and short enough for a bubble', () => {
    for (const text of [...LINES, 'i love it', 'thanks', 'bye', 'idiot', 'why?', 'so', '']) {
      for (const roll of [0, 0.5, 0.999]) {
        const { line } = answerTo(text, STRANGER, roll);
        expect(line.length).toBeGreaterThan(1);
        expect(line.length).toBeLessThanOrEqual(64);
      }
    }
  });

  it('is their name when they have one', () => {
    expect(answerTo('who are you?', { name: 'Gus', hasNoTime: false }, 0).line).toContain('Gus');
  });

  it('is short with somebody rude, and in a hurry when they have no time', () => {
    expect(answerTo('idiot', STRANGER, 0).tone).toBe('cheeky');
    expect(answerTo('hey', { name: 'Gus', hasNoTime: true }, 0).line).toBe('Not now!');
  });
});
