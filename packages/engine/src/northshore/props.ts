/** Small things that move by themselves, and what they sound like. */

import type { Mesh } from 'three';

import { PlaceBuilder, type Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { meshOf, type Origin } from '../sights/shapes.js';
import { noise, sound } from '../sights/sounds.js';

/** Something with a mesh of its own, for it turns or goes about. */
export function placed(
  host: WorldHost,
  at: Origin,
  name: string,
  [x, y, z]: Point,
  build: (b: PlaceBuilder) => void,
  yaw = 0,
): Mesh {
  const own = new PlaceBuilder();
  build(own);
  const mesh = meshOf(host, name, own.build(), { x: at.x + x, y: at.y + y, z: at.z + z });
  mesh.rotation.set(0, yaw, 0, 'YXZ');
  return mesh;
}

/** Brass, struck twice, the way the half hours are rung on board. */
export const bell = (): Float32Array =>
  sound('north-bell', 2.6, () => (t) => {
    const ring = (s: number): number =>
      s < 0
        ? 0
        : (Math.sin(s * 5340) * 0.5 + Math.sin(s * 8790) * 0.28 + Math.sin(s * 14270) * 0.16) *
          Math.exp(-s * 2.6) *
          Math.min(1, s * 900);
    return (ring(t) + ring(t - 0.42)) * 0.42;
  });

/** Old wood that is turned after a long time. */
export const creak = (): Float32Array =>
  sound('north-creak', 1.5, () => {
    const hiss = noise(0.5);
    return (t) => {
      const stick = Math.max(0, Math.sin(t * (150 + 60 * Math.sin(t * 5)))) ** 8;
      return (stick * 0.5 + hiss() * 0.08) * Math.min(1, t * 6, (1.5 - t) * 5) * 0.6;
    };
  });
