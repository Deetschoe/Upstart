/** Paints the game: small on the wall of the room, and as wide as the window in front of a player. */

import { disc, fill, pill, SANS, write, type Brush } from '../places/sheet.js';
import { BALL_R, BAT, COURT, POINTS_TO_WIN } from './rally.js';
import { CREW, LADDER, type Contender, type Cup } from './rally-cup.js';

/** Of the court alone. The names go above it, in as much again as {@link TOP}. */
export const PICTURE_SHAPE = 16 / 9;

const NIGHT = '#1b1d38';
const GRID = '#272a4e';
const LINE = '#4b5196';
const PALE = '#f1efff';
const CUP = '#ffcf5c';

function cupShape(c: Brush, x: number, y: number, s: number, colour: string): void {
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(x - s * 0.42, y - s * 0.5);
  c.lineTo(x + s * 0.42, y - s * 0.5);
  c.quadraticCurveTo(x + s * 0.4, y + s * 0.12, x, y + s * 0.16);
  c.quadraticCurveTo(x - s * 0.4, y + s * 0.12, x - s * 0.42, y - s * 0.5);
  c.fill();
  c.strokeStyle = colour;
  c.lineWidth = s * 0.09;
  for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(x + side * s * 0.42, y - s * 0.24, s * 0.16, 0, Math.PI * 2);
    c.stroke();
  }
  fill(c, colour, x - s * 0.06, y + s * 0.1, s * 0.12, s * 0.26);
  pill(c, colour, x - s * 0.26, y + s * 0.34, s * 0.52, s * 0.14, s * 0.04);
}

/** Points as lamps, so that nobody has to read a number across the room. */
function lamps(
  c: Brush,
  x: number,
  y: number,
  r: number,
  won: number,
  way: -1 | 1,
  one: Contender,
) {
  for (let i = 0; i < POINTS_TO_WIN; i += 1) {
    disc(c, i < won ? one.colour : GRID, x + way * i * r * 2.7, y, r);
  }
}

/** Who is still to be beaten: a face each, and the cup at the end of the row. */
function ladder(c: Brush, x: number, y: number, r: number, round: number): void {
  const first = x - LADDER.length * r * 1.4;
  LADDER.forEach((index, step) => {
    const at = first + step * r * 2.8;
    const isBeaten = step < round;
    disc(c, isBeaten ? GRID : (CREW[index]?.colour ?? PALE), at, y, step === round ? r * 1.15 : r);
    c.strokeStyle = isBeaten ? LINE : NIGHT;
    c.lineWidth = r * 0.2;
    if (isBeaten) {
      c.beginPath();
      c.moveTo(at - r * 0.4, y - r * 0.4);
      c.lineTo(at + r * 0.4, y + r * 0.4);
      c.moveTo(at + r * 0.4, y - r * 0.4);
      c.lineTo(at - r * 0.4, y + r * 0.4);
      c.stroke();
      return;
    }
    for (const side of [-1, 1]) disc(c, NIGHT, at + side * r * 0.36, y - r * 0.12, r * 0.14);
    c.beginPath();
    c.arc(at, y + r * 0.12, r * 0.42, 0.2, Math.PI - 0.2);
    c.stroke();
  });
  cupShape(c, first + LADDER.length * r * 2.8, y, r * 2, round >= LADDER.length ? CUP : LINE);
}

/** With nobody in the room: the cup, and no game. */
export function paintWaiting(c: Brush, w: number, h: number): void {
  fill(c, NIGHT, 0, 0, w, h);
  cupShape(c, w / 2, h * 0.5, h * 0.3, LINE);
}

export function paintCup(c: Brush, w: number, h: number, cup: Cup): void {
  const { rally, sides, stage, round } = cup;
  const [left, right] = sides;
  fill(c, NIGHT, 0, 0, w, h);
  // The court is not quite as wide as the screen: what is over goes above it.
  const scale = Math.min((w * 0.94) / COURT.w, (h * 0.8) / COURT.h);
  const x0 = (w - COURT.w * scale) / 2;
  const y0 = h * 0.97 - COURT.h * scale;
  const top = y0 / 2;
  const size = h * 0.075;
  // Out to the edges, so that the ladder has the middle to itself.
  const edge = w * 0.05;

  const letters = `750 ${size.toFixed(1)}px ${SANS}`;
  write(c, left.name, edge, top, { font: letters, colour: left.colour, max: w * 0.19 });
  write(c, right.name, w - edge, top, {
    font: letters,
    colour: right.colour,
    align: 'right',
    max: w * 0.19,
  });
  lamps(c, edge + w * 0.22, top, size * 0.24, rally.score[0], 1, left);
  lamps(c, w - edge - w * 0.22, top, size * 0.24, rally.score[1], -1, right);
  if (stage === 'watching') cupShape(c, w / 2, top, size * 1.2, CUP);
  else ladder(c, w / 2, top, size * 0.42, round);

  pill(c, GRID, x0, y0, COURT.w * scale, COURT.h * scale, h * 0.02);
  for (let i = 0; i < 13; i += 1) {
    fill(c, LINE, w / 2 - h * 0.004, y0 + ((i + 0.25) / 13) * COURT.h * scale, h * 0.008, h * 0.03);
  }
  sides.forEach(({ colour }, side) => {
    const x = side === 0 ? BAT.inset : COURT.w - BAT.inset;
    const y = (rally.bats[side] ?? 0.5) - BAT.half;
    const thick = BAT.thick * scale;
    pill(
      c,
      colour,
      x0 + x * scale - thick / 2,
      y0 + y * scale,
      thick,
      BAT.half * 2 * scale,
      thick / 2,
    );
  });

  if (rally.winner !== null) {
    const { name, colour } = sides[rally.winner];
    cupShape(c, w / 2, y0 + COURT.h * scale * 0.34, h * 0.24, stage === 'cup' ? CUP : colour);
    write(c, name, w / 2, y0 + COURT.h * scale * 0.68, {
      font: `800 ${(h * 0.15).toFixed(1)}px ${SANS}`,
      colour,
      align: 'center',
    });
    return;
  }
  // Where it has just been, fainter the longer ago.
  for (let i = 5; i >= 0; i -= 1) {
    const ago = rally.waitS > 0 ? 0 : i * 0.02;
    const x = rally.x - rally.vx * ago;
    const y = Math.min(COURT.h - BALL_R, Math.max(BALL_R, rally.y - rally.vy * ago));
    c.globalAlpha = i === 0 ? 1 : 0.32 - i * 0.05;
    disc(c, PALE, x0 + x * scale, y0 + y * scale, BALL_R * scale * (1 - i * 0.08));
  }
  c.globalAlpha = 1;
}
