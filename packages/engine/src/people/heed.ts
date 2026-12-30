/**
 * Carries out what `honk.ts` decided: who reacts to a horn, when, and for how long.
 *
 * A honk is looked at once, when it is news. After that somebody who is busy with it costs what
 * anybody else on the pavement does, and everybody else costs nothing.
 */

import type { Honk } from '../vehicle/horn.js';
import { isFighting, isProtected, isTimid } from './fight.js';
import {
  annoyedBy,
  BELL_M,
  createSayings,
  heedingOf,
  HORN_M,
  isInTheWay,
  type Heeding,
} from './honk.js';
import { isFloored, type Walker } from './walker.js';

/** What `street-life.ts` lends. */
export interface HeedLegs {
  walkTo(who: Walker, x: number, z: number, paceMps: number, deltaS: number): number;
  stop(who: Walker, deltaS: number): void;
  turnTo(who: Walker, headingRad: number, deltaS: number, rate: number): void;
  /** Whether they could walk straight there. Dear: once for each who goes anywhere. */
  isClear(fromX: number, fromZ: number, toX: number, toZ: number): boolean;
  isRoad(x: number, z: number): boolean;
  /** The corner they are walking to, `null` for somebody who is not. */
  cornerOf(who: Walker): { readonly x: number; readonly z: number } | null;
  leaveChat(who: Walker): void;
  resume(who: Walker): void;
  say(who: Walker, text: string, loud: boolean): void;
}

/** Whoever leaned on the horn, where they are now. */
export interface Source {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly headingRad: number;
  readonly speedMps: number;
}

/** What somebody is doing about a horn. */
export interface Heed {
  readonly act: Heeding;
  /** Where they are going first, `null` when they stay where they are. */
  goalX: number;
  goalZ: number;
  isGoing: boolean;
  readonly paceMps: number;
  /** For how long they stand and look once they are there. */
  lookS: number;
  /** Gives up on getting there. */
  goingS: number;
}

export interface Heard {
  readonly who: Walker;
  readonly act: Heeding;
}

export interface Heeds {
  /** @returns who does something about it, whoever is most concerned first. */
  hear(
    honk: Honk,
    source: Source,
    walkers: readonly Walker[],
    isAbout: (who: Walker) => boolean,
  ): readonly Heard[];
  /** Whoever was still taking it in, and lines still to be said. Nothing to do on most frames. */
  update(deltaS: number): void;
  step(who: Walker, deltaS: number, source: Source): void;
  clear(): void;
}

/** A choir is funny once. */
export const MOST_SPEAKERS = 3;
export const MOST_AT_WINDOW = 2;
/** From one speaker to the next, so that each of them is read. */
const NEXT_SPEAKER_S = 0.55;
const SAME_STREET_M = 3;
/** How far somebody leaves their post for a noise, and how near to it they go. */
export const OFF_POST_M = 7;
const KEEPS_OFF_M = 4.5;
const ASIDE_M = 2.5;
const AT_WINDOW_M = 1.75;
/** A car that pulls away has won the argument. */
const DRIVES_OFF_MPS = 3;
const OUT_OF_REACH_M = 18;
const LOOKS_UP_S = 2.6;

const LASTS_S: Readonly<Record<Heeding, number>> = {
  look: 1.7,
  jump: 0.9,
  shrug: 1.7,
  wave: 1.6,
  laugh: 2,
  aside: 1.8,
  hurry: 0,
  cross: 2.6,
  comeUp: 4.2,
  inspect: 3.4,
  warn: 2,
};

const isBusy = (who: Walker): boolean =>
  isFloored(who) ||
  isFighting(who) ||
  who.doing === 'talk' ||
  who.doing === 'flee' ||
  who.doing === 'fuming' ||
  who.doing === 'dodge' ||
  who.doing === 'flinch';

export function createHeeds(legs: HeedLegs, random: () => number): Heeds {
  const saying = createSayings(random);
  const starting: { who: Walker; act: Heeding; inS: number; honk: Honk; line: string }[] = [];
  /** What each of them did about the last one. */
  const last = new WeakMap<Walker, Heeding>();

  const isBound = (who: Walker): boolean =>
    who.staged?.lead !== undefined ||
    who.staged?.serves === true ||
    who.person?.serves === true ||
    who.spot?.seated === true ||
    who.spot?.y !== undefined;

  /** Out sideways, on the side they are nearer to unless something stands there. */
  const besideCar = (who: Walker, honk: Honk): { x: number; z: number } | null => {
    const sin = Math.sin(honk.headingRad);
    const cos = Math.cos(honk.headingRad);
    const across = (who.x - honk.x) * cos - (who.z - honk.z) * sin;
    const near = across >= 0 ? 1 : -1;
    for (const side of [near, -near]) {
      const by = side * (honk.isBell ? 1.5 : ASIDE_M) - across;
      const x = who.x + cos * by;
      const z = who.z - sin * by;
      if (legs.isClear(who.x, who.z, x, z)) return { x, z };
    }
    return null;
  };

  const towards = (who: Walker, honk: Honk): { x: number; z: number } | null => {
    const from = who.spot ?? who;
    const apart = Math.hypot(honk.x - from.x, honk.z - from.z);
    for (const share of [1, 0.5]) {
      const by = Math.min(OFF_POST_M, apart - KEEPS_OFF_M) * share;
      if (by < 0.8) return null;
      const x = from.x + ((honk.x - from.x) / apart) * by;
      const z = from.z + ((honk.z - from.z) / apart) * by;
      // To the kerb and no further. Nobody guards a door from the middle of the road.
      if (!legs.isRoad(x, z) && legs.isClear(who.x, who.z, x, z)) return { x, z };
    }
    return null;
  };

  const begin = (who: Walker, act: Heeding, honk: Honk): void => {
    who.alertS = LOOKS_UP_S;
    if (act === 'wave') who.waveS = LASTS_S.wave;
    if (act === 'laugh' || act === 'cross') {
      who.signal = act === 'laugh' ? 'laugh' : 'offended';
      who.signalS = LASTS_S[act];
    }
    // An officer has orders already, and somebody in a chair keeps it: both only look up.
    if (who.duty !== null || isBound(who)) return;
    legs.leaveChat(who);
    who.distracted = false;
    if (act === 'jump') {
      // Straight up. The same start that a near miss gives them, without the step.
      who.doing = 'dodge';
      who.hurtBy = null;
      who.hopVx = 0;
      who.hopVz = 0;
      who.hopS = 0;
      who.leftS = 0.5;
      return;
    }
    const goal =
      act === 'aside'
        ? besideCar(who, honk)
        : act === 'inspect'
          ? towards(who, honk)
          : act === 'hurry'
            ? legs.cornerOf(who)
            : act === 'comeUp'
              ? { x: honk.x, z: honk.z }
              : null;
    who.stuckS = 0;
    who.doing = 'heed';
    who.heed = {
      act,
      goalX: goal?.x ?? who.x,
      goalZ: goal?.z ?? who.z,
      isGoing: goal !== null,
      paceMps: act === 'aside' ? 3 : act === 'hurry' ? 3.3 : act === 'comeUp' ? 2.1 : 1.7,
      lookS: LASTS_S[act] + who.seed * 0.7,
      goingS: act === 'comeUp' ? 12 : 7,
    };
  };

  const finish = (who: Walker): void => {
    who.heed = null;
    legs.resume(who);
  };

  return {
    hear(honk, source, walkers, isAbout) {
      const sin = Math.sin(honk.headingRad);
      const cos = Math.cos(honk.headingRad);
      const reach = honk.isBell ? BELL_M : HORN_M;
      const heard: (Heard & { inS: number; rank: number; isInWay: boolean })[] = [];
      let comingUp = 0;
      for (const { doing, heed } of walkers) {
        if (doing === 'heed' && heed?.act === 'comeUp') comingUp += 1;
      }
      for (const who of walkers) {
        const dx = who.x - honk.x;
        const dz = who.z - honk.z;
        const apartM = Math.hypot(dx, dz);
        if (apartM > reach || Math.abs(who.y - source.y) > SAME_STREET_M || !isAbout(who)) continue;
        who.noiseS = annoyedBy(honk, who.noiseS);
        if (isBusy(who) || starting.some((one) => one.who === who)) continue;
        const aheadM = dx * sin + dz * cos - honk.noseM;
        const acrossM = dx * cos - dz * sin;
        const isInWay = isInTheWay({ aheadM, acrossM }, honk.isBell);
        // Halfway through one, only being about to be run over is worth starting another.
        if (who.doing === 'heed' && (!isInWay || who.heed?.act === 'aside')) continue;
        // A horn that will not stop gets to them one at a time.
        if (honk.nth > 0 && !isInWay && random() < 0.45) continue;
        const { temper } = who.bout;
        let act = heedingOf(
          {
            aheadM,
            acrossM,
            apartM,
            isOnRoad: aheadM > 0 && legs.cornerOf(who) !== null && legs.isRoad(who.x, who.z),
            isTimid: isTimid(temper),
            isHot: temper.patience <= 1,
            mood: who.person?.mood ?? 'neutral',
            isChild: who.person?.isChild === true,
            isOfficer: who.duty !== null,
            isBound: isBound(who),
            // Somebody with something to tell stays where the player was sent to find them.
            keepsPost: who.spot !== null && (who.staged?.says?.length ?? 0) === 0,
            isNeeded: isProtected(who),
            annoyedS: who.noiseS,
            last: last.get(who) ?? null,
          },
          honk,
          random(),
        );
        if (act === 'comeUp') {
          if (comingUp >= MOST_AT_WINDOW) act = 'cross';
          else comingUp += 1;
        }
        if (act === null) continue;
        const rank = (isInWay ? -100 : act === 'comeUp' ? -50 : 0) + apartM;
        const inS = isInWay ? 0.08 : 0.12 + apartM * 0.012 + random() * 0.4;
        heard.push({ who, act, inS, rank, isInWay });
      }
      heard.sort((a, b) => a.rank - b.rank);
      let speakers = 0;
      for (const { who, act, inS, isInWay } of heard) {
        const again = act === 'aside' && last.get(who) === 'aside';
        const speaks = speakers < MOST_SPEAKERS && (isInWay || act !== 'look' || random() < 0.8);
        const hasDog = who.person?.with === 'dog' && act !== 'comeUp';
        const of = again
          ? 'aside again'
          : hasDog
            ? 'dog'
            : honk.isBell && act !== 'aside'
              ? 'bell'
              : act;
        starting.push({ who, act, honk, inS, line: '' });
        if (speaks) {
          starting.push({ who, act, honk, inS: inS + speakers * NEXT_SPEAKER_S, line: saying(of) });
          speakers += 1;
        }
        last.set(who, act);
      }
      return heard;
    },

    update(deltaS) {
      for (let index = 0; index < starting.length; index += 1) {
        const one = starting[index];
        if (one === undefined) continue;
        one.inS -= deltaS;
        if (one.inS > 0) continue;
        starting.splice(index, 1);
        index -= 1;
        if (one.line !== '') {
          if (!isFloored(one.who) && !isFighting(one.who) && one.who.doing !== 'talk') {
            legs.say(one.who, one.line, one.act !== 'look' && one.act !== 'shrug');
          }
        } else if (!isBusy(one.who)) begin(one.who, one.act, one.honk);
      }
    },

    step(who, deltaS, source) {
      const { heed } = who;
      if (heed === null) {
        legs.resume(who);
        return;
      }
      const isWindow = heed.act === 'comeUp';
      let isRounding = false;
      if (isWindow && heed.lookS > 0) {
        const apart = Math.hypot(source.x - who.x, source.z - who.z);
        if (Math.abs(source.speedMps) > DRIVES_OFF_MPS || apart > OUT_OF_REACH_M) {
          // One last shake of the fist at whoever got away.
          who.heed = null;
          who.hurtBy = null;
          who.doing = 'fuming';
          who.leftS = 1.8;
          return;
        }
        const sin = Math.sin(source.headingRad);
        const cos = Math.cos(source.headingRad);
        const dx = who.x - source.x;
        const dz = who.z - source.z;
        const across = dx * cos - dz * sin;
        const side = across >= 0 ? 1 : -1;
        // Round the bonnet, not over it.
        isRounding = Math.abs(across) < AT_WINDOW_M - 0.5;
        const ahead = isRounding ? dx * sin + dz * cos : 0.3;
        heed.goalX = source.x + cos * side * AT_WINDOW_M + sin * ahead;
        heed.goalZ = source.z - sin * side * AT_WINDOW_M + cos * ahead;
      }
      if (heed.isGoing) {
        heed.goingS -= deltaS;
        const left = legs.walkTo(who, heed.goalX, heed.goalZ, heed.paceMps, deltaS);
        const isThere = left < 0.3 && !isRounding;
        if (!isThere && heed.goingS > 0 && who.stuckS < 1) return;
        heed.isGoing = false;
        who.stuckS = 0;
        if (isWindow && Math.hypot(source.x - who.x, source.z - who.z) < 4) {
          legs.say(who, saying('at the window'), true);
        }
      }
      legs.stop(who, deltaS);
      legs.turnTo(who, Math.atan2(source.x - who.x, source.z - who.z), deltaS, 8);
      heed.lookS -= deltaS;
      if (heed.lookS <= 0) finish(who);
    },

    clear() {
      starting.length = 0;
    },
  };
}
