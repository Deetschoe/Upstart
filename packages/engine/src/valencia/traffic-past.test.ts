import { describe, expect, it } from 'vitest';

import { toWorld } from '../district/plan.js';
import { districtRoads } from '../district/roads.js';
import { createDrive, type Obstacle } from '../traffic/driving.js';
import { createLaneGraph } from '../traffic/lanes.js';
import { withRoadLines } from '../traffic/streets.js';

import { CONES } from './scope-shapes.js';
import { AT, CONE_M, HIM, RULES } from './stargazer.js';

const STANDING = [
  HIM,
  RULES.eye,
  RULES.marvel,
  ...RULES.talk,
  ...[0, 1, 2, 3, 4, 5].map((n) => ({ u: 0.1, v: RULES.first.v - n * RULES.stepM })),
];

describe('the traffic on Valencia Street, past the telescope', () => {
  const graph = createLaneGraph(
    withRoadLines({ junctions: [], streets: [] }, districtRoads(), () => 0),
  );
  const thing = (u: number, v: number, radiusM: number, kind: Obstacle['kind']): Obstacle => {
    const [x, z] = toWorld(u, v);
    return { x, z, radiusM, vx: 0, vz: 0, kind, blocking: null };
  };
  const obstacles = [
    ...CONES.map(([u, v]) => thing(u, AT.v + v, CONE_M, 'parked')),
    ...STANDING.map(({ u, v }) => thing(u, v, 0.3, 'person')),
  ];

  it.each([
    ['waymore', 1],
    ['waymore', -1],
    ['van', 1],
    ['truck', 1],
    ['truck', -1],
  ] as const)('lets a %s by without touching anybody (%i)', (kind, way) => {
    const [x, z] = toWorld(way * -1.75, 630);
    const [, downZ] = toWorld(0, 700);
    const [, upZ] = toWorld(0, 560);
    const lane = graph.lanes.find((one) => {
      const [x0, x1] = [one.xs[0] ?? 0, one.xs.at(-1) ?? 0];
      const [z0, z1] = [one.zs[0] ?? 0, one.zs.at(-1) ?? 0];
      return Math.abs((x0 + x1) / 2 - x) < 12 && z0 < z === way > 0 && z1 > z === way > 0 &&
        Math.min(z0, z1) > upZ && Math.max(z0, z1) > downZ && Math.abs(z1 - z0) > 100; // prettier-ignore
    });
    if (lane === undefined) throw new Error('No lane there.');
    const drive = createDrive(graph, () => 0.5);
    const car = drive.add(kind, lane, 4, 1);
    let nearest = Infinity;
    let tookS = 0;
    for (; tookS < 90 && !car.done && car.path === lane; tookS += 1 / 30) {
      drive.step(1 / 30, tookS, obstacles);
      if (car.path !== lane || lane.lengthM - car.s < 12) break;
      const [fx, fz] = [Math.sin(car.headingRad), Math.cos(car.headingRad)];
      for (const { x: ox, z: oz, radiusM } of obstacles) {
        const along = (ox - car.x) * fx + (oz - car.z) * fz;
        const across = Math.abs((oz - car.z) * fx - (ox - car.x) * fz);
        if (Math.abs(along) > car.spec.lengthM / 2) continue;
        nearest = Math.min(nearest, across - car.spec.widthM / 2 - radiusM);
      }
    }
    expect(nearest).toBeGreaterThan(0.1);
    expect(tookS).toBeLessThan(40);
  });
});
