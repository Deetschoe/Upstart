import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { settleLand } from './sf-land.js';

const POINTS = 15;
const STEP_M = 100;
const FLOOR_M = -80;

function mesh(positions: readonly number[], index: readonly number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex([...index]);
  geometry.computeVertexNormals();
  return geometry;
}

/** An even grid from the origin, with one corner of the slab's floor under it. */
function land(heightAt: (col: number, row: number) => number): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (let row = 0; row < POINTS; row += 1) {
    for (let col = 0; col < POINTS; col += 1) {
      positions.push(col * STEP_M, row * STEP_M, heightAt(col, row));
      if (col > 0 && row > 0) {
        const at = row * POINTS + col;
        const [west, south, corner] = [at - 1, at - POINTS, at - POINTS - 1];
        index.push(corner, south, at, corner, at, west);
      }
    }
  }
  positions.push(0, 0, FLOOR_M);
  return mesh(positions, index);
}

/** Four walls whose feet are on the ground, under a level top. */
function tower(
  x: number,
  y: number,
  tallM: number,
  groundAt: (x: number, y: number) => number,
): BufferGeometry {
  const corners = [
    [x - 10, y - 10],
    [x + 10, y - 10],
    [x + 10, y + 10],
    [x - 10, y + 10],
  ] as const;
  const top = Math.min(...corners.map(([east, north]) => groundAt(east, north))) + tallM;
  return mesh(
    corners.flatMap(([east, north]) => [east, north, groundAt(east, north), east, north, top]),
    [0, 2, 3, 0, 3, 1, 2, 4, 5, 2, 5, 3, 4, 6, 7, 4, 7, 5, 6, 0, 1, 6, 1, 7],
  );
}

/** The survey has a roof at the one point in the middle. */
const DUNE = 7;
const dune = (col: number, row: number): number => (col === DUNE && row === DUNE ? 120 : 10);

/** The land between the points: every square is cut from its south-west corner to its north-east. */
function duneAt(x: number, y: number): number {
  const [east, north] = [x - DUNE * STEP_M, y - DUNE * STEP_M];
  const away =
    east * north > 0 ? Math.max(Math.abs(east), Math.abs(north)) : Math.abs(east) + Math.abs(north);
  return Math.max(10, 120 - away * 1.1);
}

/** One on the dune and one on every point beside it. */
function towersRound(tallM: number): BufferGeometry[] {
  return [-1, 0, 1].flatMap((right) =>
    [-1, 0, 1].map((up) => tower((DUNE + right) * STEP_M, (DUNE + up) * STEP_M, tallM, duneAt)),
  );
}

const heightOf = (terrain: BufferGeometry, col: number, row: number): number =>
  terrain.getAttribute('position').getZ(row * POINTS + col);

describe('settleLand', () => {
  it('takes a roof out of the land downtown', () => {
    const terrain = land(dune);
    expect(settleLand(terrain, towersRound(100))).toBe(1);
    expect(heightOf(terrain, DUNE, DUNE)).toBeLessThan(11);
    expect(heightOf(terrain, DUNE - 1, DUNE)).toBe(10);
    expect(terrain.getAttribute('normal').getZ(DUNE * POINTS + DUNE - 1)).toBeGreaterThan(0.99);
    // The floor is not land.
    expect(terrain.getAttribute('position').getZ(POINTS * POINTS)).toBe(FLOOR_M);
  });

  it('takes the buildings down with it, as tall as they were', () => {
    const towers = towersRound(100);
    settleLand(land(dune), towers);
    for (const { attributes } of towers) {
      const heights = Array.from({ length: 8 }, (_, vertex) =>
        attributes['position']!.getZ(vertex),
      );
      expect(Math.min(...heights)).toBeGreaterThan(9.9);
      expect(Math.min(...heights)).toBeLessThan(11);
      // The top was measured from the lowest of the ground under it, and is still.
      expect(Math.max(...heights)).toBeGreaterThan(105);
      expect(Math.max(...heights)).toBeLessThan(112);
    }
  });

  it('leaves a hill with houses on it alone', () => {
    const hill = land(dune);
    expect(settleLand(hill, towersRound(12))).toBe(0);
    expect(heightOf(hill, DUNE, DUNE)).toBe(120);
  });

  it('takes the roof of a tower that stands alone out of a hill, under two points of it', () => {
    const pair = (col: number, row: number): number =>
      row === DUNE && (col === DUNE || col === DUNE + 1) ? 120 - (col - DUNE) * 15 : 40 + col * 2;
    const hill = land(pair);
    const alone = tower(DUNE * STEP_M, DUNE * STEP_M, 60, () => 120);
    expect(settleLand(hill, [alone])).toBe(2);
    expect(heightOf(hill, DUNE, DUNE)).toBeLessThan(60);
    expect(heightOf(hill, DUNE + 1, DUNE)).toBeLessThan(60);
    // What is beside them was right, and nothing there has moved.
    expect(heightOf(hill, DUNE - 1, DUNE)).toBe(52);
  });

  it('leaves an even slope alone, towers or not', () => {
    expect(
      settleLand(
        land((col) => 10 + col * 8),
        towersRound(100),
      ),
    ).toBe(0);
  });
});
