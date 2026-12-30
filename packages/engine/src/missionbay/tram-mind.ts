/**
 * How the trains of the T go: to the next platform, a while there, and on, never into the one in
 * front and never through whoever is on the rails. Numbers only.
 */

import type { Line } from './line.js';
import type { Stop } from './bay-plan.js';

const TOP_MPS = 9.5;
const GATHER = 0.95;
const BRAKE = 1.25;
/** As hard as it can, for somebody who has just stepped out. */
const HARD = 3.2;
/** What it takes sideways in a bend. */
const SIDEWAYS = 0.95;
const SLOWEST_MPS = 2.6;
const DWELL_S = 11;
/** The driver walks to the other end. */
const TURN_ROUND_S = 24;
const GAP_M = 14;

export interface Train {
  /** Of its nose along the way. */
  s: number;
  mps: number;
  /** Still to stand here. */
  dwellS: number;
  /** Which of the stops is the next, or the one it stands at. */
  next: number;
  /** For whoever has an ear for it: just set off, or braking for somebody. */
  isLeaving: boolean;
}

export interface TramMind {
  readonly trains: readonly Train[];
  /** `freeM` is how much track before the nose of a train is clear of people and cars. */
  step(deltaS: number, freeM: (train: Train, lookM: number) => number): void;
  readonly limitAt: (s: number) => number;
}

export function createTramMind(
  way: Line,
  stops: readonly Stop[],
  trainM: number,
  count: number,
): TramMind {
  const { points, at, longM } = way;
  /** How fast each metre may be taken, looked up in steps of two. */
  const limits = new Float32Array(Math.ceil(longM / 2) + 2).fill(TOP_MPS);
  for (let i = 1; i + 1 < points.length; i += 1) {
    const [[ax, az], [bx, bz], [cx, cz]] = [points[i - 1]!, points[i]!, points[i + 1]!];
    const [one, two] = [Math.atan2(bx - ax, bz - az), Math.atan2(cx - bx, cz - bz)];
    const turn = Math.abs(Math.atan2(Math.sin(two - one), Math.cos(two - one)));
    const over = (at[i + 1]! - at[i - 1]!) / 2;
    if (turn < 0.01) continue;
    const mps = Math.max(SLOWEST_MPS, Math.sqrt((SIDEWAYS * over) / turn));
    // The whole train is in the bend until its tail is out.
    const [first, last] = [at[i]! - 1.5, Math.min(longM, at[i]! + trainM)];
    for (let k = Math.max(0, Math.floor(first / 2)); k <= last / 2; k += 1)
      limits[k] = Math.min(limits[k]!, mps);
  }
  // Slowed for in time.
  for (let k = limits.length - 2; k >= 0; k -= 1)
    limits[k] = Math.min(limits[k]!, Math.sqrt(limits[k + 1]! ** 2 + 2 * BRAKE * 2));
  const limitAt = (s: number): number => limits[Math.max(0, Math.min(limits.length - 1, Math.floor(s / 2)))]!; // prettier-ignore

  const run = longM - trainM;
  const nextOf = (s: number): number =>
    Math.max(
      0,
      stops.findIndex((stop) => stop.s > s + 0.5),
    );
  const trains = Array.from({ length: count }, (_, i): Train => {
    const s = trainM + 6 + (run * (i + 0.35)) / count;
    return { s, mps: 0, dwellS: 0, next: nextOf(s), isLeaving: false };
  });
  /** The single track before the buffers is for one at a time. */
  const [endFrom, startTo] = [longM - 150, trainM + 95];

  return {
    trains,
    limitAt,
    step(deltaS, freeM): void {
      trains.forEach((train, i) => {
        train.isLeaving = false;
        if (train.dwellS > 0) {
          train.mps = 0;
          train.dwellS -= deltaS;
          if (train.dwellS > 0) return;
          const isLast = train.next === stops.length - 1;
          if (isLast) train.s = trainM;
          train.next = isLast ? 0 : train.next + 1;
          train.isLeaving = true;
        }
        const stop = stops[train.next]!;
        let roomM = stop.s - train.s;
        trains.forEach((other, k) => {
          if (k === i) return;
          const ahead = other.s - train.s;
          if (ahead > 0) roomM = Math.min(roomM, ahead - trainM - GAP_M);
          const isIn = other.s > endFrom || other.s < startTo;
          if (isIn && train.s < endFrom && train.s > startTo)
            roomM = Math.min(roomM, endFrom - 1 - train.s);
        });
        const lookM = (train.mps * train.mps) / (2 * BRAKE) + 9;
        const free = freeM(train, lookM);
        let wanted = Math.min(limitAt(train.s), Math.sqrt(2 * BRAKE * Math.max(0, roomM)));
        if (free < lookM) wanted = Math.min(wanted, Math.sqrt(2 * BRAKE * Math.max(0, free - 3)));
        const change = wanted - train.mps;
        const most = change > 0 ? GATHER * deltaS : (free < lookM ? HARD : BRAKE * 1.3) * deltaS;
        train.mps += Math.sign(change) * Math.min(Math.abs(change), most);
        train.s += Math.min(train.mps * deltaS, Math.max(0, roomM));
        if (stop.s - train.s < 0.25) {
          train.s = stop.s;
          train.mps = 0;
          train.dwellS = train.next === stops.length - 1 ? TURN_ROUND_S : DWELL_S;
        }
      });
    },
  };
}
