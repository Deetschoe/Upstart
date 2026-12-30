/** The paint of what is seen from below, which has to be another one in the printed look. */

import { Vector3, type BufferGeometry } from 'three';

import { pictureLook } from '../ui/picture-look.js';

/**
 * The printed look has only the violet of the shade for a ceiling, and nothing of the light that the
 * ground throws up at it. So there the paint of one is greener than it should look, as in the parks.
 */
const FROM_BELOW = Object.freeze([1.2, 2.2, 0.95] as const);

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

export function paintCeilings(
  colours: ReturnType<BufferGeometry['getAttribute']>,
  first: number,
  corners: Ceilings,
  sign: 1 | -1,
): void {
  const [r, g, b] = FROM_BELOW;
  for (const [corner, down] of corners) {
    const i = first + corner;
    const by = down * sign;
    colours.setXYZ(i, colours.getX(i) * r ** by, colours.getY(i) * g ** by, colours.getZ(i) * b ** by); // prettier-ignore
  }
}

/** Keeps the undersides of something that is one mesh right in either look. Gives back the end of it. */
export function mindUndersides(geometry: BufferGeometry): () => void {
  const look = pictureLook();
  const ceilings = ceilingsOf(geometry);
  let isPrinted = false;
  const obey = (): void => {
    if (isPrinted === (look.name === 'print')) return;
    isPrinted = !isPrinted;
    const colours = geometry.getAttribute('color');
    paintCeilings(colours, 0, ceilings, isPrinted ? 1 : -1);
    colours.needsUpdate = true;
  };
  obey();
  return look.onChange(obey);
}
