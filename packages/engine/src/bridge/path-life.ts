/**
 * Who is out on the two walks of the bridge: visitors on hired bicycles, some of whom get off at a
 * tower for a picture, riders in jerseys who are in a hurry, people on foot and people who run.
 * They keep right, go round whoever is slower or stands about, and wait where there is no room.
 * Nothing here is drawn (`./path-folk.ts`), so all of it can be tried without a picture.
 */

import { hash2 } from '../airport/hash.js';
import { clamp } from '../core/math.js';
import { SPAN, deckY, on } from './bridge-plan.js';
import { createPathLine, turnTo, type PathAt, type PathLine, type PathSpot } from './path-line.js';

export type GoerKind = 'visitor' | 'racer' | 'walker' | 'runner';
/** What somebody is at, for whoever draws them. */
export type Act = 'ride' | 'halt' | 'walk' | 'run' | 'gaze' | 'shoot' | 'pose';

export interface Place3 {
  x: number;
  y: number;
  z: number;
  /** `0` is south, as everywhere. */
  yawRad: number;
}

/** Anything somebody on the walk has to get by. */
interface Mark {
  p: number;
  n: number;
  /** Along the walk going north. */
  alongMps: number;
  halfWide: number;
  halfLong: number;
  goer: Goer | null;
}

export interface Goer extends Place3 {
  readonly id: number;
  readonly kind: GoerKind;
  readonly line: PathLine;
  /** Going north or south. */
  way: 1 | -1;
  readonly mark: Mark;
  mps: number;
  readonly paceMps: number;
  act: Act;
  /** Metres covered, for the legs. */
  wentM: number;
  /** Where the bicycle is, when it is not under them. `null` for somebody on foot. */
  readonly bike: Place3 | null;
  /** Whether they are out at this hour at all. */
  isOut: boolean;
  /** They stand, so there is time for a word. */
  readonly isStanding: boolean;
}

/** Somebody or something from outside: the player, a staged person, a wedding photographer. */
export interface InTheWay {
  readonly x: number;
  readonly z: number;
  readonly halfM: number;
  /** Which way it moves, in metres a second. */
  readonly vx: number;
  readonly vz: number;
}

export interface PathLife {
  readonly goers: readonly Goer[];
  /** @param from Where it is looked at from. Nobody comes or goes near there. */
  step(deltaS: number, minutes: number, from: Readonly<{ x: number; z: number }>, others: readonly InTheWay[]): void; // prettier-ignore
}

export const MOST_GOERS = 220;
/** Round the player nobody appears out of nothing. */
const UNSEEN_M = 170;
const HALF = Object.freeze({ bike: 0.33, bikeLong: 0.88, person: 0.29 });
/** Kept between two people who pass each other. */
const SPARE_M = 0.1;
const LOOK_M = 30;
/** From the middle of a bicycle to the middle of a wheel. */
const WHEEL_M = 0.55;
/** At either end there is room for one at a time to turn round, while somebody watches. */
const TURN_M = 2;
const END_M = 6.5;
/** For so long somebody waits to get by, before they go back the way they came. */
const PATIENCE_S = 6;
/** Round a tower there is room for one direction at a time, and for so long it has its turn. */
const PASS_S = 9;
const PASS_SEEN_M = 14;
/** Nobody begins to overtake so shortly before it, or they would wait on the wrong half. */
const CALM_M = 34;
/** For so long somebody waits for their friend before they take the picture without them. */
const FRIEND_S = 10;
/** Nobody overtakes on the other half with anybody coming nearer than this. */
const ONCOMING_M = 27;
/** From the middle of the walk to the middle of whoever keeps to their own half. */
const INNER_M = Object.freeze({ bike: 0.38, person: 0.3 });
/** Whoever looks at the water stands so much nearer to the railing than anybody goes. */
const LEAN_M = 0.16;
/** How far off its middle anybody goes on the open walk, see `path-line.ts`. */
const HALF_WALK_M = 1.05;
/** Out of sight nobody waits any longer than this: they are somewhere else instead. */
const LOST_S = 25;
const BRAKE_MPS2 = 2.4;
/** At a tower the walk turns twice on the spot, and nobody races through that. */
const BEND_G = 2.6;
const TURN_RAD_S = 2.6;
const EVERY_SHOT_S = Object.freeze([16, 38] as const);
/** Beside a leg there is a corner out of everybody's way: metres from the tower, and off the road. */
const NOOK = Object.freeze([
  { park: [6.25, 12], stand: [7.5, 10.75] },
  { park: [7.05, 11.95], stand: [9.3, 10.65] },
] as const);
/** From the walk in there, and from there back on. */
const TURN_IN_M = 11.2;
const BACK_ON_M = 6.7;

/** Of everybody there is, how many are out: by the hour. */
const OUT: readonly (readonly [hour: number, share: number])[] = Object.freeze([
  [0, 0.08],
  [5, 0.08],
  [7, 0.4],
  [10, 0.9],
  [12, 1],
  [17, 1],
  [19, 0.75],
  [21, 0.32],
  [24, 0.08],
]);
export function outAt(minutes: number): number {
  const hour = (((minutes / 60) % 24) + 24) % 24;
  const next = OUT.findIndex(([at]) => at > hour);
  const [a, b] = [OUT[next - 1], OUT[next]];
  if (a === undefined || b === undefined) return 1;
  return a[1] + ((b[1] - a[1]) * (hour - a[0])) / (b[0] - a[0]);
}

interface Aside {
  stage: 'in' | 'off' | 'there' | 'back' | 'out';
  readonly slot: 0 | 1;
  readonly nook: Nook;
  curve: Curve | null;
  t: number;
  restS: number;
  waitedS: number;
}
interface Nook {
  readonly turnInP: number;
  readonly backOnP: number;
  readonly way: 1 | -1;
  readonly line: PathLine;
  readonly parks: readonly Place3[];
  readonly stands: readonly Place3[];
  readonly taken: [Mind | null, Mind | null];
}
/** What only the walk knows of them. */
interface Mind extends Goer {
  readonly halfWide: number;
  want: number;
  lead: Mind | null;
  /** How far behind whoever they are with, and how much to the right of the middle. */
  readonly behindM: number;
  readonly keepN: number;
  aside: Aside | null;
  heads: Nook | null;
  passed: Nook | null;
  gazeS: number;
  nextGazeM: number;
  stuckS: number;
  isStanding: boolean;
}

/** The walk round the leg of a tower. */
interface Pass {
  readonly line: PathLine;
  readonly from: number;
  readonly to: number;
  way: 1 | -1;
  /** The others wait, and it only has to empty. */
  isClosing: boolean;
  turnS: number;
}

export function createPathLife(random: () => number = Math.random): PathLife {
  const lines = [createPathLine(1), createPathLine(-1)] as const;
  const nooks = lines.flatMap(nooksOf);
  const passes = lines.flatMap((line) =>
    line.necks.map(([from, to]): Pass => ({ line, from, to, way: 1, isClosing: false, turnS: 0 })),
  );
  const minds: Mind[] = [];
  crowd();
  const marks = lines.map((): Mark[] => []);
  const outside: Mark[] = [];
  const at: PathAt = { x: 0, y: 0, z: 0, headingRad: 0 };
  const spot: PathSpot = { p: 0, n: 0 };
  let hasBegun = false;
  let watcher: Readonly<{ x: number; z: number }> = { x: 0, z: 0 };

  /** Everybody there ever is, spread over both walks, one or a few at a time. */
  function crowd(): void {
    const share = [0, 0];
    while (minds.length < MOST_GOERS) {
      const id = minds.length;
      const roll = hash2(id, 11);
      const kind: GoerKind =
        roll < 0.46 ? 'visitor' : roll < 0.7 ? 'racer' : roll < 0.91 ? 'walker' : 'runner';
      const many =
        kind === 'visitor' ? 1 + Math.floor(hash2(id, 12) * 3.2) : kind === 'runner' ? 1 : 1 + Math.floor(hash2(id, 12) * 2); // prettier-ignore
      // Most who ride take the side of the ocean, most who walk that of the city.
      const isRiding = kind === 'visitor' || kind === 'racer';
      const isWest = hash2(id, 13) < (isRiding ? 0.6 : 0.36);
      const line = lines[isWest ? 1 : 0];
      const way = hash2(id, 14) < 0.5 ? 1 : -1;
      const n = (share[isWest ? 1 : 0] ?? 0) + 1;
      share[isWest ? 1 : 0] = n;
      const p = ((n * 0.618034) % 1) * (line.lengthM - 60) + 30;
      const pace = paceOf(kind, id);
      let lead: Mind | null = null;
      for (let k = 0; k < many && minds.length < MOST_GOERS; k += 1) {
        const mind = somebody(minds.length, kind, line, way, p - way * k * 2.6, pace, lead, k);
        minds.push(mind);
        lead ??= mind;
      }
    }
  }

  function paceOf(kind: GoerKind, id: number): number {
    const by = hash2(id, 15);
    if (kind === 'visitor') return 3.4 + by * 1.3;
    if (kind === 'racer') return 7 + by * 2;
    return kind === 'runner' ? 2.7 + by * 0.8 : 1.15 + by * 0.4;
  }

  function somebody(
    id: number,
    kind: GoerKind,
    line: PathLine,
    way: 1 | -1,
    p: number,
    paceMps: number,
    lead: Mind | null,
    place: number,
  ): Mind {
    const isRiding = kind === 'visitor' || kind === 'racer';
    // Two who walk together walk side by side.
    const isAbreast = kind === 'walker' && place === 1;
    const halfWide = isRiding ? HALF.bike : HALF.person;
    const mind: Mind = {
      id, kind, line, way, paceMps, halfWide, lead,
      x: 0, y: 0, z: 0, yawRad: 0,
      mps: paceMps * 0.8,
      act: isRiding ? 'ride' : kind === 'runner' ? 'run' : 'walk',
      wentM: hash2(id, 16) * 9,
      bike: isRiding ? { x: 0, y: 0, z: 0, yawRad: 0 } : null,
      isOut: false,
      isStanding: false,
      mark: { p, n: 0, alongMps: 0, halfWide, halfLong: isRiding ? HALF.bikeLong : HALF.person, goer: null }, // prettier-ignore
      want: 0,
      behindM: isAbreast ? 0.05 : place * (kind === 'racer' ? 3.4 : 2.9),
      keepN: isAbreast ? 0.3 : kind === 'walker' ? 1 : 0.55 + hash2(id, 17) * 0.3,
      aside: null, heads: null, passed: null,
      gazeS: 0,
      nextGazeM: 30 + hash2(id, 18) * 260,
      stuckS: 0,
    }; // prettier-ignore
    mind.mark.goer = mind;
    mind.mark.n = way * mind.keepN;
    settle(mind, line.at(p, mind.mark.n, { x: 0, y: 0, z: 0, headingRad: 0 }), 10);
    return mind;
  }

  /** Puts them where they are on the line, turned the way they go. */
  function settle(one: Mind, to: PathAt, deltaS: number, sidewaysMps = 0): void {
    const slant = one.mps > 0.3 ? Math.atan2(sidewaysMps * one.way, Math.max(1, one.mps)) : 0;
    let want = to.headingRad + (one.way < 0 ? Math.PI : 0) - slant;
    // Whoever looks out over the water has turned to it.
    if (one.gazeS > 0) want = to.headingRad - (one.line.side * Math.PI) / 2;
    const by = turnTo(one.yawRad, want);
    const most = TURN_RAD_S * deltaS;
    one.yawRad += clamp(by, -most, most);
    one.x = to.x;
    one.y = to.y;
    one.z = to.z;
    if (one.bike !== null) copy(one.bike, one);
  }

  /** @returns Whether there is nobody on the walk within `aheadM` and `behindM` of a place. */
  function isFree(one: Mind, p: number, n: number, behindM: number, aheadM: number): boolean {
    // Not by the list of marks, which does not know who has only just come back.
    return !minds.some(({ isOut, line, mark }) => {
      if (!isOut || line !== one.line || mark === one.mark) return false;
      const along = (mark.p - p) * one.way;
      if (along > aheadM || along < -behindM) return false;
      return Math.abs(mark.n - n) < one.halfWide + mark.halfWide + 0.25 || mark.alongMps !== 0;
    });
  }

  function comeAndGo(minutes: number, from: Readonly<{ x: number; z: number }>): void {
    const many = Math.round(outAt(minutes) * MOST_GOERS);
    for (const one of minds) {
      // By a number that has nothing to do with who they are. Those who are together stay so.
      const rank = Math.floor(hash2((one.lead ?? one).id, 21) * MOST_GOERS);
      const wants = rank < many;
      if (wants === one.isOut) continue;
      if (hasBegun && Math.hypot(one.x - from.x, one.z - from.z) < UNSEEN_M) continue;
      if (wants && hasBegun && !isFree(one, one.mark.p, one.mark.n, 6, 6)) continue;
      if (!wants && one.aside !== null) continue;
      const pass = wants ? passAt(one) : undefined;
      if (pass !== undefined) {
        // Nobody begins where only one direction at a time can go.
        const { mark, line, way } = one;
        mark.p = way > 0 ? pass.to + 1 + random() * 40 : pass.from - 1 - random() * 40;
        settle(one, line.at(mark.p, mark.n, at), 10);
        if (hasBegun) continue;
      }
      one.isOut = wants;
    }
    hasBegun = true;
  }

  function sortMarks(others: readonly InTheWay[]): void {
    lines.forEach((line, i) => {
      const list = marks[i] ?? [];
      list.length = 0;
      for (const one of minds) if (one.isOut && one.line === line) list.push(one.mark);
      let used = 0;
      for (const other of others) {
        if (line.find(other.x, other.z, spot) === null) continue;
        const index = i * 24 + used;
        used += 1;
        const mark = (outside[index] ??= { p: 0, n: 0, alongMps: 0, halfWide: 0, halfLong: 0, goer: null }); // prettier-ignore
        const heading = line.at(spot.p, 0, at).headingRad;
        mark.p = spot.p;
        mark.n = spot.n;
        mark.halfWide = mark.halfLong = other.halfM;
        mark.alongMps = other.vx * Math.sin(heading) + other.vz * Math.cos(heading);
        list.push(mark);
        if (used >= 24) break;
      }
      list.sort((a, b) => a.p - b.p);
    });
  }

  const near: Mark[] = [];
  /** Whoever is close enough to touch, also in the corner by the leg. */
  const close: Mind[] = [];
  function lookRound(one: Mind): void {
    near.length = 0;
    close.length = 0;
    const list = marks[lines.indexOf(one.line)] ?? [];
    const i = list.indexOf(one.mark);
    for (const step of [1, -1]) {
      const reach = step === one.way ? LOOK_M : 3.5;
      for (let k = i + step; k >= 0 && k < list.length; k += step) {
        const mark = list[k];
        if (mark === undefined || Math.abs(mark.p - one.mark.p) > reach) break;
        if (mark.goer !== null && Math.abs(mark.p - one.mark.p) < 4) close.push(mark.goer as Mind); // prettier-ignore
        // Far off the walk, in the corner by the leg, somebody is in nobody's way.
        if (Math.abs(mark.n) < 1.9) near.push(mark);
      }
    }
  }

  /** Whose turn it is to go round the towers. */
  function takeTurns(deltaS: number): void {
    for (const pass of passes) {
      let [inside, own, others] = [0, 0, 0];
      for (const { isOut, line, way, mark, aside } of minds) {
        if (!isOut || line !== pass.line || (aside !== null && aside.stage !== 'out')) continue;
        if (mark.p > pass.from && mark.p < pass.to) inside += 1;
        else {
          const toGoM = way > 0 ? pass.from - mark.p : mark.p - pass.to;
          if (toGoM < 0 || toGoM > PASS_SEEN_M) continue;
          if (way === pass.way) own += 1;
          else others += 1;
        }
      }
      pass.turnS += deltaS;
      if (others > 0 && (own === 0 || pass.turnS > PASS_S)) pass.isClosing = true;
      if (!pass.isClosing || inside > 0) continue;
      pass.way = pass.way > 0 ? -1 : 1;
      pass.isClosing = false;
      pass.turnS = 0;
    }
  }
  const passAt = ({ line, mark }: Mind): Pass | undefined =>
    passes.find((one) => one.line === line && mark.p > one.from && mark.p < one.to);

  /** Whether the half of those who come the other way is free for overtaking. */
  function mayCross({ line, way, mark }: Mind): boolean {
    const isNearPass = passes.some((pass) => {
      const toGoM = way > 0 ? pass.from - mark.p : mark.p - pass.to;
      return pass.line === line && toGoM > -0.5 && toGoM < CALM_M;
    });
    if (isNearPass) return false;
    return !near.some(({ p, goer }) => {
      const gapM = (p - mark.p) * way;
      return goer !== null && goer.way !== way && gapM > -1 && gapM < ONCOMING_M;
    });
  }

  const ways: number[] = [];
  /** Which part of the walk to go on in, `null` when there is none to get by on. */
  function choose(one: Mind, keepN: number, isAllMine: boolean): number | null {
    const { mark, way, line } = one;
    let from = Math.max(line.leftAt(mark.p), line.leftAt(mark.p + way * 2));
    let to = Math.min(line.rightAt(mark.p), line.rightAt(mark.p + way * 2));
    if (!isAllMine) {
      const inner = one.bike === null ? INNER_M.person : INNER_M.bike;
      const middle = (from + to) / 2;
      if (way > 0) from = Math.min(to, middle + inner);
      else to = Math.max(from, middle - inner);
    }
    const seesS = one.bike === null ? 2.6 : 3.6;
    const isMet = (other: Mark): boolean => {
      const gapM = (other.p - mark.p) * way - other.halfLong - mark.halfLong;
      if (gapM < -(other.halfLong + mark.halfLong) * 2 - 0.2) return false;
      if (gapM < 0.7) return true;
      const closing = one.paceMps - other.alongMps * way;
      return closing > 0.1 && gapM / closing < seesS;
    };
    ways.length = 0;
    ways.push(clamp(keepN, from, to), clamp(mark.n, from, to), from, to);
    for (const other of near) {
      if (!isMet(other)) continue;
      const need = mark.halfWide + other.halfWide + SPARE_M;
      for (const n of [other.n - need - 0.005, other.n + need + 0.005]) {
        if (n >= from && n <= to) ways.push(n);
      }
    }
    let best: number | null = null;
    let least = Infinity;
    for (const n of ways) {
      const isClear = near.every((other) => {
        if (!isMet(other)) return true;
        const gapM = (other.p - mark.p) * way - other.halfLong - mark.halfLong;
        const need = mark.halfWide + other.halfWide + SPARE_M;
        if (Math.abs(n - other.n) < need) return false;
        const isBeside = gapM < 0.25;
        // Not through somebody who is alongside, and past somebody who comes on their left.
        if (isBeside) return (n - other.n) * (mark.n - other.n) > 0;
        return other.alongMps * way > -0.3 || (n - other.n) * way > 0;
      });
      if (!isClear) continue;
      const cost = Math.abs(n - keepN) + Math.abs(n - mark.n) * 0.7;
      if (cost >= least) continue;
      least = cost;
      best = n;
    }
    return best;
  }

  function go(one: Mind, deltaS: number): void {
    const { mark, way, line } = one;
    const isRiding = one.bike !== null;
    lookRound(one);
    let keepN = way * one.keepN;
    const pass = passAt(one);
    if (pass !== undefined) keepN = (line.leftAt(mark.p) + line.rightAt(mark.p)) / 2;
    const isAllMine = pass !== undefined || mayCross(one);
    const chosen = choose(one, keepN, isAllMine);
    one.want = chosen ?? clamp(mark.n, line.leftAt(mark.p), line.rightAt(mark.p));
    if (one.gazeS > 0) one.want = way * (HALF_WALK_M + LEAN_M);

    let goal = one.gazeS > 0 ? 0 : one.paceMps;
    // Caught on the wrong half: back behind whoever they were about to pass.
    if (chosen === null && !isAllMine && mark.n * way < 0.2) goal = Math.min(goal, 0.6);
    const { lead } = one;
    if (
      lead !== null &&
      lead.isOut &&
      lead.way === way &&
      lead.aside === null &&
      pass === undefined
    ) {
      const short = (lead.mark.p - mark.p) * way - one.behindM;
      if (Math.abs(short) < 40) {
        if (one.gazeS <= 0) goal = Math.min(goal, clamp(lead.mps + short * 0.6, one.paceMps * 0.4, one.paceMps * 1.35)); // prettier-ignore
        // The one stops for the view because the other does.
        if (lead.gazeS > 1 && one.gazeS <= 0 && Math.abs(short) < 0.5) one.gazeS = lead.gazeS;
      }
    }
    if (isRiding) {
      for (let ahead = 0; ahead < 12; ahead += 1.5) {
        const mps = Math.sqrt(BEND_G * Math.min(60, line.bendAt(mark.p + way * ahead)));
        goal = Math.min(goal, Math.sqrt(mps * mps + 2 * 1.5 * ahead));
      }
    }
    if (one.heads !== null) {
      const toGoM = Math.max(0, (one.heads.turnInP - mark.p) * way);
      goal = Math.min(goal, Math.sqrt(2.6 + 2 * 1.2 * toGoM));
    }
    const endM = way > 0 ? line.lengthM - mark.p : mark.p;
    if (endM < 16 && isWatched(one)) {
      const isTaken = near.some(({ p, goer }) => {
        const theirsM = way > 0 ? line.lengthM - p : p;
        return goer !== null && theirsM < END_M - 0.1 && theirsM < endM;
      });
      const stopM = isTaken ? END_M : TURN_M - 0.2;
      goal = Math.min(goal, Math.sqrt(2 * 1.5 * Math.max(0, endM - stopM)));
    }
    let most = Infinity;
    let isWaiting = false;
    for (const next of passes) {
      if (next.line !== line) continue;
      const toGoM = way > 0 ? next.from - mark.p : mark.p - next.to;
      if (toGoM < 0 || toGoM > PASS_SEEN_M || (next.way === way && !next.isClosing)) continue;
      isWaiting = true;
      goal = Math.min(goal, Math.sqrt(2 * 1.5 * Math.max(0, toGoM - 0.2)));
      most = Math.max(0, toGoM - 0.05);
    }
    // Turning round on the spot takes the way out of anybody, and more of the walk.
    const askew = Math.abs(turnTo(one.yawRad, line.at(mark.p, 0, at).headingRad + (way < 0 ? Math.PI : 0))); // prettier-ignore
    if (askew > 1.2) goal = Math.min(goal, 0.15);
    mark.halfWide = one.halfWide + (mark.halfLong - one.halfWide) * Math.abs(Math.sin(Math.min(askew, Math.PI))); // prettier-ignore
    // Where the walk is about to be narrower they are closer to each other than they are now.
    const soonP = mark.p + way * 2.5;
    const [soonLeft, soonRight] = [line.leftAt(soonP), line.rightAt(soonP)];
    const myN = clamp(mark.n, soonLeft, soonRight);
    for (const other of near) {
      const gapM = (other.p - mark.p) * way - other.halfLong - mark.halfLong;
      if ((other.p - mark.p) * way < 0) continue;
      const need = mark.halfWide + other.halfWide + 0.03;
      const isSqueezed = Math.abs(myN - clamp(other.n, soonLeft, soonRight)) < need;
      if (Math.abs(mark.n - other.n) >= need) {
        // Beside each other, so whoever is ahead goes first.
        if (isSqueezed && gapM < 1 && other.alongMps * way >= 0) goal = Math.min(goal, Math.max(0, gapM)); // prettier-ignore
        continue;
      }
      const theirs = other.alongMps * way;
      const roomM = Math.max(0, gapM - (isRiding ? 0.55 : 0.3));
      const mps =
        theirs > 0
          ? Math.sqrt(theirs * theirs + 2 * BRAKE_MPS2 * roomM)
          : Math.sqrt(BRAKE_MPS2 * roomM * (theirs < -0.1 ? 1 : 2));
      goal = Math.min(goal, gapM < 0.05 ? 0 : mps);
      most = Math.min(most, Math.max(0, gapM - 0.03));
    }
    const pull = goal > one.mps ? (isRiding ? 0.9 : 1.6) : 4;
    one.mps = Math.max(0, one.mps + clamp(goal - one.mps, -pull * deltaS, pull * deltaS));
    let byM = Math.min(one.mps * deltaS, most);
    if (byM < one.mps * deltaS) one.mps = byM / Math.max(1e-3, deltaS);
    one.stuckS = one.mps < one.paceMps * 0.3 && one.gazeS <= 0 && !isWaiting ? one.stuckS + deltaS : 0; // prettier-ignore

    // A bicycle goes sideways only as fast as it goes at all.
    // Beside somebody it does so gently, or its wheels swing out at them.
    const isClose = near.some(
      (other) =>
        Math.abs(other.p - mark.p) < other.halfLong + mark.halfLong + 0.4 &&
        Math.abs(other.n - mark.n) < 1.4,
    );
    const agile = isClose ? 0.35 : 1;
    const sideMps = isRiding ? 0.14 + Math.min(1.3, one.mps * 0.3) * agile : 0.75;
    let toN = mark.n + clamp(one.want - mark.n, -sideMps * deltaS, sideMps * deltaS);
    for (const other of near) {
      if (Math.abs(other.p - mark.p) > other.halfLong + mark.halfLong + 0.1) continue;
      const need = mark.halfWide + other.halfWide + 0.03;
      const [is, would] = [Math.abs(mark.n - other.n), Math.abs(toN - other.n)];
      if (would < need && would < is) toN = mark.n;
    }
    // Leaning at the railing, or on the way back from there.
    const lean = clamp(Math.abs(mark.n) - HALF_WALK_M + (one.gazeS > 0 ? sideMps * deltaS : 0), 0, LEAN_M); // prettier-ignore
    toN = clamp(toN, line.leftAt(mark.p + way * byM) - lean, line.rightAt(mark.p + way * byM) + lean); // prettier-ignore
    if (isTouching(mark, mark.p + way * byM, toN)) {
      // Nobody is pushed into anybody by a corner: they stay where they are instead.
      byM = 0;
      one.mps = 0;
      if (isTouching(mark, mark.p, toN)) toN = mark.n;
    }
    const movedMps = (toN - mark.n) / Math.max(1e-3, deltaS);
    const [wasP, wasN] = [mark.p, mark.n];
    copy(was, one);
    mark.n = toN;
    mark.p += way * byM;
    one.wentM += byM;
    mark.alongMps = one.mps * way;

    // Here the walk ends. Whoever is not looked at is gone, and comes back when there is room.
    if (endM < TURN_M && !isWatched(one)) {
      one.isOut = false;
      one.way = way > 0 ? -1 : 1;
      one.mps = one.paceMps * 0.5;
      mark.halfWide = one.halfWide;
      mark.n = clamp(one.way * one.keepN, line.leftAt(mark.p), line.rightAt(mark.p));
      settle(one, line.at(mark.p, mark.n, at), 10);
      return;
    }
    if (one.stuckS > LOST_S && !isWatched(one) && one.heads === null) {
      one.isOut = false;
      one.stuckS = 0;
      mark.p = 30 + random() * (line.lengthM - 60);
      mark.n = way * one.keepN;
      settle(one, line.at(mark.p, mark.n, at), 10);
      return;
    }
    const patienceS = (PATIENCE_S + (one.id % 5)) * (chosen === null ? 2 : 6);
    const isAtWitsEnd = one.stuckS > patienceS;
    if ((endM < TURN_M || isAtWitsEnd) && askew < 0.3 && canTurn(one)) {
      one.way = way > 0 ? -1 : 1;
      one.mps = 0;
      one.stuckS = 0;
      if (one.heads !== null) one.heads.taken[one.heads.taken[1] === one ? 1 : 0] = null;
      one.heads = null;
    }
    if (one.gazeS > 0) {
      one.gazeS -= deltaS;
      if (one.gazeS <= 0) one.nextGazeM = 90 + random() * 320;
    } else if (one.kind === 'walker' && lead === null && way === line.side) {
      one.nextGazeM -= byM;
      if (one.nextGazeM < 0 && isOpen(line, mark.p)) one.gazeS = 9 + random() * 20;
    }
    settle(one, line.at(mark.p, mark.n, at), deltaS, movedMps);
    if (bumps(one, was)) {
      [mark.p, mark.n] = [wasP, wasN];
      copy(one, was);
      if (one.bike !== null) copy(one.bike, was);
      one.mps = 0;
      mark.alongMps = 0;
    }
    one.isStanding = one.mps < 0.15 && (one.gazeS > 0 || one.stuckS > 0.8);
    if (isRiding) one.act = one.mps < 0.35 ? 'halt' : 'ride';
    else if (one.mps < 0.12) one.act = 'gaze';
    else one.act = one.kind === 'runner' ? 'run' : 'walk';
    if (one.gazeS > 0 && one.mps < 0.05 && one.id % 3 === 0 && one.gazeS < 14 && one.gazeS > 3) one.act = 'shoot'; // prettier-ignore
  }

  /**
   * The last word on every step, by where they really are: in a sharp bend metres along the line are
   * shorter on the inside, and a bicycle swings its wheels out as it turns.
   */
  const bumps = (one: Mind, was: Place3): boolean =>
    close.some((other) => {
      const left = leftBetween(one, one.bike ?? one, other);
      return left < 0.02 && left < leftBetween(one, was, other) - 1e-6;
    });

  /** Whether a step ends up in somebody, more so than they are already. */
  const isTouching = (mark: Mark, p: number, n: number): boolean =>
    near.some((other) => {
      if (Math.abs(other.p - p) >= other.halfLong + mark.halfLong) return false;
      const need = mark.halfWide + other.halfWide;
      const would = Math.abs(n - other.n);
      return would < need - 0.001 && would <= Math.abs(mark.n - other.n) + 0.0001 && Math.abs(p - other.p) <= Math.abs(mark.p - other.p) + 0.0001; // prettier-ignore
    });

  const isWatched = ({ x, z }: Mind): boolean =>
    Math.hypot(x - watcher.x, z - watcher.z) < UNSEEN_M;

  /** A bicycle is long, and turned across the walk it is as wide. */
  const canTurn = ({ mark }: Mind): boolean =>
    near.every((other) => Math.abs(other.p - mark.p) > mark.halfLong + other.halfLong + 0.12);

  const isOpen = (line: PathLine, p: number): boolean =>
    line.rightAt(p) - line.leftAt(p) > 2 && p > 20 && p < line.lengthM - 20 && line.bendAt(p) > 90;

  /** Whether somebody means to stop at the tower they are coming to. */
  function considerStop(one: Mind): void {
    if (one.kind !== 'visitor' || one.heads !== null) return;
    for (const nook of nooks) {
      if (nook.line !== one.line || nook.way !== one.way) continue;
      const toGoM = (nook.turnInP - one.mark.p) * one.way;
      if (toGoM < 0 || toGoM > 24) {
        if (one.passed === nook && toGoM < -30) one.passed = null;
        continue;
      }
      if (one.passed === nook) return;
      one.passed = nook;
      const { lead } = one;
      const isWithLead = lead !== null && nook.taken[0] === lead;
      const slot = isWithLead ? 1 : 0;
      if (nook.taken[slot] !== null || (!isWithLead && nook.taken[1] !== null)) return;
      if (!isWithLead && (lead?.isOut === true || random() > 0.6)) return;
      nook.taken[slot] = one;
      one.heads = nook;
      return;
    }
  }

  function turnIn(one: Mind, nook: Nook): void {
    const slot = nook.taken[1] === one ? 1 : 0;
    const park = nook.parks[slot];
    if (park === undefined) return;
    one.heads = null;
    one.aside = { stage: 'in', slot, nook, curve: curveTo(one, park), t: 0, restS: 0, waitedS: 0 };
  }

  /** Off the walk with a bicycle, a picture taken, and on again. */
  function beAside(one: Mind, aside: Aside, deltaS: number): void {
    const { nook, slot, stage } = aside;
    const [park, stand] = [nook.parks[slot], nook.stands[slot]];
    const friend = nook.taken[slot === 0 ? 1 : 0] ?? null;
    const { bike, mark, line } = one;
    if (park === undefined || stand === undefined || bike === null) return;
    one.isStanding = stage === 'there';
    one.mps = 0;
    if (stage === 'in' || stage === 'out') {
      const { curve } = aside;
      if (curve === null) return;
      lookRound(one);
      const next = Math.min(1, aside.t + (1.5 * deltaS) / Math.max(0.5, curve.longM));
      along(curve, next, trial);
      const isBlocked = (marks[lines.indexOf(line)] ?? []).some((them) => {
        // A friend has made room, and is only not ridden into.
        if (them === mark || (friend !== null && them.goer === friend)) return false; // prettier-ignore
        const { x, z } = them.goer ?? line.at(them.p, them.n, at);
        const [dx, dz] = [x - trial.x, z - trial.z];
        const ahead = dx * Math.sin(trial.yawRad) + dz * Math.cos(trial.yawRad);
        const beside = Math.abs(dx * Math.cos(trial.yawRad) - dz * Math.sin(trial.yawRad));
        return ahead > 0 && ahead < 1.9 && beside < one.halfWide + them.halfWide + 0.1;
      });
      if (!isBlocked) {
        copy(was, bike);
        copy(bike, trial);
        if (bumps(one, was)) copy(bike, was);
        else {
          aside.t = next;
          one.mps = 1.5;
          one.wentM += 1.5 * deltaS;
          copy(one, trial);
        }
      }
      one.act = isBlocked ? 'halt' : 'ride';
      if (aside.t >= 1 && stage === 'out') {
        nook.taken[slot] = null;
        one.aside = null;
        one.mps = 1.4;
      } else if (aside.t >= 1) aside.stage = 'off';
    } else if (stage === 'there') {
      copy(one, stand);
      one.act = slot === 1 || nook.taken[1]?.aside?.stage !== 'there' ? 'shoot' : 'pose';
      const isWaiting = friend !== null && friend.aside?.stage !== 'there' && friend.aside?.stage !== 'back'; // prettier-ignore
      if (isWaiting) aside.waitedS += deltaS;
      if (!isWaiting || aside.waitedS > FRIEND_S) aside.restS -= deltaS;
      if (aside.restS <= 0) aside.stage = 'back';
    } else if (walkTo(one, stage === 'off' ? stand : park, deltaS)) {
      if (stage === 'off') {
        aside.stage = 'there';
        const [least, most] = EVERY_SHOT_S;
        aside.restS = nook.taken[1] === null || slot === 1 ? least + random() * (most - least) : least; // prettier-ignore
      } else if (
        friend?.aside?.stage !== 'out' &&
        isFree(one, nook.backOnP, 0, 7, 1.6) &&
        isMyTurn(one, nook)
      ) {
        // prettier-ignore
        aside.stage = 'out';
        aside.t = 0;
        const { x, y, z, headingRad } = line.at(nook.backOnP, 0, at);
        const yawRad = headingRad + (one.way < 0 ? Math.PI : 0);
        aside.curve = curveTo(bike, { x, y, z, yawRad });
      } else {
        copy(one, park);
        one.act = 'halt';
      }
    }
    if (line.find(bike.x, bike.z, spot) !== null) {
      mark.p = spot.p;
      mark.n = spot.n;
    }
    mark.alongMps = one.aside === null ? 1.4 * one.way : 0;
  }

  const isMyTurn = (one: Mind, { backOnP, line }: Nook): boolean =>
    passes.every(
      (pass) =>
        pass.line !== line || backOnP < pass.from || backOnP > pass.to || (pass.way === one.way && !pass.isClosing), // prettier-ignore
    );

  const was: Place3 = { x: 0, y: 0, z: 0, yawRad: 0 };
  const trial: Place3 = { x: 0, y: 0, z: 0, yawRad: 0 };

  /** @returns Whether they have arrived. */
  function walkTo(one: Mind, to: Place3, deltaS: number): boolean {
    const [dx, dz] = [to.x - one.x, to.z - one.z];
    const away = Math.hypot(dx, dz);
    const byM = 1.2 * deltaS;
    const want = away > 0.15 ? Math.atan2(dx, dz) : to.yawRad;
    one.yawRad += clamp(turnTo(one.yawRad, want), -4 * deltaS, 4 * deltaS);
    one.act = 'walk';
    one.y = to.y;
    if (away <= byM) {
      one.x = to.x;
      one.z = to.z;
      return Math.abs(turnTo(one.yawRad, to.yawRad)) < 0.1;
    }
    one.x += (dx / away) * byM;
    one.z += (dz / away) * byM;
    one.mps = 1.2;
    one.wentM += byM;
    return false;
  }

  return {
    goers: minds,
    step(deltaS, minutes, from, others): void {
      watcher = from;
      comeAndGo(minutes, from);
      if (deltaS <= 0) return;
      sortMarks(others);
      takeTurns(deltaS);
      for (const one of minds) {
        if (!one.isOut) continue;
        if (one.aside !== null) {
          beAside(one, one.aside, deltaS);
          continue;
        }
        considerStop(one);
        go(one, deltaS);
        const nook = one.heads;
        if (nook !== null && (nook.turnInP - one.mark.p) * one.way <= 0) turnIn(one, nook);
      }
    },
  };
}

/** The corner beside each leg, for those who come to it from one way: eight in all. */
function nooksOf(line: PathLine): readonly Nook[] {
  return [SPAN.south, SPAN.north].flatMap((tower) =>
    ([1, -1] as const).map((way): Nook => {
      const place = ([away, off]: readonly [number, number]): Place3 => {
        const s = tower - way * away;
        const [x, , z] = on(s, line.side * off);
        const [ox, , oz] = on(s, line.side * (off + 1));
        return { x, y: deckY(s) + 0.16, z, yawRad: Math.atan2(ox - x, oz - z) };
      };
      const parks = NOOK.map(({ park }) => place(park));
      const [poses, shoots] = NOOK.map(({ stand }) => place(stand));
      if (poses !== undefined && shoots !== undefined) {
        // One looks at the other, who looks back.
        shoots.yawRad = Math.atan2(poses.x - shoots.x, poses.z - shoots.z);
        poses.yawRad = shoots.yawRad + Math.PI;
      }
      return {
        line,
        way,
        parks,
        stands: poses === undefined || shoots === undefined ? [] : [poses, shoots],
        turnInP: line.pAt(tower - way * TURN_IN_M),
        backOnP: line.pAt(tower - way * BACK_ON_M),
        taken: [null, null],
      };
    }),
  );
}

interface Curve {
  readonly xs: readonly [number, number, number, number];
  readonly zs: readonly [number, number, number, number];
  readonly y: number;
  readonly longM: number;
}

/** From one place and heading to another, as a bicycle would. */
function curveTo(from: Place3, to: Place3): Curve {
  const away = Math.hypot(to.x - from.x, to.z - from.z);
  const by = away * 0.38;
  const xs = [
    from.x, from.x + Math.sin(from.yawRad) * by, to.x - Math.sin(to.yawRad) * by, to.x,
  ] as const; // prettier-ignore
  const zs = [
    from.z, from.z + Math.cos(from.yawRad) * by, to.z - Math.cos(to.yawRad) * by, to.z,
  ] as const; // prettier-ignore
  return { xs, zs, y: to.y, longM: away * 1.15 };
}

function along({ xs, zs, y }: Curve, t: number, out: Place3): void {
  const u = 1 - t;
  const value = ([a, b, c, d]: Curve['xs']): number =>
    u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  const slope = ([a, b, c, d]: Curve['xs']): number =>
    u * u * (b - a) + 2 * u * t * (c - b) + t * t * (d - c);
  out.x = value(xs);
  out.z = value(zs);
  out.y = y;
  out.yawRad = Math.atan2(slope(xs), slope(zs));
}

function copy(to: Place3, from: Place3): void {
  to.x = from.x;
  to.y = from.y;
  to.z = from.z;
  to.yawRad = from.yawRad;
}

/** What is left between somebody, were they at `at`, and somebody else. A bicycle is long. */
function leftBetween(one: Goer, at: Place3, other: Goer): number {
  const its = other.bike ?? other;
  if (other.bike !== null && Math.abs(other.x - its.x) + Math.abs(other.z - its.z) > 0.3) {
    // Off their bicycle there are two things to keep clear of.
    return Math.min(leftOf(one, at, other, false), leftOf(one, at, its, true));
  }
  return leftOf(one, at, its, other.bike !== null);
}

function leftOf(one: Goer, at: Place3, its: Place3, isBike: boolean): number {
  if (Math.abs(its.x - at.x) > 2.6 || Math.abs(its.z - at.z) > 2.6) return Infinity;
  const [mine, theirs] = [one.bike === null ? 0 : WHEEL_M, isBike ? WHEEL_M : 0];
  let least = Infinity;
  for (let i = -2; i <= 2; i += 1) {
    const a = (mine * i) / 2;
    const [x, z] = [at.x + Math.sin(at.yawRad) * a, at.z + Math.cos(at.yawRad) * a];
    for (let k = -2; k <= 2; k += 1) {
      const b = (theirs * k) / 2;
      const [dx, dz] = [its.x + Math.sin(its.yawRad) * b - x, its.z + Math.cos(its.yawRad) * b - z];
      least = Math.min(least, dx * dx + dz * dz);
    }
  }
  return Math.sqrt(least) - (mine > 0 ? 0.27 : 0.24) - (theirs > 0 ? 0.27 : 0.24);
}
