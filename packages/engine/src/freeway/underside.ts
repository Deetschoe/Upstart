/** The paint of what is seen from below, which has to be another one in the printed look. */

import { Vector3, type BufferGeometry } from 'three';

import { pictureLook } from '../ui/picture-look.js';

type Tint = readonly [r: number, g: number, b: number];

/**
 * The printed look has only the violet of the shade for a ceiling, and nothing of the light that the
 * ground throws up at it. So there the paint of one is greener than it should look, as in the parks.
 */
const BY_DAY: Tint = Object.freeze([1.2, 2.2, 0.95]);
/** At night the shade is dark blue, and only lamps throw anything up. */
const BY_NIGHT: Tint = Object.freeze([0.6, 0.78, 0.92]);
const AS_IT_IS: Tint = Object.freeze([1, 1, 1]);
/** It is painted again when the night has moved on by this much. */
const NIGHT_STEP = 0.05;

/** Corners of faces that look down, each with how much it does, `0`–`1`. No two faces share one. */
export type Ceilings = ReadonlyMap<number, number>;

export function ceilingsOf(geometry: BufferGeometry): Ceilings {
  const at = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const found = new Map<number, number>();
  const [p, q, r] = [new Vector3(), new Vector3(), new Vector3()];
  const nth = (i: number): number => index?.getX(i) ?? i;
  for (let i = 0; i < (index ?? at).count; i += 3) {
    const corners = [nth(i), nth(i + 1), nth(i + 2)] as const;
    p.fromBufferAttribute(at, corners[0]);
    q.fromBufferAttribute(at, corners[1]).sub(p);
    r.fromBufferAttribute(at, corners[2]).sub(p);
    const down = -q.cross(r).normalize().y;
    if (down > 0.1) for (const corner of corners) found.set(corner, down);
  }
  return found;
}

/** What the paint of a ceiling is multiplied by in this look, at this time of the day. */
export function tintOf(isPrinted: boolean, night: number): Tint {
  if (!isPrinted) return AS_IT_IS;
  const mix = (n: 0 | 1 | 2): number => BY_DAY[n] + (BY_NIGHT[n] - BY_DAY[n]) * night;
  return [mix(0), mix(1), mix(2)];
}

/** `was` is the tint that is on it already. */
export function paintCeilings(
  colours: ReturnType<BufferGeometry['getAttribute']>,
  first: number,
  corners: Ceilings,
  tint: Tint,
  was: Tint = AS_IT_IS,
): void {
  if (tint === was) return;
  const [r, g, b] = [tint[0] / was[0], tint[1] / was[1], tint[2] / was[2]];
  for (const [corner, down] of corners) {
    const i = first + corner;
    colours.setXYZ(i, colours.getX(i) * r ** down, colours.getY(i) * g ** down, colours.getZ(i) * b ** down); // prettier-ignore
  }
}

export interface Undersides {
  /** How much of the night there is, `0`–`1`. */
  night(night: number): void;
  dispose(): void;
}

/** Keeps the undersides of something that is one mesh right in either look, by day and by night. */
export function mindUndersides(geometry: BufferGeometry): Undersides {
  const look = pictureLook();
  const ceilings = ceilingsOf(geometry);
  let was = AS_IT_IS;
  let nightNow = 0;
  const paint = (): void => {
    const tint = tintOf(look.name === 'print', nightNow);
    if (tint.every((value, n) => value === was[n])) return;
    const colours = geometry.getAttribute('color');
    paintCeilings(colours, 0, ceilings, tint, was);
    colours.needsUpdate = true;
    was = tint;
  };
  paint();
  const forget = look.onChange(paint);
  return {
    night(night): void {
      if (night === nightNow || (Math.abs(night - nightNow) < NIGHT_STEP && night > 0 && night < 1)) return; // prettier-ignore
      nightNow = night;
      paint();
    },
    dispose: forget,
  };
}
