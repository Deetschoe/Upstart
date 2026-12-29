/**
 * Ferns at the feet of the trees. The city says which trees are near; round each of them a few
 * ferns grow, always the same ones, and they rise out of the ground as one comes up to them.
 */

import {
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type Object3D,
} from 'three';

import type { WorldHost } from '../runtime/world-layer.js';
import type { Step } from '../sights/scene.js';
import { Shape } from '../world/sf-furniture-shapes.js';
import { inThePark, MEADOWS, holds } from './park-plan.js';

type Corner = [number, number, number];

const MOST = 170;
const SEEN_M = 44;
/** Trees further than this are forgotten again. */
const KNOWN_M = 80;
const FRONDS = 9;
/** Looked over again after so many metres, or after so long. */
const MOVED_M = 2.5;
const LOOK_S = 0.4;

const chance = (x: number, z: number, n: number): number => {
  const wild = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
  return wild - Math.floor(wild);
};

function fern(): Shape {
  const shape = new Shape();
  for (let i = 0; i < FRONDS; i += 1) {
    const a = ((i + (i % 3) * 0.16) / FRONDS) * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const long = 0.72 + (i % 4) * 0.12;
    const up = 0.62 - (i % 3) * 0.14;
    const wide = 0.13;
    const at = (out: number, high: number, side: number): Corner => [
      s * out + c * side,
      high,
      c * out - s * side,
    ];
    const [root, tip] = [at(0.03, 0, 0), at(long, up * 0.62, 0)];
    const [left, right] = [at(long * 0.52, up * 0.86, wide), at(long * 0.52, up * 0.86, -wide)];
    const rib = at(long * 0.52, up, 0);
    const [light, dark] = i % 2 === 0 ? [0x6f9440, 0x54783a] : [0x608a3c, 0x4a6d35];
    shape.triangle([root, left, rib], light, 0.35);
    shape.triangle([left, tip, rib], light, 0.6);
    shape.triangle([root, rib, right], dark, 0.35);
    shape.triangle([rib, tip, right], dark, 0.6);
  }
  return shape;
}

export interface Ferns {
  readonly mesh: InstancedMesh;
  step(now: Readonly<Step>): void;
  dispose(): void;
}

export function createFerns(host: WorldHost): Ferns {
  const mesh = new InstancedMesh(fern().build('sway'), host.materials.get('props'), MOST);
  mesh.name = 'park-ferns';
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  // They are all round the player, and a sphere round them would always be in view.
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  const trees = new Map<string, readonly [x: number, z: number]>();
  let sources: readonly Object3D[] = [];
  let [lastX, lastZ, waitS] = [Infinity, 0, 0];
  const matrix = new Matrix4();
  const at = new Vector3();
  const turn = new Quaternion();
  const size = new Vector3();
  const up = new Vector3(0, 1, 0);

  function learn(now: Readonly<Step>): boolean {
    if (sources.length === 0)
      sources = ['sf-trees', 'sf-cypresses'].flatMap((name) => host.scene.getObjectByName(name) ?? []); // prettier-ignore
    const known = trees.size;
    for (const source of sources) {
      if (!(source instanceof InstancedMesh)) continue;
      const { array } = source.instanceMatrix;
      for (let i = 0; i < source.count; i += 1) {
        const [x, z] = [array[i * 16 + 12]!, array[i * 16 + 14]!];
        if (Math.hypot(x - now.x, z - now.z) > KNOWN_M - 20 || !inThePark(x, z)) continue;
        const key = `${x.toFixed(1)},${z.toFixed(1)}`;
        if (!trees.has(key) && !MEADOWS.some((ring) => holds(ring, x, z))) trees.set(key, [x, z]);
      }
    }
    for (const [key, [x, z]] of trees)
      if (Math.hypot(x - now.x, z - now.z) > KNOWN_M) trees.delete(key);
    return trees.size !== known;
  }

  function plant(now: Readonly<Step>): void {
    let count = 0;
    for (const [x, z] of trees.values()) {
      const toTree = Math.hypot(x - now.x, z - now.z);
      if (toTree > SEEN_M) continue;
      const grown = Math.min(1, (SEEN_M - toTree) / 14);
      const many = Math.floor(chance(x, z, 1) * 4.4);
      for (let n = 0; n < many && count < MOST; n += 1) {
        const a = chance(x, z, n * 3 + 2) * Math.PI * 2;
        const r = 0.55 + chance(x, z, n * 3 + 3) * 1.5;
        const [px, pz] = [x + Math.sin(a) * r, z + Math.cos(a) * r];
        const big = (0.75 + chance(x, z, n * 3 + 4) * 0.75) * grown;
        matrix.compose(at.set(px, host.groundAt(px, pz) - 0.04, pz), turn.setFromAxisAngle(up, a * 5), size.setScalar(big)); // prettier-ignore
        mesh.setMatrixAt(count, matrix);
        count += 1;
      }
    }
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = count > 0;
  }

  return {
    mesh,
    step(now): void {
      waitS -= now.deltaS;
      const hasMoved = Math.hypot(now.x - lastX, now.z - lastZ) > MOVED_M;
      if (!hasMoved && waitS > 0) return;
      waitS = LOOK_S;
      const isNew = learn(now);
      if (!hasMoved && !isNew) return;
      [lastX, lastZ] = [now.x, now.z];
      plant(now);
    },
    dispose(): void {
      mesh.geometry.dispose();
      mesh.dispose();
    },
  };
}
