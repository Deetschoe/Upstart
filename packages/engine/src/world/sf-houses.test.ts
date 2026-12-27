import { ShapeUtils, Vector2 } from 'three';
import { describe, expect, it } from 'vitest';

import { simplifyHouses, simplifyRing, type SfPrisms } from './sf-houses.js';

type Point = readonly [number, number];

/** A footprint pushed up the way the model does it: a level roof and a wall under each edge. */
function house(outline: readonly Point[], foot: number, top: number) {
  const local: number[] = [];
  const indices: number[] = [];
  const put = (x: number, y: number, z: number): number => local.push(x, y, z) / 3 - 1;
  const roof = outline.map(([x, y]) => put(x, y, top));
  const faces = ShapeUtils.triangulateShape(
    outline.map(([x, y]) => new Vector2(x, y)),
    [],
  );
  for (const face of faces) {
    indices.push(...face.map((corner) => roof[corner]!));
  }
  outline.forEach(([x, y], index) => {
    const [toX, toY] = outline[(index + 1) % outline.length]!;
    const [a, b, c, d] = [
      put(x, y, foot),
      put(toX, toY, foot),
      put(toX, toY, top),
      put(x, y, top),
    ] as const;
    indices.push(a, b, c, a, c, d);
  });
  return { indices, local };
}

function spans({ positions }: SfPrisms, axis: number): [number, number] {
  const values = positions.filter((_, index) => index % 3 === axis);
  return [Math.min(...values), Math.max(...values)];
}

/** Six times the volume the triangles close in: right only if every face points outwards. */
function volume({ positions, indices }: SfPrisms): number {
  const at = (vertex: number, axis: number): number => positions[vertex * 3 + axis]!;
  let sum = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
    sum +=
      at(a, 0) * (at(b, 1) * at(c, 2) - at(b, 2) * at(c, 1)) -
      at(a, 1) * (at(b, 0) * at(c, 2) - at(b, 2) * at(c, 0)) +
      at(a, 2) * (at(b, 0) * at(c, 1) - at(b, 1) * at(c, 0));
  }
  return sum / 6;
}

/** Ten by twenty metres, with a bay window half a metre deep on the front. */
const WITH_BAY: readonly Point[] = [
  [0, 0],
  [3, 0],
  [3.5, -0.5],
  [6, -0.5],
  [6.5, 0],
  [10, 0],
  [10, 20],
  [0, 20],
];

describe('simplifyRing', () => {
  it('drops what is within the error and keeps what is not', () => {
    const ring = WITH_BAY.map(([x, y]) => ({ x, y }));
    expect(simplifyRing(ring, 2)).toHaveLength(4);
    expect(simplifyRing(ring, 0.1)).toHaveLength(8);
  });
});

describe('simplifyHouses', () => {
  it('leaves an upright closed box of the same height when a bay window goes', () => {
    const { indices, local } = house(WITH_BAY, -3, 9);
    const box = simplifyHouses(indices, local, 2, 25);
    // Two triangles of roof and two for each of four walls.
    expect(box.indices).toHaveLength(30);
    expect(spans(box, 2)).toEqual([-3, 9]);
    expect(spans(box, 0)).toEqual([0, 10]);
    // No floor, so the volume is measured from the origin's level: the roof's share is enough to
    // tell that the roof faces up and the walls face out.
    expect(volume(box)).toBeGreaterThan(0);
    for (let i = 0; i < box.normals.length; i += 3) {
      expect(Math.hypot(...box.normals.slice(i, i + 3))).toBeCloseTo(1);
    }
  });

  it('leaves out a shed and keeps the house beside it', () => {
    const shed: Point[] = [
      [30, 0],
      [32, 0],
      [32, 2],
      [30, 2],
    ];
    const [a, b] = [house(WITH_BAY, 0, 9), house(shed, 0, 3)];
    const start = a.local.length / 3;
    const both = simplifyHouses(
      [...a.indices, ...b.indices.map((index) => index + start)],
      [...a.local, ...b.local],
      2,
      25,
    );
    expect(spans(both, 0)[1]).toBe(10);
  });
});
