/** What churches are put together from: lancets, a rose, pinnacles, spires and steep roofs. */
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import {
  paint,
  rectangle,
  type Corner,
  type Model,
  type Ring,
  type Skin,
} from '../landmark-model.js';
import { shifted } from './stonework.js';

/** Out of a wall, along it to the right as one looks at it from outside, and up. */
export type Place = (out: number, right: number, up: number) => Corner;

/** A plan turned by so many quarters from the landmark's own, about a point of it. */
export function quarter(
  turns: 0 | 1 | 2 | 3,
  [along, across]: readonly [number, number] = [0, 0],
): Place {
  const [cos, sin] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ][turns] as [number, number];
  return (out, right, up) => [
    along + out * cos - right * sin,
    across + out * sin + right * cos,
    up,
  ];
}

export type Span = readonly [from: number, to: number];

/** A rectangle of the plan at any height. */
export function plot(place: Place, [p0, p1]: Span, [q0, q1]: Span): (up: number) => Ring {
  return (up) => [place(p1, q0, up), place(p1, q1, up), place(p0, q1, up), place(p0, q0, up)];
}

/** Leaded glass: dark by day, and by night with the lamps of the church behind it. */
export const STAINED: Skin = {
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(0x3d5a84),
  dress: SF_DRESS.lantern,
  pitchM: 0.7,
};
/** Slats of a belfry, or a doorway nobody is standing in. */
export const DARK: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0x2b2a30) };

export interface Opening {
  readonly middle: number;
  readonly half: number;
  readonly sill: number;
  readonly top: number;
}

/** An opening with a pointed head, and with a `trim` a moulding round it. */
export function lancet(
  model: Model,
  place: Place,
  { middle, half, sill, top }: Opening,
  pane: Skin,
  trim?: Skin,
): void {
  const spring = Math.max(sill + 0.2, top - half * 2);
  const head = (by: number): readonly (readonly [number, number])[] => [
    [middle + half + by, sill],
    [middle + half + by, spring],
    [middle + (half + by) * 0.72, spring + (top - spring) * 0.55],
    [middle, top + by * 1.5],
    [middle - (half + by) * 0.72, spring + (top - spring) * 0.55],
    [middle - half - by, spring],
    [middle - half - by, sill],
  ];
  const pointed = head(0).map(([right, up]) => place(0.05, right, up));
  const [low, right, high, tip, left, near, foot] = pointed as [
    Corner,
    Corner,
    Corner,
    Corner,
    Corner,
    Corner,
    Corner,
  ];
  model.plate([foot, low, right, near], pane);
  model.plate([near, right, high, left], pane);
  model.plate([left, high, tip, tip], pane);
  if (trim === undefined) return;
  const rim = head(0.16).map(([right, up]) => place(0.14, right, up));
  rim.slice(1).forEach((to, i) => {
    model.bar(rim[i] ?? to, to, 0.36, trim);
  });
}

/** A round window with its stone spokes. */
export function rose(
  model: Model,
  place: Place,
  [middle, up]: readonly [number, number],
  radius: number,
  pane: Skin,
  trim: Skin,
): void {
  const sides = 12;
  const at = (out: number, reach: number, side: number): Corner => {
    const turn = (side / sides) * Math.PI * 2;
    return place(out, middle + Math.cos(turn) * reach, up + Math.sin(turn) * reach);
  };
  for (let side = 0; side < sides; side += 1) {
    const to = at(0.06, radius, side + 1);
    model.plate([place(0.06, middle, up), at(0.06, radius, side), to, to], pane);
    model.bar(at(0.16, radius * 1.03, side), at(0.16, radius * 1.03, side + 1), 0.45, trim);
    model.bar(at(0.12, radius * 0.24, side), at(0.12, radius, side), 0.17, trim);
    model.bar(at(0.12, radius * 0.27, side), at(0.12, radius * 0.27, side + 1), 0.2, trim);
  }
}

/** A square post with a point on it. */
export function pinnacle(
  model: Model,
  at: readonly [number, number],
  half: number,
  [from, shoulder, tip]: readonly [number, number, number],
  skin: Skin,
): void {
  const square = (by: number, up: number): Ring => rectangle(by, by, up, at);
  model.walls([square(half, from), square(half, shoulder)], skin);
  model.walls([square(half * 1.25, shoulder), square(0.05, tip)], skin);
  model.lid(square(half * 1.25, shoulder), skin, true);
}

/** Eight sides that come together in a point. */
export function spire(
  model: Model,
  [along, across]: readonly [number, number],
  radius: number,
  [from, to]: Span,
  skin: Skin,
): void {
  const eight = (reach: number, up: number): Ring =>
    shifted(
      Array.from({ length: 8 }, (_, side): Corner => {
        const turn = ((side + 0.5) / 8) * Math.PI * 2;
        return [Math.cos(turn) * reach, Math.sin(turn) * reach, up];
      }),
      along,
      across,
    );
  model.walls([eight(radius, from), eight(0.08, to)], skin);
}

export interface Roof {
  readonly from: number;
  readonly to: number;
  readonly half: number;
  readonly eaves: number;
  readonly ridge: number;
}

/** A steep roof from one gable to the other, its gables walled up to it. */
export function saddle(
  model: Model,
  place: Place,
  { from, to, half, eaves, ridge }: Roof,
  wall: Skin,
  cover: Skin,
  out = 0.35,
): void {
  const top = (p: number): Corner => place(p, 0, ridge);
  model.plate([place(to, -half, eaves), place(to, half, eaves), top(to), top(to)], wall);
  model.plate([place(from, half, eaves), place(from, -half, eaves), top(from), top(from)], wall);
  const low = eaves - (out * (ridge - eaves)) / half;
  const [b, f, h] = [from - out, to + out, half + out];
  model.plate([top(b), top(f), place(f, h, low), place(b, h, low)], cover);
  model.plate([place(b, -h, low), place(f, -h, low), top(f), top(b)], cover);
}

/** The stone along the edge of a gable, and what stands on its tip. */
export function verge(
  model: Model,
  place: Place,
  { to, half, eaves, ridge }: Roof,
  wide: number,
  skin: Skin,
): void {
  for (const side of [1, -1]) {
    model.bar(place(to, side * half, eaves), place(to, 0, ridge + 0.2), wide, skin);
  }
}

/** A flight of steps going down along `out`, with a cheek on either side. */
export function flight(
  model: Model,
  place: Place,
  {
    from,
    to,
    high,
    low,
    half,
  }: { from: number; to: number; high: number; low: number; half: number },
  tread: Skin,
  riser: Skin,
  far: boolean,
): void {
  const steps = far ? 3 : Math.max(1, Math.round((high - low) / 0.2));
  for (let step = 0; step < steps; step += 1) {
    const [p0, p1] = [step, step + 1].map((at) => from + ((to - from) * at) / steps) as [
      number,
      number,
    ];
    const [up, next] = [step, step + 1].map((at) => high - ((high - low) * at) / steps) as [
      number,
      number,
    ];
    model.lid(plot(place, [p0, p1], [-half, half])(up), tread);
    model.plate(
      [place(p1, -half, next), place(p1, half, next), place(p1, half, up), place(p1, -half, up)],
      riser,
    );
  }
  for (const side of [1, -1]) {
    const edge: Span = side > 0 ? [half, half + 0.7] : [-half - 0.7, -half];
    const top = [place(to, edge[0], low + 0.7), place(to, edge[1], low + 0.7)] as const;
    const back = [place(from, edge[1], high + 0.7), place(from, edge[0], high + 0.7)] as const;
    model.walls([plot(place, [from, to], edge)(low - 3), [...top, ...back]], tread);
    model.lid([...top, ...back], tread);
  }
}
