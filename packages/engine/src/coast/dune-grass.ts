/**
 * Grass on the dunes. There are two miles of them and only so much grass: every tuft has a place
 * that comes again every so many metres, and stands at the one nearest to the player.
 */

import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, type Material } from 'three'; // prettier-ignore

import { DUNES_Z, shoreAt } from './coast-plan.js';
import { chance, mix } from './part.js';
import { roadX } from './park-road.js';
import { nearest } from './troupe.js';

const TUFTS = 1100;
const BLADES = 5;
/** Three corners a blade, seen from both sides. */
const EACH = BLADES * 6;
const ROUND_M = 220;
const A_FRAME = 70;

export interface DuneGrass {
  readonly mesh: Mesh;
  step(z: number): void;
}

export function createDuneGrass(
  paint: Material,
  groundAt: (x: number, z: number) => number,
): DuneGrass {
  const at = new Float32Array(TUFTS * EACH * 3);
  const ink = new Float32Array(TUFTS * EACH * 3);
  const [root, tip, straw] = [new Color(0x6d7a45), new Color(0xb9b878), new Color(0xd9c890)];
  const one = new Color();
  for (let n = 0; n < TUFTS; n += 1) {
    for (let c = 0; c < EACH; c += 1) {
      if (c % 3 === 1) one.copy(tip).lerp(straw, chance(n + c));
      else one.copy(root).lerp(tip, chance(n) * 0.35);
      one.toArray(ink, (n * EACH + c) * 3);
    }
  }
  const places = new BufferAttribute(at, 3).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', places);
  geometry.setAttribute('color', new BufferAttribute(ink, 3));
  const mesh = new Mesh(geometry, paint);
  mesh.name = 'coast-grass';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.receiveShadow = true;
  const stands = new Float32Array(TUFTS).fill(Number.NaN);
  let next = 0;

  function plant(n: number, z: number): void {
    stands[n] = z;
    const isPark = z > DUNES_Z.from - 10;
    const west = shoreAt(z) + 52;
    // North of the park only in patches before the wall.
    const east = isPark ? roadX(z) - 16 : west + 26;
    const x = mix(west, east, chance(n + 0.31) ** 0.8);
    const y = groundAt(x, z);
    const isBare = z < 640 || z > DUNES_Z.to - 6 || y < 3.6 || (!isPark && Math.sin(z * 0.045) < 0.1); // prettier-ignore
    const high = isBare ? 0 : 0.6 + chance(n + 5) * 0.6;
    for (let k = 0; k < BLADES; k += 1) {
      const a = (k / BLADES) * Math.PI * 2 + n;
      const c = (n * EACH + k * 6) * 3;
      const [ux, uz] = [Math.cos(a), Math.sin(a)];
      const w = isBare ? 0 : 0.13;
      const lean = 0.3 + chance(n + k) * 0.35;
      // The wind has always come from the ocean.
      const p = [x - uz * w + ux * 0.1, y - 0.08, z + ux * w + uz * 0.1];
      const q = [x + ux * lean * high + 0.24 * high, y + high * (0.75 + 0.25 * chance(k + n * 3)), z + uz * lean * high]; // prettier-ignore
      const r = [x + uz * w + ux * 0.1, y - 0.08, z - ux * w + uz * 0.1];
      for (let v = 0; v < 3; v += 1) {
        at[c + v] = p[v]!;
        at[c + 3 + v] = q[v]!;
        at[c + 6 + v] = r[v]!;
        at[c + 9 + v] = r[v]!;
        at[c + 12 + v] = q[v]!;
        at[c + 15 + v] = p[v]!;
      }
    }
    places.addUpdateRange(n * EACH * 3, EACH * 3);
    places.needsUpdate = true;
  }

  return {
    mesh,
    step(middle): void {
      for (let k = 0; k < A_FRAME; k += 1) {
        next = (next + 1) % TUFTS;
        const z = nearest(chance(next + 0.77) * ROUND_M, middle, ROUND_M);
        if (z !== stands[next]) plant(next, z);
      }
    },
  };
}
