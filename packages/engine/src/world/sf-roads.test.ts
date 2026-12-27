import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';

import { FLAG_CM, layRoads, ROAD_FLAG, turnOver } from './sf-roads.js';
import type { Way } from './sf-ways.js';

function mesh(positions: number[], index: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const way = (fromX: number, toX: number, kind: Way['kind'] = 'street'): Way => ({
  kind,
  oneWay: false,
  lanes: 0,
  level: 0,
  points: [
    { x: fromX, y: 0 },
    { x: toX, y: 0 },
  ],
});

const height = (x: number): number => 60 - Math.abs(x) * 0.2;

/** A ridge along `y`, six hundred across: a street has to be 400 m long to be worth drawing. */
const ridge = (): BufferGeometry =>
  mesh(
    [-300, -100, 0, 0, -100, 60, 300, -100, 0, -300, 100, 0, 0, 100, 60, 300, 100, 0],
    [0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4],
  );

/** A wall standing along `x` at a given `y`. */
const wallAt = (y: number): BufferGeometry =>
  mesh([-290, y, 0, 290, y, 0, 290, y, 90, -290, y, 90], [0, 1, 2, 0, 2, 3]);

/** Far enough off for the widest street there is, and near enough that it is not a park. */
const HOUSES = [wallAt(16), wallAt(-16)];

function widthOf(geometry: BufferGeometry): number {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  return max.y - min.y;
}

describe('layRoads', () => {
  it('lays a street once, on the ground, facing up', () => {
    const { roads, paths } = layRoads([way(-260, 260)], ridge(), HOUSES, 1);
    const position = roads.getAttribute('position');
    // With room to spare it is as wide as a street gets, with a pavement down each side.
    expect(Math.abs(widthOf(roads) - 12.8)).toBeLessThan(0.3);
    expect(paths.getAttribute('position').count).toBe(position.count * 2);
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      const above = position.getZ(vertex) - height(position.getX(vertex));
      expect(above).toBeGreaterThan(0);
      expect(above).toBeLessThan(0.2);
    }
    roads.computeVertexNormals();
    const normal = roads.getAttribute('normal');
    for (let vertex = 0; vertex < normal.count; vertex += 1) {
      expect(normal.getZ(vertex)).toBeGreaterThan(0.9);
    }
    // Two even slopes and the ridge between them, and each slope's own diagonal.
    expect(roads.getIndex()?.count).toBeLessThanOrEqual(16 * 3);
  });

  it('lies on the land everywhere, whichever way the land bends under it', () => {
    // Two slopes that meet in a ridge running across the street at an angle.
    const land = mesh(
      [-300, -100, 0, -40, -100, 40, 300, -100, 0, -300, 100, 0, 40, 100, 40, 300, 100, 0],
      [0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4],
    );
    const { roads } = layRoads([way(-260, 260)], land, HOUSES, 1);
    const ray = new Raycaster();
    const down = new Vector3(0, 0, -1);
    const [ground, tar] = [land, roads].map(
      (geometry) => new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide })),
    );
    for (let x = -250; x <= 250; x += 0.7) {
      for (const y of [-6, -3, 0, 3, 6]) {
        ray.set(new Vector3(x, y, 200), down);
        const [below] = ray.intersectObject(ground!);
        const [above] = ray.intersectObject(tar!);
        expect(below!.distance - above!.distance).toBeCloseTo(0.14, 3);
      }
    }
  });

  it('tells the shader how far each fragment is from the middle and from the junction', () => {
    const { roads, paths } = layRoads([way(-260, 260)], ridge(), HOUSES, 1);
    const mark = roads.getAttribute('facade');
    const across = new Set<number>();
    for (let vertex = 0; vertex < mark.count; vertex += 1) {
      across.add(mark.getX(vertex) / 100 - 100);
      // Neither end meets anything, and whole numbers have to survive the trip through 16 bits.
      expect(mark.getY(vertex)).toBeGreaterThan(200 * 100);
      expect(mark.getW(vertex)).toBe(640);
    }
    expect([...across].sort((a, b) => a - b).map((value) => value.toFixed(1))).toEqual([
      '-6.4',
      '6.4',
    ]);
    const kerb = paths.getAttribute('facade');
    expect(kerb.getW(0) % FLAG_CM).toBe(640);
    expect(Math.floor(kerb.getW(0) / FLAG_CM)).toBe(ROAD_FLAG.kerbside);
  });

  it('draws a path as a path, however much room there is', () => {
    const { roads, paths } = layRoads([way(-260, 260, 'path')], ridge(), HOUSES, 1);
    expect(roads.getAttribute('position').count).toBe(0);
    expect(widthOf(paths)).toBeLessThan(3);
  });

  it('draws a street as a street, however little', () => {
    const { roads } = layRoads([way(-260, 260)], ridge(), [wallAt(5), wallAt(-5)], 1);
    expect(widthOf(roads)).toBeGreaterThan(5);
    expect(widthOf(roads)).toBeLessThan(10);
  });
});

describe('where one street forks from another', () => {
  const fork: readonly Way[] = [
    way(-280, 0),
    way(0, 280),
    {
      ...way(0, 280),
      points: [
        { x: 0, y: 0 },
        { x: 280, y: 40 },
      ],
    },
  ];

  it('covers the kerbs that lie on the tar of the other', () => {
    const { roads, plan } = layRoads(fork, ridge(), [wallAt(70), wallAt(-70)], 1);
    expect(plan.streets).toHaveLength(3);
    const tar = new Mesh(roads, new MeshBasicMaterial({ side: DoubleSide }));
    const mark = roads.getAttribute('facade');
    const ray = new Raycaster();
    // The kerb, and as far past it as someone standing across the street sees in under the edge.
    const probesM = [0.4, -0.1, -1];
    let lowest = Infinity;
    const covered = probesM.map(() => 0);
    for (const street of plan.streets.slice(1)) {
      const [from, to] = [street.points[0]!, street.points.at(-1)!];
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
      const inner = uy > 0 ? -1 : 1;
      for (let along = 10; along < 40; along += 1) {
        probesM.forEach((beyond, probe) => {
          const across = inner * (street.halfM + beyond);
          const [x, y] = [from.x + ux * along - uy * across, from.y + uy * along + ux * across];
          ray.set(new Vector3(x, y, 200), new Vector3(0, 0, -1));
          const [top, next] = ray.intersectObject(tar);
          lowest = Math.min(lowest, next!.distance - top!.distance);
          covered[probe]! += mark.getW(top!.face!.a) % FLAG_CM === 400 ? 1 : 0;
        });
      }
    }
    expect(covered).toEqual([60, 60, 60]);
    // Any closer, and rounded for the file they flicker through each other.
    expect(lowest).toBeGreaterThan(0.025);
  });
});

describe('turnOver', () => {
  it('turns both the winding and the normals', () => {
    const geometry = mesh([0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 1, 2]);
    turnOver(geometry);
    expect(geometry.getAttribute('normal').getZ(0)).toBe(-1);
    geometry.computeVertexNormals();
    expect(geometry.getAttribute('normal').getZ(0)).toBe(-1);
  });
});
