/**
 * Mist that lies in the hollows of the park before the sun is over the houses: low pale sheets
 * that stay where they are, so that one walks into them and out again.
 */

import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  type Material,
  type PerspectiveCamera,
} from 'three';

import { inThePark } from './park-plan.js';

const CELL_M = 38;
const REACH = 2;
const RAGS = (REACH * 2 + 1) ** 2;
const RIM = 12;
const EACH = RIM + 1;

const rise = (from: number, to: number, at: number): number => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const chance = (i: number, k: number, n: number): number => {
  const wild = Math.sin(i * 127.1 + k * 311.7 + n * 74.7) * 43758.5453;
  return wild - Math.floor(wild);
};

/** How much of it there is at a minute of the day, `0`–`1`. */
export const mistAt = (minute: number): number =>
  rise(290, 345, minute) * (1 - rise(470, 545, minute));

export interface Mist {
  readonly mesh: Mesh;
  step(elapsedS: number, strength: number, x: number, z: number, camera: PerspectiveCamera): void;
}

export function createMist(material: Material, groundAt: (x: number, z: number) => number): Mist {
  const positions = new Float32Array(RAGS * EACH * 3);
  const colours = new Float32Array(RAGS * EACH * 4).fill(0.95);
  const normals = new Float32Array(RAGS * EACH * 3);
  for (let n = 0; n < RAGS * EACH; n += 1) {
    normals[n * 3 + 1] = 1;
    colours[n * 4 + 3] = 0;
  }
  const index: number[] = [];
  for (let rag = 0; rag < RAGS; rag += 1) {
    const mid = rag * EACH;
    for (let n = 0; n < RIM; n += 1) index.push(mid, mid + 1 + n, mid + 1 + ((n + 1) % RIM));
  }
  const position = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  const colour = new BufferAttribute(colours, 4).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('color', colour);
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'park-mist';
  mesh.frustumCulled = false;
  mesh.visible = false;
  // After everything that can be seen through it.
  mesh.renderOrder = 6;
  const homes = Array.from({ length: RAGS }, () => ({ i: 0, k: 0, x: 0, y: 0, z: 0, share: 0 }));
  let [midI, midK] = [Infinity, 0];

  /** Every sheet belongs to a square of the ground, and the squares round the player have theirs. */
  function settle(i0: number, k0: number): void {
    [midI, midK] = [i0, k0];
    homes.forEach((home, n) => {
      home.i = i0 + (n % (REACH * 2 + 1)) - REACH;
      home.k = k0 + Math.floor(n / (REACH * 2 + 1)) - REACH;
      home.x = (home.i + 0.5 + (chance(home.i, home.k, 1) - 0.5) * 0.7) * CELL_M;
      home.z = (home.k + 0.5 + (chance(home.i, home.k, 2) - 0.5) * 0.7) * CELL_M;
      home.y = groundAt(home.x, home.z);
      // The more of it, the lower the place lies against what is round it.
      const round = (groundAt(home.x + 30, home.z) + groundAt(home.x - 30, home.z) + groundAt(home.x, home.z + 30) + groundAt(home.x, home.z - 30)) / 4; // prettier-ignore
      const hollow = Math.min(1, Math.max(0, 0.65 + (round - home.y) * 0.3));
      home.share = inThePark(home.x, home.z) ? hollow * (0.5 + chance(home.i, home.k, 3) * 0.5) : 0;
    });
  }

  return {
    mesh,
    step(elapsedS, strength, px, pz, camera): void {
      mesh.visible = strength > 0.01;
      if (!mesh.visible) return;
      const [i0, k0] = [Math.floor(px / CELL_M), Math.floor(pz / CELL_M)];
      if (i0 !== midI || k0 !== midK) settle(i0, k0);
      const { elements } = camera.matrixWorld;
      const [rx, rz] = [elements[0], elements[2]];
      const flat = Math.hypot(rx, rz) || 1;
      homes.forEach((home, rag) => {
        const seed = chance(home.i, home.k, 4) * 6;
        const x = home.x + Math.sin(elapsedS * 0.05 + seed) * 5;
        const z = home.z + Math.cos(elapsedS * 0.04 + seed) * 5;
        const wide = 17 + chance(home.i, home.k, 5) * 11;
        const tall = 1.5 + chance(home.i, home.k, 6) * 1.2;
        const y = home.y + 1.5;
        const away = Math.hypot(x - camera.position.x, z - camera.position.z);
        const edge = Math.max(Math.abs(x - px), Math.abs(z - pz));
        // Close to the eye it would be a sheet of paper, and at the edge it would jump into view.
        const alpha = strength * 0.62 * home.share * rise(7, 26, away) * (1 - rise(48, 72, edge));
        const mid = rag * EACH;
        position.setXYZ(mid, x, y, z);
        colour.setW(mid, alpha);
        for (let n = 0; n < RIM; n += 1) {
          const turn = (n / RIM) * Math.PI * 2;
          const torn = 0.78 + 0.22 * Math.sin(turn * 3 + seed + elapsedS * 0.1);
          const across = (Math.cos(turn) * wide * torn) / flat;
          position.setXYZ(mid + 1 + n, x + rx * across, y + Math.sin(turn) * tall * torn, z + rz * across); // prettier-ignore
          colour.setW(mid + 1 + n, 0);
        }
      });
      position.needsUpdate = true;
      colour.needsUpdate = true;
    },
  };
}
