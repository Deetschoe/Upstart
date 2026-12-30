/**
 * The horn of whatever the player is driving, and what the city is told about it.
 *
 * The sound lasts as long as the button is down. The city does not listen every frame: it hears
 * of a blast when it begins, and again now and then while it goes on.
 */

import type { HeldHorn, HornKind } from '../audio/car-horn.js';
import type { Mixer } from '../audio/mixer.js';

/** What a honk is to whoever is near enough. */
export interface Honk {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly speedMps: number;
  /** From the middle to the front bumper. */
  readonly noseM: number;
  /** A bicycle's bell, which is a request and not an order. */
  readonly isBell: boolean;
  /** `0` for the beginning of one, and up from there while it is held. */
  readonly nth: number;
}

/** What somebody sits in, with the horn that goes with it. */
export interface Hooter {
  readonly kind: HornKind;
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
  readonly speedMps: number;
  readonly noseM: number;
}

export interface Horn {
  /** Lit in the panel for as long as this is true. */
  readonly isSounding: boolean;
  /**
   * @param from What is being driven, `null` with nobody at a wheel.
   * @param isTakenBack The press turned out to be something else, so it is not drawn out to a beep.
   */
  step(isHeld: boolean, from: Hooter | null, deltaS: number, isTakenBack?: boolean): void;
}

/** The shortest there is. A tap is one frame, and one frame of horn is a click. */
export const SHORTEST_S = 0.16;
/** How often a horn that is leaned on is news again. */
export const NEWS_EVERY_S = 1.2;
const RING_EVERY_S = 0.42;
const LOUDNESS = 0.42;

export function createHorn(
  mixer: Mixer,
  heard: (honk: Honk) => void,
  /** The horn has started, or stopped. For friends elsewhere in the same city. */
  onChange: (kind: HornKind, isOn: boolean) => void = () => undefined,
): Horn {
  let kind: HornKind | null = null;
  let held: HeldHorn | null = null;
  let forS = 0;
  let news = 0;
  let rings = 0;

  const letGo = (): void => {
    held?.stop();
    held = null;
    if (kind !== null) onChange(kind, false);
    kind = null;
  };

  return {
    get isSounding() {
      return kind !== null;
    },
    step(isHeld, from, deltaS, isTakenBack = false): void {
      if (kind !== null) {
        forS += deltaS;
        if (from?.kind !== kind || (!isHeld && (isTakenBack || forS >= SHORTEST_S))) letGo();
      }
      if (from === null || (kind === null && !isHeld)) return;
      const isBell = from.kind === 'cyclist';
      if (kind === null) {
        kind = from.kind;
        forS = 0;
        news = 0;
        rings = 0;
        if (!isBell) held = mixer.holdHorn(kind, LOUDNESS);
        onChange(kind, true);
      }
      if (isBell && forS >= rings * RING_EVERY_S) {
        rings += 1;
        if (!mixer.cue('bikeBell')) mixer.horn({ hz: 1568, gain: 0.12, beeps: 2, lengthS: 0.12 });
      }
      if (forS < news * NEWS_EVERY_S) return;
      heard({
        x: from.x,
        z: from.z,
        headingRad: from.headingRad,
        speedMps: from.speedMps,
        noseM: from.noseM,
        isBell,
        nth: news,
      });
      news += 1;
    },
  };
}
