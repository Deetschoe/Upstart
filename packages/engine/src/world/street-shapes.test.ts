import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { triangleCount } from '../render/scene-budget.js';
import {
  bird,
  BIRD_POSES,
  brokenShelter,
  busShelter,
  hydrant,
  newspaperBox,
  parkingMeter,
  piece,
  PIECES,
} from './street-shapes.js';

/** Whether a solid shape has more face turned away from its middle axis than towards it. */
function facesOut(shape: BufferGeometry): number {
  const at = shape.getAttribute('position');
  const normal = shape.getAttribute('normal');
  shape.computeBoundingBox();
  let out = 0;
  for (let i = 0; i < at.count; i += 1) {
    out += Math.sign(at.getX(i) * normal.getX(i) + at.getZ(i) * normal.getZ(i));
  }
  return out / at.count;
}

describe('street shapes', () => {
  it('have what the cars material reads, and few triangles', () => {
    const all = [
      ...BIRD_POSES.map((pose) => bird('pigeon', pose)),
      ...PIECES.map(piece),
      hydrant(0x2f5f9e),
      parkingMeter(),
      newspaperBox(0xb03a2e),
    ];
    for (const shape of all) {
      const count = shape.getAttribute('position').count;
      expect(shape.getAttribute('lamp').count).toBe(count);
      expect(shape.getAttribute('color').count).toBe(count);
      expect(triangleCount(shape)).toBeLessThan(280);
    }
    expect(triangleCount(bird('gull', 'level'))).toBeLessThan(120);
  });

  it('are the right way out', () => {
    expect(facesOut(hydrant(0x2f5f9e))).toBeGreaterThan(0.3);
    expect(facesOut(parkingMeter())).toBeGreaterThan(0.3);
  });

  it('lose the glass from a broken shelter', () => {
    expect(triangleCount(brokenShelter())).toBe(triangleCount(busShelter()));
    const lit = (shape: BufferGeometry): number =>
      Math.max(...(shape.getAttribute('lamp').array as Float32Array));
    expect(lit(busShelter())).toBeGreaterThan(0.3);
    expect(lit(brokenShelter())).toBe(0);
  });
});
