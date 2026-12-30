/** Plays the sound pack into one audio context. `mixer.ts` has one of these, and the menus do. */

import type { CueBank } from './cue-bank.js';
import { createCuePicker, placeCue, type Listener } from './cue-choice.js';
import { CUES, cueFile, type CueName } from './cues.js';
import type { Sound } from './mixer.js';
import type { Tape } from './tape.js';

export interface CueOptions {
  /** Where it is, for something in the world. Left out, it is the player's own. */
  readonly at?: { readonly x: number; readonly z: number };
  /** How hard, `0`–`1` and a little over. */
  readonly strength?: number;
  readonly rate?: number;
  readonly delayS?: number;
}

export interface CueLoop extends Sound {
  /** Moves it. Only for a loop that was given a place to begin with. */
  setAt(x: number, z: number): void;
}

export interface CuePlayer {
  /**
   * @returns Whether it was dealt with: played, or rightly not, for being too far or too soon.
   * `false` is not loaded yet, and the caller plays what it had before there was a pack.
   */
  play(name: CueName, options?: CueOptions): boolean;
  /** Runs until stopped, from whenever its file arrives. */
  loop(name: CueName, options?: CueOptions & { readonly fadeInS?: number }): CueLoop;
  listen(ear: Listener): void;
  /** Handles still running, loops not counted. */
  readonly voices: number;
}

/** A crash in a crowd is about nine. Past this the oldest makes room. */
const MAX_VOICES = 24;
/** Below this nobody can hear it, and it would still cost a voice. */
const INAUDIBLE = 0.004;
/** Silence and a wrapped copy at each end of a loop, so the encoder's padding is never played. */
const LOOP_PAD_S = 0.1;

const played = new Map<string, number>();

/** How often each file has really been started, on this page. For tests and the console. */
export function playedCues(): Readonly<Record<string, number>> {
  return Object.fromEntries(played);
}

function count(name: CueName, take: number): void {
  const file = cueFile(name, take);
  played.set(file, (played.get(file) ?? 0) + 1);
}

export function createCuePlayer(
  context: AudioContext,
  output: AudioNode,
  bank: CueBank,
  /** What slows these with the world. Left out for the sounds of menus, which nothing slows. */
  tape: Tape | null = null,
): CuePlayer {
  const picker = createCuePicker();
  let ear: Listener = { x: 0, z: 0, forwardX: 0, forwardZ: -1 };
  const voices: { readonly gain: GainNode; readonly source: AudioBufferSourceNode }[] = [];

  function fadeOut(gain: GainNode, source: AudioBufferSourceNode, overS: number): void {
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + overS);
    source.stop(now + overS);
  }

  return {
    get voices() {
      return voices.length;
    },

    listen(next) {
      ear = next;
    },

    play(name, options = {}) {
      const spec = CUES[name];
      if (bank.take(name, 0) === undefined) {
        if (spec.group !== 'ambience') void bank.load(spec.group);
        return false;
      }
      const placed = options.at === undefined ? null : placeCue(name, options.at, ear);
      const loud = spec.gain * (options.strength ?? 1) * (placed?.gain ?? 1);
      if (loud < INAUDIBLE) return true;
      const choice = picker.pick(name, context.currentTime);
      if (choice === null) return true;
      const buffer = bank.take(name, choice.take);
      if (buffer === undefined) return true;

      if (voices.length >= MAX_VOICES) {
        const oldest = voices.shift();
        if (oldest !== undefined) fadeOut(oldest.gain, oldest.source, 0.02);
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = choice.rate * (options.rate ?? 1);
      const gain = context.createGain();
      gain.gain.value = loud * choice.gain;
      source.connect(gain);
      const pan = placed === null ? null : context.createStereoPanner();
      if (pan === null) {
        gain.connect(output);
      } else {
        pan.pan.value = placed?.pan ?? 0;
        gain.connect(pan).connect(output);
      }
      const voice = { gain, source };
      voices.push(voice);
      source.onended = (): void => {
        const index = voices.indexOf(voice);
        if (index >= 0) voices.splice(index, 1);
        source.disconnect();
        gain.disconnect();
        pan?.disconnect();
      };
      tape?.hold(source);
      source.start(context.currentTime + (options.delayS ?? 0) / (tape?.rate ?? 1));
      count(name, choice.take);
      return true;
    },

    loop(name, options = {}) {
      const spec = CUES[name];
      const gain = context.createGain();
      gain.gain.value = 0;
      const pan = options.at === undefined ? null : context.createStereoPanner();
      if (pan === null) gain.connect(output);
      else gain.connect(pan).connect(output);

      let source: AudioBufferSourceNode | null = null;
      let level = options.strength ?? 1;
      let rate = options.rate ?? 1;
      let at = options.at ?? null;
      let stopped = false;

      const glide = (overS: number): void => {
        const placed = at === null ? null : placeCue(name, at, ear);
        const now = context.currentTime;
        gain.gain.setTargetAtTime(spec.gain * level * (placed?.gain ?? 1), now, overS / 3);
        if (pan !== null && placed !== null) pan.pan.setTargetAtTime(placed.pan, now, 0.05);
      };

      void bank.loadCue(name).then(() => {
        const buffer = bank.take(name, 0);
        if (stopped || buffer === undefined) return;
        source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = LOOP_PAD_S;
        source.loopEnd = buffer.duration - LOOP_PAD_S;
        source.playbackRate.value = rate;
        source.connect(gain);
        tape?.hold(source);
        // From anywhere in it, so the same walk does not always open with the same bird.
        const lengthS = Math.max(0.01, buffer.duration - 2 * LOOP_PAD_S);
        source.start(0, LOOP_PAD_S + Math.random() * lengthS);
        count(name, 0);
        glide(options.fadeInS ?? 0.1);
      });

      return {
        setRate(next, smoothS = 0.06) {
          rate = next;
          source?.playbackRate.setTargetAtTime(next, context.currentTime, Math.max(smoothS, 1e-3));
        },
        setGain(next, fadeS = 0.1) {
          level = next;
          if (!stopped && source !== null) glide(fadeS);
        },
        setAt(x, z) {
          at = { x, z };
          if (!stopped && source !== null) glide(0.15);
        },
        stop(fadeS = 0.1) {
          if (stopped) return;
          stopped = true;
          if (source === null) {
            gain.disconnect();
            pan?.disconnect();
            return;
          }
          source.onended = (): void => {
            gain.disconnect();
            pan?.disconnect();
          };
          fadeOut(gain, source, Math.max(fadeS, 0.005));
        },
      };
    },
  };
}
