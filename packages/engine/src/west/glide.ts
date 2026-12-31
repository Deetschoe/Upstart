/**
 * How the hang gliders of Fort Funston fly, as numbers only. The wind off the sea has nowhere to go
 * but up when it meets the bluffs: along them a wing is carried, and inland or far out it sinks.
 */

import { turnBetween } from '../park/parts.js';
import { FUNSTON } from './west-plan.js';

/** The edge of the plateau, from north to south. */
const EDGE: readonly (readonly [z: number, x: number])[] = Object.freeze([
  [6600, -7510], [6700, -7500], [6900, -7455], [7000, -7435], [7100, -7425], [7200, -7395],
  [7300, -7320], [7400, -7265], [7600, -7245], [7866, -7250],
] as const); // prettier-ignore

export function edgeAt(z: number): number {
  let i = 0;
  while (i + 2 < EDGE.length && EDGE[i + 1]![0] < z) i += 1;
  const [[z0, x0], [z1, x1]] = [EDGE[i]!, EDGE[i + 1]!];
  return x0 + (x1 - x0) * Math.min(1, Math.max(0, (z - z0) / (z1 - z0)));
}

const LIFT_MPS = 3.6;
const LIFT_TOP = 78;

/** How fast the air goes up there. It ends where the club's own stretch of the bluffs does. */
export function liftAt(x: number, y: number, z: number): number {
  const off = (x - (edgeAt(z) - 14)) / 34;
  const thins = Math.max(0, 1 - Math.max(0, y - FUNSTON.y) / LIFT_TOP);
  const ends = Math.min(1, Math.max(0, (FUNSTON.reachM - Math.abs(z - FUNSTON.launch[1])) / 60));
  return LIFT_MPS * Math.exp(-off * off) * thins * ends;
}

export interface Flight {
  x: number;
  y: number;
  z: number;
  yaw: number;
  mps: number;
  /** Up is more than nought. */
  climb: number;
  /** More than nought with the left wing up. */
  bank: number;
}

const GLIDE = 10.5;
const SINK = 1.05;
const TURN = 0.62;

/** One step on: `right` and `ahead` are the stick, and pulling the bar in is faster and lower. */
export function glide(at: Flight, deltaS: number, right: number, ahead: number): void {
  const soft = 1 - Math.exp(-deltaS * 2.4);
  at.bank += (right * 0.62 - at.bank) * soft;
  at.yaw -= (at.bank / 0.62) * TURN * deltaS;
  at.mps += (GLIDE + ahead * (ahead > 0 ? 5 : 2) - at.mps) * soft;
  const sinks = SINK + (at.bank / 0.62) ** 2 * 0.9 + Math.max(0, at.mps - GLIDE) * 0.55;
  at.climb += (liftAt(at.x, at.y, at.z) - sinks - at.climb) * soft;
  at.x += Math.sin(at.yaw) * at.mps * deltaS;
  at.z += Math.cos(at.yaw) * at.mps * deltaS;
  at.y += at.climb * deltaS;
}

type Spot3 = readonly [x: number, y: number, z: number];
const [LX, LZ] = FUNSTON.launch;
const [HX, HZ] = FUNSTON.field;
/** Off the edge, up and down the bluffs, and in over the car park against the wind. */
const ROUND: readonly Spot3[] = Object.freeze<Spot3[]>([
  [LX - 18, 53.6, LZ], [LX - 44, 55, LZ - 6], [-7470, 61, 7110], [-7468, 68, 7010], [-7478, 74, 6900], [-7502, 76, 6858],
  [-7522, 77, 6884], [-7505, 80, 7000], [-7474, 84, 7150], [-7412, 86, 7300], [-7352, 85, 7396], [-7356, 84, 7442],
  [-7392, 83, 7430], [-7432, 80, 7330], [-7462, 76, 7200], [-7450, 72, 7085], [-7400, 70, 7042], [-7330, 68, 7068],
  [-7290, 65, 7120], [-7296, 61, 7150], [-7330, 58, 7152], [HX, 57, HZ],
]); // prettier-ignore

const STEPS = 12;
/** The same, close together, with how far along each point is. */
const TRACK: readonly (readonly [...Spot3, number])[] = (() => {
  const out: (readonly [...Spot3, number])[] = [];
  let far = 0;
  for (let i = 0; i + 1 < ROUND.length; i += 1)
    for (let k = 0; k < STEPS || (i + 2 === ROUND.length && k === STEPS); k += 1) {
      const t = k / STEPS;
      const [p, q, r, s] = [ROUND[Math.max(0, i - 1)]!, ROUND[i]!, ROUND[i + 1]!, ROUND[Math.min(ROUND.length - 1, i + 2)]!]; // prettier-ignore
      const mix = (n: 0 | 1 | 2): number =>
        0.5 * (2 * q[n] + (r[n] - p[n]) * t + (2 * p[n] - 5 * q[n] + 4 * r[n] - s[n]) * t * t + (3 * q[n] - p[n] - 3 * r[n] + s[n]) * t * t * t); // prettier-ignore
      const at: Spot3 = [mix(0), mix(1), mix(2)];
      const last = out[out.length - 1];
      if (last !== undefined) far += Math.hypot(at[0] - last[0], at[1] - last[1], at[2] - last[2]);
      out.push([...at, far]);
    }
  return out;
})();

const AIR_M = TRACK[TRACK.length - 1]![3];
const [STAND_S, RUN_S, WALK_MPS] = [13, 3.4, 1.35] as const;
const WALK_S = Math.hypot(LX - HX, LZ - HZ) / WALK_MPS;
const AIR_S = AIR_M / GLIDE;
/** From one take-off of a wing to its next. */
export const LAP_S = STAND_S + RUN_S + AIR_S + WALK_S;

export type Doing = 'stands' | 'runs' | 'flies' | 'walks';
export interface Lap {
  doing: Doing;
  x: number;
  /** Nought on the ground: it is as high as whoever carries it stands. */
  y: number;
  z: number;
  yaw: number;
  bank: number;
  climb: number;
}

/** Where a wing is `t` seconds into its round, `up` metres higher than the others between the ends. */
export function onLap(t: number, up: number, out: Lap): void {
  let at = ((t % LAP_S) + LAP_S) % LAP_S;
  Object.assign(out, { x: LX, y: 0, z: LZ, yaw: -Math.PI / 2, bank: 0, climb: 0 });
  if (at < STAND_S) {
    out.doing = 'stands';
    return;
  }
  at -= STAND_S;
  if (at < RUN_S) {
    out.doing = 'runs';
    out.x -= 18 * (at / RUN_S) ** 1.5;
    return;
  }
  at -= RUN_S;
  if (at >= AIR_S) {
    const share = (at - AIR_S) / WALK_S;
    out.doing = 'walks';
    out.x = HX + (LX - HX) * share;
    out.z = HZ + (LZ - HZ) * share;
    out.yaw = Math.atan2(LX - HX, LZ - HZ);
    return;
  }
  out.doing = 'flies';
  const far = at * GLIDE;
  let i = 1;
  while (i + 1 < TRACK.length && TRACK[i]![3] < far) i += 1;
  const [a, b, c] = [TRACK[i - 1]!, TRACK[i]!, TRACK[Math.min(TRACK.length - 1, i + 1)]!];
  const u = (far - a[3]) / (b[3] - a[3] || 1);
  const ends = Math.min(1, far / 160, (AIR_M - far) / 160);
  out.x = a[0] + (b[0] - a[0]) * u;
  out.y = a[1] + (b[1] - a[1]) * u + up * ends;
  out.z = a[2] + (b[2] - a[2]) * u;
  const now = Math.atan2(b[0] - a[0], b[2] - a[2]);
  const bends = c === b ? 0 : turnBetween(now, Math.atan2(c[0] - b[0], c[2] - b[2]));
  out.yaw = now + bends * u;
  out.bank = Math.max(-0.7, Math.min(0.7, (-bends / (b[3] - a[3])) * 26));
  out.climb = ((b[1] - a[1]) / (b[3] - a[3])) * GLIDE;
}
