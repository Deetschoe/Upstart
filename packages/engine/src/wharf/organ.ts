/** The band organ of the carousel: a waltz of our own, worked out note by note. */

import type { SpeechSound } from '../audio/mixer.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';

const RATE = 22050;
const BEAT_S = 0.34;
const BAR_S = BEAT_S * 3;

/** A bar each: notes by their key on a piano and how many beats they last. */
const TUNE: readonly (readonly (readonly [key: number, beats: number])[])[] = Object.freeze([
  [
    [74, 1],
    [71, 1],
    [74, 1],
  ],
  [
    [79, 2],
    [78, 1],
  ],
  [
    [76, 1],
    [72, 1],
    [76, 1],
  ],
  [
    [81, 2],
    [79, 1],
  ],
  [
    [78, 1],
    [76, 0.5],
    [74, 0.5],
    [78, 1],
  ],
  [
    [72, 1],
    [74, 1],
    [78, 1],
  ],
  [
    [83, 1],
    [81, 0.5],
    [79, 0.5],
    [83, 1],
  ],
  [[79, 2]],
  [
    [84, 1],
    [83, 1],
    [84, 1],
  ],
  [
    [88, 2],
    [84, 1],
  ],
  [
    [83, 1],
    [82, 1],
    [83, 1],
  ],
  [
    [86, 2],
    [83, 1],
  ],
  [
    [81, 1],
    [80, 1],
    [81, 1],
  ],
  [
    [84, 1],
    [81, 1],
    [78, 1],
  ],
  [
    [79, 1],
    [83, 1],
    [86, 1],
  ],
  [
    [91, 1],
    [86, 1],
    [79, 1],
  ],
]);
/** The bass on the first beat and the chord on the two after it. */
const G = [43, 59, 62, 67] as const;
const D = [38, 60, 62, 66] as const;
const C = [36, 60, 64, 67] as const;
const CHORDS = Object.freeze([G, G, C, D, D, D, G, G, C, C, G, G, D, D, G, G]);
const LONG_S = TUNE.length * BAR_S;

let tune: Float32Array | null = null;

/** One pipe, with the shake that the bellows give it. */
function pipe(
  out: Float32Array,
  key: number,
  fromS: number,
  lastsS: number,
  loud: number,
  bright: number,
): void {
  const step = (440 * 2 ** ((key - 69) / 12) * Math.PI * 2) / RATE;
  const start = Math.floor(fromS * RATE);
  const count = Math.floor((lastsS + 0.05) * RATE);
  for (let i = 0; i < count; i += 1) {
    const t = i / RATE;
    const env = Math.min(1, t / 0.012) * Math.min(1, (lastsS + 0.05 - t) / 0.05);
    const p = i * step + Math.sin(t * 38) * 0.05;
    const k = (start + i) % out.length;
    out[k] =
      (out[k] ?? 0) +
      (Math.sin(p) + Math.sin(p * 2.004) * 0.5 * bright + Math.sin(p * 3) * 0.32 * bright) *
        env *
        loud;
  }
}

/** Worked out once, a note between two frames. */
export function* tuneOrgan(): Building<void> {
  if (tune !== null) return;
  const out = new Float32Array(Math.floor(LONG_S * RATE));
  for (const [bar, notes] of TUNE.entries()) {
    let at = bar * BAR_S;
    for (const [key, beats] of notes) {
      pipe(out, key, at, beats * BEAT_S * 0.92, 0.2, 1);
      yield;
      pipe(out, key + 12, at, beats * BEAT_S * 0.9, 0.05, 0.4);
      yield;
      at += beats * BEAT_S;
    }
    const [bass, ...chord] = CHORDS[bar] ?? G;
    pipe(out, bass, bar * BAR_S, BEAT_S * 0.8, 0.24, 0.8);
    yield;
    for (const beat of [1, 2]) {
      for (const key of chord)
        pipe(out, key, bar * BAR_S + beat * BEAT_S, BEAT_S * 0.42, 0.06, 0.8);
      yield;
    }
  }
  tune = out;
}

export interface Organ {
  step(now: Readonly<Step>, isRiding: boolean): void;
  stop(): void;
}

/** Heard from this far off. */
const HEARD_M = 62;

export function createOrgan(host: WorldHost, x: number, z: number): Organ {
  let playing: SpeechSound | null = null;
  let leftS = 0;
  const stop = (): void => {
    playing?.stop(0.4);
    playing = null;
    leftS = 0;
  };
  return {
    stop,
    step(now, isRiding): void {
      const [dx, dz] = [x - now.x, z - now.z];
      const away = Math.hypot(dx, dz);
      if (away > HEARD_M || tune === null) {
        if (playing !== null) stop();
        return;
      }
      const look = now.camera.matrixWorld.elements;
      const turn = Math.atan2(-(look[8] ?? 0), -(look[10] ?? 1));
      const side = (-dx * Math.cos(turn) + dz * Math.sin(turn)) / Math.max(1, away);
      const pan = isRiding ? 0 : side * 0.7 * Math.min(1, away / 8);
      const near = (1 / (1 + (away / 13) ** 2)) * (1 - away / HEARD_M);
      const gain = (isRiding ? 0.3 : 0.34 * near) * (now.night ? 0.7 : 1);
      leftS -= now.deltaS;
      if (leftS <= 0) {
        playing = host.mixer.speech(tune, RATE, { gain, pan });
        leftS = playing === null ? 1 : LONG_S;
      } else playing?.place(gain, pan);
    },
  };
}
