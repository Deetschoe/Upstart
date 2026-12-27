import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { LAMP_HEAD_OFFSET, buildLampPost } from './lamp-post.js';

describe('buildLampPost', () => {
  const lamp = buildLampPost([0.1, 0.2], [0.8, 0.9]);
  const position = lamp.getAttribute('position');
  const uv = lamp.getAttribute('uv');

  it('stands on the ground, taller than a person and within a prop budget', () => {
    expect(lamp.boundingBox?.min.y).toBeCloseTo(0, 5);
    expect(lamp.boundingBox?.max.y).toBeGreaterThan(6);
    expect(position.count / 3).toBeLessThan(150);
  });

  it('has its glass, facing down, where the light is said to hang', () => {
    const normal = lamp.getAttribute('normal');
    const centre = new Vector3();
    let glass = 0;
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      if (uv.getX(vertex) > 0.5) {
        expect(normal.getY(vertex)).toBeCloseTo(-1, 5);
        centre.add(new Vector3().fromBufferAttribute(position, vertex));
        glass += 1;
      }
    }
    expect(glass).toBe(6);
    expect(centre.divideScalar(glass).distanceTo(LAMP_HEAD_OFFSET)).toBeLessThan(0.15);
  });
});
