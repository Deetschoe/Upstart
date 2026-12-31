/**
 * The game they play on the big screen: a ball, two bats, first to three. Only the rules are in
 * here, so that the screen on the wall and the panel in front of the player show one and the same.
 */

/** The court, a metre high for whoever counts in metres. Down is up to one, as on a screen. */
export const COURT = Object.freeze({ w: 1.6, h: 1 });
export const BAT = Object.freeze({ half: 0.13, thick: 0.03, inset: 0.07, speed: 1.45 });
export const BALL_R = 0.022;
export const POINTS_TO_WIN = 3;

const FIRST_SPEED = 0.85;
const FASTEST = 2.1;
const QUICKER = 1.07;
const STEEPEST = 1.05;
const SERVE_AFTER_S = 0.9;
const STEP_S = 1 / 120;
/** Somebody whose bat has not moved for this long is not playing. */
const AWAY_S = 3;
/** A frame longer than this is a hitch, and nobody should lose a point to one. */
const LONGEST_FRAME_S = 0.1;

export type Side = 0 | 1;
export type RallyEvent = 'hit' | 'wall' | 'point' | 'won';

export interface Rally {
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly bats: [number, number];
  readonly score: [number, number];
  /** Until the ball is let go. */
  waitS: number;
  hits: number;
  /** How far off each of them is about to be, -1..1. Thrown again with every hit. */
  readonly slip: [number, number];
  /** Since each of the bats was last moved. */
  readonly restS: [number, number];
  winner: Side | null;
}

export function newRally(random: () => number): Rally {
  const rally: Rally = {
    x: COURT.w / 2,
    y: COURT.h / 2,
    vx: 0,
    vy: 0,
    bats: [0.5, 0.5],
    score: [0, 0],
    waitS: 0,
    hits: 0,
    slip: [0, 0],
    restS: [0, 0],
    winner: null,
  };
  serve(rally, random() < 0.5 ? 0 : 1, random);
  return rally;
}

function serve(rally: Rally, to: Side, random: () => number): void {
  rally.x = COURT.w / 2;
  rally.y = 0.3 + random() * 0.4;
  rally.vx = to === 0 ? -FIRST_SPEED : FIRST_SPEED;
  rally.vy = (random() - 0.5) * 0.9;
  rally.waitS = SERVE_AFTER_S;
  rally.hits = 0;
  rally.slip[0] = random() * 2 - 1;
  rally.slip[1] = random() * 2 - 1;
}

const within = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

function moveBat(rally: Rally, side: Side, move: number, deltaS: number): void {
  rally.restS[side] = move === 0 ? rally.restS[side] + deltaS : 0;
  const to = rally.bats[side] + within(move, -1, 1) * BAT.speed * deltaS;
  rally.bats[side] = within(to, BAT.half, COURT.h - BAT.half);
}

/** How high the ball is after a way of `up` from `y`, off the walls and all. */
function folded(y: number, up: number): number {
  const span = COURT.h - 2 * BALL_R;
  const way = (((y - BALL_R + up) % (2 * span)) + 2 * span) % (2 * span);
  return BALL_R + (way > span ? 2 * span - way : way);
}

/** Where the ball will be when it gets to `side`. */
export function landing(rally: Rally, side: Side): number {
  const bat = side === 0 ? BAT.inset : COURT.w - BAT.inset;
  const inS = (bat - rally.x) / rally.vx;
  if (!Number.isFinite(inS) || inS < 0) return COURT.h / 2;
  return folded(rally.y, rally.vy * inS);
}

/** How far off its middle a bat has to be for the ball to go past one that nobody holds. */
function pastBat(rally: Rally, side: Side, asleep: number): number {
  const from = landing(rally, side);
  const inS = (COURT.w - 2 * BAT.inset) / Math.min(FASTEST, Math.abs(rally.vx) * QUICKER);
  const miss = (off: number): number =>
    Math.abs(folded(from, (-off / BAT.half) * STEEPEST * inS) - asleep);
  return [-0.1, -0.05, 0.05, 0.1].reduce((best, off) => (miss(off) > miss(best) ? off : best));
}

/** What somebody of that `skill` (0..1) does with the bat now. */
export function playAs(rally: Rally, side: Side, skill: number): number {
  const isComing = rally.vx < 0 === (side === 0);
  const other: Side = side === 0 ? 1 : 0;
  const off =
    rally.restS[other] > AWAY_S
      ? pastBat(rally, side, rally.bats[other])
      : (0.11 + (1 - skill) * 0.3) * (1 + rally.hits * 0.05) * rally.slip[side];
  const aim = isComing ? landing(rally, side) + off : COURT.h / 2;
  const way = aim - rally.bats[side];
  // Eased near the end, or the bat would shake on the spot.
  return within(way * 14, -1, 1) * (0.45 + skill * 0.4);
}

/** One of 120 a second, so that a slow machine plays the same game as a quick one. */
function step(
  rally: Rally,
  moves: readonly [number, number],
  random: () => number,
): RallyEvent | null {
  moveBat(rally, 0, moves[0], STEP_S);
  moveBat(rally, 1, moves[1], STEP_S);
  if (rally.waitS > 0) {
    rally.waitS -= STEP_S;
    return null;
  }
  rally.x += rally.vx * STEP_S;
  rally.y += rally.vy * STEP_S;
  let event: RallyEvent | null = null;
  if (rally.y < BALL_R || rally.y > COURT.h - BALL_R) {
    rally.y = within(rally.y, BALL_R, COURT.h - BALL_R);
    rally.vy = -rally.vy;
    event = 'wall';
  }
  const side: Side = rally.vx < 0 ? 0 : 1;
  const depth = side === 0 ? rally.x : COURT.w - rally.x;
  const reach = BAT.inset + BAT.thick / 2 + BALL_R;
  const off = rally.y - rally.bats[side];
  if (depth < reach && depth > BAT.inset - 0.04 && Math.abs(off) < BAT.half + BALL_R) {
    const speed = Math.min(FASTEST, Math.abs(rally.vx) * QUICKER);
    rally.vx = side === 0 ? speed : -speed;
    rally.vy = (off / BAT.half) * STEEPEST;
    rally.hits += 1;
    rally.slip[side] = random() * 2 - 1;
    return 'hit';
  }
  if (depth > -BALL_R) return event;
  const other: Side = side === 0 ? 1 : 0;
  rally.score[other] += 1;
  if (rally.score[other] >= POINTS_TO_WIN) {
    rally.winner = other;
    return 'won';
  }
  serve(rally, side, random);
  return 'point';
}

/** @returns The most important thing that has happened, if anything has. */
export function stepRally(
  rally: Rally,
  moves: readonly [number, number],
  deltaS: number,
  random: () => number,
): RallyEvent | null {
  let heard: RallyEvent | null = null;
  for (let left = Math.min(deltaS, LONGEST_FRAME_S); left > 0; left -= STEP_S) {
    if (rally.winner !== null) break;
    const event = step(rally, moves, random);
    if (event !== null && (heard === null || event !== 'wall')) heard = event;
  }
  return heard;
}
