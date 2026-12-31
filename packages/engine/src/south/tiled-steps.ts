/**
 * The tiled steps at 16th Avenue: a hundred and more risers of broken tile that make one picture
 * from below, out of the sea, through the meadows and the night up to the sun. The city has bare
 * stairs there, and these lie over them. Every few steps are a note.
 */

import { paint } from '../park/parts.js';
import type { Paint, Point } from '../places/place-builder.js';
import type { Building } from '../sights/scene.js';
import { ball, lathe } from '../sights/shapes.js';
import type { Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { TILED } from './south-plan.js';

const RISE_M = 0.165;
/** The city's own steps lie up to this much over the ground, and none of them may come through. */
const LIFT_M = 0.31;
const EVERY_M = 0.22;
const TILES = 20;
const STEPS_A_NOTE = 5;
/** Five notes to an octave, so that nobody who runs up plays a wrong one. */
const SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3] as const;
const LOWEST_HZ = 131;

const GROUT = paint(0xd8d2c4);
const TREAD = paint(0xb9b3a6);
const SHADE = 0.13;

/** What is set into the picture: a letter is a tile of that colour, a dot is what lies behind. */
interface Inlay {
  readonly rows: readonly string[];
  /** From the left in tiles, and up the picture from 0 to 1. */
  readonly at: readonly (readonly [number, number])[];
}
const COLOURS: Readonly<Record<string, number>> = Object.freeze({
  o: 0xf0862f,
  w: 0xf7f2e2,
  k: 0x26303c,
  y: 0xf8cf3f,
  r: 0xd63f3a,
  p: 0xd76aa6,
  v: 0x7b4fa3,
  g: 0x2f7d46,
});
const INLAYS: readonly Inlay[] = [
  { rows: ['..oo..o', '.owoooo', '..oo..o'], at: [[2, 0.05], [11, 0.12], [5, 0.21]] }, // prettier-ignore
  { rows: ['v..vv..', 'vvvwvv.', 'v..vv..'], at: [[12, 0.045], [1, 0.14], [12, 0.24]] }, // prettier-ignore
  { rows: ['.p.', 'pyp', '.p.', '.g.', 'gg.'], at: [[1, 0.37], [16, 0.42], [2, 0.52], [15, 0.6], [4, 0.66]] }, // prettier-ignore
  { rows: ['r.r', 'ryr', 'r.r', '.g.', '.gg'], at: [[16, 0.36], [1, 0.45], [16, 0.51], [3, 0.59], [14, 0.67]] }, // prettier-ignore
  { rows: ['oo...oo', 'oyokoyo', '.ookoo.', '.oo.oo.'], at: [[11, 0.46], [2, 0.625]] }, // prettier-ignore
  { rows: ['..yyy.', '.yyy..', 'yyy...', 'yyy...', 'yyy...', '.yyy..', '..yyy.'], at: [[3, 0.79]] },
  { rows: ['..w..', '.www.', '..w..'], at: [[13, 0.76], [2, 0.735], [14, 0.86]] }, // prettier-ignore
]; // prettier-ignore

const mixed = (from: number, to: number, share: number): number => {
  const part = (shift: number): number => {
    const [a, b] = [(from >> shift) & 255, (to >> shift) & 255];
    return Math.round(a + (b - a) * share) << shift;
  };
  return part(16) | part(8) | part(0);
};

/** The colour of a tile: which one from the left, which step, and of how many. */
export function tileOf(column: number, step: number, steps: number): number {
  const up = step / steps;
  for (const { rows, at } of INLAYS)
    for (const [x, low] of at) {
      const row = rows.length - 1 - (step - Math.round(low * steps));
      const letter = rows[row]?.[column - x] ?? '.';
      if (letter !== '.') return COLOURS[letter]!;
    }
  if (up < 0.29) {
    const wave = Math.sin(step * 1.15 + Math.sin(column * 0.55 + step * 0.2) * 1.7);
    if (wave > 0.86) return 0xe6f3f0;
    return mixed(0x123663, 0x3f9db4, up / 0.29 + wave * 0.08);
  }
  if (up < 0.335) return mixed(0xe9d7a4, 0xd9b777, (up - 0.29) / 0.045);
  if (up < 0.7) {
    const river = 10 + Math.sin(step * 0.17) * 4.6;
    const away = Math.abs(column + 0.5 - river);
    if (away < 1.7) return (column + step) % 5 === 0 ? 0xbfe3e6 : 0x3f94bd;
    if (away < 2.6) return 0xe5d49b;
    return mixed(0x3d8a43, 0x9cba4c, 0.5 + 0.5 * Math.sin(step * 0.33 + column * 0.4));
  }
  if (up < 0.885) {
    if ((column * 7 + step * 13) % 41 === 0) return 0xfff2c4;
    return mixed(0x5a3f8c, 0x18234f, (up - 0.7) / 0.1);
  }
  // The sun, whose middle is at the very top.
  const [dx, dy] = [column + 0.5 - TILES / 2, (1 - up) * steps * 1.25];
  const from = Math.hypot(dx, dy);
  if (from < 5.5) return 0xffd94a;
  const ray = Math.sin(Math.atan2(dx, dy) * 14);
  return ray > 0 ? mixed(0xf6a02d, 0xe2562c, (from - 5.5) / 12) : mixed(0xffd25a, 0x7b3b78, (from - 5.5) / 14); // prettier-ignore
}

export function* tiledSteps(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground, roll } = site;
  const { foot, head, halfM } = TILED;
  const long = Math.hypot(head[0] - foot[0], head[1] - foot[1]);
  const [ux, uz] = [(head[0] - foot[0]) / long, (head[1] - foot[1]) / long];
  /** So far along, so far to the right of who walks up. */
  const at = (along: number, right: number, y: number): Point => [
    foot[0] + ux * along - uz * right,
    y,
    foot[1] + uz * along + ux * right,
  ];
  const high = (along: number, right: number): number => {
    const [x, , z] = at(along, right, 0);
    return ground(x, z);
  };
  const stations = Math.round(long / EVERY_M);
  const heights = Array.from({ length: stations + 1 }, (_, i) =>
    Math.max(...[-halfM, 0, halfM].map((right) => high((i / stations) * long, right))),
  );
  yield;

  const low = Math.min(...heights.slice(0, 4));
  /** The step at every station. It never goes down again, whatever the hill does. */
  const at0 = heights.map((y) => Math.max(0, Math.ceil((y - low) / RISE_M - 1e-6)));
  at0.forEach((n, i) => {
    at0[i] = Math.max(n, at0[i - 1] ?? 0);
  });
  const steps = at0[stations]!;
  const levelOf = (n: number): number => low + n * RISE_M + LIFT_M;

  const riser = (along: number, from: number, to: number): void => {
    const back = at(along, 0, 0);
    // Seen from below, which is where who walks up comes from.
    const quad = (l: number, r: number, y0: number, y1: number, out: number, wears: Paint): void => {
      const [x, z] = [back[0] - ux * out, back[2] - uz * out];
      const p = (right: number, y: number): Point => [x - uz * right, y, z + ux * right];
      b.quad(p(l, y0), p(r, y0), p(r, y1), p(l, y1), wears);
    }; // prettier-ignore
    quad(-halfM, halfM, levelOf(from) - 0.25, levelOf(to), 0, GROUT);
    const wide = (halfM * 2) / TILES;
    for (let n = from + 1; n <= to; n += 1)
      for (let i = 0; i < TILES; i += 1) {
        const tile = tileOf(i, n, steps);
        const wears = paint(mixed(tile, roll() < 0.5 ? 0x000000 : 0xffffff, roll() * SHADE));
        const [l, y] = [-halfM + i * wide, levelOf(n - 1)];
        quad(l + 0.008, l + wide - 0.008, y + 0.008, y + RISE_M - 0.008, 0.012, wears);
      }
  };
  let since = 0;
  riser(0, 0, 0);
  for (let i = 1; i <= stations; i += 1) {
    const [here, next] = [at0[since]!, at0[i]!];
    if (next === here && i < stations) continue;
    const [from, to] = [(since / stations) * long, (i / stations) * long];
    const y = levelOf(here);
    b.quad(at(from, -halfM, y), at(from, halfM, y), at(to, halfM, y), at(to, -halfM, y), TREAD);
    for (const side of [-1, 1]) {
      const [near, far] = side > 0 ? [from, to] : [to, from];
      const r = side * halfM;
      b.quad(at(near, r, y - 0.7), at(far, r, y - 0.7), at(far, r, y), at(near, r, y), GROUT);
    }
    if (next > here) riser(to, here, next);
    since = i;
    if (i % 12 === 0) yield;
  }
  yield;

  // Beds of succulents on both sides, as the neighbours keep them.
  const [LEAF, RED_LEAF, STAR] = [paint(0x6fa08a), paint(0xa65f6d), paint(0xe8c04a)];
  for (let along = 1; along < long; along += 0.9) {
    for (const side of [-1, 1]) {
      const right = side * (halfM + 0.55 + roll() * 0.9);
      const y = high(along, right);
      if (Math.abs(y - heights[Math.round((along / long) * stations)]!) > 1 || roll() < 0.25) continue; // prettier-ignore
      const [x, , z] = at(along, right, 0);
      const r = 0.16 + roll() * 0.2;
      const wears = [LEAF, RED_LEAF, LEAF, STAR][Math.floor(roll() * 4)]!;
      if (roll() < 0.6)
        lathe(b, x, y - 0.03, z, [[r * 0.3, 0], [r, r * 0.75], [r * 0.35, r * 0.6], [0.01, r]], wears, 6); // prettier-ignore
      else ball(b, x, y + r * 0.5, z, [r, r * 0.8, r], wears, 6, 4);
    }
    if (roll() < 0.2) yield;
  }

  /** Where on the stairs that is, or null beside them. */
  const stepAt = (x: number, z: number): number | null => {
    const [dx, dz] = [x - foot[0], z - foot[1]];
    const [along, right] = [dx * ux + dz * uz, dz * ux - dx * uz];
    if (along < 0 || along > long || Math.abs(right) > halfM) return null;
    return at0[Math.min(stations, Math.floor((along / long) * stations))]!;
  };
  let played = -1;
  let isFromFoot = false;
  const note = (n: number, atS = 0): { hz: number; atS: number } => ({
    hz: LOWEST_HZ * 2 ** Math.floor(n / SCALE.length) * SCALE[n % SCALE.length]!,
    atS,
  });
  return {
    above: { solids: [], fromY: Infinity },
    inSeat: false,
    landAt(x, z, who) {
      const n = stepAt(x, z);
      const y = n === null ? 0 : levelOf(n);
      return n === null || who.y < y - 1.5 ? null : y;
    },
    step({ onFoot, x, y, z }) {
      const n = onFoot ? stepAt(x, z) : null;
      if (n === null || y > levelOf(n) + 0.8) {
        played = -1;
        return;
      }
      const now = Math.floor(n / STEPS_A_NOTE);
      if (now === played) return;
      if (now === 0) isFromFoot = true;
      played = now;
      const isTop = now === Math.floor(steps / STEPS_A_NOTE);
      // Who has come all the way up hears what it was for.
      if (isTop && isFromFoot) {
        isFromFoot = false;
        host.mixer.musicBox([0, 2, 3, 5, 7, 8, 10].map((up, i) => note(10 + up, i * 0.09)));
        host.mixer.cue('windChime', { at: { x, z } });
      } else host.mixer.musicBox([note(now)]);
    },
    offer: () => null,
    leave: () => undefined,
  };
}
