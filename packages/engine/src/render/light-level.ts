/** How bright the scene's own lights show white paper that lies on open ground. */

import type { Light, Object3D } from 'three';

/** The lights by name, and how much of each a flat place gets. The sun comes in at a slant. */
const LIGHTS = Object.freeze([
  ['sky-fill', 1],
  ['street-light', 1],
  ['sun', 0.35],
] as const);

export function lightLevel(scene: Object3D): number {
  let level = 0;
  for (const [name, share] of LIGHTS) {
    const light = scene.getObjectByName(name) as Light | undefined;
    if (light === undefined) continue;
    const { r, g, b } = light.color;
    level += (light.intensity * (r + g + b) * share) / (3 * Math.PI);
  }
  return level;
}
