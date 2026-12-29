/**
 * Every sound of the world on one tape, which can be slowed with a finger.
 *
 * Slowed time has to be heard on whatever is playing already: an engine, a voice half way through
 * a word, the music of a chase. All of them have a `detune`, which moves pitch and speed together
 * and leaves alone the `playbackRate` that each is being driven with. So one number, in cents, is
 * wired into the `detune` of everything, and the audio clock slides it without a step.
 *
 * It also counts how much tape has run, because a sound that is slowed is further back in itself
 * than the clock says: the lips of somebody talking and the next layer of the music need to know.
 */

const CENTS = 1200;

/** The part of a buffer source or an oscillator that this needs. */
export interface Held {
  /** Missing on a recording in some browsers. Those play at their own speed, only duller. */
  readonly detune?: AudioParam;
  addEventListener(type: 'ended', listener: () => void, options: { readonly once: true }): void;
}

export interface Tape {
  /** Puts a sound on the tape, until it ends. Before it is started. */
  hold(source: Held): void;
  /** Slides to `rate` times the usual speed. */
  slide(rate: number, overS: number): void;
  /** The speed at this moment. What is due later from now is divided by it. */
  readonly rate: number;
  /** Seconds of sound that have run since the beginning. */
  readonly playedS: number;
  dispose(): void;
}

/** Seconds of tape that run in `forS` while the speed slides from one pitch to the other. */
export function runS(fromCents: number, toCents: number, forS: number): number {
  const [from, to] = [2 ** (fromCents / CENTS), 2 ** (toCents / CENTS)];
  const bend = ((toCents - fromCents) / CENTS) * Math.LN2;
  // Straight in pitch is a curve in speed, and this is the area under it.
  return Math.abs(bend) < 1e-9 ? from * forS : ((to - from) / bend) * forS;
}

export function createTape(
  context: Pick<BaseAudioContext, 'currentTime' | 'createConstantSource'>,
  /** Whether this browser can bend a recording at all. */
  canBend = typeof AudioBufferSourceNode !== 'undefined' &&
    'detune' in AudioBufferSourceNode.prototype,
): Tape {
  const cents = context.createConstantSource();
  cents.offset.value = 0;
  cents.start();
  let slide = { atS: context.currentTime, overS: 0, from: 0, to: 0, played: 0 };

  function now(): { cents: number; played: number } {
    const sinceS = Math.max(0, context.currentTime - slide.atS);
    const slidS = Math.min(sinceS, slide.overS);
    const at =
      slidS >= slide.overS
        ? slide.to
        : slide.from + (slide.to - slide.from) * (slidS / slide.overS);
    return {
      cents: at,
      played:
        slide.played + runS(slide.from, at, slidS) + runS(slide.to, slide.to, sinceS - slidS),
    };
  }

  return {
    hold(source): void {
      const { detune } = source;
      if (detune === undefined || !canBend) return;
      cents.connect(detune);
      source.addEventListener('ended', () => cents.disconnect(detune), { once: true });
    },
    slide(rate, overS): void {
      if (!canBend) return;
      const { cents: from, played } = now();
      const to = CENTS * Math.log2(rate);
      const atS = context.currentTime;
      slide = { atS, overS, from, to, played };
      cents.offset.cancelScheduledValues(atS);
      cents.offset.setValueAtTime(from, atS);
      cents.offset.linearRampToValueAtTime(to, atS + overS);
    },
    get rate(): number {
      return 2 ** (now().cents / CENTS);
    },
    get playedS(): number {
      return now().played;
    },
    dispose(): void {
      cents.stop();
      cents.disconnect();
    },
  };
}
