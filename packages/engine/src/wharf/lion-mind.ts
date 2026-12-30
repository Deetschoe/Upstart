/**
 * What the sea lions of K-Dock want. Everyone of them goes by a few plain needs (to be warm, dry,
 * rested, and left alone) and picks what suits them best at the moment, so that the heap on the
 * floats sorts itself out anew all day and never does the same thing twice.
 *
 * No three in here: the bodies are drawn from what these say, in lion-body.ts.
 */

import { FLOAT, FLOATS, WATER_Y, type Spot2 } from './wharf-plan.js';

export type Kind = 'bull' | 'cow' | 'young' | 'pup';

/** On the boards: from `sleep` to `shake`. Between them and the water: `slide` and `climb`. */
export type Act =
  | 'sleep'
  | 'side'
  | 'sit'
  | 'bark'
  | 'scratch'
  | 'stretch'
  | 'shuffle'
  | 'fight'
  | 'shake'
  | 'slide'
  | 'climb'
  | 'swim'
  | 'leap';

export type Noise = 'bark' | 'growl' | 'splash' | 'plop' | 'shake';

export interface Lion {
  readonly id: number;
  readonly kind: Kind;
  /** Nose to tail, metres. */
  readonly long: number;
  /** Who gives way to whom. */
  readonly rank: number;
  /** 0..1, for the colour of the coat. */
  readonly coat: number;
  /** The middle of the belly, metres of the city. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Nose up, radians: only on the way in, out or through the air. */
  pitch: number;
  /** Which float it is on, or -1 in the water. */
  raft: number;
  act: Act;
  /** How long it has been at it, and how much longer. */
  actS: number;
  leftS: number;
  wet: number;
  warm: number;
  tired: number;
  cross: number;
  /** What it looks at, or nothing. */
  gaze: Spot2 | null;
  gazeS: number;
  /** Which side it rolls or scratches to. */
  side: 1 | -1;
  mps: number;
  /** Who came later lies on top. */
  order: number;
  /** Where it goes. */
  toX: number;
  toZ: number;
  toYaw: number;
  /** Whom it quarrels with; in the water, the float it is on its way to. -1 for none. */
  foe: number;
  /** The float it was chased off, where it would like to be again. -1 for none. */
  home: number;
  /** Seconds until it takes fright, while the others next to it already run. */
  fearS: number;
}

export interface Raft {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  /** How well liked it is by itself: the ones by the rail are. */
  readonly liked: number;
  /** Sunk by so many metres, and how much each end and side dips, radians. */
  sink: number;
  tiltLong: number;
  tiltWide: number;
  sinkV: number;
  longV: number;
  wideV: number;
  /** How long nobody goes there, because somebody walked on it. */
  shunnedS: number;
  crew: number;
}

/** Whoever comes close: where the feet are. */
export interface Visitor {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export type Heard = (noise: Noise, lion: Lion, strength: number) => void;

export interface Herd {
  readonly lions: readonly Lion[];
  readonly rafts: readonly Raft[];
  /** 0..1, how much of a chorus is going on. */
  readonly chorus: number;
  step(deltaS: number, visitor: Visitor | null, night: number, elapsedS: number): void;
  /** Something loud: heads up, and some have an answer. */
  startle(x: number, z: number, radiusM: number): void;
}

const HERD: readonly (readonly [kind: Kind, count: number, from: number, to: number])[] =
  Object.freeze([
    ['bull', 9, 2.05, 2.4],
    ['cow', 26, 1.5, 1.8],
    ['young', 15, 1.2, 1.5],
    ['pup', 8, 0.85, 1.05],
  ] as const);

/** Over so many there is no more room on top of each other either, and some look elsewhere. */
const FULL = 9;
const SCARE_M = 3.4;
const NOTICE_M = 15;
const SHUFFLE_MPS = 0.75;
const SWIM_MPS = 1.9;
const LEAP_S = 1.05;
const SLIDE_S = 0.8;
const CLIMB_S = 1.5;
/** How deep the belly hangs when it swims with the head out. */
const AWASH_M = 0.41;
/** And how deep when it is gone from sight, which for a bull has to be more than his height. */
const DIVE_M = 1.5;

/** How upright it swims: a head on a neck when it dawdles, crown and back when it is off somewhere. */
export const periscope = (lion: Lion): number => clamp(1.9 - lion.mps * 0.75, 0.2, 1);
/** How deep it hangs then. */
const draughtOf = (lion: Lion): number =>
  AWASH_M * (0.6 + lion.long * 0.24) + 0.07 * lion.long * periscope(lion);
/** Whether there is anything of a swimmer to be seen. */
export const isUp = (lion: Lion): boolean => WATER_Y - lion.y < draughtOf(lion) + 0.1;
const IN = Object.freeze({ u: FLOAT.long / 2 - 0.45, v: FLOAT.wide / 2 - 0.35 });

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** The short way from one heading to another. */
export const turnTo = (from: number, to: number): number => {
  const d = (to - from) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};

/** A point of the city on the axes of a float: along it, and across. */
export function onRaft(raft: Raft, x: number, z: number): readonly [u: number, v: number] {
  const [s, c] = [Math.sin(raft.yaw), Math.cos(raft.yaw)];
  const [dx, dz] = [x - raft.x, z - raft.z];
  return [dx * s + dz * c, dx * c - dz * s];
}

function offRaft(raft: Raft, u: number, v: number): Spot2 {
  const [s, c] = [Math.sin(raft.yaw), Math.cos(raft.yaw)];
  return [raft.x + u * s + v * c, raft.z + u * c - v * s];
}

/** How high the boards are at a point of the city, tilted and sunk as they are. */
export function raftY(raft: Raft, x: number, z: number): number {
  const [u, v] = onRaft(raft, x, z);
  return FLOAT.y - raft.sink + u * raft.tiltLong + v * raft.tiltWide;
}

const isOver = (raft: Raft, x: number, z: number, more: number): boolean => {
  const [u, v] = onRaft(raft, x, z);
  return Math.abs(u) < FLOAT.long / 2 + more && Math.abs(v) < FLOAT.wide / 2 + more;
};

/** How much two of them lie across each other, 0 for not at all: three points of each. */
function overlap(ax: number, az: number, ayaw: number, along: number, b: Lion): number {
  let worst = 0;
  for (let i = -1; i <= 1; i += 1) {
    const x = ax + Math.sin(ayaw) * along * 0.3 * i;
    const z = az + Math.cos(ayaw) * along * 0.3 * i;
    for (let k = -1; k <= 1; k += 1) {
      const d = Math.hypot(
        x - b.x - Math.sin(b.yaw) * b.long * 0.3 * k,
        z - b.z - Math.cos(b.yaw) * b.long * 0.3 * k,
      );
      worst = Math.max(worst, 1 - d / ((along + b.long) * 0.15));
    }
  }
  return worst;
}

/**
 * `liked` says for each float how much they like it to begin with, `isOut` where they cannot
 * swim, and `roll` is the dice.
 */
export function createHerd(
  roll: () => number,
  rail: Spot2,
  isOut: (x: number, z: number) => boolean,
  heard: Heard,
): Herd {
  const rafts: Raft[] = FLOATS.map(([x, z, yaw]) => ({
    x,
    z,
    yaw,
    liked: clamp(1.5 - Math.hypot(x - rail[0], z - rail[1]) / 20, 0, 1),
    sink: 0,
    tiltLong: 0,
    tiltWide: 0,
    sinkV: 0,
    longV: 0,
    wideV: 0,
    shunnedS: 0,
    crew: 0,
  }));
  let order = 0;
  let chorus = 0.3;
  let answerS = 0;
  const lions: Lion[] = [];

  const crewOf = (raft: number): Lion[] => lions.filter((l) => l.raft === raft);

  /** Somewhere on a float: up against the others, for that is warm, and half on top of them. */
  function berth(raft: Raft, index: number, me: Lion): readonly [number, number, number] {
    const others = crewOf(index).filter((l) => l !== me);
    let best: readonly [number, number, number] = [raft.x, raft.z, raft.yaw];
    let bestCost = Infinity;
    for (let i = 0; i < 20; i += 1) {
      const u = (roll() * 2 - 1) * IN.u;
      const v = (roll() * 2 - 1) * IN.v;
      // Rather across the float than along it, heads anywhere.
      const yaw = raft.yaw + Math.PI / 2 + (roll() - 0.5) * 2.2 + (roll() < 0.5 ? Math.PI : 0);
      const [x, z] = offRaft(raft, u, v);
      let cost = roll() * 0.25;
      let nearest = 3;
      for (const other of others) {
        const on = overlap(x, z, yaw, me.long, other);
        cost += Math.max(0, on - 0.3) * (me.rank > other.rank ? 1.3 : 2.2);
        nearest = Math.min(nearest, Math.hypot(x - other.x, z - other.z));
      }
      // Side by side is as warm as it gets: closer than that only when the float is full.
      cost += Math.max(0, nearest - 0.65) * 0.6;
      // The nose may hang over the edge, the belly not.
      const [nu, nv] = onRaft(
        raft,
        x + Math.sin(yaw) * me.long * 0.4,
        z + Math.cos(yaw) * me.long * 0.4,
      );
      cost += Math.max(0, Math.abs(nv) - FLOAT.wide / 2 - 0.15) * 0.8;
      cost += Math.max(0, Math.abs(nu) - FLOAT.long / 2 - 0.15) * 0.8;
      if (cost < bestCost) {
        bestCost = cost;
        best = [x, z, yaw];
      }
    }
    return best;
  }

  function begin(lion: Lion, act: Act, lastsS: number): void {
    lion.act = act;
    lion.actS = 0;
    lion.leftS = lastsS;
    if (act === 'scratch' || act === 'side') lion.side = roll() < 0.5 ? 1 : -1;
  }

  function look(lion: Lion, x: number, z: number, forS: number): void {
    lion.gaze = [x, z];
    lion.gazeS = forS;
  }

  function shuffleTo(lion: Lion, x: number, z: number, yaw: number): void {
    lion.toX = x;
    lion.toZ = z;
    lion.toYaw = yaw;
    begin(lion, 'shuffle', 7);
  }

  /** To the nearest edge and in. */
  function plunge(lion: Lion): void {
    const raft = rafts[lion.raft];
    if (raft === undefined) return;
    const [u, v] = onRaft(raft, lion.x, lion.z);
    const half = [FLOAT.long / 2, FLOAT.wide / 2] as const;
    const byEnd = half[0] - Math.abs(u) < half[1] - Math.abs(v);
    const out = 1.1;
    const [x, z] = byEnd
      ? offRaft(raft, Math.sign(u || 1) * (half[0] + out), v)
      : offRaft(raft, u, Math.sign(v || 1) * (half[1] + out));
    lion.toX = x;
    lion.toZ = z;
    lion.toYaw = Math.atan2(x - lion.x, z - lion.z);
    lion.foe = -1;
    begin(lion, 'slide', 6);
  }

  function wander(lion: Lion): void {
    for (let i = 0; i < 8; i += 1) {
      const raft = rafts[Math.floor(roll() * rafts.length)];
      if (raft === undefined) continue;
      const turn = roll() * Math.PI * 2;
      const away = 3.5 + roll() * 9;
      lion.toX = raft.x + Math.sin(turn) * away;
      lion.toZ = raft.z + Math.cos(turn) * away;
      if (!isOut(lion.toX, lion.toZ) && Math.hypot(lion.toX - lion.x, lion.toZ - lion.z) < 34)
        return;
    }
  }

  /** Which float it would like, or -1. */
  function choice(lion: Lion, visitor: Visitor | null): number {
    let best = -1;
    let bestWorth = -0.2;
    rafts.forEach((raft, i) => {
      if (raft.shunnedS > 0) return;
      if (
        visitor !== null &&
        visitor.y < 2.6 &&
        Math.hypot(visitor.x - raft.x, visitor.z - raft.z) < 9
      )
        return;
      const company = raft.crew < FULL ? raft.crew * 0.1 : (FULL - raft.crew) * 0.5 + 0.4;
      const far = Math.hypot(lion.x - raft.x, lion.z - raft.z) * 0.012;
      const mine = lion.home === i ? 0.7 : 0;
      const worth = raft.liked * 1.8 + company + mine - far + (roll() - 0.5) * 0.9;
      if (worth > bestWorth) {
        bestWorth = worth;
        best = i;
      }
    });
    return best;
  }

  HERD.forEach(([kind, count, from, to]) => {
    for (let i = 0; i < count; i += 1) {
      const long = from + (to - from) * roll();
      lions.push({
        id: lions.length,
        kind,
        long,
        rank: long * (kind === 'bull' ? 1.5 : 1) + roll() * 0.3,
        coat: roll(),
        x: rail[0] - 14 + roll() * 10,
        y: WATER_Y - AWASH_M,
        z: rail[1] + roll() * 10,
        yaw: roll() * Math.PI * 2,
        pitch: 0,
        raft: -1,
        act: 'swim',
        actS: 0,
        leftS: 8 + roll() * 40,
        wet: 1,
        warm: 0.4,
        tired: roll(),
        cross: 0,
        gaze: null,
        gazeS: 0,
        side: roll() < 0.5 ? 1 : -1,
        mps: SWIM_MPS,
        order: 0,
        toX: 0,
        toZ: 0,
        toYaw: 0,
        foe: -1,
        home: -1,
        fearS: -1,
      });
    }
  });
  // Most of them have been out for hours when somebody comes to see them.
  const byDice = [...lions].sort(() => roll() - 0.5);
  byDice.forEach((lion, i) => {
    wander(lion);
    if (i % 5 === 4) {
      lion.x = lion.toX;
      lion.z = lion.toZ;
      wander(lion);
      return;
    }
    const index = choice(lion, null);
    const raft = rafts[index];
    if (raft === undefined) return;
    const [x, z, yaw] = berth(raft, index, lion);
    Object.assign(lion, { x, z, yaw, raft: index, y: FLOAT.y, wet: roll() < 0.2 ? roll() : 0 });
    raft.crew += 1;
    lion.warm = 0.1 + roll() * 0.8;
    lion.order = order += 1;
    begin(lion, roll() < 0.6 ? 'sleep' : roll() < 0.5 ? 'side' : 'sit', 2 + roll() * 14);
  });

  function neighbour(lion: Lion): Lion | null {
    let best: Lion | null = null;
    let bestM = (lion.long + 1) * 0.62;
    for (const other of lions) {
      if (other === lion || other.raft !== lion.raft || other.act === 'slide') continue;
      const away = Math.hypot(other.x - lion.x, other.z - lion.z);
      if (away < bestM) {
        bestM = away;
        best = other;
      }
    }
    return best;
  }

  /** The next thing to do on the boards. */
  function choose(lion: Lion, night: number): void {
    const near = neighbour(lion);
    const isPup = lion.kind === 'pup';
    const dice2 = (): number => roll() * 0.75;
    const wants: readonly (readonly [Act, number])[] = [
      ['sleep', 0.55 + lion.tired * 1.1 - lion.cross + night * 0.35 + dice2()],
      ['side', 0.2 + lion.tired * 1.1 + (1 - lion.wet) * 0.25 - lion.cross + night * 0.2 + dice2()],
      ['sit', 0.62 + (lion.gaze === null ? 0 : 0.5) - night * 0.25 + dice2()],
      [
        'bark',
        (lion.kind === 'bull' ? 0.62 : isPup ? 0.2 : 0.34) + chorus * 0.6 - night * 0.4 + dice2(),
      ],
      ['scratch', 0.24 + lion.wet * 0.25 + dice2()],
      ['stretch', 0.26 + dice2()],
      ['shuffle', 0.12 + lion.cross * 0.6 + (isPup ? 0.2 : 0) + dice2()],
      ['fight', near === null ? 0 : lion.cross * 1.3 + (lion.kind === 'bull' ? 0.2 : 0) + dice2()],
      ['slide', lion.warm > 0.93 ? 0.3 + lion.warm * 0.55 - night * 0.2 + dice2() : 0],
    ];
    let [act, most] = wants[0] ?? ['sleep', 0];
    for (const [other, worth] of wants) {
      if (worth <= most) continue;
      act = other;
      most = worth;
    }
    if (act === 'slide') return plunge(lion);
    if (act === 'shuffle') {
      const raft = rafts[lion.raft];
      if (raft === undefined) return;
      const [x, z, yaw] = berth(raft, lion.raft, lion);
      lion.cross *= 0.4;
      lion.order = order += 1;
      return shuffleTo(lion, x, z, yaw);
    }
    if (act === 'fight' && near !== null) return quarrel(lion, near);
    const lasts: Record<string, number> = {
      sleep: 9 + roll() * 26,
      side: 8 + roll() * 20,
      sit: 3 + roll() * 8,
      bark: 1.6 + roll() * 4,
      scratch: 2 + roll() * 3,
      stretch: 1.8 + roll() * 1.6,
    };
    begin(lion, act, lasts[act] ?? 3);
    if (act === 'bark') chorus = Math.min(1, chorus + 0.16);
  }

  function quarrel(a: Lion, b: Lion): void {
    const lastsS = 1.6 + roll() * 2;
    for (const [one, other] of [
      [a, b],
      [b, a],
    ] as const) {
      one.foe = other.id;
      begin(one, 'fight', lastsS);
      look(one, other.x, other.z, lastsS);
    }
    heard('growl', a, 1);
    chorus = Math.min(1, chorus + 0.2);
  }

  /** Somebody won. The other makes room, and near the edge that is a way down. */
  function settle(lion: Lion): void {
    const foe = lions[lion.foe];
    lion.foe = -1;
    if (foe === undefined || foe.act !== 'fight' || foe.raft !== lion.raft) return choose(lion, 0);
    foe.foe = -1;
    const wins = lion.rank + roll() * 1.2 > foe.rank + roll() * 1.2;
    const [winner, loser] = wins ? [lion, foe] : [foe, lion];
    winner.cross = 0;
    loser.cross = 0.1;
    begin(winner, 'bark', 1.2 + roll() * 1.5);
    const raft = rafts[loser.raft];
    if (raft === undefined) return;
    const [u, v] = onRaft(raft, loser.x, loser.z);
    const edge = Math.min(FLOAT.long / 2 - Math.abs(u), FLOAT.wide / 2 - Math.abs(v));
    if (edge < 0.75 && roll() < 0.7) return plunge(loser);
    const [x, z, yaw] = berth(raft, loser.raft, loser);
    loser.order = order += 1;
    shuffleTo(loser, x, z, yaw);
  }

  function ashore(lion: Lion, deltaS: number, night: number): void {
    const raft = rafts[lion.raft];
    if (raft === undefined) return;
    const asleep = lion.act === 'sleep' || lion.act === 'side';
    lion.wet = Math.max(0, lion.wet - deltaS / 75);
    lion.warm = Math.min(1, lion.warm + (deltaS / 430) * (1 - night * 0.45) * (1.4 - lion.wet));
    lion.tired = clamp(lion.tired + deltaS * (asleep ? -1 / 60 : 1 / 80), 0, 1);
    lion.mps = 0;
    lion.pitch *= Math.exp(-deltaS * 6);
    if (lion.act === 'shuffle' || (lion.act === 'slide' && isOver(raft, lion.x, lion.z, -0.12))) {
      const isRunning = lion.act === 'slide';
      const [dx, dz] = [lion.toX - lion.x, lion.toZ - lion.z];
      const away = Math.hypot(dx, dz);
      if (away < 0.12 && !isRunning) {
        const turn = turnTo(lion.yaw, lion.toYaw);
        lion.yaw += clamp(turn, -deltaS * 1.8, deltaS * 1.8);
        lion.mps = 0.2;
        if (Math.abs(turn) < 0.08 || lion.leftS <= 0) {
          begin(lion, lion.wet > 0.7 ? 'shake' : 'sit', 1 + roll() * 2);
        }
      } else {
        const turn = turnTo(lion.yaw, Math.atan2(dx, dz));
        lion.yaw += clamp(turn, -deltaS * 2.6, deltaS * 2.6);
        // It heaves itself along, in lunges.
        const heave = 0.35 + 1.1 * Math.max(0, Math.sin(lion.actS * 7.4));
        const facing = Math.max(0.15, Math.cos(turn));
        lion.mps = SHUFFLE_MPS * heave * facing * (isRunning ? 2 : 1);
        const go = Math.min(away, lion.mps * deltaS);
        lion.x += (dx / away) * go;
        lion.z += (dz / away) * go;
        if (lion.leftS <= 0) begin(lion, 'sit', 2);
      }
    } else if (lion.act === 'slide') {
      // Over the edge: from here on it falls, nose first.
      lion.raft = -1;
      lion.act = 'leap';
      lion.actS = LEAP_S - SLIDE_S;
      lion.leftS = 0;
      lion.mps = 2.2;
      raft.sinkV -= 0.12 * lion.long;
      return;
    } else if (lion.leftS <= 0) {
      if (lion.act === 'fight') settle(lion);
      else choose(lion, night);
    }
    if (
      lion.act === 'bark' &&
      Math.sin(lion.actS * 9.5) > 0 &&
      Math.sin((lion.actS - deltaS) * 9.5) <= 0
    )
      heard('bark', lion, 1);
    if (lion.raft >= 0) lion.y = raftY(raft, lion.x, lion.z);
  }

  function afloat(lion: Lion, deltaS: number, visitor: Visitor | null): void {
    lion.wet = Math.min(1, lion.wet + deltaS * 1.5);
    lion.warm = Math.max(0, lion.warm - deltaS / 120);
    lion.tired = Math.min(1, lion.tired + deltaS / 140);
    lion.cross = 0;
    if (lion.act === 'climb') {
      const raft = rafts[lion.foe];
      if (raft === undefined) return;
      const t = clamp(lion.actS / CLIMB_S, 0, 1);
      const go = Math.min(1, (deltaS / CLIMB_S) * 1.6);
      lion.x += (lion.toX - lion.x) * go;
      lion.z += (lion.toZ - lion.z) * go;
      const top = raftY(raft, lion.x, lion.z);
      const up = clamp((t - 0.1) / 0.6, 0, 1);
      lion.y = WATER_Y - 0.6 + (top - WATER_Y + 0.6) * up * up * (3 - 2 * up);
      lion.pitch = Math.sin(clamp(t * 1.25, 0, 1) * Math.PI) * 0.95;
      lion.mps = 0.8;
      if (t < 1) return;
      lion.raft = lion.foe;
      lion.foe = -1;
      lion.home = -1;
      lion.order = order += 1;
      raft.crew += 1;
      raft.sinkV += 0.1 * lion.long;
      begin(lion, 'shake', 1.1);
      heard('shake', lion, 1);
      // Dripping all over whoever is there already.
      for (const other of lions) {
        if (other.raft === lion.raft && other !== lion) {
          other.cross += Math.max(0, overlap(lion.x, lion.z, lion.yaw, lion.long, other)) * 0.7;
        }
      }
      return;
    }
    if (lion.act === 'leap') {
      const t = lion.actS / LEAP_S;
      const wasAbove = lion.y > WATER_Y - 0.15;
      lion.y = WATER_Y - 0.55 + 1.25 * Math.sin(clamp(t, 0, 1) * Math.PI);
      lion.pitch = Math.cos(clamp(t, 0, 1) * Math.PI) * 0.85;
      lion.x += Math.sin(lion.yaw) * lion.mps * deltaS;
      lion.z += Math.cos(lion.yaw) * lion.mps * deltaS;
      if (wasAbove && lion.y <= WATER_Y - 0.15) heard('splash', lion, lion.long / 1.7);
      if (t < 1) return;
      begin(lion, 'swim', lion.leftS > 0 ? lion.leftS : 10 + roll() * 34);
      wander(lion);
      return;
    }
    const [dx, dz] = [lion.toX - lion.x, lion.toZ - lion.z];
    const away = Math.hypot(dx, dz);
    const under = rafts.some((raft) => isOver(raft, lion.x, lion.z, 0.55));
    // Down for a while and up for air, and always under the boards.
    const isDown = under || Math.sin(lion.actS * 0.55 + lion.id) > 0.55;
    const target = isDown ? WATER_Y - DIVE_M : WATER_Y - draughtOf(lion);
    lion.y += (target - lion.y) * Math.min(1, deltaS * 2.4);
    lion.pitch += ((target - lion.y) * 1.1 - lion.pitch) * Math.min(1, deltaS * 4);
    const fast = SWIM_MPS * (0.6 + 0.4 * Math.sin(lion.id * 7.7)) + (isDown ? 0.9 : 0);
    lion.mps += (fast - lion.mps) * Math.min(1, deltaS * 1.5);
    const turn = turnTo(lion.yaw, Math.atan2(dx, dz));
    lion.yaw += clamp(turn, -deltaS * 1.7, deltaS * 1.7);
    // Slower into a bend, or it circles round a point for ever.
    const go = lion.mps * (0.35 + 0.65 * Math.max(0, Math.cos(turn))) * deltaS;
    const [nx, nz] = [lion.x + Math.sin(lion.yaw) * go, lion.z + Math.cos(lion.yaw) * go];
    if (isOut(nx, nz)) {
      wander(lion);
      lion.yaw += deltaS * 3;
    } else {
      lion.x = nx;
      lion.z = nz;
    }
    if (lion.leftS > 0) {
      if (away < 1.6) {
        wander(lion);
        if (roll() < 0.3 && !under && lion.kind !== 'pup') {
          const left = lion.leftS;
          begin(lion, 'leap', left);
          lion.mps = 3.1;
          heard('plop', lion, 0.6);
        }
      }
      return;
    }
    // Out again. First to the edge of the float it likes best, then up.
    if (lion.foe < 0) {
      lion.foe = choice(lion, visitor);
      const raft = rafts[lion.foe];
      if (raft === undefined) {
        lion.leftS = 6 + roll() * 10;
        return;
      }
      const [u, v] = onRaft(raft, lion.x, lion.z);
      const byEnd = Math.abs(u) - FLOAT.long / 2 > Math.abs(v) - FLOAT.wide / 2;
      const [x, z] = byEnd
        ? offRaft(raft, Math.sign(u) * (FLOAT.long / 2 + 1), clamp(v, -IN.v, IN.v))
        : offRaft(raft, clamp(u, -IN.u, IN.u), Math.sign(v || 1) * (FLOAT.wide / 2 + 1));
      lion.toX = x;
      lion.toZ = z;
      return;
    }
    const raft = rafts[lion.foe];
    if (raft === undefined || raft.shunnedS > 0 || raft.crew > FULL + 2 || lion.actS > 160) {
      lion.foe = -1;
      lion.leftS = 5 + roll() * 8;
      lion.actS = 0;
      return;
    }
    if (away > 0.9) return;
    const [u, v] = onRaft(raft, lion.x, lion.z);
    [lion.toX, lion.toZ] = offRaft(
      raft,
      clamp(u, -IN.u + 0.35, IN.u - 0.35),
      clamp(v, -IN.v + 0.4, IN.v - 0.4),
    );
    lion.yaw = Math.atan2(lion.toX - lion.x, lion.toZ - lion.z);
    lion.act = 'climb';
    lion.actS = 0;
    lion.leftS = 0;
    heard('plop', lion, 1);
  }

  /** The boards give under them, and swing back. */
  function rock(
    raft: Raft,
    index: number,
    deltaS: number,
    elapsedS: number,
    visitor: Visitor | null,
  ): void {
    let [load, long, wide] = [0, 0, 0];
    const bear = (x: number, z: number, weight: number): void => {
      const [u, v] = onRaft(raft, x, z);
      load += weight;
      long += u * weight;
      wide += v * weight;
    };
    for (const lion of lions) {
      if (lion.raft === index) bear(lion.x, lion.z, lion.long ** 3 * 0.12);
    }
    if (visitor !== null && visitor.y < 1.6 && isOver(raft, visitor.x, visitor.z, 0))
      bear(visitor.x, visitor.z, 0.45);
    const swell = Math.sin(elapsedS * 0.9 + raft.x * 0.21 + raft.z * 0.13);
    const swell2 = Math.sin(elapsedS * 0.63 + raft.z * 0.3);
    const wanted = [
      Math.min(0.2, load * 0.024) + swell * 0.028,
      clamp(-long * 0.006, -0.05, 0.05) + swell2 * 0.006,
      clamp(-wide * 0.018, -0.07, 0.07) + swell * 0.011,
    ] as const;
    const spring = (at: number, to: number, v: number): number =>
      (v + (to - at) * 14 * deltaS) * Math.exp(-deltaS * 2.6);
    raft.sinkV = spring(raft.sink, wanted[0], raft.sinkV);
    raft.longV = spring(raft.tiltLong, wanted[1], raft.longV);
    raft.wideV = spring(raft.tiltWide, wanted[2], raft.wideV);
    raft.sink += raft.sinkV * deltaS;
    raft.tiltLong += raft.longV * deltaS;
    raft.tiltWide += raft.wideV * deltaS;
  }

  function mind(visitor: Visitor, deltaS: number): void {
    let nearest: Lion | null = null;
    let nearestM = NOTICE_M;
    const isLow = visitor.y < 2.6;
    for (const lion of lions) {
      if (lion.raft < 0) continue;
      const away = Math.hypot(visitor.x - lion.x, visitor.z - lion.z);
      if (away > NOTICE_M) continue;
      if (isLow && away < SCARE_M && lion.fearS < 0 && lion.act !== 'slide') {
        const raft = rafts[lion.raft];
        if (raft !== undefined && raft.shunnedS <= 0) {
          raft.shunnedS = 14 + roll() * 12;
          // Everybody on it, one after the other, the nearest first.
          for (const mate of crewOf(lion.raft)) {
            if (mate.fearS < 0)
              mate.fearS =
                0.1 + Math.hypot(visitor.x - mate.x, visitor.z - mate.z) * 0.2 + roll() * 0.5;
          }
        }
      }
      // A glance now and then, more often the closer it gets.
      if (lion.gaze === null && roll() < deltaS * (0.75 - away / 24)) {
        look(lion, visitor.x, visitor.z, 2 + roll() * 5);
        if ((lion.act === 'sleep' || lion.act === 'side') && roll() < 0.45) {
          begin(lion, 'sit', 2 + roll() * 5);
        }
      }
      if (away < nearestM && lion.act === 'sit') {
        nearestM = away;
        nearest = lion;
      }
    }
    answerS -= deltaS;
    if (nearest === null || answerS > 0) return;
    answerS = 5 + roll() * 7;
    look(nearest, visitor.x, visitor.z, 4);
    begin(nearest, 'bark', 1.2 + roll() * 1.4);
  }

  return {
    lions,
    rafts,
    get chorus() {
      return chorus;
    },
    step(deltaS, visitor, night, elapsedS): void {
      chorus = Math.max(0.05, chorus - deltaS * 0.045);
      if (visitor !== null) mind(visitor, deltaS);
      rafts.forEach((raft, i) => {
        raft.shunnedS -= deltaS;
        rock(raft, i, deltaS, elapsedS, visitor);
        raft.crew = 0;
      });
      for (const lion of lions) {
        const raft = rafts[lion.raft];
        if (raft !== undefined) raft.crew += 1;
      }
      for (const lion of lions) {
        lion.actS += deltaS;
        lion.leftS -= deltaS;
        if (lion.gaze !== null && (lion.gazeS -= deltaS) <= 0) lion.gaze = null;
        if (lion.fearS >= 0) {
          lion.fearS -= deltaS;
          if (lion.fearS < 0 && lion.raft >= 0) {
            lion.home = lion.raft;
            plunge(lion);
            if (roll() < 0.4) heard('bark', lion, 1);
          }
        }
        if (lion.raft >= 0) {
          // Whoever has somebody on his back gets tired of it.
          if (lion.act !== 'fight' && lion.act !== 'slide' && roll() < deltaS * 0.8) {
            const near = neighbour(lion);
            const on = near === null ? 0 : overlap(lion.x, lion.z, lion.yaw, lion.long, near);
            if (near !== null && on > 0.6 && near.order > lion.order) {
              lion.cross = Math.min(1, lion.cross + 0.07);
            } else lion.cross = Math.max(0, lion.cross - 0.06);
          }
          ashore(lion, deltaS, night);
        } else afloat(lion, deltaS, visitor);
      }
    },
    startle(x, z, radiusM): void {
      for (const lion of lions) {
        const away = Math.hypot(x - lion.x, z - lion.z);
        if (lion.raft < 0 || away > radiusM) continue;
        look(lion, x, z, 2 + roll() * 3);
        if (lion.act === 'sleep' || lion.act === 'side') begin(lion, 'sit', 2 + roll() * 4);
        else if (lion.act === 'sit' && roll() < 0.35) begin(lion, 'bark', 1.2 + roll() * 1.6);
      }
    },
  };
}
