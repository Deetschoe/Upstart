/**
 * Fog that comes in through the cables in the early morning and at the end of the day: long pale
 * rags at the height of the road, blown from the ocean into the bay. For the rest of the day the
 * air is clear and there is nothing here to draw.
 */

import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  type Material,
  type PerspectiveCamera,
} from 'three';

import { deckY, placeAt } from './bridge-plan.js';

const RAGS = 40;
const RIM = 12;
const EACH = RIM + 1;
/** They come up out of the west and are gone again in the east. */
const WAY_M = 420;
const WIND_MPS = 7.5;

const rise = (from: number, to: number, at: number): number => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How much of it there is at a minute of the day, `0`–`1`. */
export function wispsAt(minute: number): number {
  const morning = rise(330, 400, minute) * (1 - rise(520, 590, minute));
  const evening = rise(1070, 1130, minute) * (1 - rise(1230, 1300, minute));
  return Math.max(morning, evening);
}

export interface Wisps {
  readonly mesh: Mesh;
  /** `strength` from {@link wispsAt}. Nought hides it. */
  step(elapsedS: number, strength: number, s: number, camera: PerspectiveCamera): void;
}

const chance = (n: number): number => {
  const wild = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return wild - Math.floor(wild);
};

export function createWisps(material: Material): Wisps {
  const positions = new Float32Array(RAGS * EACH * 3);
  const colours = new Float32Array(RAGS * EACH * 4).fill(0.93);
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
  mesh.name = 'bridge-wisps';
  mesh.frustumCulled = false;
  mesh.visible = false;
  // After everything that can be seen through it.
  mesh.renderOrder = 6;

  return {
    mesh,
    step(elapsedS, strength, s, camera): void {
      mesh.visible = strength > 0.01;
      if (!mesh.visible) return;
      const { elements } = camera.matrixWorld;
      const [rx, rz] = [elements[0], elements[2]];
      const flat = Math.hypot(rx, rz) || 1;
      const middle = Math.min(1250, Math.max(60, s));
      for (let rag = 0; rag < RAGS; rag += 1) {
        const blown = (elapsedS * WIND_MPS * (0.75 + chance(rag) * 0.5)) / WAY_M + chance(rag + 40);
        const round = Math.floor(blown);
        const t = blown - round;
        const seat = rag * 3.3 + round * 17;
        const along = middle + (chance(seat) - 0.5) * 620;
        const [x, z] = placeAt(along, (t - 0.42) * WAY_M);
        const y = deckY(along) - 12 + chance(seat + 1) * 44 + Math.sin(t * 5 + rag) * 3;
        const wide = 44 + chance(seat + 2) * 62;
        const tall = wide * (0.16 + chance(seat + 3) * 0.13);
        const away = Math.hypot(
          x - camera.position.x,
          y - camera.position.y,
          z - camera.position.z,
        );
        // Close to the eye it would be a sheet of paper, so it thins out there.
        const alpha =
          strength * 0.9 * rise(0, 0.22, t) * (1 - rise(0.72, 1, t)) * rise(14, 60, away);
        const mid = rag * EACH;
        position.setXYZ(mid, x, y, z);
        colour.setW(mid, alpha);
        for (let n = 0; n < RIM; n += 1) {
          const turn = (n / RIM) * Math.PI * 2;
          const torn = 0.72 + 0.28 * Math.sin(turn * 3 + rag * 2 + elapsedS * 0.12);
          const across = (Math.cos(turn) * wide * torn) / flat;
          position.setXYZ(mid + 1 + n, x + rx * across, y + Math.sin(turn) * tall * torn, z + rz * across); // prettier-ignore
          colour.setW(mid + 1 + n, 0);
        }
      }
      position.needsUpdate = true;
      colour.needsUpdate = true;
    },
  };
}
