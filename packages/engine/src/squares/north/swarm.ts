/** Many small things that each go their own way, in one mesh: puffs of fog, a flock of parrots. */

import { BufferAttribute, DynamicDrawUsage, type Mesh } from 'three';

import type { PlaceBuilder } from '../../places/place-builder.js';
import type { WorldHost } from '../../runtime/world-layer.js';
import { props } from './parts.js';

/** Where a corner of a piece goes, in the piece's own axes. Rewritten corner by corner. */
export type Bend = (corner: { x: number; y: number; z: number }) => void;

export interface Swarm {
  /** Has to be called before anything is placed. */
  up(): void;
  place(i: number, x: number, y: number, z: number, yaw: number, size: number, bend?: Bend): void;
  /** What was placed is drawn from now on. */
  show(isSeen: boolean): void;
  down(): void;
}

export function swarm(
  host: WorldHost,
  name: string,
  note: string,
  count: number,
  build: (b: PlaceBuilder, i: number) => void,
): Swarm {
  const thing = props(host, note, [
    {
      name,
      at: [0, 0, 0],
      roams: true,
      build: (b) => {
        for (let i = 0; i < count; i += 1) build(b, i);
      },
    },
  ]);
  let mesh: Mesh | null = null;
  let flat = new Float32Array(0);
  const corner = { x: 0, y: 0, z: 0 };

  return {
    up(): void {
      if (mesh !== null) return;
      mesh = thing.up()[0] ?? null;
      const position = mesh?.geometry.getAttribute('position');
      if (position === undefined) return;
      flat = Float32Array.from(position.array);
      if (position instanceof BufferAttribute) position.setUsage(DynamicDrawUsage);
    },
    place(i, x, y, z, yaw, size, bend): void {
      const out = mesh?.geometry.getAttribute('position').array;
      if (out === undefined) return;
      const each = flat.length / 3 / count;
      const [s, c] = [Math.sin(yaw) * size, Math.cos(yaw) * size];
      for (let k = i * each; k < (i + 1) * each; k += 1) {
        corner.x = flat[k * 3] ?? 0;
        corner.y = flat[k * 3 + 1] ?? 0;
        corner.z = flat[k * 3 + 2] ?? 0;
        bend?.(corner);
        out[k * 3] = x + corner.x * c + corner.z * s;
        out[k * 3 + 1] = y + corner.y * size;
        out[k * 3 + 2] = z - corner.x * s + corner.z * c;
      }
    },
    show(isSeen): void {
      if (mesh === null) return;
      mesh.visible = isSeen;
      if (isSeen) mesh.geometry.getAttribute('position').needsUpdate = true;
    },
    down(): void {
      thing.down();
      mesh = null;
    },
  };
}
