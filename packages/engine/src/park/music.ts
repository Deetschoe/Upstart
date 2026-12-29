/**
 * The music of the park, all of it our own and worked out note by note: a brass band in the shell
 * of the Concourse, hand drums on the hill, and something with a bass line for the skaters.
 */

import type { SpeechSound } from '../audio/mixer.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Step } from '../sights/scene.js';
import { noise } from '../sights/sounds.js';

const RATE = 22050;

export interface Tune {
  readonly samples: Float32Array;
  readonly longS: number;
}

const made = new Map<string, Tune>();

type Voice = (t: number, lastsS: number) => number;

/** Adds one note, and lets it run over the end into the beginning. */
function add(out: Float32Array, atS: number, lastsS: number, loud: number, voice: Voice): void {
  const start = Math.floor(atS * RATE);
  const count = Math.floor(lastsS * RATE);
  for (let i = 0; i < count; i += 1) {
    const k = (start + i) % out.length;
    out[k] = out[k]! + voice(i / RATE, lastsS) * loud;
  }
}

const hertz = (key: number): number => 440 * 2 ** ((key - 69) / 12);

const horn =
  (key: number, bright: number): Voice =>
  (t, lasts) => {
    const env = Math.min(1, t / 0.04) * Math.min(1, (lasts - t) / 0.06);
    const p = t * hertz(key) * Math.PI * 2 + Math.sin(t * 33) * 0.06;
    // A brass note opens as it is blown.
    const open = bright * Math.min(1, t / 0.09);
    return (Math.sin(p) + Math.sin(p * 2) * 0.55 * open + Math.sin(p * 3) * 0.4 * open + Math.sin(p * 4) * 0.2 * open) * env; // prettier-ignore
  };

const thump =
  (pitch: number, falls: number, dies: number): Voice =>
  (t) =>
    Math.sin((pitch * t + (falls * (1 - Math.exp(-t * 22))) / 22) * Math.PI * 2) *
    Math.exp(-t * dies);

const rattle = (soft: number, dies: number): Voice => {
  const hiss = noise(soft);
  return (t) => hiss() * Math.exp(-t * dies);
};

/** A march in two: the tune by its key on a piano and its beats, and a chord for each bar. */
// prettier-ignore
const MARCH: readonly (readonly [key: number, beats: number])[] = [
  [65, 1], [70, 0.5], [70, 0.5], [74, 1], [72, 0.5], [70, 0.5], [77, 1.5], [75, 0.5], [74, 2],
  [72, 1], [75, 0.5], [74, 0.5], [72, 1], [69, 1], [70, 0.5], [72, 0.5], [74, 0.5], [70, 0.5], [65, 2],
  [67, 1], [75, 0.5], [75, 0.5], [79, 1], [77, 0.5], [75, 0.5], [74, 1.5], [77, 0.5], [70, 2],
  [72, 1], [79, 0.5], [77, 0.5], [75, 1], [72, 1], [70, 1], [77, 1], [70, 2],
];
const [BES, EES, F] = [
  [46, 62, 65],
  [51, 63, 67],
  [41, 60, 63],
] as const;
const BARS = [BES, BES, BES, BES, F, F, BES, BES, EES, EES, BES, BES, F, F, BES, BES] as const;

function* band(out: Float32Array, beatS: number): Building<void> {
  let at = 0;
  for (const [key, beats] of MARCH) {
    add(out, at * beatS, beats * beatS * 0.92, 0.13, horn(key, 1));
    yield;
    add(out, at * beatS, beats * beatS * 0.9, 0.05, horn(key - 12, 0.7));
    yield;
    at += beats;
  }
  for (const [bar, [bass, ...chord]] of BARS.entries()) {
    const from = bar * 2 * beatS;
    add(out, from, beatS * 0.8, 0.2, horn(bass, 0.6));
    add(out, from + beatS, beatS * 0.7, 0.14, horn(bass - 5, 0.6));
    yield;
    for (const off of [0.5, 1.5])
      for (const key of chord) add(out, from + off * beatS, beatS * 0.3, 0.05, horn(key, 0.8));
    add(out, from, 0.3, 0.32, thump(58, 40, 13));
    add(out, from + beatS, 0.16, 0.2, rattle(0.2, 24));
    if (bar % 4 === 3)
      for (const roll of [1.25, 1.5, 1.75])
        add(out, from + roll * beatS, 0.1, 0.13, rattle(0.2, 34));
    yield;
  }
}

/** Three drummers who listen to each other: low, open and slapped strokes, sixteen to the bar. */
const LOW = 'x.....x...x.....x..x..x...x...x.';
const OPEN = '..x.x...x..x..x...x.x...x.x..xx.';
const SLAP = '....x..x....x.x.....x..x....x..x';
const SHAKE = 'x.xxx.xxx.xxx.xxx.xxx.xxx.xxx.xx';

function* drums(out: Float32Array, beatS: number): Building<void> {
  const bars = Math.round(out.length / RATE / (beatS * 8));
  for (let bar = 0; bar < bars; bar += 1) {
    for (let i = 0; i < 32; i += 1) {
      const at = (bar * 32 + i) * (beatS / 4) + ((i * 7) % 5) * 0.0016;
      const loud = i % 8 === 0 ? 1.25 : 0.85 + ((i * 13 + bar * 5) % 7) * 0.05;
      if (LOW[i] === 'x') add(out, at, 0.42, 0.42 * loud, thump(72, 34, 10));
      if (OPEN[i] === 'x') add(out, at, 0.22, 0.2 * loud, thump(196, 60, 17));
      if (SLAP[i] === 'x' || (bar % 2 === 1 && i > 27))
        add(out, at, 0.1, 0.24 * loud, rattle(0.35, 48));
      if (SHAKE[i] === 'x') add(out, at, 0.05, 0.055 * loud, rattle(0, 70));
      yield;
    }
  }
}

/** Eight bars over two chords: the bass walks, the keys answer it. */
const BASS = [33, 0, 33, 45, 0, 43, 40, 0, 36, 0, 36, 48, 0, 38, 39, 40] as const;
const KEYS = Object.freeze([
  [57, 60, 64, 67],
  [57, 62, 66, 69],
]);

function* funk(out: Float32Array, beatS: number): Building<void> {
  for (let bar = 0; bar < 8; bar += 1) {
    const from = bar * 4 * beatS;
    const lift = bar % 4 === 3 ? 5 : bar % 2 === 1 ? 2 : 0;
    for (let i = 0; i < 16; i += 1) {
      const at = from + i * (beatS / 4);
      const key = BASS[i]!;
      if (key > 0)
        add(out, at, beatS * 0.3, 0.22, (t, lasts) => {
          const p = t * hertz(key + lift) * Math.PI * 2;
          const env = Math.min(1, t / 0.006) * Math.min(1, (lasts - t) / 0.03) * Math.exp(-t * 5);
          return (Math.sin(p) + Math.sin(p * 2) * 0.6 + Math.sin(p * 3) * 0.3) * env;
        });
      if (i % 4 === 0) add(out, at, 0.26, 0.42, thump(52, 70, 14));
      if (i % 8 === 4) add(out, at, 0.16, 0.26, rattle(0.12, 26));
      add(out, at, 0.05, i % 4 === 2 ? 0.12 : 0.05, rattle(0, i % 4 === 2 ? 40 : 90));
      yield;
    }
    for (const off of [0.75, 1.5, 2.75, 3.5])
      for (const key of KEYS[bar % 2]!)
        add(out, from + off * beatS, 0.16, 0.035, (t) => {
          const p = t * hertz(key + 12) * Math.PI * 2;
          return (Math.sin(p) + Math.sin(p * 3) * 0.4) * Math.exp(-t * 14);
        });
    yield;
  }
}

const TUNES = Object.freeze({
  band: { beatS: 0.52, beats: 32, play: band },
  drums: { beatS: 0.54, beats: 32, play: drums },
  funk: { beatS: 0.54, beats: 32, play: funk },
});
export type TuneName = keyof typeof TUNES;

/** Worked out the first time it is wanted, a note between two frames. */
export function* tuneOf(name: TuneName): Building<Tune> {
  const before = made.get(name);
  if (before !== undefined) return before;
  const { beatS, beats, play } = TUNES[name];
  const longS = beatS * beats;
  const samples = new Float32Array(Math.floor(longS * RATE));
  yield* play(samples, beatS);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.tanh(samples[i]!);
  const tune = { samples, longS };
  made.set(name, tune);
  return tune;
}

export interface Player {
  step(now: Readonly<Step>, isOn: boolean): void;
  stop(): void;
}

/** A tune that comes from a place, and is heard as far as `heardM` from it. */
export function createPlayer(
  host: WorldHost,
  { samples, longS }: Tune,
  x: number,
  z: number,
  heardM: number,
  loud: number,
): Player {
  let playing: SpeechSound | null = null;
  let leftS = 0;
  const stop = (): void => {
    playing?.stop(0.5);
    playing = null;
    leftS = 0;
  };
  return {
    stop,
    step(now, isOn): void {
      const [dx, dz] = [x - now.x, z - now.z];
      const away = Math.hypot(dx, dz);
      if (!isOn || away > heardM) {
        if (playing !== null) stop();
        return;
      }
      const look = now.camera.matrixWorld.elements;
      const turn = Math.atan2(-(look[8] ?? 0), -(look[10] ?? 1));
      const side = (-dx * Math.cos(turn) + dz * Math.sin(turn)) / Math.max(1, away);
      const pan = side * 0.7 * Math.min(1, away / 8);
      const near = (1 / (1 + (away / (heardM * 0.2)) ** 2)) * (1 - away / heardM);
      leftS -= now.deltaS;
      if (leftS <= 0) {
        playing = host.mixer.speech(samples, RATE, { gain: loud * near, pan });
        leftS = playing === null ? 1 : longS;
      } else playing?.place(loud * near, pan);
    },
  };
}
