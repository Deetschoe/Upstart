/**
 * The record in the flat: slow drums, soft chords and dust in the groove. It is not a file. Every
 * bar is worked out and played when it is due, so it goes on for as long as somebody listens, and
 * it is heard in the flat and nowhere else.
 */

import { uiSound } from '../audio/ui-sound.js';

const BEATS_PER_MINUTE = 74;
const BEAT_S = 60 / BEATS_PER_MINUTE;
const BEATS = 4;
export const BAR_S = BEATS * BEAT_S;
/** The second of two quavers comes late, which is most of what makes it sleepy. */
const LATE = 0.59;
/** How long before the end of a bar the next one is laid down. */
const AHEAD_S = 0.45;
const LOUD = 0.5;
const RISE_S = 0.9;
const FALL_S = 0.35;

export interface LofiNote {
  readonly of: 'keys' | 'bass' | 'bell' | 'kick' | 'snare' | 'hat';
  readonly beat: number;
  /** In beats. A drum is as long as it is. */
  readonly long: number;
  /** As on a keyboard, where 60 is middle C. A drum has none. */
  readonly key: number;
  readonly gain: number;
}

interface Chord {
  readonly bass: number;
  readonly keys: readonly number[];
}
/** Eight bars that lead back to the first of them. */
const CHORDS: readonly Chord[] = Object.freeze([
  { bass: 41, keys: [57, 60, 64, 67] },
  { bass: 40, keys: [55, 59, 62, 66] },
  { bass: 38, keys: [53, 57, 60, 64] },
  { bass: 36, keys: [52, 55, 59, 62] },
  { bass: 41, keys: [57, 60, 64, 67] },
  { bass: 40, keys: [56, 59, 62, 64] },
  { bass: 45, keys: [55, 60, 64, 71] },
  { bass: 43, keys: [53, 57, 59, 64] },
]);
/** Five notes that go with every one of the chords. */
const TUNE = Object.freeze([72, 74, 76, 79, 81]);

/** The same for the same bar, and no two bars after one another alike. */
function chance(bar: number, salt: number): number {
  const x = Math.sin(bar * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** What is played in a bar, counted from the needle going down. */
export function barOf(bar: number): readonly LofiNote[] {
  const { bass, keys } = CHORDS[bar % CHORDS.length] ?? { bass: 41, keys: [] };
  const notes: LofiNote[] = [];
  const add = (of: LofiNote['of'], beat: number, long: number, gain: number, key = 0): void => {
    notes.push({ of, beat, long, gain, key });
  };
  // A hand never comes down on all four keys at once.
  keys.forEach((key, i) => add('keys', i * 0.035, 2.3, 0.085, key));
  if (chance(bar, 1) > 0.35) {
    keys.slice(1).forEach((key, i) => add('keys', 2 + LATE + i * 0.03, 1.2, 0.055, key));
  }
  add('bass', 0, 1.5, 0.26, bass);
  add('bass', 2 + LATE, 1.1, 0.2, chance(bar, 2) > 0.6 ? bass + 7 : bass);
  // Two bars of nothing but the piano, before the drums come in.
  if (bar >= 2) {
    add('kick', 0, 0.3, 0.42);
    add('kick', 2 + LATE, 0.3, 0.34);
    if (chance(bar, 3) > 0.6) add('kick', 1 + LATE, 0.3, 0.2);
    add('snare', 1, 0.2, 0.17);
    add('snare', 3, 0.2, 0.17);
    for (let beat = 0; beat < BEATS; beat += 1) {
      add('hat', beat, 0.05, 0.035);
      if (chance(bar, 4 + beat) > 0.2) add('hat', beat + LATE, 0.05, 0.022);
    }
  }
  // Every other bar somebody thinks of a tune, and lets it go again.
  if (bar >= 4 && bar % 2 === 0) {
    const count = 2 + Math.floor(chance(bar, 9) * 3);
    let step = Math.floor(chance(bar, 10) * TUNE.length);
    for (let i = 0; i < count; i += 1) {
      const beat = 0.5 + i * 0.75;
      add('bell', beat, 1.6, 0.04, TUNE[step] ?? 72);
      step = Math.min(TUNE.length - 1, Math.max(0, step + (chance(bar, 11 + i) > 0.5 ? 1 : -1)));
    }
  }
  return notes;
}

const hertzOf = (key: number): number => 440 * 2 ** ((key - 69) / 12);

let hiss: AudioBuffer | null = null;
/** Noise, and here and there a grain of dust. */
function hissFor(context: BaseAudioContext): AudioBuffer {
  if (hiss?.sampleRate === context.sampleRate) return hiss;
  hiss = context.createBuffer(1, Math.ceil(context.sampleRate * 2.3), context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  return hiss;
}
let dust: AudioBuffer | null = null;
function dustFor(context: BaseAudioContext): AudioBuffer {
  if (dust?.sampleRate === context.sampleRate) return dust;
  dust = context.createBuffer(1, Math.ceil(context.sampleRate * 3.7), context.sampleRate);
  const samples = dust.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = (Math.random() * 2 - 1) * 0.02;
  for (let grain = 0; grain < 46; grain += 1) {
    const from = Math.floor(Math.random() * (samples.length - 60));
    const loud = 0.15 + Math.random() ** 3 * 0.85;
    for (let i = 0; i < 60; i += 1) {
      samples[from + i] = (Math.random() * 2 - 1) * loud * Math.exp(-i / 9);
    }
  }
  return dust;
}

function play(context: BaseAudioContext, out: AudioNode, note: LofiNote, barAtS: number): void {
  const atS = barAtS + note.beat * BEAT_S;
  const longS = Math.max(0.04, note.long * BEAT_S);
  const level = context.createGain();
  const attackS = note.of === 'keys' ? 0.012 : 0.004;
  level.gain.setValueAtTime(0.0001, atS);
  level.gain.exponentialRampToValueAtTime(note.gain, atS + attackS);
  level.gain.exponentialRampToValueAtTime(0.0001, atS + attackS + longS);
  level.connect(out);
  const endS = atS + attackS + longS + 0.02;
  if (note.of === 'snare' || note.of === 'hat') {
    const source = context.createBufferSource();
    source.buffer = hissFor(context);
    const filter = context.createBiquadFilter();
    filter.type = note.of === 'hat' ? 'highpass' : 'bandpass';
    filter.frequency.value = note.of === 'hat' ? 6500 : 1700;
    filter.Q.value = 0.7;
    source.connect(filter).connect(level);
    source.start(atS, Math.random() * 1.5);
    source.stop(endS);
    return;
  }
  const voice = (type: OscillatorType, hz: number, share: number, cents = 0): void => {
    const tone = context.createOscillator();
    tone.type = type;
    tone.detune.value = cents;
    tone.frequency.setValueAtTime(hz, atS);
    if (note.of === 'kick') tone.frequency.exponentialRampToValueAtTime(44, atS + 0.11);
    const part = context.createGain();
    part.gain.value = share;
    tone.connect(part).connect(level);
    tone.start(atS);
    tone.stop(endS);
  };
  if (note.of === 'kick') {
    voice('sine', 118, 1);
    return;
  }
  const hz = hertzOf(note.key);
  if (note.of === 'bass') {
    voice('sine', hz, 1);
    voice('triangle', hz, 0.25);
    return;
  }
  // An electric piano whose tape does not run quite evenly.
  const off = Math.sin(atS * 0.9) * 7;
  voice('triangle', hz, note.of === 'keys' ? 0.8 : 0.5, off);
  voice('sine', hz, 0.5, off + 4);
  if (note.of === 'bell') voice('sine', hz * 2, 0.2, off);
}

export interface Lofi {
  readonly isOn: boolean;
  /** @param isSmall Out of a radio, not out of two speakers. */
  start(isSmall: boolean): void;
  stop(): void;
  /**
   * Every frame it is on. @param near `1` in the room with it, less from the next one and through
   * a door, `0` while the game waits.
   */
  update(near: number): void;
}

interface Deck {
  readonly out: GainNode;
  readonly tone: BiquadFilterNode;
  readonly dust: AudioBufferSourceNode;
  untilS: number;
  bar: number;
  /** How near it was the last time anything was changed. */
  heard: number;
  /** When it goes quiet unless somebody is still there. */
  leaseS: number;
}

const HEARD_STEP = 0.04;
/**
 * The pause menu and a tab in the background stop the flat and not the sound. So it is only ever
 * turned up for this long, and whoever listens turns it up again well before that.
 */
const LEASE_S = 0.45;
const RENEW_S = 0.15;

export function createLofi(): Lofi {
  let isOn = false;
  let isSmall = false;
  let near = 0;
  let deck: Deck | null = null;
  /** Goes on with the bar it was at, not with the first one again. */
  let bar = 0;

  function lay(context: BaseAudioContext, to: AudioNode): Deck {
    const out = context.createGain();
    out.gain.value = 0;
    const tone = context.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    if (isSmall) {
      const thin = context.createBiquadFilter();
      thin.type = 'highpass';
      thin.frequency.value = 260;
      tone.connect(thin).connect(out);
    } else {
      tone.connect(out);
    }
    out.connect(to);
    const source = context.createBufferSource();
    source.buffer = dustFor(context);
    source.loop = true;
    const quiet = context.createGain();
    quiet.gain.value = 0.045;
    // Past the filter: what crackles is the needle and not the music.
    source.connect(quiet).connect(out);
    source.start();
    return {
      out,
      tone,
      dust: source,
      untilS: context.currentTime + 0.12,
      bar,
      heard: 0,
      leaseS: 0,
    };
  }

  function lift(): void {
    if (deck === null) return;
    const { out, dust: source } = deck;
    ({ bar } = deck);
    deck = null;
    const nowS = out.context.currentTime;
    out.gain.cancelScheduledValues(nowS);
    out.gain.setTargetAtTime(0, nowS, FALL_S / 4);
    source.stop(nowS + FALL_S);
    source.onended = (): void => {
      out.disconnect();
    };
  }

  return {
    get isOn() {
      return isOn;
    },
    start(small): void {
      isOn = true;
      isSmall = small;
    },
    stop(): void {
      isOn = false;
      lift();
    },
    update(next): void {
      near = next;
      if (!isOn || near <= 0) {
        lift();
        return;
      }
      if (deck !== null) {
        const nowS = deck.out.context.currentTime;
        const isDue = deck.untilS - nowS <= AHEAD_S || deck.leaseS - nowS <= LEASE_S - RENEW_S;
        if (!isDue && Math.abs(near - deck.heard) < HEARD_STEP) return;
      }
      uiSound.synth((context, to) => {
        if (!isOn || near <= 0) return;
        deck ??= lay(context, to);
        const nowS = context.currentTime;
        deck.leaseS = nowS + LEASE_S;
        deck.out.gain.cancelScheduledValues(nowS);
        deck.out.gain.setTargetAtTime(LOUD * near ** 1.3, nowS, RISE_S / 4);
        deck.out.gain.setTargetAtTime(0, deck.leaseS, FALL_S / 4);
        deck.tone.frequency.setTargetAtTime(500 + 2100 * near ** 2, nowS, 0.2);
        deck.heard = near;
        if (deck.untilS - nowS > AHEAD_S) return;
        const fromS = Math.max(deck.untilS, nowS + 0.03);
        for (const note of barOf(deck.bar)) play(context, deck.tone, note, fromS);
        deck.bar += 1;
        deck.untilS = fromS + BAR_S;
      });
    },
  };
}
