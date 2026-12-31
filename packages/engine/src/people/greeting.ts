/**
 * How somebody takes being spoken to in the street.
 *
 * Annoyance runs from 0 to 1. A kind word takes some of it off, cheek puts some on, and time
 * takes off the rest. Nothing here is a fight: the worst that words do is fold somebody's arms.
 */

import type { Expression } from '../character/expression.js';
import type { StagedPerson } from '../runtime/world-layer.js';
import type { Person } from './person.js';

export type Tone = 'friendly' | 'cheeky';
export type Answer = 'wave' | 'nod' | 'laugh' | 'ignore' | 'offended';

export interface Listener {
  readonly mood: Person['mood'];
  readonly annoyance: number;
  /** The player hit them, or drove into them, and they have not forgotten. */
  readonly grudge: boolean;
}

export interface Reply {
  readonly answer: Answer;
  readonly expression: Expression;
  readonly annoyance: number;
}

/** Above this a hello is not enough. */
export const FED_UP = 0.7;
const SOOTHES = 0.35;
const STINGS = 0.3;
const FADES_PER_S = 1 / 90;

/** What an answer sounds like. Spoken as nonsense, so only the length and the tune come across. */
const SOUNDS: Readonly<Record<Answer, readonly string[]>> = Object.freeze({
  wave: ['Hey there!', 'Hello, hello!', 'Oh, hi!'],
  nod: ['Mm, hey.', 'Morning.', 'Hello.'],
  laugh: ['Ha ha ha ha!', 'Heh heh, oh no!', 'Ha! Good one!'],
  ignore: ['Hm?', 'Uh.'],
  offended: ['Excuse me?!', 'Hey! Rude!', 'What did you say?'],
});
/** From somebody running away or swinging a fist, who has no time for either. */
const BUSY_SOUNDS = Object.freeze(['Aah!', 'No, no, no!', 'Hey!!']);

/** @param roll 0 to 1. */
export function soundOf(answer: Answer | 'busy', roll: number): string {
  const sounds = answer === 'busy' ? BUSY_SOUNDS : SOUNDS[answer];
  return sounds[Math.min(sounds.length - 1, Math.floor(roll * sounds.length))] ?? '';
}

const FACE: Readonly<Record<Answer, Expression>> = {
  wave: 'happy',
  nod: 'happy',
  laugh: 'happy',
  ignore: 'neutral',
  offended: 'angry',
};

/** @param roll 0 to 1, so that two people alike do not answer alike. */
export function replyTo(tone: Tone, who: Listener, roll: number): Reply {
  const { mood, grudge } = who;
  const before = Math.min(1, Math.max(0, who.annoyance));
  const reply = (answer: Answer, annoyance: number): Reply => ({
    answer,
    expression: FACE[answer],
    annoyance: Math.min(1, Math.max(0, annoyance)),
  });

  if (tone === 'friendly') {
    // Being hit is not put right with a hello, but it is a start.
    if (grudge) return reply(roll < 0.5 ? 'ignore' : 'offended', before);
    const after = before - SOOTHES;
    if (before > FED_UP) return reply('ignore', after);
    if (before > 0.2) return reply('nod', after);
    if (mood === 'angry') return reply(roll < 0.55 ? 'nod' : 'ignore', after);
    if (mood === 'happy') return reply(roll < 0.7 ? 'wave' : 'nod', after);
    return reply(roll < 0.45 ? 'wave' : roll < 0.9 ? 'nod' : 'ignore', after);
  }

  if (grudge || before > FED_UP) return reply('offended', before + STINGS);
  // The first joke may land. The third never does.
  const amused = (mood === 'happy' ? 0.75 : mood === 'angry' ? 0.1 : 0.45) - before;
  if (roll < amused) return reply('laugh', before + STINGS / 2);
  if (roll > 0.9 && mood !== 'angry') return reply('ignore', before + STINGS / 2);
  return reply('offended', before + STINGS);
}

export function fadeAnnoyance(annoyance: number, seconds: number): number {
  return Math.max(0, annoyance - Math.max(0, seconds) * FADES_PER_S);
}

/**
 * What somebody says unasked in the room they were put into, or `null` where that is what they
 * always say. The same face sells tickets at the airport and pancakes in a diner, and only the
 * room knows which it is today. Lines that ask something are kept for the talk itself.
 */
export function linesHere(staged: StagedPerson | null | undefined): readonly string[] | null {
  if (staged?.y === undefined || staged.replies !== undefined) return null;
  return staged.says === undefined || staged.says.length === 0 ? null : staged.says;
}
