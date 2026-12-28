/**
 * The sounds of the famous places that no recording in the pack has, worked out sample by sample
 * the first time each is wanted, and the echo that a big room gives a step.
 */

import type { CueLoop } from '../audio/cue-player.js';
import type { CueName } from '../audio/cues.js';
import type { Mixer } from '../audio/mixer.js';
import type { Step } from './scene.js';

const RATE = 22050;
const made = new Map<string, Float32Array>();

/** `voice` is asked for every sample, at a time in seconds. */
export function sound(
  name: string,
  lastsS: number,
  voice: () => (t: number) => number,
): Float32Array {
  const before = made.get(name);
  if (before !== undefined) return before;
  const samples = new Float32Array(Math.round(RATE * lastsS));
  const at = voice();
  for (let i = 0; i < samples.length; i += 1) {
    // The last hundredth of a second fades, or it ends with a click.
    const end = Math.min(1, (samples.length - i) / (RATE * 0.01));
    samples[i] = Math.max(-1, Math.min(1, at(i / RATE))) * end;
  }
  made.set(name, samples);
  return samples;
}

export function playSound(mixer: Mixer, samples: Float32Array, gain: number, pan = 0): void {
  mixer.speech(samples, RATE, { gain, pan });
}

/** White noise through a filter that lets the low end by. `soft` from 0, all of it, to 1. */
export function noise(soft: number): () => number {
  let state = 1;
  let kept = 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    kept += (state / 2147483648 - 1 - kept) * (1 - soft);
    return kept;
  };
}

/** Steps come back from the far wall of a hall, a moment later and much quieter. */
export function createEcho(
  mixer: Mixer,
  strength: number,
  afterS = 0.17,
): (now: Readonly<Step>) => void {
  let walkedM = 0;
  return (now) => {
    walkedM += now.speedMps * now.deltaS;
    if (walkedM < 0.82) return;
    walkedM = 0;
    mixer.cue('stepTile', { strength, rate: 0.82, delayS: afterS });
  };
}

/** Loops that run while somebody is in a place. */
export interface Murmur {
  start(): void;
  stop(): void;
}

export function createMurmur(
  mixer: Mixer,
  sounds: readonly (readonly [name: CueName, strength: number])[],
): Murmur {
  let playing: CueLoop[] | null = null;
  return {
    start(): void {
      playing ??= sounds.map(([name, strength]) => mixer.cueLoop(name, { strength, fadeInS: 0.6 }));
    },
    stop(): void {
      for (const one of playing ?? []) one.stop();
      playing = null;
    },
  };
}
