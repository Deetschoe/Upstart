/**
 * The voices of the sea lions. No recording: a bark is a pulse of the throat, a hard edge and the
 * hollow of the mouth over it, worked out once for each size of animal and played a little higher
 * or lower every time.
 */

import type { Mixer } from '../audio/mixer.js';
import { noise, sound } from '../sights/sounds.js';
import type { Kind } from './lion-mind.js';

const RATE = 22050;

/** One bark: `low` hertz at its end, `lasts` seconds, and how much gravel there is in it. */
function bark(name: string, low: number, lasts: number, gravel: number): Float32Array {
  return sound(name, lasts, () => {
    let phase = 0;
    const breath = noise(0.35);
    // Two hollows ring on every pulse: the throat and the mouth.
    let [a1, a2, b1, b2] = [0, 0, 0, 0];
    const ring = (hertz: number, wide: number): readonly [number, number] => {
      const r = Math.exp((-Math.PI * wide) / RATE);
      return [2 * r * Math.cos((2 * Math.PI * hertz) / RATE), -r * r];
    };
    return (t) => {
      const share = t / lasts;
      const pitch = low * (1.12 + 0.5 * Math.sin(Math.min(1, share * 1.5) * Math.PI) ** 1.5);
      phase += pitch / RATE;
      const cycle = phase % 1;
      // Every other pulse is weaker, which is what makes it hoarse.
      const odd = Math.floor(phase) % 2 === 0 ? 1 : 1 - gravel;
      const pulse = (cycle < 0.32 ? Math.sin((cycle / 0.32) * Math.PI) : -0.32) * odd;
      const drive = pulse + breath() * gravel * 1.4;
      const open = Math.sin(Math.min(1, share * 1.15) * Math.PI);
      const [p1, p2] = ring(low * 2.1 + 260 + 280 * open, 190);
      const [q1, q2] = ring(low * 3 + 900 + 340 * open, 300);
      const one = drive * 0.09 + p1 * a1 + p2 * a2;
      a2 = a1;
      a1 = one;
      const two = drive * 0.1 + q1 * b1 + q2 * b2;
      b2 = b1;
      b1 = two;
      const loud = Math.min(1, t / 0.018) * Math.max(0, 1 - share) ** 0.7;
      return Math.tanh((one * 1.25 + two * 0.85 + drive * 0.16) * 1.5) * loud * 0.8;
    };
  });
}

/** A long rattling breath through the teeth. */
const growl = (): Float32Array =>
  sound('lion-growl', 1.1, () => {
    const air = noise(0.6);
    let phase = 0;
    return (t) => {
      phase += (62 + 18 * Math.sin(t * 5.1)) / RATE;
      const flap = Math.max(0, Math.sin(phase * Math.PI * 2)) ** 3;
      const loud = Math.sin(Math.min(1, t / 1.1) * Math.PI);
      return Math.tanh((air() * 3.2 + 0.5) * flap * 1.6) * loud * 0.7;
    };
  });

/** Wet fur, shaken. */
const shake = (): Float32Array =>
  sound('lion-shake', 0.8, () => {
    const air = noise(0.15);
    return (t) => air() * (0.5 + 0.5 * Math.sin(t * 70)) * Math.max(0, 1 - t / 0.8) * 0.5;
  });

const voiceOf = (kind: Kind): Float32Array => {
  if (kind === 'bull') return bark('lion-bull', 175, 0.25, 0.42);
  if (kind === 'cow') return bark('lion-cow', 265, 0.22, 0.34);
  if (kind === 'young') return bark('lion-young', 330, 0.2, 0.3);
  return bark('lion-pup', 520, 0.36, 0.22);
};

/** From how far off a single one can be told, metres: it is a loud animal. */
const HALF_M = 24;
const GONE_M = 300;

export interface Ear {
  readonly x: number;
  readonly z: number;
  /** Which way the camera looks. */
  readonly lookRad: number;
}

export interface Voices {
  bark(kind: Kind, x: number, z: number, strength: number): void;
  growl(x: number, z: number): void;
  shake(x: number, z: number): void;
  /** How loud something is from there, and on which side. */
  heardAt(x: number, z: number): { readonly near: number; readonly pan: number };
  listen(ear: Ear, night: boolean): void;
  /** The rest of them, whom one does not see bark: a bark somewhere every so often. */
  murmur(deltaS: number, x: number, z: number, chorus: number): void;
}

export function createVoices(mixer: Mixer): Voices {
  let ear: Ear = { x: 0, z: 0, lookRad: 0 };
  let quiet = 1;
  let nextS = 0;
  let turn = 0;
  let run = 0;
  const heardAt = (x: number, z: number): { near: number; pan: number } => {
    const [dx, dz] = [x - ear.x, z - ear.z];
    const away = Math.hypot(dx, dz);
    const near = away > GONE_M ? 0 : (1 / (1 + (away / HALF_M) ** 1.35)) * (1 - away / GONE_M);
    // Right of the way one looks: heading nought faces +z, where right is -x.
    const side = away < 1 ? 0 : (-dx * Math.cos(ear.lookRad) + dz * Math.sin(ear.lookRad)) / away;
    return { near, pan: Math.max(-0.85, Math.min(0.85, side * Math.min(1, away / 8))) };
  };
  const play = (samples: Float32Array, x: number, z: number, gain: number): void => {
    const { near, pan } = heardAt(x, z);
    if (near * gain < 0.004) return;
    // No two the same: a little higher or lower every time.
    turn += 1;
    const rateHz = RATE * (0.91 + ((turn * 31) % 19) * 0.01);
    mixer.speech(samples, rateHz, { gain: gain * near * quiet, pan });
  };
  return {
    heardAt,
    bark(kind, x, z, strength): void {
      const size = kind === 'bull' ? 0.5 : kind === 'pup' ? 0.24 : 0.36;
      play(voiceOf(kind), x, z, size * strength);
    },
    growl(x, z): void {
      play(growl(), x, z, 0.34);
    },
    shake(x, z): void {
      play(shake(), x, z, 0.22);
    },
    listen(now, night): void {
      ear = now;
      quiet = night ? 0.5 : 1;
    },
    murmur(deltaS, x, z, chorus): void {
      nextS -= deltaS;
      if (nextS > 0) return;
      run += 1;
      // In runs of a few, as they do, and then a breath.
      const isRun = run % 7 !== 0;
      nextS = isRun
        ? 0.24 + ((run * 37) % 11) * 0.02
        : (1.1 + ((run * 13) % 9) * 0.25) / (0.4 + chorus);
      const kind = (['bull', 'cow', 'cow', 'young'] as const)[Math.floor(run / 7) % 4] ?? 'cow';
      const spread = ((run * 29) % 31) - 15;
      play(voiceOf(kind), x + spread, z - spread * 0.7, 0.2 + chorus * 0.12);
    },
  };
}
