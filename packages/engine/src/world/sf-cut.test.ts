import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { SF_SURFACE } from '../render/sf-shader.js';
import { cutLand, FAR_SLACK, groundWalls, sinkWalls, takeApart, type Square } from './sf-cut.js';
import { mapLand } from './sf-land-map.js';
import type { LandShape } from './sf-land-use.js';
import { surveyOf } from './sf-land.js';
import type { MapPoint } from './sf-streets.js';

const POINTS = 5;
const STEP_M = 25;
const SIZE_M = (POINTS - 1) * STEP_M;

function land(heightAt: (x: number, y: number) => number): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (let row = 0; row < POINTS; row += 1) {
    for (let col = 0; col < POINTS; col += 1) {
      positions.push(col * STEP_M, row * STEP_M, heightAt(col * STEP_M, row * STEP_M));
      if (col > 0 && row > 0) {
        const at = row * POINTS + col;
        index.push(at - POINTS - 1, at - POINTS, at, at - POINTS - 1, at, at - 1);
      }
    }
  }
  positions.push(0, 0, -80);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const box = (x: number, y: number, wide: number, tall: number): MapPoint[] => [
  { x, y },
  { x: x + wide, y },
  { x: x + wide, y: y + tall },
  { x, y: y + tall },
];
const circle = (x: number, y: number, radius: number): MapPoint[] =>
  Array.from({ length: 24 }, (_, i) => ({
    x: x + Math.cos((i * Math.PI) / 12) * radius,
    y: y + Math.sin((i * Math.PI) / 12) * radius,
  }));
const SHAPES: readonly LandShape[] = [
  { kind: 'water', detail: 0, rings: [box(60, 0, 40, 100)] },
  { kind: 'grass', detail: 0, rings: [circle(30, 40, 22), circle(30, 40, 9)] },
  { kind: 'pier', detail: 0, rings: [box(50, 70, 35, 9)] },
  { kind: 'parking', detail: 0, rings: [box(4, 70, 30, 21)] },
];

interface Triangle {
  readonly kind: number;
  readonly corners: readonly Vector3[];
  readonly normal: Vector3;
  readonly up: number;
}

function cut(heightAt: (x: number, y: number) => number, slack?: number): readonly Triangle[] {
  const terrain = land(heightAt);
  const survey = surveyOf(terrain)!;
  const geometry = cutLand(terrain, survey, mapLand(survey, SHAPES, 1), 1, slack);
  const position = geometry.getAttribute('position');
  const surface = geometry.getAttribute('surface');
  const light = geometry.getAttribute('normal');
  return Array.from({ length: position.count / 3 }, (_, i) => {
    const corners = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i * 3 + k));
    const [a, b, c] = corners as [Vector3, Vector3, Vector3];
    return {
      kind: surface.getX(i * 3),
      corners,
      normal: new Vector3().fromBufferAttribute(light, i * 3),
      up: ((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2,
    };
  });
}

const hill = (x: number, y: number): number => 2 + ((x * 7 + y * 3) % 11) / 4;

describe('cutLand', () => {
  it.each([
    ['up close', undefined],
    ['from far away', FAR_SLACK],
  ])('covers all of the land once, %s', (_, slack) => {
    const flat = cut(hill, slack).filter(({ up }) => up !== 0);
    expect(flat.every(({ up }) => up > 0)).toBe(true);
    // Area alone would let a gap here pay for an overlap there.
    let [bare, twice, all] = [0, 0, 0];
    for (let x = 0.37; x < SIZE_M; x += 1.13) {
      for (let y = 0.41; y < SIZE_M; y += 1.17) {
        const over = flat.filter(({ corners: [a, b, c] }) => {
          const side = (from: Vector3, to: Vector3): number =>
            (to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x);
          return side(a!, b!) > 0 && side(b!, c!) > 0 && side(c!, a!) > 0;
        }).length;
        all += 1;
        bare += over === 0 ? 1 : 0;
        twice += over > 1 ? 1 : 0;
      }
    }
    expect(all).toBeGreaterThan(7000);
    expect(bare).toBe(0);
    expect(twice).toBe(0);
  });

  it('gives each piece its kind, with the grass left out of the hole in it', () => {
    const triangles = cut(hill);
    const areaOf = (kind: number): number =>
      triangles.filter((one) => one.kind === kind).reduce((sum, { up }) => sum + up, 0);
    expect(areaOf(SF_SURFACE.grass)).toBeCloseTo(Math.PI * (22 ** 2 - 9 ** 2), -2);
    expect(areaOf(SF_SURFACE.pier)).toBeGreaterThan(25 * 9 * 0.9);
    expect(areaOf(SF_SURFACE.pier)).toBeLessThan(25 * 9 * 1.1);
    expect(areaOf(SF_SURFACE.parking)).toBeGreaterThan(30 * 21 * 0.9);
  });

  it('leaves no corner of one piece halfway along the edge of another', () => {
    // Water is not folded as the land is, and a quay stands between the two.
    const triangles = cut(hill).filter(
      ({ up, corners }) => up > 0 && corners.some(({ z }) => z !== 0),
    );
    const points = new Map<string, Vector3>();
    for (const { corners } of triangles) {
      for (const corner of corners) {
        points.set(`${corner.x.toFixed(3)} ${corner.y.toFixed(3)}`, corner);
      }
    }

    const loose = triangles.flatMap(({ corners }) =>
      corners.flatMap((from, i) => {
        const to = corners[(i + 1) % 3]!;
        const run = Math.hypot(to.x - from.x, to.y - from.y);
        return [...points.values()].filter((point) => {
          const along =
            ((point.x - from.x) * (to.x - from.x) + (point.y - from.y) * (to.y - from.y)) / run;
          const off =
            ((point.x - from.x) * (to.y - from.y) - (point.y - from.y) * (to.x - from.x)) / run;
          return along > 0.01 && along < run - 0.01 && Math.abs(off) < 1e-4;
        });
      }),
    );
    expect(loose).toEqual([]);
  });

  it('puts the water at the height of the sea, with a wall down to it that looks at it', () => {
    const triangles = cut(() => 3);
    const wet = triangles.filter(
      ({ up, corners }) => up > 0 && corners.every(({ x, z }) => x >= 59 && z === 0),
    );
    expect(wet.reduce((sum, { up }) => sum + up, 0)).toBeGreaterThan(3500);
    const quays = triangles.filter(({ up }) => Math.abs(up) < 1e-6);
    expect(quays.length).toBeGreaterThan(8);
    for (const { corners, normal } of quays) {
      const [a, b, c] = corners as [Vector3, Vector3, Vector3];
      const face = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      expect(face.dot(normal)).toBeGreaterThan(0.99);
      expect(Math.min(a.z, b.z, c.z)).toBeLessThan(0);
    }
    // The long quay, south of the pier.
    const shore = quays.filter(({ corners }) => corners.every(({ x, y }) => x < 62 && y < 65));
    expect(shore.length).toBeGreaterThan(0);
    expect(shore.every(({ normal }) => normal.x > 0.9)).toBe(true);
  });
});

describe('takeApart', () => {
  /** Patches as ragged as any in the city, always the same ones. */
  const ragged: Square = {
    cols: 24,
    rows: 24,
    at: (col, row) =>
      Math.floor(
        2 +
          1.9 * Math.sin(col * 0.45 + Math.cos(row * 0.3) * 2) * Math.cos(row * 0.38 + col * 0.11),
      ),
  };

  it.each([1.05, FAR_SLACK])('loses no ground when lines may move by %d cells', (slack) => {
    const { pieces } = takeApart(ragged, () => false, slack);
    const area = pieces
      .flatMap(({ triangles }) => triangles)
      .reduce(
        (sum, [a, b, c]) => sum + ((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2,
        0,
      );
    expect(area).toBeCloseTo(24 * 24);
  });

  it('leaves no hole where a line made plain would cross the one beside it', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      /** Strips a cell or two wide side by side, as a kerb runs along a car park. */
      const strips: Square = {
        cols: 30,
        rows: 30,
        at: (col, row) =>
          Math.floor((col + 5 * Math.sin(row * 0.31 + seed) + 3 * Math.cos(col * 0.4 + seed)) / 2.2) & 3, // prettier-ignore
      };
      const { pieces } = takeApart(strips, () => false, FAR_SLACK);
      const area = pieces
        .flatMap(({ triangles }) => triangles)
        .reduce(
          (sum, [a, b, c]) => sum + ((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2,
          0,
        );
      expect(Math.abs(area - 900)).toBeLessThan(0.1);
      const isUnder = (x: number, y: number): boolean =>
        pieces.some(({ triangles }) =>
          triangles.some((corners) =>
            corners.every((a, i) => {
              const b = corners[(i + 1) % 3]!;
              return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) > -1e-6;
            }),
          ),
        );
      for (let i = 0; i < 900; i += 1)
        expect(isUnder((i % 30) + 0.5, Math.floor(i / 30) + 0.5)).toBe(true);
    }
  });
});

describe('sinkWalls', () => {
  it('lets down the feet of what stands in the water, and nothing else', () => {
    const terrain = land(() => 2);
    const survey = surveyOf(terrain)!;
    const map = mapLand(survey, SHAPES, 1);
    const wall = (x: number): number[] => [x, 20, 2, x, 30, 2, x, 30, 9];
    const building = new BufferGeometry();
    building.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([...wall(80), ...wall(20)]), 3),
    );
    building.setIndex([0, 1, 2, 3, 4, 5]);
    sinkWalls([building], map, 1);
    const position = building.getAttribute('position');
    const heights = Array.from({ length: 6 }, (_, vertex) => position.getZ(vertex));
    expect(heights.slice(0, 2).every((z) => z < 0)).toBe(true);
    expect(heights.slice(2)).toEqual([9, 2, 2, 9]);
  });
});

describe('groundWalls', () => {
  it('lets a wall that ends in the air down into the hill, all of it alike', () => {
    const survey = surveyOf(land((x) => x / 10))!;
    const wall = (y: number, foot: number): number[] =>
      [20, y, foot, 60, y, foot, 60, y, 20, 20, y, foot, 60, y, 20, 20, y, 20]; // prettier-ignore
    const building = new BufferGeometry();
    building.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([...wall(20, 5), ...wall(40, 1)]), 3),
    );
    building.setIndex(Array.from({ length: 12 }, (_, vertex) => vertex));
    groundWalls([building], survey, 1);
    const position = building.getAttribute('position');
    const feet = [0, 1, 3].map((vertex) => position.getZ(vertex));
    expect(new Set(feet).size).toBe(1);
    expect(feet[0]).toBeLessThan(2);
    expect(feet[0]).toBeGreaterThan(1);
    expect(position.getZ(2)).toBe(20);
    // The other one goes into the ground at both ends already.
    expect(position.getZ(6)).toBe(1);
  });
});
