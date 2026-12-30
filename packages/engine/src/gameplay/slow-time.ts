/**
 * Focus: the city at a quarter of its speed, for as long as the player wants it.
 *
 * There are three clocks while it is on. The **world** is people, traffic, police, animals,
 * weather, things that were thrown and the timers of whatever is being played. The **player** is
 * their body and what they drive, slowed as well but less, which is the advantage. Everything
 * else is **real** and is not in here: the camera and the menus.
 *
 * The stories only. A city that friends share has one speed for everybody in it.
 *
 * Called `slowTime` in code, because "focus" was already the control that looks at one person.
 */

import { clamp, lerp } from '../core/math.js';

/** How long the world takes to slow down, and to pick up again. */
export const SLOW_EASE_S = 0.35;
export const WORLD_PACE = 0.25;
export const PLAYER_PACE = 0.4;

export interface SlowTime {
  /** What was asked for. The world may still be on its way there. */
  readonly on: boolean;
  /** How far in it is, `0`–`1`, eased. For the picture, the sound and the sign on screen. */
  readonly amount: number;
  /** Seconds of each since the start: what a clock reads that belongs to one of them. */
  readonly worldS: number;
  readonly playerS: number;
  /** How much of the last frame each of them got. */
  readonly worldDeltaS: number;
  readonly playerDeltaS: number;
  /** The speed of each right now, `1` when nothing is slowed. */
  readonly worldPace: number;
  readonly playerPace: number;
  /** @returns What it is now. */
  toggle(): boolean;
  /** @returns Whether it was on. */
  end(): boolean;
  /** Once a frame, before anything that moves. */
  step(realS: number): void;
}

export function createSlowTime(): SlowTime {
  let on = false;
  /** Runs straight and is eased where it is read, so turning back half way never jumps. */
  let way = 0;
  let amount = 0;
  let worldS = 0;
  let playerS = 0;
  let worldDeltaS = 0;
  let playerDeltaS = 0;

  return {
    get on() {
      return on;
    },
    get amount() {
      return amount;
    },
    get worldS() {
      return worldS;
    },
    get playerS() {
      return playerS;
    },
    get worldDeltaS() {
      return worldDeltaS;
    },
    get playerDeltaS() {
      return playerDeltaS;
    },
    get worldPace() {
      return lerp(1, WORLD_PACE, amount);
    },
    get playerPace() {
      return lerp(1, PLAYER_PACE, amount);
    },

    toggle(): boolean {
      on = !on;
      return on;
    },

    end(): boolean {
      const was = on;
      on = false;
      return was;
    },

    step(realS: number): void {
      const before = amount;
      way = clamp(way + (on ? realS : -realS) / SLOW_EASE_S, 0, 1);
      amount = way * way * (3 - 2 * way);
      // The middle of the frame, so the length of a frame does not decide how far anything got.
      const middle = (before + amount) / 2;
      worldDeltaS = realS * lerp(1, WORLD_PACE, middle);
      playerDeltaS = realS * lerp(1, PLAYER_PACE, middle);
      worldS += worldDeltaS;
      playerS += playerDeltaS;
    },
  };
}

/** What is going on, as far as slowed time has to care. */
export interface SlowMoment {
  /** One of the stories, which are played alone. */
  readonly inStory: boolean;
  readonly alive: boolean;
  readonly hasFocus: boolean;
  /** The first card, the pause menu, a trip between places, the overhead view for building. */
  readonly held: boolean;
  /** Something has the controls: a panel, a doorway, an arrest. */
  readonly busy: boolean;
  /** That something is a ride, with a street to look at. */
  readonly inSeat: boolean;
  readonly inRoom: boolean;
  /** That something is the phone in their hand, with the street still there behind it. */
  readonly phoneOut: boolean;
}

/** Whether time may be slow now. Where it may not it ends by itself, and is not kept for later. */
export function maySlowTime(moment: SlowMoment): boolean {
  const { inStory, alive, hasFocus, held, busy, inSeat, inRoom, phoneOut } = moment;
  if (!inStory || !alive || !hasFocus || held) return false;
  // A seat with a room round it is a bed, and somebody asleep has no use for more time.
  return !busy || phoneOut || (inSeat && !inRoom);
}
