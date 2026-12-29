/** Water in the air: the jets of the fountains, and what comes down the falls. One draw a place. */

import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh } from 'three';

import type { WorldHost } from '../runtime/world-layer.js';
import type { Step } from '../sights/scene.js';
import type { Origin } from '../sights/shapes.js';

export interface Jet {
  /** From here, on the axes of the place, and how fast. */
  readonly from: readonly [x: number, y: number, z: number];
  readonly mps: readonly [x: number, y: number, z: number];
  readonly lastsS: number;
  readonly drops: number;
  readonly size: number;
  /** How far the drops are from each other, each way. */
  readonly loose: number;
}

export interface Spray {
  readonly mesh: Mesh;
  step(now: Readonly<Step>): void;
}

const PULL = 9.8;
const SHADES = [0xffffff, 0xe3f0f2, 0xcfe4e8].map((hex) => new Color(hex));

export function createSpray(
  host: WorldHost,
  name: string,
  at: Origin,
  jets: readonly Jet[],
  seenM = 130,
): Spray {
  const count = jets.reduce((sum, { drops }) => sum + drops, 0);
  const position = new BufferAttribute(new Float32Array(count * 12), 3);
  position.setUsage(DynamicDrawUsage);
  const colours = new Float32Array(count * 12);
  const index: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const { r, g, b } = SHADES[i % 3]!;
    for (let k = 0; k < 4; k += 1) colours.set([r, g, b], (i * 4 + k) * 3);
    const o = i * 4;
    // Four corners of a splinter, seen from any side.
    index.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 3, o + 1, o + 1, o + 3, o + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', new BufferAttribute(new Int8Array(count * 12).fill(73), 3, true));
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, host.materials.get('interiors'));
  mesh.name = `park-${name}`;
  mesh.position.set(at.x, at.y, at.z);
  mesh.frustumCulled = false;
  mesh.receiveShadow = false;
  const chance = Float32Array.from({ length: count * 3 }, (_, i) => {
    const s = Math.sin(i * 127.1 + 3.7) * 43758.5453;
    return s - Math.floor(s);
  });

  return {
    mesh,
    step(now): void {
      const eye = now.camera.position;
      const away = Math.hypot(eye.x - at.x, eye.z - at.z);
      mesh.visible = away < seenM;
      if (!mesh.visible || now.deltaS === 0) return;
      const out = position.array;
      let i = 0;
      for (const { from, mps, lastsS, drops, size, loose } of jets) {
        for (let k = 0; k < drops; k += 1, i += 1) {
          const [a, b, c] = [chance[i * 3]!, chance[i * 3 + 1]!, chance[i * 3 + 2]!];
          const t = (((now.elapsedS / lastsS + a) % 1) + 1) % 1;
          const s = t * lastsS;
          const wide = loose * (0.35 + t);
          const x = from[0] + mps[0] * s + (b - 0.5) * wide;
          const y = from[1] + mps[1] * s - (PULL / 2) * s * s + (a - 0.5) * loose * 0.2;
          const z = from[2] + mps[2] * s + (c - 0.5) * wide;
          const big = size * (0.6 + b * 0.8);
          // Drawn out along its way.
          const long = big * (1 + Math.min(3, Math.abs(mps[1] - PULL * s) * 0.35));
          out.set([x, y + long, z, x + big * 0.5, y, z, x - big * 0.3, y, z + big * 0.45, x - big * 0.3, y, z - big * 0.45], i * 12); // prettier-ignore
        }
      }
      position.needsUpdate = true;
    },
  };
}
