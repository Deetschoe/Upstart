import { describe, expect, it } from 'vitest';

import { twoGrid } from './two-grid.js';

const hills = (x: number, z: number): number => Math.sin(x * 0.7) * 5 + Math.cos(z * 0.9) * 4;

describe('ground in squares of two sizes', () => {
  /** The height every square gives to a place on its edge, on the straight lines it is drawn with. */
  const edges = new Map<string, number[]>();
  const say = (x: number, z: number, y: number): void => {
    const key = `${x.toFixed(2)} ${z.toFixed(2)}`;
    edges.set(key, [...(edges.get(key) ?? []), y]);
  };
  let area = 0;
  const grid = twoGrid(
    {
      minX: 0,
      minZ: 0,
      across: 6,
      down: 6,
      cellM: 4,
      plain: hills,
      wants: (_low, _high, x, z) => Math.hypot(x - 9, z - 12) < 7,
    },
    (heightAt, [x, z], size) => {
      area += size * size;
      const ring = [[0, 0], [1, 0], [1, 1], [0, 1]] as const; // prettier-ignore
      ring.forEach(([u, v], i) => {
        const [p, q] = ring[(i + 1) % 4] ?? [0, 0];
        const [a, b] = [heightAt(x + u * size, z + v * size), heightAt(x + p * size, z + q * size)];
        for (let m = 0; m <= size; m += 1) {
          const t = m / size;
          say(x + (u + (p - u) * t) * size, z + (v + (q - v) * t) * size, a + (b - a) * t);
        }
      });
    },
  );
  while (grid.next().done !== true) continue;

  it('covers all of it once', () => {
    expect(area).toBe(24 * 24);
  });

  it('has no crack where a large square meets a small one', () => {
    for (const heights of edges.values()) {
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1e-9);
    }
  });
});
