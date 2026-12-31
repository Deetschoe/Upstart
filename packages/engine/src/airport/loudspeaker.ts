/** The voice from the ceiling: three notes, and then somebody who has said it all before. */

import {
  planSpeech, renderingSpeech, SPEECH_RATE, voiceFor, type SpeechPace,
} from '../audio/gibberish.js'; // prettier-ignore
import type { WorldHost } from '../runtime/world-layer.js';

import { departureOf, servicesFrom } from './flights.js';
import type { Terminal } from './terminals.js';

/** The moments the board changes, which is when there is something to say. */
const BOARDS_MIN = 30;
const LAST_MIN = 12;
/** Longer than this between two looks at the clock and somebody has slept, or been away. */
const JUMP_MIN = 1.5;
const QUIET_MIN = 5;
/** At least so long between two of them, in the hall's own time. */
const APART_S = 14;
const GAIN = 0.34;

const REMINDERS: readonly string[] = Object.freeze([
  'Please do not leave your bags unattended. We will miss them more than you.',
  'The white zone is for the immediate loading and unloading of robotaxis only.',
  'Would the owner of a small building please return to security.',
  'Lost: one laptop, open, with nine agents still running on it.',
]);

export interface Call {
  readonly text: string;
  /** The flight it is about, if it is about one. */
  readonly code: string | null;
  readonly isLast: boolean;
}

const spelled = (gate: string): string => gate.split('').join(' ');

/** What is said between two moments, by the same hours as the board. */
export function callsBetween(t: Terminal, fromMs: number, toMs: number): readonly Call[] {
  const calls: Call[] = [];
  if (toMs <= fromMs || toMs - fromMs > JUMP_MIN * 60_000) return calls;
  // The board goes by whole minutes, and asking it is not cheap.
  if (Math.floor(fromMs / 60_000) === Math.floor(toMs / 60_000)) return calls;
  for (const service of servicesFrom(t.id)) {
    // `inMin` goes by whole minutes, so a look at either end tells which one was passed.
    const [was, now] = [departureOf(service, fromMs).inMin, departureOf(service, toMs).inMin];
    const at = `gate ${spelled(service.gate)}`;
    if (was > BOARDS_MIN && now <= BOARDS_MIN && now > LAST_MIN) {
      const text = `Good day. ${service.code} to ${service.to.name} is now boarding at ${at}.`;
      calls.push({ text, code: service.code, isLast: false });
    }
    if (was > LAST_MIN && now <= LAST_MIN && now > 0) {
      const text = `Last call for ${service.to.name}, ${at}. Last call!`;
      calls.push({ text, code: service.code, isLast: true });
    }
  }
  const [from, to] = [fromMs, toMs].map((ms) => Math.floor(ms / 60_000 / QUIET_MIN));
  if (from !== to && to !== undefined && calls.length === 0) {
    calls.push({ text: REMINDERS[to % REMINDERS.length] ?? '', code: null, isLast: false });
  }
  return calls;
}

/** Nobody at a microphone is in a hurry. */
const PACE: SpeechPace = Object.freeze({
  lettersPerS: 21,
  pauses: Object.freeze({ ',': 0.22, '.': 0.42, '!': 0.3, '?': 0.3, ':': 0.25 }),
});
const VOICE = Object.freeze({ ...voiceFor('airport'), hz: 206, rate: 5.4, size: 1.1, swing: 0.5, breath: 0.25, shake: 0, gruff: 0 }); // prettier-ignore

const NOTES = [
  [659.3, 0],
  [523.3, 0.34],
  [784, 0.68],
] as const;
const CHIME_S = 1.75;
/** The hall gives it back, late and dull. */
const ECHOES = [
  [0.083, 0.34],
  [0.147, 0.24],
  [0.236, 0.15],
] as const;

/** Chime, words and the room round them. A slice to each syllable, as speech takes a while. */
export function* renderingCall(text: string): Generator<void, Float32Array> {
  const words = yield* renderingSpeech(planSpeech(text, VOICE, { pace: PACE }), VOICE);
  const start = Math.round(CHIME_S * SPEECH_RATE);
  const dry = new Float32Array(start + words.length);
  for (const [hz, atS] of NOTES) {
    const from = Math.round(atS * SPEECH_RATE);
    for (let n = 0; n + from < start; n += 1) {
      const s = n / SPEECH_RATE;
      const swell = Math.min(1, s / 0.006) * Math.exp(-s * 3.6);
      const phase = 2 * Math.PI * hz * s;
      dry[from + n] =
        (dry[from + n] ?? 0) + swell * (0.3 * Math.sin(phase) + 0.07 * Math.sin(phase * 2.01));
    }
    yield;
  }
  // Out of a small tin cone: nothing low, and nothing very high.
  let [low, high] = [0, 0];
  for (let n = 0; n < words.length; n += 1) {
    const raw = words[n] ?? 0;
    low += (raw - low) * 0.1;
    high += (raw - low - high) * 0.55;
    dry[start + n] = high * 1.15;
  }
  yield;
  const tail = Math.round(0.3 * SPEECH_RATE);
  const wet = new Float32Array(dry.length + tail);
  wet.set(dry);
  for (const [lateS, share] of ECHOES) {
    const late = Math.round(lateS * SPEECH_RATE);
    let dull = 0;
    for (let n = 0; n < dry.length; n += 1) {
      dull += ((dry[n] ?? 0) - dull) * 0.35;
      wet[n + late] = (wet[n + late] ?? 0) + dull * share;
    }
    yield;
  }
  return wet;
}

export interface Loudspeaker {
  /** `loud` 0..1 by where they are. `held` is their own flight, which they are told in writing. */
  update(t: Terminal, skyMs: number, deltaS: number, loud: number, held: string | null): void;
  dispose(): void;
}

export function createLoudspeaker(host: WorldHost): Loudspeaker {
  let lastMs = 0;
  let where = '';
  let restS = 0;
  const waiting: Call[] = [];
  let work: Generator<void, Float32Array> | null = null;
  let sound: ReturnType<WorldHost['mixer']['speech']> = null;

  function hush(): void {
    work = null;
    waiting.length = 0;
    sound?.stop(0.2);
    sound = null;
  }

  return {
    update(t, skyMs, deltaS, loud, held) {
      restS = Math.max(0, restS - deltaS);
      const next = restS === 0 ? waiting.shift() : undefined;
      if (next !== undefined) {
        restS = APART_S;
        sound = null;
        work = renderingCall(next.text);
        if (next.code !== null && next.code === held) host.note(`"${next.text}"`);
      }
      const fromMs = where === t.id ? lastMs : skyMs;
      if (where !== t.id || loud <= 0) hush();
      where = t.id;
      // A quiet minute is not asked about sixty times a second.
      if (skyMs - fromMs < 1000 && skyMs >= fromMs && fromMs !== skyMs) return step(loud);
      lastMs = skyMs;
      if (loud > 0) waiting.push(...callsBetween(t, fromMs, skyMs));
      step(loud);
    },
    dispose: hush,
  };

  function step(loud: number): void {
    if (work !== null) {
      const next = work.next();
      if (next.done === true) {
        work = null;
        sound = host.mixer.speech(next.value, SPEECH_RATE, { gain: GAIN * loud, pan: 0 });
      }
    } else sound?.place(GAIN * loud, 0);
  }
}
