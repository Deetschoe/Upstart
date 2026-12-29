/**
 * Steam: off a stack of baskets, a tray that just came out, a lid somebody lifts. Soft discs that
 * face the camera, rise, spread and are gone. One mesh and one draw for a whole room of it.
 */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector3, type Camera, type Material } from 'three'; // prettier-ignore

const PUFFS = 72;
const RIM = 7;
const CORNERS = RIM + 1;

interface Puff {
  x: number;
  y: number;
  z: number;
  /** Seconds it has been up, and how many it has. */
  ageS: number;
  lifeS: number;
  size: number;
  alpha: number;
  lean: number;
}

export interface Steam {
  readonly mesh: Mesh;
  /** @param size Of the puff when it leaves, in metres. */
  puff(x: number, y: number, z: number, size?: number, alpha?: number): void;
  step(deltaS: number, camera: Camera): void;
  dispose(): void;
}

export function createSteam(material: Material, name: string): Steam {
  const position = new BufferAttribute(new Float32Array(PUFFS * CORNERS * 3), 3);
  const colour = new BufferAttribute(new Float32Array(PUFFS * CORNERS * 4).fill(1), 4);
  const normal = new BufferAttribute(new Float32Array(PUFFS * CORNERS * 3), 3);
  position.setUsage(DynamicDrawUsage);
  colour.setUsage(DynamicDrawUsage);
  for (let n = 0; n < normal.count; n += 1) normal.setXYZ(n, 0, 1, 0);
  for (let n = 0; n < colour.count; n += 1) colour.setW(n, 0);
  const index: number[] = [];
  for (let n = 0; n < PUFFS; n += 1) {
    const centre = n * CORNERS;
    for (let k = 0; k < RIM; k += 1) {
      index.push(centre, centre + 1 + k, centre + 1 + ((k + 1) % RIM));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', colour);
  geometry.setAttribute('normal', normal);
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.frustumCulled = false;
  const puffs = Array.from({ length: PUFFS }, (): Puff => ({ x: 0, y: 0, z: 0, ageS: 1, lifeS: 0, size: 0, alpha: 0, lean: 0 })); // prettier-ignore
  const right = new Vector3();
  const up = new Vector3();
  let next = 0;

  return {
    mesh,
    puff(x, y, z, size = 0.06, alpha = 0.3): void {
      const one = puffs[next];
      if (one === undefined) return;
      next = (next + 1) % PUFFS;
      const off = (): number => (Math.random() - 0.5) * size;
      Object.assign(one, {
        x: x + off(),
        y,
        z: z + off(),
        ageS: 0,
        lifeS: 1.7 + Math.random() * 1.1,
        size,
        alpha,
        lean: Math.random() - 0.5,
      });
    },
    step(deltaS, camera): void {
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      puffs.forEach((one, n) => {
        const first = n * CORNERS;
        const wasOver = one.ageS >= one.lifeS;
        one.ageS += deltaS;
        if (one.ageS >= one.lifeS) {
          if (wasOver) return;
          // Seen by nobody until it is wanted again.
          for (let k = 0; k < CORNERS; k += 1) {
            position.setXYZ(first + k, one.x, one.y, one.z);
            colour.setW(first + k, 0);
          }
          return;
        }
        const t = one.ageS / one.lifeS;
        // Quick off the food and slower as it cools.
        const high = 0.62 * (1 - (1 - t) ** 1.8);
        const x = one.x + Math.sin(one.ageS * 2.1 + n) * 0.05 * t + one.lean * 0.14 * t;
        const y = one.y + high;
        const r = one.size * (0.7 + t * 2.4);
        position.setXYZ(first, x, y, one.z);
        colour.setW(first, one.alpha * Math.min(1, t * 6) * (1 - t) ** 1.4);
        for (let k = 0; k < RIM; k += 1) {
          const turn = (k / RIM) * Math.PI * 2 + one.lean * 3;
          const [c, s] = [Math.cos(turn) * r, Math.sin(turn) * r * 1.25];
          position.setXYZ(first + 1 + k, x + right.x * c + up.x * s, y + right.y * c + up.y * s, one.z + right.z * c + up.z * s); // prettier-ignore
        }
      });
      position.needsUpdate = true;
      colour.needsUpdate = true;
    },
    dispose(): void {
      geometry.dispose();
    },
  };
}
