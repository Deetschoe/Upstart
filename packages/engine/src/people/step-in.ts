/**
 * Makes somebody of the simple figures near the player.
 *
 * Every place has its people as one cheap mesh (`people/extras.ts`). The nearest few of them get a
 * walker of the street, and with it a body, a face, a voice and a temper: they are talked to, get
 * out of the way and lose their patience by the rules of `street-life.ts` like anybody else. The
 * figure goes on underneath, undrawn, and says what they are doing. Whoever was kept from it walks
 * back and takes it up where they left off.
 */

import type { Body } from './body.js';
import { isBound } from './extra-pose.js';
import { extrasNow, type Extra } from './extras.js';
import type { Walker } from './walker.js';

/** Of the bodies in `body.ts`, those that may be lent to a place. */
export const MOST_PLAYED = 10;
/** Nearer than this there is nobody without a face, as far as the bodies go round. */
export const PLAY_M = 27;
/** Well beyond where they come from, or somebody on the edge would change all the time. */
const LET_GO_M = 34;
/** Gone after a fight, or run away: this far off the figure is put back where it belongs. */
const GONE_M = 55;
/** How much nearer somebody else has to be to get a body that is in use. */
const NEARER_M = 5;
/** Nobody in plain sight at this distance hands their body over. */
const IN_SIGHT_M = 12;
const LEVEL_M = 9;
const LOOK_ROUND_S = 0.2;
/** Faster than this there is no telling a face from a hat. */
const BLUR_MPS = 15;

export interface Onlooker {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly speedMps: number;
  readonly cameraX: number;
  readonly cameraZ: number;
  readonly forwardX: number;
  readonly forwardZ: number;
  readonly inRoom: ((x: number, z: number) => boolean) | null;
}

export interface Stage {
  readonly walkers: readonly Walker[];
  enlist(extra: Extra): Walker;
  recall(who: Walker): void;
}

export interface StepIn {
  /** Before the street is moved on. */
  update(deltaS: number, view: Onlooker): void;
  /** After the bodies are drawn: a figure is only taken away once somebody stands there. */
  settle(bodyOf: (who: Walker) => Pick<Body, 'visible'> | null): void;
  readonly played: number;
  dispose(): void;
}

/** Whether they are at it just now, and not on their feet about something else. */
function isAtIt(who: Walker, extra: Extra): boolean {
  if (who.doing === 'keep') return who.isInPlace;
  return who.isInPlace && isBound(extra) && (who.doing === 'talk' || who.doing === 'flinch');
}

export function createStepIn(stage: Stage, mostBodies: number): StepIn {
  const roles = new Map<Extra, Walker>();
  let lookS = 0;

  const letGo = (extra: Extra, who: Walker): void => {
    roles.delete(extra);
    extra.isPlayed = false;
    extra.isHeld = false;
    if (stage.walkers.includes(who)) stage.recall(who);
  };

  const isUnseen = (x: number, z: number, view: Onlooker): boolean =>
    (x - view.cameraX) * view.forwardX + (z - view.cameraZ) * view.forwardZ < -2;

  /** Who ought to have a body, nearest first. Somebody who will be gone in a second comes last. */
  const wanted = (view: Onlooker): { extra: Extra; away: number }[] => {
    const near: { extra: Extra; away: number }[] = [];
    for (const company of extrasNow()) {
      for (const extra of company) {
        if (!extra.isShown || Math.abs(extra.y - view.y) > LEVEL_M) continue;
        const apart = Math.hypot(extra.x - view.x, extra.z - view.z);
        if (apart > PLAY_M) continue;
        if (view.inRoom !== null && !view.inRoom(extra.x, extra.z)) continue;
        near.push({ extra, away: apart + (extra.mps > 2 ? extra.mps * 1.5 : 0) });
      }
    }
    return near.sort((one, other) => one.away - other.away);
  };

  const lookRound = (view: Onlooker): void => {
    for (const [extra, who] of roles) {
      const isKept = !isAtIt(who, extra);
      const away = Math.hypot(who.x - view.x, who.z - view.z);
      if (away > (isKept ? GONE_M : LET_GO_M)) letGo(extra, who);
    }
    if (view.speedMps > BLUR_MPS) return;
    let others = 0;
    for (const who of stage.walkers) if (who.extra === null) others += 1;
    const room = Math.max(0, Math.min(MOST_PLAYED, mostBodies - 1 - others));
    for (const { extra, away } of wanted(view)) {
      if (roles.has(extra)) continue;
      if (roles.size >= room) {
        // Somebody further off gives theirs up, if they can do it without being noticed.
        let last: Extra | null = null;
        let far = away + NEARER_M;
        for (const [other, who] of roles) {
          const apart = Math.hypot(who.x - view.x, who.z - view.z);
          if (apart < far || !isAtIt(who, other)) continue;
          if (apart < IN_SIGHT_M && !isUnseen(who.x, who.z, view)) continue;
          far = apart;
          last = other;
        }
        if (last === null || roles.size > room) return;
        letGo(last, roles.get(last)!);
      }
      if (roles.size >= room) return;
      roles.set(extra, stage.enlist(extra));
    }
  };

  return {
    get played() {
      return roles.size;
    },
    update(deltaS, view): void {
      for (const [extra, who] of roles) {
        // The street was cleared, or the place was taken down with them in it.
        if (!stage.walkers.includes(who) || !extra.isShown) letGo(extra, who);
        else {
          if (!isAtIt(who, extra) && !(who.doing === 'talk' || who.doing === 'keep'))
            who.isInPlace = false;
          extra.isHeld = !isAtIt(who, extra) || who.doing === 'talk';
        }
      }
      lookS -= deltaS;
      if (lookS > 0) return;
      lookS = LOOK_ROUND_S;
      lookRound(view);
    },
    settle(bodyOf): void {
      for (const [extra, who] of roles) if (bodyOf(who) !== null) extra.isPlayed = true;
    },
    dispose(): void {
      for (const [extra, who] of [...roles]) letGo(extra, who);
    },
  };
}
