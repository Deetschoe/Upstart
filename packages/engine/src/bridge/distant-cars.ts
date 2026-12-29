/**
 * The cars that are too far off for the traffic to know about: it keeps the streets full for two
 * hundred metres round the player (`traffic/`), and from the walk one sees the whole bridge. They
 * hold their lanes and their distance, and give way to the real ones when those come up.
 */

import { Color, DynamicDrawUsage, InstancedMesh, Matrix4, type Material } from 'three';

import { ROAD_S, headingAt, on, wayAt } from './bridge-plan.js';
import { Steel, type Point, type SteelWork } from './steel.js';

const COUNT = 46;
/** Where the traffic's own begin and end. */
const REAL_M = 206;
/** From the middle of the three that go the same way, the one on the left first. */
const LANES = Object.freeze([-3.05, 0, 3.05]);
const PAINTS = Object.freeze([0xf2f2ef, 0xd9dcdf, 0x9aa2aa, 0x4a5058, 0x33547c, 0xb0403a, 0xe9e4d6, 0x6d7f73]); // prettier-ignore

function oneCar(): SteelWork {
  const steel = new Steel();
  const ring = (w: number, y: number, back: number, front: number): Point[] => [[-w, y, front], [w, y, front], [w, y, back], [-w, y, back]]; // prettier-ignore
  steel.walls(ring(0.92, 0.32, -2.2, 2.25), ring(0.92, 0.92, -2.25, 2.2), 0xffffff);
  steel.lid(ring(0.92, 0.92, -2.25, 2.2), 0xffffff);
  steel.walls(ring(0.84, 0.92, -1.7, 1.2), ring(0.68, 1.46, -1.2, 0.4), 0x3a444e);
  steel.lid(ring(0.68, 1.46, -1.2, 0.4), 0xffffff);
  for (const x of [-0.62, 0.62]) {
    steel.quad([x - 0.22, 0.58, 2.27], [x + 0.22, 0.58, 2.27], [x + 0.22, 0.8, 2.25], [x - 0.22, 0.8, 2.25], 0xfff3d6, 1.5); // prettier-ignore
    steel.quad([x + 0.22, 0.62, -2.27], [x - 0.22, 0.62, -2.27], [x - 0.22, 0.82, -2.27], [x + 0.22, 0.82, -2.27], 0xe02a1c, 1); // prettier-ignore
  }
  return steel.build();
}

export interface DistantCars {
  readonly mesh: InstancedMesh;
  readonly triangles: number;
  light(glow: number): void;
  /** `s` is where on the bridge the player is, and `awayM` how far from the middle of the road. */
  step(deltaS: number, s: number, awayM: number): void;
}

export function createDistantCars(material: Material): DistantCars {
  const work = oneCar();
  const mesh = new InstancedMesh(work.geometry, material, COUNT);
  mesh.name = 'bridge-distant-cars';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  const long = ROAD_S.to - ROAD_S.from;
  const paint = new Color();
  const cars = Array.from({ length: COUNT }, (_, n) => {
    mesh.setColorAt(n, paint.setHex(PAINTS[(n * 5 + 2) % PAINTS.length] ?? 0));
    const way: 1 | -1 = n % 2 === 0 ? 1 : -1;
    const lane = Math.floor(n / 2) % 3;
    return {
      way,
      off: (LANES[lane] ?? 0) * way,
      // The left lane is the quick one, and nobody in a lane ever catches up with the next.
      mps: 21.5 - lane * 2.2,
      s: ROAD_S.from + (((n * 0.618034) % 1) * 0.6 + (n / COUNT) * 0.4) * long,
    };
  });
  const matrix = new Matrix4();
  return {
    mesh,
    triangles: work.triangles * COUNT,
    light: work.light,
    step(deltaS, s, awayM): void {
      cars.forEach((car, n) => {
        car.s += car.way * car.mps * deltaS;
        if (car.s > ROAD_S.to) car.s -= long;
        if (car.s < ROAD_S.from) car.s += long;
        const isReal = Math.hypot(car.s - s, awayM) < REAL_M;
        if (isReal) matrix.makeScale(0, 0, 0);
        else {
          const [x, y, z] = on(car.s, wayAt(car.s, car.way) + car.off, 0.02);
          matrix.makeRotationY(headingAt(car.s) + (car.way < 0 ? Math.PI : 0)).setPosition(x, y, z);
        }
        mesh.setMatrixAt(n, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
