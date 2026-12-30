/**
 * Fist fights with people on foot: who hits back, who runs, who gets a turn, and when it is over.
 *
 * Only rules in here. `street-life.ts` lends the legs, `body.ts` draws what comes out of it. The
 * fight is kept fair by two things: no more than {@link MOST_ATTACKERS} are ever in it, and only
 * one of those has the turn. The others stand off with their fists up until it is theirs.
 */

import type { Person } from './person.js';
import type { Walker } from './walker.js';

type Mood = Person['mood'];

export const MOST_ATTACKERS = 3;

/** Where the fist of the `punch` clip is, by the clock of the swing below. */
export const WINDUP_S = 0.5;
export const STRIKE_S = 0.6;
export const SWING_S = 1.1;
/** After this much of the wind-up they are committed: no more turning, and a hit is traded. */
const COMMITTED_S = 0.32;

/** The clip reaches 0.86 m from the middle of the body, and the player is not a line. */
const STRIKE_M = 1;
const STRIKE_REACH_M = 1.22;
const STRIKE_ARC_RAD = 0.6;
const LUNGE_MPS = 2.2;
const CLOSEST_M = 0.84;
/** Out of reach of the player, who has to come to them or wait. */
const WAIT_M = 2.2;
const FISTS_LEVEL_M = 1;

const NEAR_M = 4;
/** Further than this, or this long without getting near, and it is not worth it. */
export const LOSE_M = 34;
export const LOSE_S = 16;
const STUCK_S = 2.5;
/** Trailing somebody who neither fights nor runs gets old. Counted from the last blow. */
export const GRUDGE_S = 40;
/** Fresh legs. After this long at a run they are slower than somebody jogging. */
const FRESH_LEGS_S = 7;
const TIRED = 0.8;
const TURN_LASTS_S = 3.5;

/** The player's way here, for somebody who has lost sight of them round a corner. */
const CRUMB_M = 1.2;
const MOST_CRUMBS = 48;
/** Nobody walks this far between two frames: a door, a taxi, a hospital. */
const JUMP_M = 8;

const FRIEND_M = 8;
const FRIEND_JOINS = 0.3;
const PARTNER_JOINS = 0.6;
const ALARM_M = 5;

/** What somebody is like in a fight. Theirs for good. */
export interface Temper {
  /** Punches it takes to put them on the floor: three, four or five. */
  readonly punches: number;
  /** Punches they put up with first. Never, for the timid. */
  readonly patience: number;
  readonly chaseMps: number;
  readonly damage: number;
}

/** Everything about a fight that belongs to one person. */
export interface Bout {
  readonly temper: Temper;
  /** Punches taken so far and not yet slept off. */
  hits: number;
  hitCoolS: number;
  /** Goes up by one with every punch, so a second one during the first still shows. */
  blows: number;
  joltS: number;
  /** Out cold, rather than merely off their feet. */
  out: boolean;
  /** Has a reason to come after the player, and will once they have their balance back. */
  wronged: boolean;
  /** Keeps their distance from the player for this long. */
  waryS: number;
  swingS: number;
  restS: number;
  /** Since they were last close enough to do anything about it. */
  chaseS: number;
  /** Since a blow landed, on either of them. */
  quietS: number;
  /** At a run without a break. */
  ranS: number;
  lookS: number;
  seesPlayer: boolean;
  goalX: number;
  goalZ: number;
}

export function temperOf(seed: number, mood: Mood | null): Temper {
  // Three numbers out of one, so that the tough are not also always the quick.
  const second = (seed * 7.31) % 1;
  const third = (seed * 13.77) % 1;
  const timid = mood !== 'angry' && second < (mood === 'happy' ? 0.34 : 0.22);
  return {
    punches: 3 + Math.min(2, Math.floor(seed * 3)),
    patience: timid ? Infinity : mood === 'angry' || third < 0.5 ? 1 : 2,
    chaseMps: 4.3 + third * 0.5,
    damage: 6 + Math.round(second * 3),
  };
}

export function isTimid(temper: Temper): boolean {
  return temper.patience === Infinity;
}

export function createBout(seed: number, mood: Mood | null): Bout {
  return {
    temper: temperOf(seed, mood),
    hits: 0,
    hitCoolS: 0,
    blows: 0,
    joltS: 0,
    out: false,
    wronged: false,
    waryS: 0,
    swingS: 0,
    restS: 0,
    chaseS: 0,
    quietS: 0,
    ranS: 0,
    lookS: 0,
    seesPlayer: true,
    goalX: 0,
    goalZ: 0,
  };
}

/** Busy with the player in a way that no small talk gets through. */
export function isFighting(who: Walker): boolean {
  return who.doing === 'hunt' || who.doing === 'swing';
}

/** Whoever the story, a shop or a room needs. They complain, and they stay on their feet. */
export function isProtected(who: Walker): boolean {
  return (
    who.staged !== null ||
    who.person?.serves === true ||
    who.spot?.y !== undefined ||
    // There is nowhere to go from a pedal boat, and nobody hits a child. A bare
    // figure cannot fall.
    who.extra?.doing === 'row' ||
    who.extra?.isChild === true ||
    who.extra?.keepsFigure === true
  );
}

export interface Prey {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Alive, on the ground and not in anything. */
  readonly onFoot: boolean;
  /** A menu or a conversation is up. */
  readonly held: boolean;
}

/** What `street-life.ts` lends. */
export interface Legs {
  walkTo(who: Walker, x: number, z: number, paceMps: number, deltaS: number): number;
  shift(who: Walker, dx: number, dz: number, deltaS: number): void;
  stop(who: Walker, deltaS: number): void;
  turnTo(who: Walker, headingRad: number, deltaS: number, rate: number): void;
  /** Whether somebody could walk straight from one to the other. Dear: not for every frame. */
  isClear(fromX: number, fromZ: number, toX: number, toZ: number): boolean;
  /** Back to whatever they were about before. */
  resume(who: Walker): void;
}

export interface Brawl {
  readonly attackers: readonly Walker[];
  /** Once a frame, before anybody's {@link step}. */
  update(deltaS: number, prey: Prey): void;
  /** Moves somebody who is hunting, swinging or running away. */
  step(who: Walker, deltaS: number, prey: Prey): void;
  /** They have had enough. False when they are not the sort, and have run for it instead. */
  provoke(who: Walker, prey: Prey, walkers: readonly Walker[]): boolean;
  isIn(who: Walker): boolean;
  flee(who: Walker, seconds: number): void;
  /** Out of the fight for a reason of their own: on the floor, or gone. */
  drop(who: Walker): void;
  /** Everybody goes home. */
  calm(): void;
}

function angleTo(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export function createBrawl(
  legs: Legs,
  hurtPlayer: (who: Walker, amount: number) => void,
  random: () => number,
): Brawl {
  const attackers: Walker[] = [];
  /** Oldest first. */
  const crumbs: { x: number; z: number }[] = [];
  let turn: Walker | null = null;
  let turnS = 0;
  let nextTurnS = 0;
  let lastX = Infinity;
  let lastZ = Infinity;

  const passTurn = (): void => {
    turn = null;
    nextTurnS = 0.25 + random() * 0.45;
  };

  const drop = (who: Walker): void => {
    const index = attackers.indexOf(who);
    if (index >= 0) attackers.splice(index, 1);
    if (turn === who) passTurn();
  };

  const giveUp = (who: Walker): void => {
    drop(who);
    who.bout.hits = 0;
    who.stuckS = 0;
    who.speedMps = 0;
    // One last shake of the fist at whoever got away.
    who.doing = 'fuming';
    who.leftS = 1.8;
    who.hurtBy = null;
  };

  const calm = (): void => {
    for (const who of [...attackers]) {
      drop(who);
      who.hurtBy = null;
      who.bout.hits = 0;
      if (isFighting(who)) legs.resume(who);
    }
    turn = null;
    crumbs.length = 0;
  };

  const flee = (who: Walker, seconds: number): void => {
    drop(who);
    who.doing = 'flee';
    who.leftS = seconds;
    who.stuckS = 0;
    who.bout.lookS = 0;
  };

  const enlist = (who: Walker, prey: Prey): void => {
    if (attackers.length >= MOST_ATTACKERS) {
      // Whoever was hit matters more than whoever is furthest from the fight.
      let furthest = attackers[0];
      for (const one of attackers) {
        const apart = Math.hypot(one.x - prey.x, one.z - prey.z);
        if (furthest === undefined) break;
        if (apart > Math.hypot(furthest.x - prey.x, furthest.z - prey.z)) furthest = one;
      }
      if (furthest !== undefined) giveUp(furthest);
    }
    attackers.push(who);
    const { bout } = who;
    bout.restS = 0.15 + random() * 0.35;
    bout.chaseS = 0;
    bout.quietS = 0;
    bout.ranS = 0;
    bout.lookS = 0;
    bout.seesPlayer = true;
    bout.waryS = 0;
    who.stuckS = 0;
    who.waveS = 0;
    who.doing = 'hunt';
  };

  const isFree = (who: Walker): boolean =>
    !isProtected(who) &&
    !attackers.includes(who) &&
    (who.doing === 'walk' ||
      who.doing === 'linger' ||
      who.doing === 'kerb' ||
      who.doing === 'chat' ||
      who.doing === 'keep');

  const raiseAlarm = (victim: Walker, prey: Prey, walkers: readonly Walker[]): void => {
    let hasJoined = false;
    for (const who of walkers) {
      if (who === victim || !isFree(who) || Math.abs(who.y - victim.y) > 2) continue;
      const apart = Math.hypot(who.x - victim.x, who.z - victim.z);
      const isPartner = victim.partner === who;
      if (isTimid(who.bout.temper)) {
        if (apart < ALARM_M && who.spot === null && who.partner === null) flee(who, 2.5);
        continue;
      }
      if (hasJoined || apart > FRIEND_M || attackers.length >= MOST_ATTACKERS) continue;
      if (who.partner !== null && !isPartner) continue;
      if (random() > (isPartner ? PARTNER_JOINS : FRIEND_JOINS)) continue;
      hasJoined = true;
      enlist(who, prey);
    }
  };

  const look = (who: Walker, prey: Prey): void => {
    const { bout } = who;
    bout.lookS = 0.22 + random() * 0.08;
    bout.seesPlayer = legs.isClear(who.x, who.z, prey.x, prey.z);
    if (bout.seesPlayer) {
      bout.goalX = prey.x;
      bout.goalZ = prey.z;
      return;
    }
    // The freshest footprint in sight. With none, on to where they were last going.
    for (let index = crumbs.length - 1; index >= 0; index -= 1) {
      const crumb = crumbs[index];
      if (crumb === undefined || !legs.isClear(who.x, who.z, crumb.x, crumb.z)) continue;
      bout.goalX = crumb.x;
      bout.goalZ = crumb.z;
      return;
    }
  };

  /** Where a waiting one stands: their own side of the player, clear of everybody else's. */
  const besideOthers = (who: Walker, prey: Prey): number => {
    const own = Math.atan2(who.x - prey.x, who.z - prey.z);
    let push = 0;
    for (const other of attackers) {
      if (other === who) continue;
      const off = angleTo(Math.atan2(other.x - prey.x, other.z - prey.z), own);
      if (Math.abs(off) < 0.9) push += (off >= 0 ? 1 : -1) * (0.9 - Math.abs(off));
    }
    return own + Math.max(-0.8, Math.min(0.8, push));
  };

  const hunt = (who: Walker, deltaS: number, prey: Prey): void => {
    const { bout } = who;
    bout.restS -= deltaS;
    const apart = Math.hypot(prey.x - who.x, prey.z - who.z);
    const facing = Math.atan2(prey.x - who.x, prey.z - who.z);
    if (prey.held) {
      legs.stop(who, deltaS);
      legs.turnTo(who, facing, deltaS, 6);
      return;
    }
    bout.lookS -= deltaS;
    if (bout.lookS <= 0) look(who, prey);
    const level = Math.abs(prey.y - who.y) < FISTS_LEVEL_M;
    const isNear = apart < NEAR_M && bout.seesPlayer && level;
    bout.chaseS = isNear ? 0 : bout.chaseS + deltaS;
    bout.quietS += deltaS;
    if (apart > LOSE_M || bout.chaseS > LOSE_S || bout.quietS > GRUDGE_S || who.stuckS > STUCK_S) {
      giveUp(who);
      return;
    }
    bout.ranS = apart > NEAR_M ? bout.ranS + deltaS : Math.max(0, bout.ranS - deltaS);
    const pace =
      apart > NEAR_M || !bout.seesPlayer
        ? bout.temper.chaseMps * (bout.ranS > FRESH_LEGS_S ? TIRED : 1)
        : apart > 2.8
          ? 2.8
          : 1.8;
    if (!bout.seesPlayer) {
      legs.walkTo(who, bout.goalX, bout.goalZ, pace, deltaS);
      return;
    }
    const isUp = turn === who;
    const wanted = isUp ? STRIKE_M : WAIT_M;
    if (apart > wanted + (isUp ? 0.12 : 0.6)) {
      const side = isUp ? facing + Math.PI : besideOthers(who, prey);
      legs.walkTo(
        who,
        prey.x + Math.sin(side) * wanted,
        prey.z + Math.cos(side) * wanted,
        pace,
        deltaS,
      );
      return;
    }
    legs.turnTo(who, facing, deltaS, 10);
    if (apart < wanted - 0.35) {
      // Room to swing, or out of the way of whoever has the turn. Backwards, fists still up.
      who.speedMps = 1.1;
      legs.shift(who, -Math.sin(facing) * 1.1 * deltaS, -Math.cos(facing) * 1.1 * deltaS, deltaS);
      return;
    }
    legs.stop(who, deltaS);
    if (!isUp || !level || bout.restS > 0) return;
    if (Math.abs(angleTo(who.headingRad, facing)) > 0.3) return;
    who.doing = 'swing';
    who.speedMps = 0;
    bout.swingS = 0;
  };

  const swing = (who: Walker, deltaS: number, prey: Prey): void => {
    const { bout } = who;
    const before = bout.swingS;
    bout.swingS += deltaS;
    legs.stop(who, deltaS);
    const dx = prey.x - who.x;
    const dz = prey.z - who.z;
    const apart = Math.hypot(dx, dz);
    if (before < COMMITTED_S) {
      if (prey.held) {
        who.doing = 'hunt';
        return;
      }
      legs.turnTo(who, Math.atan2(dx, dz), deltaS, 7);
    }
    if (bout.swingS > WINDUP_S && before < STRIKE_S && apart > CLOSEST_M) {
      const step = Math.min(LUNGE_MPS * deltaS, apart - CLOSEST_M);
      const { headingRad } = who;
      legs.shift(who, Math.sin(headingRad) * step, Math.cos(headingRad) * step, deltaS);
    }
    if (before < STRIKE_S && bout.swingS >= STRIKE_S) {
      const hasLanded =
        prey.onFoot &&
        !prey.held &&
        apart < STRIKE_REACH_M &&
        Math.abs(prey.y - who.y) < FISTS_LEVEL_M &&
        (apart < 0.4 || Math.abs(angleTo(who.headingRad, Math.atan2(dx, dz))) < STRIKE_ARC_RAD);
      // Off balance after a miss, which is the moment to hit them.
      bout.restS = SWING_S - STRIKE_S + (hasLanded ? 0.7 : 1.1) + random() * 0.8;
      if (turn === who) passTurn();
      if (hasLanded) {
        for (const one of attackers) one.bout.quietS = 0;
        hurtPlayer(who, bout.temper.damage);
      }
    }
    if (bout.swingS >= SWING_S && who.doing === 'swing') who.doing = 'hunt';
  };

  const run = (who: Walker, deltaS: number, prey: Prey): void => {
    const { bout } = who;
    const apart = Math.hypot(prey.x - who.x, prey.z - who.z);
    who.leftS -= deltaS;
    if (who.leftS <= 0 || apart > 20) {
      who.hurtBy = null;
      who.stuckS = 0;
      legs.resume(who);
      return;
    }
    bout.lookS -= deltaS;
    if (bout.lookS <= 0 || who.stuckS > 0.5) {
      bout.lookS = 0.8;
      who.stuckS = 0;
      const away = Math.atan2(who.x - prey.x, who.z - prey.z);
      for (let index = 0; index < 8; index += 1) {
        // Straight away from them first, then more and more to either side.
        const heading = away + (index % 2 === 0 ? 1 : -1) * Math.ceil(index / 2) * 0.5;
        const x = who.x + Math.sin(heading) * 5;
        const z = who.z + Math.cos(heading) * 5;
        bout.goalX = x;
        bout.goalZ = z;
        if (legs.isClear(who.x, who.z, x, z)) break;
      }
    }
    // Shaken rather than chased: they walk off, looking back.
    const pace = bout.waryS > 0 ? 1.7 : 4;
    legs.walkTo(who, bout.goalX, bout.goalZ, pace, deltaS);
  };

  return {
    attackers,
    drop,
    calm,
    flee,
    isIn: (who) => attackers.includes(who),

    provoke(who, prey, walkers) {
      if (isProtected(who)) return false;
      who.bout.wronged = false;
      if (isTimid(who.bout.temper)) {
        flee(who, 6);
        return false;
      }
      if (attackers.includes(who)) return true;
      const isFirst = attackers.length === 0;
      enlist(who, prey);
      if (isFirst) raiseAlarm(who, prey, walkers);
      return true;
    },

    update(deltaS, prey) {
      const jumped = Math.hypot(prey.x - lastX, prey.z - lastZ);
      lastX = prey.x;
      lastZ = prey.z;
      if (attackers.length === 0) {
        crumbs.length = 0;
        turn = null;
        return;
      }
      if (jumped > JUMP_M) {
        calm();
        return;
      }
      if (!prey.onFoot) {
        // Driven off, flown off, or lying at their feet.
        for (const who of [...attackers]) if (isFighting(who)) giveUp(who);
        return;
      }
      const last = crumbs[crumbs.length - 1];
      if (last === undefined || Math.hypot(last.x - prey.x, last.z - prey.z) > CRUMB_M) {
        crumbs.push({ x: prey.x, z: prey.z });
        if (crumbs.length > MOST_CRUMBS) crumbs.shift();
      }
      if (turn !== null) {
        turnS += deltaS;
        // Cannot get there, or is reeling. Somebody else, then.
        if (!isFighting(turn) || (turn.doing === 'hunt' && turnS > TURN_LASTS_S)) passTurn();
        return;
      }
      nextTurnS -= deltaS;
      if (nextTurnS > 0) return;
      let best = Infinity;
      for (const who of attackers) {
        if (who.doing !== 'hunt' || !who.bout.seesPlayer) continue;
        // Whoever has rested longest, unless they are a long way off.
        const wait = who.bout.restS * 2 + Math.hypot(who.x - prey.x, who.z - prey.z);
        if (wait >= best) continue;
        best = wait;
        turn = who;
        turnS = 0;
      }
    },

    step(who, deltaS, prey) {
      if (who.doing === 'hunt') hunt(who, deltaS, prey);
      else if (who.doing === 'swing') swing(who, deltaS, prey);
      else run(who, deltaS, prey);
    },
  };
}

/** Whether a punch now would only be traded: too late to stop the one on its way. */
export function isCommitted(who: Walker): boolean {
  return who.doing === 'swing' && who.bout.swingS > COMMITTED_S && who.bout.swingS < STRIKE_S;
}
