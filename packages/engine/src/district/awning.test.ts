import { afterEach, describe, expect, it, vi } from 'vitest';

import { Shape } from '../airport/shape.js';

import { buildTile, TILE_COLS, TILE_ROWS } from './mesh.js';
import { createPlace } from './place.js';

const HEM_HEX = 0xefe6d3;
const HEM_M = 0.26;

describe('the awning of a shop', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('turns its hem to the street, not to whoever walks along the window', () => {
    const quads = vi.spyOn(Shape.prototype, 'quad');
    const place = createPlace(false);
    for (let tile = 0; tile < TILE_COLS * TILE_ROWS; tile += 1) {
      const build = buildTile(place, tile);
      while (build.next().done !== true);
    }
    const hems = quads.mock.calls.filter(
      ([p, , r, , hex]) => hex === HEM_HEX && Math.abs(r[1] - p[1] - HEM_M) < 1e-6,
    );
    expect(hems.length).toBeGreaterThan(20);

    for (const [p, q, r] of hems) {
      const x = (p[0] + q[0]) / 2;
      const z = (p[2] + q[2]) / 2;
      const behind = place.houses
        .map(({ corners }) => {
          const mx = corners.reduce((sum, [cx]) => sum + cx / corners.length, 0);
          const mz = corners.reduce((sum, [, cz]) => sum + cz / corners.length, 0);
          return { mx, mz, away: Math.hypot(mx - x, mz - z) };
        })
        .reduce((a, b) => (b.away < a.away ? b : a));
      // The face is seen from the side its corners go round against the clock.
      const up = r[1] - q[1];
      const nx = -(q[2] - p[2]) * up;
      const nz = (q[0] - p[0]) * up;
      expect(nx * (x - behind.mx) + nz * (z - behind.mz)).toBeGreaterThan(0);
    }
  });
});
