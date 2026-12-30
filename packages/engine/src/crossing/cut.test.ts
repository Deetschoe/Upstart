import { BufferGeometry, Float32BufferAttribute, Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';

import { cutOut } from './cut.js';

/** Ground 20 m across that climbs to the east, each corner painted with how far east it is. */
function slope(): BufferGeometry {
  const at = [-10, -10, -10, 10, 10, 10, -10, -10, 10, 10, 10, -10];
  const [position, paint]: [number[], number[]] = [[], []];
  for (let i = 0; i < at.length; i += 2) {
    const [x, z] = [at[i] ?? 0, at[i + 1] ?? 0];
    position.push(x, x * 0.2, z);
    paint.push(x, 7);
  }
  const ground = new BufferGeometry();
  ground.setAttribute('position', new Float32BufferAttribute(position, 3));
  ground.setAttribute('paint', new Float32BufferAttribute(paint, 2));
  return ground;
}

/** What is left, seen from above, and whether each corner still lies on the slope. */
function measure(ground: BufferGeometry): {
  m2: number;
  isTrue: boolean;
  hits(x: number, z: number): number;
} {
  const position = ground.getAttribute('position');
  const paint = ground.getAttribute('paint');
  const index = ground.getIndex();
  let [m2, isTrue] = [0, true];
  const faces: number[][] = [];
  for (let i = 0; i < (index?.count ?? 0); i += 3) {
    const face = [0, 1, 2].flatMap((n) => {
      const corner = index?.getX(i + n) ?? 0;
      const x = position.getX(corner);
      if (Math.abs(position.getY(corner) - x * 0.2) > 1e-5) isTrue = false;
      if (Math.abs(paint.getX(corner) - x) > 1e-5 || paint.getY(corner) !== 7) isTrue = false;
      return [x, position.getZ(corner)];
    });
    const [ax = 0, az = 0, bx = 0, bz = 0, cx = 0, cz = 0] = face;
    const area = ((bz - az) * (cx - ax) - (bx - ax) * (cz - az)) / 2;
    // All of them still face up.
    if (area < 0) isTrue = false;
    m2 += Math.abs(area);
    faces.push(face);
  }
  const hits = (x: number, z: number): number =>
    faces.filter(([ax = 0, az = 0, bx = 0, bz = 0, cx = 0, cz = 0]) => {
      const side = (px: number, pz: number, qx: number, qz: number): number =>
        (qz - pz) * (x - px) - (qx - px) * (z - pz);
      return side(ax, az, bx, bz) > 0 && side(bx, bz, cx, cz) > 0 && side(cx, cz, ax, az) > 0;
    }).length;
  return { m2, isTrue, hits };
}

const still = new Matrix4();
const none = (): boolean => false;

describe('ground with a hole cut in it', () => {
  it('is gone in the hole, whole beside it, and as high and painted as it was', () => {
    for (const hole of [
      [-3, -4, 5, -4, 6, 4, -3, 4],
      [-3, 4, 6, 4, 5, -4, -3, -4],
    ]) {
      const cut = cutOut(slope(), still, [hole], none);
      if (cut === null) throw new Error('nothing was cut');
      const { m2, isTrue, hits } = measure(cut);
      expect(m2).toBeCloseTo(400 - 68, 3);
      expect(isTrue).toBe(true);
      expect(hits(0.3, 0.1)).toBe(0);
      expect(hits(-7.3, 1.1)).toBe(1);
      expect(hits(8.3, -2.1)).toBe(1);
    }
  });

  it('has no seam left standing between two holes side by side', () => {
    const cut = cutOut(slope(), still, [[-12, -5, 0, -5, 0, 5, -12, 5], [0, -5, 12, -5, 12, 5, 0, 5]], none); // prettier-ignore
    if (cut === null) throw new Error('nothing was cut');
    expect(measure(cut).m2).toBeCloseTo(200, 3);
  });

  it('looks for the hole where the square stands', () => {
    const away = new Matrix4().makeTranslation(100, 0, 0);
    expect(cutOut(slope(), away, [[-3, -4, 5, -4, 5, 4, -3, 4]], none)).toBeNull();
    expect(cutOut(slope(), away, [[97, -4, 105, -4, 105, 4, 97, 4]], none)).not.toBeNull();
  });

  it('leaves alone what is to be kept', () => {
    expect(cutOut(slope(), still, [[-3, -4, 5, -4, 5, 4, -3, 4]], () => true)).toBeNull();
  });
});
