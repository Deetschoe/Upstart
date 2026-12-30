/**
 * The player's own horn: held for as long as the button is, and a voice for every vehicle.
 *
 * Two reeds a little apart in a trumpet of tin, made on the spot like the horns in the traffic.
 * It works on any `BaseAudioContext`, so that what comes out can be looked at without a speaker.
 */

import type { FriendRideKind } from '@upstart/shared';

import type { VehicleKind } from '../traffic/vehicles.js';

export interface HornVoice {
  /** The lower of the two reeds. */
  readonly hz: number;
  /** How far the other one is above it. */
  readonly apart: number;
  /** Where the tin stops passing it on. Low is a big dull horn, high a small tinny one. */
  readonly cutoffHz: number;
  /** Air has to get going in a big one. */
  readonly attackS: number;
}

/** The player's own car is small and old, and sounds it. */
export type HornKind = VehicleKind | 'own';

export const HORN_VOICES: Readonly<Record<HornKind, HornVoice>> = Object.freeze({
  own: { hz: 392, apart: 1.19, cutoffHz: 1900, attackS: 0.03 },
  waymore: { hz: 523, apart: 1.26, cutoffHz: 2300, attackS: 0.02 },
  sedan: { hz: 415, apart: 1.26, cutoffHz: 2400, attackS: 0.02 },
  hatch: { hz: 466, apart: 1.19, cutoffHz: 2900, attackS: 0.015 },
  pickup: { hz: 349, apart: 1.26, cutoffHz: 2100, attackS: 0.025 },
  van: { hz: 370, apart: 1.2, cutoffHz: 1800, attackS: 0.03 },
  truck: { hz: 220, apart: 1.34, cutoffHz: 1400, attackS: 0.07 },
  bus: { hz: 233, apart: 1.26, cutoffHz: 1500, attackS: 0.06 },
  cyclist: { hz: 1568, apart: 2.76, cutoffHz: 9000, attackS: 0.012 },
  police: { hz: 415, apart: 1.335, cutoffHz: 2700, attackS: 0.02 },
  tourbus: { hz: 247, apart: 1.26, cutoffHz: 1500, attackS: 0.06 },
  motorbike: { hz: 494, apart: 1.12, cutoffHz: 3200, attackS: 0.012 },
});

/** What somebody is in, as friends are told it. Their own car and bicycle have names of their own. */
export function hornOf(ride: FriendRideKind | undefined): HornKind {
  if (ride === undefined || ride === 'car') return 'own';
  return ride === 'bike' ? 'cyclist' : ride;
}

/** The houses across the street, and the ones behind them. */
const ECHOES: readonly { readonly afterS: number; readonly gain: number }[] = [
  { afterS: 0.13, gain: 0.32 },
  { afterS: 0.29, gain: 0.18 },
];
const ECHO_CUTOFF_HZ = 1100;
const RELEASE_S = 0.07;
/** A reed starts flat and is pushed up to its note, and sags again as the air goes. */
const FLAT = 0.955;
const SILENT = 0.0001;

export interface HeldHorn {
  /** For one that is somebody else's and moves: how loud, and from which side. */
  place(gain: number, pan: number): void;
  /** Lets go of it, at `atS` on the clock of the context or at once. */
  stop(atS?: number): void;
}

export function startHorn(
  context: BaseAudioContext,
  out: AudioNode,
  voice: HornVoice,
  loudness: number,
  startPan = 0,
): HeldHorn {
  const from = context.currentTime;
  const tin = context.createBiquadFilter();
  tin.type = 'lowpass';
  tin.frequency.value = voice.cutoffHz;
  // The honk in a honk: what a trumpet this size likes best.
  const trumpet = context.createBiquadFilter();
  trumpet.type = 'peaking';
  trumpet.frequency.value = voice.hz * 2.6;
  trumpet.Q.value = 1.1;
  trumpet.gain.value = 7;
  const breath = context.createGain();
  breath.gain.setValueAtTime(SILENT, from);
  breath.gain.linearRampToValueAtTime(1, from + voice.attackS);
  const level = context.createGain();
  level.gain.value = loudness;
  const side = context.createStereoPanner();
  side.pan.value = startPan;
  tin.connect(trumpet).connect(breath).connect(level).connect(side).connect(out);

  const far = context.createBiquadFilter();
  far.type = 'lowpass';
  far.frequency.value = ECHO_CUTOFF_HZ;
  far.connect(side);
  const echoes = ECHOES.map(({ afterS, gain }) => {
    const delay = context.createDelay(0.5);
    delay.delayTime.value = afterS;
    const share = context.createGain();
    share.gain.value = gain;
    level.connect(delay).connect(share).connect(far);
    return [delay, share] as const;
  });

  const reeds = [voice.hz, voice.hz * voice.apart].map((hz, index) => {
    const reed = context.createOscillator();
    reed.type = 'sawtooth';
    reed.frequency.setValueAtTime(hz * FLAT, from);
    // Not both at once, or the pair of them is a doorbell.
    reed.frequency.linearRampToValueAtTime(hz, from + voice.attackS * (1.6 + index));
    const share = context.createGain();
    share.gain.value = index === 0 ? 0.3 : 0.24;
    reed.connect(share).connect(tin);
    reed.start(from);
    return { reed, share, hz };
  });

  /** The last house has answered. */
  const clearUp = (): void => {
    for (const { share } of reeds) share.disconnect();
    for (const [delay, share] of echoes) {
      delay.disconnect();
      share.disconnect();
    }
    for (const node of [tin, trumpet, breath, level, far, side]) node.disconnect();
  };

  let live = true;
  return {
    place(gain, pan): void {
      if (!live) return;
      level.gain.setTargetAtTime(gain, context.currentTime, 0.05);
      side.pan.setTargetAtTime(pan, context.currentTime, 0.05);
    },
    stop(atS = context.currentTime): void {
      if (!live) return;
      live = false;
      const reached = Math.min(1, Math.max(SILENT, (atS - from) / voice.attackS));
      // From where it has got to: a step here is a click.
      breath.gain.cancelScheduledValues(atS);
      breath.gain.setValueAtTime(reached, atS);
      breath.gain.setTargetAtTime(0, atS, RELEASE_S / 4);
      // The reeds go on with nobody hearing them until the echoes are through.
      const lastS = atS + RELEASE_S * 2 + (ECHOES.at(-1)?.afterS ?? 0);
      for (const { reed, hz } of reeds) {
        reed.frequency.cancelScheduledValues(atS);
        reed.frequency.setTargetAtTime(hz * FLAT, atS, RELEASE_S);
        reed.stop(lastS);
      }
      const last = reeds.at(-1)?.reed;
      if (last !== undefined) last.onended = clearUp;
    },
  };
}
