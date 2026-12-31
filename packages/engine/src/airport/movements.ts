/**
 * Where every plane of the timetable is, at any moment: in over the bay on to 28L, by the taxiways
 * to its gate, on its stand for as long as the ground crew need, pushed back when the board says it
 * has left, and out to the north on 01L. A function of the minute and nothing else, so the board,
 * the aircraft, the trucks and the people in the pier can never disagree.
 */

import type { Service } from './flights.js';
import { RUNWAYS, type TerminalId } from './site.js';
import {
  findGate, headingOut, planeAt, turnOf, worldX, worldZ,
} from './terminals.js'; // prettier-ignore

interface Spot {
  readonly x: number;
  readonly z: number;
}

export interface OnTheWay {
  readonly x: number;
  /** Above the tarmac. */
  readonly up: number;
  readonly z: number;
  readonly headingRad: number;
  readonly pitchRad: number;
  /** 0 to 1: how hard the engines are working. */
  readonly loud: number;
}

const [, LAND_ON, LEAVE_BY] = RUNWAYS;
if (LAND_ON === undefined || LEAVE_BY === undefined) throw new Error('The airport has no runways');
const unit = (x: number, z: number): Spot => {
  const long = Math.hypot(x, z) || 1;
  return { x: x / long, z: z / long };
};
/** Down 28L, from its far end; and up 01L, from its near one. */
const IN = unit(LAND_ON.ax - LAND_ON.bx, LAND_ON.az - LAND_ON.bz);
const OUT = unit(LEAVE_BY.bx - LEAVE_BY.ax, LEAVE_BY.bz - LEAVE_BY.az);
const IN_RAD = Math.atan2(IN.x, IN.z);
const LAND_LONG = Math.hypot(LAND_ON.ax - LAND_ON.bx, LAND_ON.az - LAND_ON.bz);

const LAND_MPS = 70;
const TAXI_MPS = 16;
const APRON_MPS = 9;
const CREEP_MPS = 2.4;
const APPROACH_S = 42;
const GLIDE = 0.055;
const TOUCH_M = 350;
/** How far from the end of the runway it turns off, and from where the other one lines up. */
const LEAVE_M = 80;
const LINE_UP_M = 90;
const ROLL_M = LAND_LONG - TOUCH_M - LEAVE_M;
const BRAKE = (LAND_MPS ** 2 - TAXI_MPS ** 2) / (2 * ROLL_M);
const ROLL_S = (LAND_MPS - TAXI_MPS) / BRAKE;
const TOUCH: Spot = { x: LAND_ON.bx + IN.x * TOUCH_M, z: LAND_ON.bz + IN.z * TOUCH_M };
const HOLD: Spot = { x: LEAVE_BY.ax + OUT.x * LINE_UP_M, z: LEAVE_BY.az + OUT.z * LINE_UP_M };
/** Straight on for this much at either end of the taxiways, so that no nose swings on the spot. */
const STRAIGHT_M = 45;

const PUSH_MPS2 = 3.2;
const LIFT_MPS = 76;
const RUN_S = LIFT_MPS / PUSH_MPS2;
const CLIMB = 0.14;
const AWAY_S = 44;

/** Out backwards at a walk, and the time it takes to let go of the tug and start up. */
export const PUSH_S = 32;
export const LET_GO_S = 26;

const OFF_RUNWAY: readonly Spot[] = [
  { x: LAND_ON.ax - IN.x * LEAVE_M, z: LAND_ON.az - IN.z * LEAVE_M },
  { x: LAND_ON.ax - IN.x * (LEAVE_M - STRAIGHT_M), z: LAND_ON.az - IN.z * (LEAVE_M - STRAIGHT_M) },
  { x: 2211, z: 17363 },
];
const FAR_CORNER: Spot = { x: 3194, z: 17886 };
const TO_RUNWAY: readonly Spot[] = [
  { x: 2641, z: 18926 },
  { x: HOLD.x - OUT.x * STRAIGHT_M, z: HOLD.z - OUT.z * STRAIGHT_M },
  HOLD,
];

/** A way over the ground, its corners rounded off, and the speed on each stretch of it. */
interface Way {
  readonly seconds: number;
  at(seconds: number): Omit<OnTheWay, 'up' | 'pitchRad' | 'loud'>;
}

/** So much of the way, speeding up or slowing down evenly. */
type Stretch = readonly [toM: number, fromMps: number, toMps: number];

const ROUND_M = 26;

function wayAlong(points: readonly Spot[], speeds: (long: number) => readonly Stretch[]): Way {
  const legs = points
    .slice(1)
    .map((to, n) => {
      const from = points[n] ?? to;
      return { from, to, long: Math.hypot(to.x - from.x, to.z - from.z) };
    })
    .filter(({ long }) => long > 0.01);
  const total = legs.reduce((sum, leg) => sum + leg.long, 0);
  const on = (along: number): Spot => {
    let left = Math.min(total, Math.max(0, along));
    for (const { from, to, long } of legs) {
      if (left <= long) {
        const t = left / long;
        return { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
      }
      left -= long;
    }
    return points[points.length - 1] ?? HOLD;
  };
  let fromM = 0;
  const stretches = speeds(total)
    .filter(([toM]) => toM > 0)
    .map(([toM, v0, v1]) => {
      const long = Math.max(0, Math.min(total, toM) - fromM);
      const piece = { fromM, v0, v1, s: (2 * long) / (v0 + v1) };
      fromM += long;
      return piece;
    });
  return {
    seconds: stretches.reduce((sum, { s }) => sum + s, 0),
    at(seconds) {
      let t = Math.max(0, seconds);
      let along = total;
      for (const { fromM: start, v0, v1, s } of stretches) {
        if (t < s) {
          along = start + v0 * t + ((v1 - v0) * t * t) / (2 * s);
          break;
        }
        t -= s;
      }
      // The mean of a stretch rounds the corners off, as the nose wheel does.
      const reach = Math.max(0.5, Math.min(ROUND_M, along, total - along));
      const centre = Math.min(total - reach, Math.max(reach, along));
      const ends = [-1, -0.35, 0.35, 1].map((k) => on(centre + k * reach));
      const [first, , , last] = ends;
      const fade = Math.min(1, reach / ROUND_M);
      const here = on(along);
      const x = ends.reduce((sum, p) => sum + p.x, 0) / 4;
      const z = ends.reduce((sum, p) => sum + p.z, 0) / 4;
      return {
        x: here.x + (x - here.x) * fade,
        z: here.z + (z - here.z) * fade,
        headingRad: Math.atan2((last?.x ?? 0) - (first?.x ?? 0), (last?.z ?? 0) - (first?.z ?? 0)),
      };
    },
  };
}

/** The alleys between the piers, by the gates that open on them: where a plane turns. */
const LANE_X: Readonly<Record<string, number>> = {
  A1: 2195, A2: 2195, A4: 2195, G1: 2195, G2: 2195, G4: 2195,
  A3: 2322, A5: 2322, G3: 2322, G5: 2322, B2: 2322, B4: 2322, F2: 2322, F4: 2322,
  B1: 2449, B3: 2449, C1: 2449, C3: 2449, F1: 2449, F3: 2449, E1: 2449, E3: 2449,
  C2: 2587, C4: 2587, E2: 2587, E4: 2587,
}; // prettier-ignore
const LANE_Z: Readonly<Record<string, number>> = {
  D1: 18105,
  D3: 18105,
  D5: 18105,
  D2: 18255,
  D4: 18255,
  D6: 18255,
};

type Side = 'north' | 'east' | 'south';
const SIDE_OF: Readonly<Record<TerminalId, Side>> = {
  intlG: 'north',
  t3: 'north',
  t2: 'east',
  t1: 'south',
  intlA: 'south',
};

/** Everything there is to know of the ways of one gate. */
export interface GateWay {
  readonly stand: OnTheWay;
  /** Landing, taxi and parking, and the same the other way round. */
  readonly inS: number;
  readonly outS: number;
  /** So many seconds before it stands still. */
  inbound(leftS: number): OnTheWay;
  /** So many seconds after the push began. */
  outbound(goneS: number): OnTheWay;
}

function layOutGate(gate: string): GateWay {
  const found = findGate(gate);
  if (found === null) throw new Error(`There is no gate ${gate}`);
  const { terminal: t, gate: g } = found;
  const [a, b] = planeAt(g);
  const [x, z] = [worldX(t, a, b), worldZ(t, a, b)];
  const headingRad = headingOut(g) + Math.PI + turnOf(t);
  const stand: OnTheWay = { x, z, up: 0, headingRad, pitchRad: 0, loud: 0 };
  const side = SIDE_OF[t.id];
  const lane: Spot = { x: LANE_X[gate] ?? x, z: LANE_Z[gate] ?? z };
  const [comes, goes]: readonly (readonly Spot[])[] =
    side === 'north'
      ? [
          [{ x: 2449, z: 17490 }, { x: 2449, z: 17750 }, { x: lane.x, z: 17750 }],
          [{ x: lane.x, z: 17712 }, { x: 2868, z: 17712 }, FAR_CORNER],
        ]
      : side === 'south'
        ? [
            [FAR_CORNER, { x: 2834, z: 18562 }, { x: lane.x, z: 18562 }],
            [{ x: lane.x, z: 18600 }, { x: 2814, z: 18600 }],
          ]
        : [
            [FAR_CORNER, { x: 3037, z: 18180 }, { x: 2836, z: 18180 }, { x: 2836, z: lane.z }],
            [{ x: 2800, z: lane.z }, { x: 2800, z: 18627 }],
          ]; // prettier-ignore
  const inWay = wayAlong([...OFF_RUNWAY, ...(comes ?? []), lane, { x, z }], (long) => {
    const apron = side === 'north' ? 420 : 330;
    return [
      [long - apron, TAXI_MPS, TAXI_MPS],
      [long - apron + 60, TAXI_MPS, APRON_MPS],
      [long - 60, APRON_MPS, APRON_MPS],
      [long - 18, APRON_MPS, CREEP_MPS],
      [long, CREEP_MPS, 0.7],
    ];
  });
  const outWay = wayAlong([lane, ...(goes ?? []), ...TO_RUNWAY], (long) => [
    [40, 0.5, APRON_MPS],
    [260, APRON_MPS, APRON_MPS],
    [340, APRON_MPS, TAXI_MPS],
    [long - 60, TAXI_MPS, TAXI_MPS],
    [long, TAXI_MPS, 3],
  ]);
  const off = outWay.at(0.2).headingRad;
  const swing = Math.atan2(Math.sin(off - headingRad), Math.cos(off - headingRad));
  const inS = APPROACH_S + ROLL_S + inWay.seconds;
  const taxiS = PUSH_S + LET_GO_S + outWay.seconds;

  return {
    stand,
    inS,
    outS: taxiS + RUN_S + AWAY_S,
    inbound(leftS) {
      let s = inS - leftS;
      if (s < APPROACH_S) {
        const left = (APPROACH_S - s) * LAND_MPS;
        // The nose comes up in the last few seconds, and the sink stops with it.
        const flare = Math.min(1, left / 420);
        return {
          x: TOUCH.x - IN.x * left,
          z: TOUCH.z - IN.z * left,
          up: left * GLIDE * (0.55 + flare * 0.45),
          headingRad: IN_RAD,
          pitchRad: 0.03 + (1 - flare) * 0.06,
          loud: 0.55,
        };
      }
      s -= APPROACH_S;
      if (s < ROLL_S) {
        const gone = LAND_MPS * s - (BRAKE * s * s) / 2;
        return {
          x: TOUCH.x + IN.x * gone,
          z: TOUCH.z + IN.z * gone,
          up: 0,
          headingRad: IN_RAD,
          pitchRad: Math.max(0, 0.09 - s * 0.03),
          loud: s < 9 ? 0.8 : 0.35,
        };
      }
      return { ...inWay.at(s - ROLL_S), up: 0, pitchRad: 0, loud: 0.25 };
    },
    outbound(goneS) {
      if (goneS < PUSH_S + LET_GO_S) {
        const t = Math.min(1, goneS / PUSH_S);
        const back = t * t * (3 - 2 * t);
        const turned = Math.max(0, (t - 0.3) / 0.7);
        return {
          x: x + (lane.x - x) * back,
          z: z + (lane.z - z) * back,
          up: 0,
          headingRad: headingRad + swing * turned * turned * (3 - 2 * turned),
          pitchRad: 0,
          loud: goneS < PUSH_S ? 0 : 0.15,
        };
      }
      if (goneS < taxiS) {
        return { ...outWay.at(goneS - PUSH_S - LET_GO_S), up: 0, pitchRad: 0, loud: 0.25 };
      }
      const s = goneS - taxiS;
      const run = Math.min(s, RUN_S);
      const air = Math.max(0, s - RUN_S);
      const gone = (PUSH_MPS2 * run * run) / 2 + air * LIFT_MPS;
      const climb = Math.min(1, air / 5);
      return {
        x: HOLD.x + OUT.x * gone,
        z: HOLD.z + OUT.z * gone,
        up: air * LIFT_MPS * CLIMB * (0.5 + climb / 2),
        headingRad: Math.atan2(OUT.x, OUT.z),
        pitchRad: CLIMB * 1.35 * climb,
        loud: 1,
      };
    },
  };
}

const ways = new Map<string, GateWay>();
export function wayOf(gate: string): GateWay {
  let way = ways.get(gate);
  if (way === undefined) ways.set(gate, (way = layOutGate(gate)));
  return way;
}

/** How long a plane stands: as short as a hop allows, and longer the farther it goes. */
export const groundMin = ({ everyMin }: Service): number =>
  everyMin <= 80 ? 40 : everyMin <= 120 ? 60 : everyMin <= 240 ? 100 : 150;

/**
 * What the tower tells each of them: seconds to wait before the push, and seconds to be in early.
 * Worked out once so that no two are ever in each other's way, which `movements.test.ts` watches
 * them do for a whole day.
 */
const SLOTS: Readonly<Record<string, readonly [outS: number, inS: number]>> = {
  B3: [0, 20],
  C2: [30, 0],
  C3: [10, 0],
  C4: [0, 10],
  F2: [0, 10],
  G4: [80, 0],
};

export type Stage = 'away' | 'in' | 'stand' | 'out';

/** One gate at one moment. */
export interface Turn {
  readonly service: Service;
  readonly stage: Stage;
  /** Minutes since it stood still; below nothing while it is on its way in. */
  readonly sinceMin: number;
  /** Minutes until it is pushed back; below nothing once it has been. */
  readonly toGoMin: number;
}

/** A plane somebody has a seat on stays like this until they are in it. */
const HELD_MIN = 14;

export function turnAt(service: Service, minute: number, isHeld = false): Turn {
  const ground = groundMin(service);
  if (isHeld) return { service, stage: 'stand', sinceMin: ground - HELD_MIN, toGoMin: HELD_MIN };
  const way = wayOf(service.gate);
  const [outLate, inEarly] = SLOTS[service.gate] ?? [0, 0];
  const every = service.everyMin;
  const past = (((minute - service.firstMin - outLate / 60) % every) + every) % every;
  if (past * 60 < way.outS) {
    return { service, stage: 'out', sinceMin: ground + past, toGoMin: -past };
  }
  const toGoMin = every - past;
  const sinceMin = ground + inEarly / 60 - toGoMin;
  const stage = sinceMin >= 0 ? 'stand' : -sinceMin * 60 <= way.inS ? 'in' : 'away';
  return { service, stage, sinceMin, toGoMin };
}

/** Where its plane is, or `null` while it is somewhere else in the world. */
export function planeNow({ service, stage, sinceMin, toGoMin }: Turn): OnTheWay | null {
  if (stage === 'away') return null;
  const way = wayOf(service.gate);
  if (stage === 'stand') return way.stand;
  return stage === 'in' ? way.inbound(-sinceMin * 60) : way.outbound(-toGoMin * 60);
}
