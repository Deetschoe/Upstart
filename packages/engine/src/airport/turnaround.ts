/**
 * What the ground crew do to a plane between its two flights, and when: chocks, belt loader, bags
 * off, caterers, fuel, bags on, and the tug that pushes it out. Like the planes themselves, a
 * function of the minute alone, so that whoever looks out of the window can tell the time by it.
 *
 * In the frame of a parked plane: nose along +z, `x` to its left, where the bridge is. All the
 * work is done on its right.
 */

import { groundMin, PUSH_S, wayOf, type OnTheWay, type Turn } from './movements.js';
import { findGate } from './terminals.js';

export type RigKind =
  'tug' | 'loader' | 'tractor' | 'cart' | 'caterer' | 'box' | 'bowser' | 'cones';
export type RampJob = 'marshal' | 'throw' | 'stack' | 'hose' | 'walk';

export interface Rig {
  readonly kind: RigKind;
  readonly x: number;
  readonly z: number;
  /** Above the tarmac, for what is on a lift. */
  readonly up: number;
  readonly headingRad: number;
}

/** Somebody in a yellow waistcoat. */
export interface Hand {
  readonly job: RampJob;
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

/** A suitcase between the cart and the hold. */
export interface Case {
  readonly x: number;
  readonly z: number;
  readonly up: number;
  readonly headingRad: number;
  readonly n: number;
}

export interface Work {
  readonly rigs: Rig[];
  readonly hands: Hand[];
  readonly cases: Case[];
}

type Spot = readonly [x: number, z: number];

/** Wheels do not turn on a coin: every corner is cut by this much either side. */
const ROUND_M = 4.5;
const CUTS = 6;

interface Way {
  readonly long: number;
  at(m: number): Spot;
  /** Which way it leads there. */
  lead(m: number): number;
}

function wayBy(spots: readonly Spot[]): Way {
  const legs = spots.slice(1).map((to, n) => {
    const from = spots[n] ?? to;
    return { from, to, long: Math.hypot(to[0] - from[0], to[1] - from[1]) };
  });
  const long = legs.reduce((sum, leg) => sum + leg.long, 0);
  const on = (m: number): Spot => {
    let left = Math.min(long, Math.max(0, m));
    for (const leg of legs) {
      if (left <= leg.long) {
        const s = leg.long === 0 ? 0 : left / leg.long;
        return [leg.from[0] + (leg.to[0] - leg.from[0]) * s, leg.from[1] + (leg.to[1] - leg.from[1]) * s];
      }
      left -= leg.long;
    }
    return spots.at(-1) ?? [0, 0];
  };
  const at = (m: number): Spot => {
    const near = Math.max(0, Math.min(ROUND_M, m, long - m));
    let [x, z] = [0, 0];
    for (let n = -CUTS; n <= CUTS; n += 1) {
      const [px, pz] = on(m + (n / CUTS) * near);
      [x, z] = [x + px, z + pz];
    }
    return [x / (CUTS * 2 + 1), z / (CUTS * 2 + 1)];
  };
  return {
    long,
    at,
    lead(m) {
      const mid = Math.min(long - 0.2, Math.max(0.2, m));
      const [p, q] = [at(mid - 0.2), at(mid + 0.2)];
      return Math.atan2(q[0] - p[0], q[1] - p[1]);
    },
  };
} // prettier-ignore

/** Off gently, on at speed, and gently to a stop. */
const ease = (s: number): number => {
  const t = Math.min(1, Math.max(0, s));
  return t * t * (3 - 2 * t);
};
const between = (at: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (at - from) / (to - from)));

/** Minutes after it came on its blocks, and minutes left before it goes. */
const CONES = { on: 0.5, off: 1.5 } as const;
const UNLOAD = { from: 1.5, to: 12 } as const;
const LOAD = { from: 23, to: 6 } as const;
const CATER = { from: 7, to: 18 } as const;
const FUEL = { from: 15, to: 26 } as const;
const TUG_LEFT = 4;
const DRIVE_MIN = 0.45;
const DOCK_MIN = 0.35;

const LANE_Z = -26;
const LANE_LONG = 120;
/** Down the line between two stands. */
const SIDE_X = -16.6;
const CATER_Z = 9.6;
const LOADER_Z = -8.5;
const TRAIN_X = -10.4;
const BOWSER_X = -13.4;
/** Where the belt begins, and where it meets the hold. */
const BELT_LOW: Spot = [-9, 0.95];
const BELT_HIGH: Spot = [-2.3, 2.55];
const BELT_MPS = 0.55;
const CASE_APART_M = 1.35;

/** How far behind the tractor's middle each cart comes. */
const CARTS = [3.1, 5.8, 8.5] as const;

const HOME_TUG: Spot = [-8.5, 22.6];
const TUG_AT: Spot = [0, 17.8];

const loaderWay = wayBy([
  [-13.4, 12.5],
  [-14.4, 6],
  [-14.4, -17],
]);
const loaderDock = wayBy([[-14.4, -17], [-14.4, LOADER_Z], [-5.4, LOADER_Z]]); // prettier-ignore
const tugWay = wayBy([HOME_TUG, [-3, 21.4], [0, 20], TUG_AT]);

/** Which way along the lane leads out of the corner a stand is in, seen from the plane. */
interface Ways {
  readonly caterIn: Way;
  readonly caterBack: Way;
  readonly caterOut: Way;
  readonly fuelIn: Way;
  readonly fuelBack: Way;
  readonly fuelOut: Way;
  readonly trainIn: Way;
  readonly trainOut: Way;
}

function waysTo(side: 1 | -1): Ways {
  const far: Spot = [side * LANE_LONG, LANE_Z];
  const backTo: Spot = [BOWSER_X - side * 11, LANE_Z];
  return {
    caterIn: wayBy([far, [SIDE_X, LANE_Z], [SIDE_X, CATER_Z], [-6.6, CATER_Z]]),
    caterBack: wayBy([[-6.6, CATER_Z], [SIDE_X, CATER_Z], [SIDE_X, 18]]),
    caterOut: wayBy([[SIDE_X, 18], [SIDE_X, LANE_Z], far]),
    fuelIn: wayBy([far, [BOWSER_X, LANE_Z], [BOWSER_X, 2.4]]),
    fuelBack: wayBy([[BOWSER_X, 2.4], [BOWSER_X, LANE_Z], backTo]),
    fuelOut: wayBy([backTo, far]),
    trainIn: wayBy([far, [TRAIN_X, LANE_Z], [TRAIN_X, -5.4]]),
    trainOut: wayBy([[TRAIN_X, -14], [TRAIN_X, 2.5], [SIDE_X, 2.5], [SIDE_X, LANE_Z], far]),
  }; // prettier-ignore
}

const WAYS = { left: waysTo(1), right: waysTo(-1) } as const;

/** The lane is a dead end by the building, so everybody comes and goes at its other end. */
export function lanesOf(gate: string): Ways {
  const { terminal, gate: g } = findGate(gate) ?? {};
  if (terminal === undefined || g === undefined) return WAYS.left;
  // To the left of the plane, in the plan: a quarter turn from its nose, which points at the wall.
  const [leftA, leftB] = [-g.outB, g.outA];
  const isOut = terminal.international ? leftB * Math.sign(g.b) > 0 : leftA > 0;
  return isOut ? WAYS.left : WAYS.right;
}

/** Everything round one stand at one moment. */
export function workAt(turn: Turn): Work {
  const work: Work = { rigs: [], hands: [], cases: [] };
  const { gate } = turn.service;
  const { stand, inS, outbound } = wayOf(gate);
  const ways = lanesOf(gate);
  const onStand = turn.stage === 'stand';
  const a = onStand ? turn.sinceMin : -1;
  const d = onStand ? turn.toGoMin : 0;
  const long = groundMin(turn.service);

  const put = (at: OnTheWay, kind: RigKind, [x, z]: Spot, headingRad: number, up = 0): void => {
    const [s, c] = [Math.sin(at.headingRad), Math.cos(at.headingRad)];
    work.rigs.push({
      kind,
      x: at.x + x * c + z * s,
      z: at.z - x * s + z * c,
      up,
      headingRad: at.headingRad + headingRad,
    });
  };
  const hand = (job: RampJob, [x, z]: Spot, headingRad: number): void => {
    const [s, c] = [Math.sin(stand.headingRad), Math.cos(stand.headingRad)];
    work.hands.push({
      job,
      x: stand.x + x * c + z * s,
      z: stand.z - x * s + z * c,
      headingRad: stand.headingRad + headingRad,
    });
  };
  /** @param back Rear first. */
  const along = (kind: RigKind, way: Way, m: number, back = false, up = 0): void => {
    put(stand, kind, way.at(m), way.lead(m) + (back ? Math.PI : 0), up);
  };

  // The tug waits by the wall, takes the nose, and comes back alone.
  if (turn.stage === 'out') {
    const goneS = turn.sinceMin * 60;
    const at = outbound(Math.min(goneS, PUSH_S));
    if (goneS <= PUSH_S) put(at, 'tug', TUG_AT, 0);
    else {
      const [s, c] = [Math.sin(at.headingRad), Math.cos(at.headingRad)];
      const [hs, hc] = [Math.sin(stand.headingRad), Math.cos(stand.headingRad)];
      const ahead = (m: number): Spot => {
        const [wx, wz] = [at.x + m * s - stand.x, at.z + m * c - stand.z];
        return [wx * hc - wz * hs, wx * hs + wz * hc];
      };
      const home = wayBy([ahead(TUG_AT[1]), ahead(TUG_AT[1] + 9), [-3, 13], HOME_TUG]);
      along('tug', home, home.long * ease((goneS - PUSH_S - 6) / 24));
    }
  } else {
    along('tug', tugWay, onStand ? tugWay.long * ease(between(d, TUG_LEFT, TUG_LEFT - 0.4)) : 0, true);
  }

  // Seen from the cockpit: somebody with two orange wands.
  const toLandS = turn.stage === 'in' ? turn.toGoMin * 60 : Infinity;
  if (toLandS < Math.min(75, inS) || (onStand && a < 0.35)) hand('marshal', [0, 23.4], Math.PI);
  if (turn.stage === 'out' && turn.sinceMin * 60 < PUSH_S + 20) hand('marshal', [-6.5, 19], Math.PI);

  if (onStand && a > CONES.on && d > CONES.off) put(stand, 'cones', [0, 0], 0);

  // The belt loader stays until the last bag is on.
  const docked = onStand
    ? Math.min(between(a, UNLOAD.from - 2 * DOCK_MIN, UNLOAD.from), between(d, LOAD.to - 2 * DOCK_MIN - 1, LOAD.to - 1))
    : 0;
  if (docked < 0.5) along('loader', loaderWay, loaderWay.long * ease(docked * 2), true);
  else along('loader', loaderDock, loaderDock.long * ease(docked * 2 - 1));
  if (!onStand) return work;

  const isOff = a > UNLOAD.from && a < UNLOAD.to;
  const loadFrom = Math.min(LOAD.from, long - UNLOAD.to - 1.5);
  const isOn = d < loadFrom && d > LOAD.to;
  const train = (from: number, to: number): void => {
    const comes = between(a, from - DRIVE_MIN, from);
    const goes = between(a, to, to + DRIVE_MIN);
    if (comes <= 0 || goes >= 1) return;
    const [way, m] = goes > 0
      ? [ways.trainOut, 8.6 + (ways.trainOut.long - 8.6) * ease(goes)] as const
      : [ways.trainIn, ways.trainIn.long * ease(comes)] as const;
    along('tractor', way, m);
    for (const behind of CARTS) if (m - behind > 0) along('cart', way, m - behind);
  };
  train(UNLOAD.from, UNLOAD.to);
  train(long - loadFrom, long - LOAD.to);
  if (isOff || isOn) {
    const [run, rise] = [BELT_HIGH[0] - BELT_LOW[0], BELT_HIGH[1] - BELT_LOW[1]];
    const count = Math.floor(run / CASE_APART_M);
    const gone = ((isOn ? a : -a) * 60 * BELT_MPS) / CASE_APART_M;
    const step = gone - Math.floor(gone);
    for (let n = 0; n <= count; n += 1) {
      const s = ((n + step) * CASE_APART_M) / run;
      // Some days there is a gap in the row.
      const which = Math.abs(Math.floor(gone) - n);
      if (s > 1 || which % 5 === 3) continue;
      const [x, z] = [BELT_LOW[0] + run * s, LOADER_Z];
      const [sn, cs] = [Math.sin(stand.headingRad), Math.cos(stand.headingRad)];
      work.cases.push({ x: stand.x + x * cs + z * sn, z: stand.z - x * sn + z * cs, up: BELT_LOW[1] + rise * s, headingRad: stand.headingRad + (which % 3) * 0.12, n: which });
    }
    hand('throw', [-9.35, LOADER_Z + 1.05], Math.PI * 0.85);
    hand('stack', [-9.3, LOADER_Z - 1.35], isOff ? -Math.PI / 2 : Math.PI / 5);
  }

  const visit = (
    window: { readonly from: number; readonly to: number },
    draw: (comes: number, backs: number, goes: number) => void,
  ): void => {
    const comes = between(a, window.from - DRIVE_MIN, window.from);
    const backs = between(a, window.to, window.to + DOCK_MIN);
    const goes = between(a, window.to + DOCK_MIN, window.to + DOCK_MIN + DRIVE_MIN);
    if (comes > 0 && goes < 1) draw(ease(comes), ease(backs), ease(goes));
  };
  visit(CATER, (comes, backs, goes) => {
    const [way, m, back] = goes > 0
      ? [ways.caterOut, ways.caterOut.long * goes, false] as const
      : backs > 0
        ? [ways.caterBack, ways.caterBack.long * backs, true] as const
        : [ways.caterIn, ways.caterIn.long * comes, false] as const;
    along('caterer', way, m, back);
    const lifted = Math.min(between(a, CATER.from + 0.1, CATER.from + 0.6), between(a, CATER.to - 0.1, CATER.to - 0.6));
    along('box', way, m, back, 1.45 * ease(lifted));
  });
  visit(FUEL, (comes, backs, goes) => {
    const [way, m, back] = goes > 0
      ? [ways.fuelOut, ways.fuelOut.long * goes, false] as const
      : backs > 0
        ? [ways.fuelBack, ways.fuelBack.long * backs, true] as const
        : [ways.fuelIn, ways.fuelIn.long * comes, false] as const;
    along('bowser', way, m, back);
    if (comes >= 1 && backs <= 0) hand('hose', [BOWSER_X + 2, -1.4], Math.PI / 2);
  });
  return work;
} // prettier-ignore
