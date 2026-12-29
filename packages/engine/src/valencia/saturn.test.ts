import { describe, expect, it } from 'vitest';

import { saturnGeometry } from './saturn.js';

describe('Saturn', () => {
  it('is turned to whoever looks, or half of its ring would be missing', () => {
    const at = saturnGeometry().getAttribute('position');
    let [seen, unseen] = [0, 0];
    for (let n = 0; n < at.count; n += 3) {
      const [ax, ay] = [at.getX(n), at.getY(n)];
      const [bx, by] = [at.getX(n + 1) - ax, at.getY(n + 1) - ay];
      const [cx, cy] = [at.getX(n + 2) - ax, at.getY(n + 2) - ay];
      const area = bx * cy - by * cx;
      if (area > 0) seen += area;
      else unseen -= area;
    }
    // Only slivers at the rim of the globe, where its belts bend back.
    expect(unseen / seen).toBeLessThan(1e-5);
  });
});
