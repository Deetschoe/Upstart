/** What a station sounds like, worked out sample by sample: the game's pack has no trains in it. */

import type { Mixer } from '../audio/mixer.js';
import type { SpeechSound } from '../audio/mixer.js';
import { noise, sound } from '../sights/sounds.js';

const RATE = 22050;
const TAU = Math.PI * 2;
const smooth = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};

/** It begins as wind, is a roar when the first car passes, and ends in brakes. */
export const ARRIVE_S = 13;
/** Seconds into it at which the train stands. */
export const STANDS_AT_S = 11.2;
const arrive = (): Float32Array =>
  sound('bart-arrive', ARRIVE_S, () => {
    const [low, wind, grit] = [noise(0.985), noise(0.8), noise(0.3)];
    let turn = 0;
    let whine = 0;
    return (t) => {
      const near = smooth((t - 1) / 7.5);
      const slow = 1 - smooth((t - 6) / (STANDS_AT_S - 6));
      const gone = 1 - smooth((t - STANDS_AT_S + 0.5) / 1.6);
      // The wheels sing a third lower as it slows down, which is what everybody knows it by.
      const hz = 210 + 520 * slow;
      turn += hz / RATE;
      whine += (hz * 1.49) / RATE;
      const clack = Math.exp(-((t * (1.2 + 3.4 * slow)) % 1) * 9) * grit() * 0.35 * slow;
      const sing = (Math.sin(turn * TAU) + 0.6 * Math.sin(whine * TAU)) * 0.075 * near;
      const hiss = t > STANDS_AT_S ? grit() * 0.3 * Math.exp(-(t - STANDS_AT_S) * 4) : 0;
      return (low() * 7 * near + wind() * 0.34 * smooth(t / 5) + clack + sing) * gone + hiss;
    };
  });

export const LEAVE_S = 9;
const leave = (): Float32Array =>
  sound('bart-leave', LEAVE_S, () => {
    const [low, wind] = [noise(0.985), noise(0.8)];
    let turn = 0;
    return (t) => {
      const fast = smooth(t / 6);
      const gone = 1 - smooth((t - 4.5) / 4.5);
      turn += (170 + 640 * fast) / RATE;
      return (
        (low() * 6.5 * fast + wind() * 0.24 * fast + Math.sin(turn * TAU) * 0.08 * smooth(t)) * gone
      );
    };
  });

/** Inside, between two stations: louder than anybody talks in there. */
export const RIDE_S = 8;
const riding = (): Float32Array =>
  sound('bart-ride', RIDE_S, () => {
    const [low, wind, grit] = [noise(0.98), noise(0.7), noise(0.2)];
    let turn = 0;
    return (t) => {
      const ends = Math.min(smooth(t / 0.8), smooth((RIDE_S - t) / 0.8));
      turn += (690 + 24 * Math.sin(t * 1.7)) / RATE;
      const clack = Math.exp(-((t * 3.1) % 1) * 11) * grit() * 0.22;
      return (low() * 5 + wind() * 0.16 + clack + Math.sin(turn * TAU) * 0.05) * ends;
    };
  });

const beep = (name: string, parts: readonly (readonly [hz: number, from: number, to: number])[]) =>
  sound(`bart-${name}`, Math.max(...parts.map(([, , to]) => to)) + 0.02, () => (t) => {
    for (const [hz, from, to] of parts) {
      if (t < from || t > to) continue;
      const edge = Math.min(1, (t - from) * 300, (to - t) * 300);
      return (Math.sin(t * hz * TAU) + 0.25 * Math.sign(Math.sin(t * hz * TAU))) * 0.4 * edge;
    }
    return 0;
  });
const YES = [[1976, 0, 0.09]] as const;
const NO = [[392, 0, 0.13], [392, 0.19, 0.32], [294, 0.38, 0.62]] as const; // prettier-ignore

/** The leaves go into the cabinets with a clap. */
const leaves = (): Float32Array =>
  sound('bart-leaves', 0.3, () => {
    const [dull, sharp] = [noise(0.9), noise(0.4)];
    return (t) =>
      dull() * 3 * Math.exp(-t * 22) + sharp() * 0.3 * Math.exp(-Math.abs(t - 0.1) * 60);
  });
const doors = (): Float32Array =>
  sound('bart-doors', 1.2, () => {
    const air = noise(0.45);
    return (t) => air() * (0.4 * smooth(t / 0.15) * (1 - smooth((t - 0.3) / 0.8)) + (t > 1.05 ? Math.exp(-(t - 1.05) * 40) * 0.9 : 0)); // prettier-ignore
  });

/** Half steps over a low string, two to a beat. Nobody's song, but it wants to be one. */
const TUNE: readonly number[] = Object.freeze([
  12, 19, 24, 28, 24, 19, 10, 17, 22, 26, 22, 17, 8, 15, 20, 24, 27, 24, 20, 15, 7, 14, 19, 23, 26, 23, 19, 14,
]); // prettier-ignore
const NOTE_S = 0.27;
const string = (half: number): Float32Array =>
  sound(`bart-string-${String(half)}`, 1.4, () => {
    const long = Math.round(RATE / (82.41 * 2 ** (half / 12)));
    const hiss = noise(0.2);
    const ring = Float32Array.from({ length: long }, hiss);
    let at = 0;
    return (t) => {
      const next = (at + 1) % long;
      const here = ring[at] ?? 0;
      ring[at] = ((here + (ring[next] ?? 0)) / 2) * 0.996;
      at = next;
      return here * 0.8 * Math.min(1, (1.4 - t) * 2);
    };
  });

export interface StationSounds {
  /** A train of one of the two tracks, by when it stops. `far` is 0 beside it, 1 out of earshot. */
  train(track: number, run: number, sinceS: number, doorsAre: number, far: number, isAboard: boolean): void; // prettier-ignore
  /** Between two stations, while somebody sits in it. */
  ride(isMoving: boolean): void;
  gate(isYes: boolean, far: number): void;
  /** What the guitar is at. True while it plays and does not only ring. */
  busk(nowS: number, far: number): boolean;
  /** Two notes before somebody says something over the loudspeakers. */
  chime(): void;
  hush(): void;
}

const CHIME_FALL = [{ hz: 880, atS: 0 }, { hz: 659.3, atS: 0.22 }] as const; // prettier-ignore

export function createSounds(mixer: Mixer): StationSounds {
  const play = (samples: Float32Array, gain: number): SpeechSound | null =>
    gain <= 0.004 ? null : mixer.speech(samples, RATE, { gain, pan: 0 });
  const heard = [0, 1].map(() => ({ arrive: -1, leave: -1, open: -1, shut: -1 }));
  const live = new Map<string, { readonly sound: SpeechSound; endsS: number }>();
  let atS = 0;
  let rideS = 0;
  let noteNow = -1;
  const keep = (name: string, samples: Float32Array, gain: number, lastsS: number): void => {
    const one = play(samples, gain);
    if (one !== null) live.set(name, { sound: one, endsS: atS + lastsS });
  };
  return {
    train(track, run, sinceS, doorsAre, far, isAboard): void {
      const known = heard[track > 0 ? 1 : 0];
      if (known === undefined) return;
      const loud = (1 - far) ** 2 * (isAboard ? 0.35 : 0.85);
      const id = track > 0 ? 'n' : 's';
      for (const kind of ['arrive', 'leave'] as const) live.get(kind + id)?.sound.place(loud, 0);
      if (sinceS > -STANDS_AT_S && sinceS < -STANDS_AT_S + 1.2 && known.arrive !== run) {
        known.arrive = run;
        keep(`arrive${id}`, arrive(), loud, ARRIVE_S);
      }
      if (sinceS > 13.9 && sinceS < 15.5 && known.leave !== run) {
        known.leave = run;
        keep(`leave${id}`, leave(), loud, LEAVE_S);
      }
      if (sinceS > 0.5 && sinceS < 2 && known.open !== run) {
        known.open = run;
        play(doors(), loud * 0.8);
        if (loud > 0.12) mixer.musicBox([{ hz: 1174.7, atS: 0 }, { hz: 1480, atS: 0.18 }]); // prettier-ignore
      }
      if (sinceS > 11.2 && sinceS < 12.2 && doorsAre > 0 && known.shut !== run) {
        known.shut = run;
        if (loud > 0.12) mixer.musicBox([0, 0.32, 0.64].map((from) => ({ hz: 1318.5, atS: from })));
        play(doors(), loud * 0.8);
      }
    },
    ride(isMoving): void {
      const nowS = performance.now() / 1000;
      atS = nowS;
      for (const [name, { endsS }] of live) if (endsS < nowS) live.delete(name);
      if (!isMoving || nowS < rideS) return;
      rideS = nowS + RIDE_S - 0.8;
      keep('ride', riding(), 0.5, RIDE_S);
    },
    gate(isYes, far): void {
      const loud = (1 - far) ** 2;
      play(beep(isYes ? 'yes' : 'no', isYes ? YES : NO), 0.32 * loud);
      if (isYes) play(leaves(), 0.5 * loud);
    },
    busk(nowS, far): boolean {
      const note = Math.floor(nowS / NOTE_S);
      const at = note % (TUNE.length * 2 + 10);
      const isPlaying = at < TUNE.length * 2;
      if (note !== noteNow) {
        noteNow = note;
        if (isPlaying) play(string(TUNE[at % TUNE.length] ?? 12), 0.34 * Math.max(0, 1 - far) ** 2);
      }
      return isPlaying;
    },
    chime(): void {
      mixer.musicBox(CHIME_FALL);
    },
    hush(): void {
      for (const { sound: one } of live.values()) one.stop(0.4);
      live.clear();
      rideS = 0;
    },
  };
}
