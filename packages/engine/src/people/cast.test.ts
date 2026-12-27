import { describe, expect, it } from 'vitest';
import { PERSON_IDS } from './cast-ids.js';
import { CAST, personById } from './cast.js';
import { OVERHEARD, STRANGER_VOICE } from './chatter.js';
import type { Person, Voice } from './person.js';

const SHOUTED = [
  'bumped',
  'punched',
  'missed',
  'hitByCar',
  'hitByBike',
] as const satisfies readonly (keyof Voice)[];
const OPENERS = [
  'again',
  'bye',
  'grudge',
  'drunk',
  'night',
  'fog',
] as const satisfies readonly (keyof Voice)[];

function everyLine({ voice }: Person): readonly string[] {
  return [
    ...voice.first,
    ...(voice.grudgePunch ?? []),
    ...SHOUTED.flatMap((key) => voice[key]),
    ...OPENERS.flatMap((key) => voice[key]),
    ...voice.topics.flatMap((topic) => [
      ...topic.lines,
      ...(topic.replies ?? []).flatMap((reply) => [reply.say, ...reply.answer]),
    ]),
  ];
}

describe('the cast', () => {
  it('has everybody once', () => {
    expect(CAST.map((person) => person.id).sort()).toEqual([...PERSON_IDS].sort());
    for (const id of PERSON_IDS) expect(personById(id).id).toBe(id);
    expect(new Set(CAST.map((person) => person.name)).size).toBe(CAST.length);
  });

  it('has nobody who could be taken for somebody else', () => {
    const silhouettes = CAST.map(({ look }) =>
      [
        look.hair,
        look.hairColour,
        look.top,
        look.topColour,
        look.hat,
        look.eyewear,
        look.extra,
      ].join(),
    );
    expect(new Set(silhouettes).size).toBe(CAST.length);
    const outfits = CAST.map(({ look }) => `${look.top}${look.topColour}`);
    expect(new Set(outfits).size).toBe(CAST.length);
  });

  it('mostly wears a backpack', () => {
    const packs = CAST.filter(
      ({ haunt, look }) => haunt.kind !== 'staged' && look.extra === 'backpack',
    );
    const about = CAST.filter(({ haunt }) => haunt.kind !== 'staged');
    expect(packs.length / about.length).toBeGreaterThan(0.5);
  });

  it.each(CAST.map((person) => [person.id, person] as const))(
    'gives %s enough to say',
    (_, person) => {
      const { voice } = person;
      expect(voice.first.length).toBeGreaterThan(0);
      expect(voice.topics.length).toBeGreaterThanOrEqual(6);
      expect(new Set(voice.topics.map((topic) => topic.id)).size).toBe(voice.topics.length);
      for (const key of [...SHOUTED, ...OPENERS]) expect(voice[key].length, key).toBeGreaterThan(0);
      // Shouted across a street and gone in three seconds.
      for (const key of SHOUTED)
        for (const line of voice[key]) expect(line.length, line).toBeLessThan(90);
      for (const line of everyLine(person)) {
        expect(line.length, line).toBeLessThan(190);
        expect(line, line).toMatch(/^[\u0020-\u024f\u2018-\u201d]+$/u);
      }
    },
  );

  it.each(CAST.map((person) => [person.id, person] as const))(
    'only has %s wait for things that can be said',
    (_, { voice }) => {
      const sets = new Set(
        voice.topics.flatMap((topic) => (topic.replies ?? []).map((one) => one.sets)),
      );
      for (const topic of voice.topics) {
        if (topic.needs !== undefined) expect(sets).toContain(topic.needs);
        if (topic.replies !== undefined) {
          expect(topic.replies.length).toBeGreaterThanOrEqual(2);
          expect(topic.replies.length).toBeLessThanOrEqual(3);
        }
      }
    },
  );

  it('remembers something in a good part of the cast', () => {
    const remembering = CAST.filter(({ voice }) => voice.topics.some((topic) => topic.needs));
    expect(remembering.length).toBeGreaterThan(8);
  });
});

describe('chatter', () => {
  it('fits in a bubble', () => {
    for (const line of [...OVERHEARD.flat(), ...Object.values(STRANGER_VOICE).flat()]) {
      expect(line.length, line).toBeLessThan(90);
    }
  });
});
