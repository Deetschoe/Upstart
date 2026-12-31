import { describe, expect, it } from 'vitest';
import { planOf } from './plan.js';
import { STATIONS } from './stations.js';
import { raiseStreet } from './street.js';

/** The highest thing over a point and which way it looks: 1 up, -1 down. */
function lookDown(at: ArrayLike<number>, index: ArrayLike<number>, x: number, z: number): number {
  let [top, looks] = [-Infinity, 0];
  for (let i = 0; i < index.length; i += 3) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2].flatMap((n) => {
      const from = (index[i + n] ?? 0) * 3;
      return [at[from] ?? 0, at[from + 1] ?? 0, at[from + 2] ?? 0];
    }) as [number, number, number, number, number, number, number, number, number];
    const turn = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    // Neither walls, which rounding makes lean, nor rails a finger thick.
    const long = Math.hypot(bx - ax, by - ay, bz - az) * Math.hypot(cx - ax, cy - ay, cz - az);
    const wide = Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az));
    if (Math.abs(turn) < Math.max(long * 0.02, wide * 0.05)) continue;
    const v = ((z - az) * (cx - ax) - (x - ax) * (cz - az)) / turn;
    const w = ((bz - az) * (x - ax) - (bx - ax) * (z - az)) / turn;
    if (v < -1e-6 || w < -1e-6 || v + w > 1 + 1e-6) continue;
    const y = ay + v * (by - ay) + w * (cy - ay);
    if (y > top) [top, looks] = [y, Math.sign(turn)];
  }
  return looks;
}

describe('the street part of a station', () => {
  it('shows its lids, roofs and slabs to whoever stands over them', () => {
    // At the airport the house is the airport's.
    for (const station of STATIONS.filter((one) => one.name !== 'SFO Airport')) {
      const { geometry } = raiseStreet(planOf(station));
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox ?? { min: { x: 0, z: 0 }, max: { x: 0, z: 0 } };
      const at = geometry.getAttribute('position').array;
      const index = geometry.index?.array ?? [];
      let up = 0;
      for (let x = min.x + 0.137; x < max.x; x += (max.x - min.x) / 28) {
        for (let z = min.z + 0.171; z < max.z; z += (max.z - min.z) / 28) {
          const looks = lookDown(at, index, x, z);
          expect(looks, `${station.name} at ${x.toFixed(1)} ${z.toFixed(1)}`).not.toBe(-1);
          up += looks;
        }
      }
      expect(up).toBeGreaterThan(0);
    }
  });
});
