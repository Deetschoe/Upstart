/**
 * Rust, made and not recorded: metal that sticks and slips, a mudguard on one screw, and a chain
 * that has stopped caring which tooth it is on.
 */

import { uiSound } from '../audio/ui-sound.js';

type Make = (context: BaseAudioContext, out: AudioNode, atS: number) => void;

const hisses = new WeakMap<BaseAudioContext, AudioBuffer>();

function hissOf(context: BaseAudioContext): AudioBuffer {
  const made = hisses.get(context);
  if (made !== undefined) return made;
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.5), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  hisses.set(context, buffer);
  return buffer;
}

function fade(
  context: BaseAudioContext,
  out: AudioNode,
  atS: number,
  gain: number,
  longS: number,
): GainNode {
  const node = context.createGain();
  node.gain.setValueAtTime(0.0001, atS);
  node.gain.exponentialRampToValueAtTime(gain, atS + Math.min(0.02, longS * 0.2));
  node.gain.exponentialRampToValueAtTime(0.0001, atS + longS);
  node.connect(out);
  return node;
}

function band(
  context: BaseAudioContext,
  out: AudioNode,
  hz: number,
  sharp: number,
): BiquadFilterNode {
  const node = context.createBiquadFilter();
  node.type = 'bandpass';
  node.frequency.value = hz;
  node.Q.value = sharp;
  node.connect(out);
  return node;
}

/** A knock on something hollow and loose. */
const knock =
  (hz: number, longS: number, gain: number, sharp = 6): Make =>
  (context, out, atS) => {
    const source = context.createBufferSource();
    source.buffer = hissOf(context);
    source.connect(band(context, fade(context, out, atS, gain, longS), hz, sharp));
    source.start(atS, Math.random() * 0.3, longS + 0.02);
  };

/** Dry metal on dry metal: it sticks and slips so fast that it is nearly a note. */
const creak =
  (fromHz: number, toHz: number, longS: number, gain: number): Make =>
  (context, out, atS) => {
    const to = fade(context, out, atS, gain, longS);
    const source = context.createOscillator();
    source.type = 'sawtooth';
    source.frequency.setValueAtTime(fromHz * 0.11, atS);
    source.frequency.linearRampToValueAtTime(toHz * 0.11, atS + longS * 0.7);
    source.frequency.linearRampToValueAtTime(fromHz * 0.1, atS + longS);
    for (const [times, sharp] of [
      [1, 9],
      [2.1, 14],
      [3.4, 12],
    ] as const) {
      const filter = band(context, to, fromHz * times, sharp);
      filter.frequency.setValueAtTime(fromHz * times, atS);
      filter.frequency.linearRampToValueAtTime(toHz * times, atS + longS * 0.8);
      source.connect(filter);
    }
    source.start(atS);
    source.stop(atS + longS + 0.03);
  };

/** The part of it that dogs hear first. */
const squeal =
  (fromHz: number, toHz: number, longS: number, gain: number): Make =>
  (context, out, atS) => {
    const source = context.createOscillator();
    const shake = context.createOscillator();
    const depth = context.createGain();
    source.type = 'triangle';
    source.frequency.setValueAtTime(fromHz, atS);
    source.frequency.linearRampToValueAtTime(toHz, atS + longS);
    shake.frequency.value = 31 + Math.random() * 14;
    depth.gain.value = fromHz * 0.035;
    shake.connect(depth);
    depth.connect(source.frequency);
    source.connect(fade(context, out, atS, gain, longS));
    for (const one of [source, shake]) {
      one.start(atS);
      one.stop(atS + longS + 0.03);
    }
  };

function play(...parts: readonly (readonly [atS: number, make: Make])[]): void {
  uiSound.synth((context, out) => {
    for (const [atS, make] of parts) make(context, out, context.currentTime + atS);
  });
}

const about = (value: number, by = 0.12): number => value * (1 - by + Math.random() * by * 2);

/**
 * Half a turn of the pedals. The left one says one thing and the right one another.
 *
 * @param pace 0 to 1, how fast they go round.
 * @param failing 0 to 1, how far gone it is.
 */
export function pedalStroke(isLeft: boolean, pace: number, failing: number): void {
  const longS = Math.max(0.1, about(0.4 - 0.26 * pace));
  const loud = 0.5 + 0.35 * pace + 0.3 * failing;
  const hz = isLeft ? 620 : 880;
  play(
    [0, creak(about(hz), about(hz * 1.5), longS, 0.5 * loud)],
    [longS * 0.35, squeal(about(isLeft ? 1750 : 2350), about(isLeft ? 2250 : 1900), longS * 0.7, 0.045 * loud)], // prettier-ignore
    ...(isLeft ? ([[longS * 0.9, knock(about(310), 0.05, 0.5 * loud)]] as const) : []),
  );
}

/** The mudguard, the bell without a lid, and whatever is loose in the frame. */
export function rattle(pace: number): void {
  const count = 2 + Math.floor(Math.random() * 2 + pace * 2);
  play(
    ...Array.from(
      { length: count },
      (_, i) =>
        [i * about(0.045, 0.3), knock(about(2700, 0.35), 0.03, about(0.2, 0.4) * (0.5 + pace), 9)] as const, // prettier-ignore
    ),
  );
}

/** The chain jumps a tooth, and the foot goes with it. */
export function chainSlips(): void {
  play(
    [0, knock(1500, 0.05, 0.7, 3)],
    [0.05, knock(420, 0.09, 0.9, 4)],
    [0.06, knock(3300, 0.06, 0.3, 8)],
  );
}

/** Once a turn, from a wheel that has corners. */
export function thump(failing: number): void {
  play([0, knock(95, 0.13, 1.1 * (0.5 + failing), 2)], [0.02, knock(760, 0.05, 0.4 * failing, 5)]);
}

/** The first noise that is not like the others. */
export function startsToGo(): void {
  play(
    [0, squeal(1500, 3100, 0.55, 0.12)],
    [0.1, creak(500, 1300, 0.6, 0.7)],
    [0.6, knock(520, 0.1, 1, 3)],
    [0.74, knock(1900, 0.06, 0.5, 7)],
  );
}

const falls = (from: number, count: number, hz: number): readonly (readonly [number, Make])[] =>
  Array.from({ length: count }, (_, i) => [
    from + i * about(0.07 + i * 0.012, 0.25),
    knock(about(hz, 0.3), 0.05, 0.6 * 0.86 ** i, 9),
  ]);

const LAST = Object.freeze({
  /** Off, round the hub, and along the street behind. */
  chain: () => {
    play(
      [0, knock(1300, 0.08, 1.1, 3)],
      [0.08, creak(900, 340, 0.5, 0.8)],
      ...falls(0.2, 11, 3400),
    );
  },
  /** Something that held the pedals has stopped doing so. */
  clunk: () => {
    play([0, knock(130, 0.22, 1.5, 2)], [0.02, knock(640, 0.16, 1.1, 5)], [0.3, knock(240, 0.14, 0.9, 3)], ...falls(0.45, 5, 1700)); // prettier-ignore
  },
  /** Round, then not. */
  egg: () => {
    play([0, knock(110, 0.16, 1.4, 2)], ...falls(0.05, 7, 5200), [0.2, squeal(2600, 700, 0.6, 0.12)], [0.42, knock(100, 0.16, 1.2, 2)], [0.72, knock(90, 0.2, 1, 2)]); // prettier-ignore
  },
});

export function dies(how: keyof typeof LAST): void {
  LAST[how]();
}

/** Down on its side, with the one pedal still going round. */
export function fallsOver(): void {
  play([0, knock(210, 0.12, 1.1, 3)], [0.03, knock(2300, 0.09, 0.6, 6)], ...falls(0.12, 6, 2600));
}
