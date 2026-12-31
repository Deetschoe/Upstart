/**
 * What the phone sounds like: a handful of short notes on something small and wooden.
 *
 * Made on the spot rather than recorded, so that they weigh nothing and are a little different
 * every time, as a knock on a table is. They go out where the menus do, and so follow the same
 * volume and the same mute.
 */

import { uiSound } from './ui-sound.js';

export const PHONE_SOUNDS = Object.freeze([
  'tick',
  'tap',
  'open',
  'back',
  'slide',
  'send',
  'receive',
  'mark',
  'unmark',
  'coin',
  'error',
] as const);
export type PhoneSoundName = (typeof PHONE_SOUNDS)[number];

export const PHONE_RINGS = Object.freeze(['blocks', 'bells', 'foghorn', 'none'] as const);
export type PhoneRing = (typeof PHONE_RINGS)[number];

/** One note. `hz` slides to `toHz` where there is one. */
export interface PhoneNote {
  readonly atS: number;
  readonly hz: number;
  readonly toHz?: number;
  readonly longS: number;
  readonly gain: number;
  /** `wood` dies at once and has a knock to it, `bell` rings on, `air` is only breath. */
  readonly of: 'wood' | 'bell' | 'air';
}

const note = (
  of: PhoneNote['of'],
  atS: number,
  hz: number,
  longS: number,
  gain: number,
  toHz?: number,
): PhoneNote => ({ of, atS, hz, longS, gain, ...(toHz === undefined ? {} : { toHz }) });

export const PHONE_NOTES: Readonly<Record<PhoneSoundName, readonly PhoneNote[]>> = Object.freeze({
  tick: [note('wood', 0, 1250, 0.03, 0.035)],
  tap: [note('wood', 0, 620, 0.05, 0.11)],
  open: [note('wood', 0, 523, 0.07, 0.11), note('wood', 0.055, 784, 0.1, 0.1)],
  back: [note('wood', 0, 659, 0.06, 0.09), note('wood', 0.05, 440, 0.09, 0.09)],
  slide: [note('air', 0, 900, 0.11, 0.05, 2400)],
  send: [note('air', 0, 700, 0.17, 0.09, 3800), note('wood', 0.09, 1047, 0.09, 0.09)],
  receive: [note('wood', 0, 880, 0.09, 0.12), note('bell', 0.085, 1319, 0.28, 0.07)],
  mark: [note('wood', 0, 330, 0.07, 0.15), note('bell', 0.05, 988, 0.34, 0.08)],
  unmark: [note('wood', 0, 494, 0.06, 0.1), note('wood', 0.06, 330, 0.09, 0.09)],
  coin: [note('bell', 0, 1976, 0.09, 0.06), note('bell', 0.07, 2637, 0.38, 0.07)],
  error: [note('wood', 0, 196, 0.09, 0.16), note('wood', 0.11, 175, 0.12, 0.15)],
});

/** Every one says "somebody wrote", in under a second and a half. */
export const RING_NOTES: Readonly<Record<PhoneRing, readonly PhoneNote[]>> = Object.freeze({
  blocks: [
    note('wood', 0, 784, 0.1, 0.17),
    note('wood', 0.12, 1047, 0.1, 0.17),
    note('wood', 0.24, 1319, 0.16, 0.17),
  ],
  // The bell of a cable car: two pulls, and one more.
  bells: [
    note('bell', 0, 1760, 0.5, 0.11),
    note('bell', 0.16, 1760, 0.5, 0.11),
    note('bell', 0.42, 1760, 0.7, 0.11),
  ],
  foghorn: [note('bell', 0, 131, 0.55, 0.2), note('bell', 0.5, 98, 0.8, 0.2)],
  none: [],
});

/** No two are the same: this far to either side of the note as it is written. */
const PITCH_SPREAD = 0.035;
const GAIN_SPREAD = 0.14;
const ATTACK_S = 0.004;
const SILENT = 0.0001;
/** What is above the note, how high and how loud, and how much sooner it is gone. */
const OVERTONES: Readonly<Record<'wood' | 'bell', readonly (readonly [number, number, number])[]>> =
  Object.freeze({
    wood: [
      [1, 1, 1],
      [3.93, 0.32, 0.35],
    ],
    bell: [
      [1, 1, 1],
      [2.01, 0.34, 0.7],
      [5.4, 0.1, 0.3],
    ],
  });

/** One noise for the whole visit, a third of a second long. */
let breath: AudioBuffer | null = null;
export function breathFor(context: BaseAudioContext): AudioBuffer {
  if (breath?.sampleRate === context.sampleRate) return breath;
  breath = context.createBuffer(1, Math.ceil(context.sampleRate / 3), context.sampleRate);
  const samples = breath.getChannelData(0);
  for (let at = 0; at < samples.length; at += 1) samples[at] = Math.random() * 2 - 1;
  return breath;
}

export function envelope(
  context: BaseAudioContext,
  out: AudioNode,
  startS: number,
  longS: number,
  gain: number,
): GainNode {
  const level = context.createGain();
  level.gain.setValueAtTime(SILENT, startS);
  level.gain.exponentialRampToValueAtTime(Math.max(SILENT, gain), startS + ATTACK_S);
  level.gain.exponentialRampToValueAtTime(SILENT, startS + ATTACK_S + longS);
  level.connect(out);
  return level;
}

function sound(
  context: BaseAudioContext,
  out: AudioNode,
  { atS, hz, toHz, longS, gain, of }: PhoneNote,
  pitch: number,
): void {
  const startS = context.currentTime + atS;
  const endS = startS + longS + ATTACK_S;
  if (of === 'air') {
    const source = context.createBufferSource();
    source.buffer = breathFor(context);
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 1.4;
    band.frequency.setValueAtTime(hz * pitch, startS);
    band.frequency.exponentialRampToValueAtTime((toHz ?? hz) * pitch, endS);
    source.connect(band).connect(envelope(context, out, startS, longS, gain));
    source.start(startS);
    source.stop(endS);
    return;
  }
  for (const [times, part, lasts] of OVERTONES[of]) {
    const voice = context.createOscillator();
    voice.frequency.setValueAtTime(hz * pitch * times, startS);
    if (toHz !== undefined) {
      voice.frequency.exponentialRampToValueAtTime(toHz * pitch * times, endS);
    }
    voice.connect(envelope(context, out, startS, longS * lasts, gain * part));
    voice.start(startS);
    voice.stop(endS);
  }
}

const around = (spread: number): number => 1 + (Math.random() * 2 - 1) * spread;

/** Whatever else is made of the same few notes: the keys of a street door, a dream. */
export function playNotes(notes: readonly PhoneNote[]): void {
  if (notes.length === 0) return;
  uiSound.synth((context, out) => {
    // One hand plays the whole of it, so it is all sharp or all flat together.
    const pitch = around(PITCH_SPREAD);
    for (const each of notes) {
      sound(context, out, { ...each, gain: each.gain * around(GAIN_SPREAD) }, pitch);
    }
  });
}

let next: PhoneSoundName | null = null;

/**
 * One press makes one sound. A finger on an icon is a tap and then an app that opens: what came of
 * it is heard, and the tap itself only where nothing did.
 */
export function playPhoneSound(name: PhoneSoundName): void {
  const isWaiting = next !== null;
  if (name !== 'tick' || !isWaiting) next = name;
  if (isWaiting) return;
  setTimeout(() => {
    if (next !== null) playNotes(PHONE_NOTES[next]);
    next = null;
  }, 0);
}

export function playRing(ring: PhoneRing): void {
  playNotes(RING_NOTES[ring]);
}
