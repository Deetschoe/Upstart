import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { nearerBy } from './over-street.js';

describe('nearerBy', () => {
  it('leaves a point where it is in the picture and puts it nearer for the depth test', () => {
    const camera = new PerspectiveCamera(60, 1.6, 0.5, 3600);
    camera.position.set(2640, 18, 1190);
    camera.lookAt(2600, 2, 1100);
    camera.updateMatrixWorld(true);
    const there = new Vector3(2620, 2, 1120);
    const was = there.clone().project(camera);
    const is = there
      .clone()
      .applyMatrix4(nearerBy(0.0135, camera.position, new Matrix4()))
      .project(camera);
    expect(is.x).toBeCloseTo(was.x, 6);
    expect(is.y).toBeCloseTo(was.y, 6);
    expect(is.z).toBeLessThan(was.z);
  });
});
