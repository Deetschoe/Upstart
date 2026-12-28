/**
 * What somebody in the cast is made of. The people themselves are in `cast-*.ts`.
 */

import type { CharacterLook } from '../character/look.js';
import type { PersonId } from './cast-ids.js';

/** One of the player's answers, and what it gets them. */
export interface Reply {
  readonly say: string;
  readonly answer: readonly string[];
  /** Remembered about the player from now on. A topic can wait for it with `needs`. */
  readonly sets?: string;
}

export interface Topic {
  readonly id: string;
  /** One box of text each. */
  readonly lines: readonly string[];
  readonly replies?: readonly Reply[];
  /** Kept back until this was said to them, in an earlier talk than this one. */
  readonly needs?: string;
}

/** Everything somebody has to say. Lists without a comment are "any one of these". */
export interface Voice {
  /** All of these, in order, the first time. */
  readonly first: readonly string[];
  readonly again: readonly string[];
  readonly topics: readonly Topic[];
  readonly bye: readonly string[];
  /** Shouted in the street, so short. */
  readonly bumped: readonly string[];
  readonly punched: readonly string[];
  readonly missed: readonly string[];
  readonly hitByCar: readonly string[];
  readonly hitByBike: readonly string[];
  /** How the next talk opens after any of the last three. */
  readonly grudge: readonly string[];
  /** After fists, for anybody whose grudge is about a windscreen. */
  readonly grudgePunch?: readonly string[];
  readonly drunk: readonly string[];
  readonly night: readonly string[];
  readonly fog: readonly string[];
}

/** What somebody does with their hands while standing about. */
export type Idle = 'phone' | 'arms-crossed' | 'hands-on-hips' | 'look-up' | 'paint' | 'plain';

export type Haunt =
  /** Walks the pavements round a point. */
  | {
      readonly kind: 'stroll';
      readonly x: number;
      readonly z: number;
      readonly radiusM: number;
      readonly paceMps: number;
      readonly idle: Idle;
    }
  /** Keeps to one spot on the pavement, sitting on a crate or on their feet. */
  | {
      readonly kind: 'post';
      readonly x: number;
      readonly z: number;
      /** Mostly towards the traffic. Written down, because finding the road costs a hundred rays. */
      readonly headingRad: number;
      readonly idle: Idle;
      readonly seated?: boolean;
      readonly wares?: Wares;
    }
  /** Only ever where somebody has staged them: behind a counter or a desk. */
  | { readonly kind: 'staged' };

/** What is set out on the pavement beside somebody who keeps to one spot. */
export type Wares = 'records' | 'plants' | 'paint';

export type Companion =
  | 'dog'
  | 'skateboard'
  | 'clipboard'
  | 'suitcase'
  /** A wedding dress goes with it, which the clothes everybody shares have no room for. */
  | 'bouquet'
  | 'buttonhole'
  | 'camera';

export interface Person {
  readonly id: PersonId;
  readonly name: string;
  /** Under the name while they talk. */
  readonly role: string;
  /** Their mark in the dialogue box and over their bubbles. Light enough to read on the dark. */
  readonly colour: string;
  readonly look: CharacterLook;
  readonly mood: 'happy' | 'neutral' | 'angry';
  readonly haunt: Haunt;
  readonly with?: Companion;
  /** Two heads shorter, and never in reach of anybody's fist. */
  readonly isChild?: true;
  /**
   * Works behind a counter. The button in front of a counter belongs to the counter, so they
   * only take it while the story has something for them to say.
   */
  readonly serves?: boolean;
  readonly voice: Voice;
}

export function topic(
  id: string,
  lines: readonly string[],
  replies?: readonly Reply[],
  needs?: string,
): Topic {
  return {
    id,
    lines,
    ...(replies === undefined ? {} : { replies }),
    ...(needs === undefined ? {} : { needs }),
  };
}

export function reply(say: string, answer: readonly string[], sets?: string): Reply {
  return sets === undefined ? { say, answer } : { say, answer, sets };
}
