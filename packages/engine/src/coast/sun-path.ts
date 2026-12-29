/**
 * The path of light the low sun lays on the ocean, and the sheet of fog far out that makes room for
 * the sun to go down into the water. Seen from the coast only, so nobody else pays for it.
 */

import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  type Material,
  type PerspectiveCamera,
  type Scene,
} from 'three';

import { SKY_INK } from '../render/sky-paint.js';
import { shoreAt } from './coast-plan.js';
import { chance, mix, smooth } from './part.js';

const GLINTS = 230;
const NEAR_M = 22;
const FAR_M = 14_000;
/** The camera draws nothing farther out. What lies there is held up closer by, in the same line of sight. */
const DRAWN_M = 3200;
const SEA_Y = 0.02;
/** How high the sun is, as a sine: nothing above, all of it below, gone under. */
const BEGINS = 0.42;
const FULL = 0.14;
const DROWNED = -0.03;

export interface SunPath {
  readonly mesh: Mesh;
  step(elapsedS: number, camera: PerspectiveCamera, level: number): void;
}

export function createSunPath(smoke: Material): SunPath {
  const at = new Float32Array(GLINTS * 4 * 3);
  const up = new Float32Array(GLINTS * 4 * 3);
  const ink = new Float32Array(GLINTS * 4 * 4);
  const index: number[] = [];
  for (let n = 0; n < GLINTS; n += 1) {
    for (let k = 0; k < 4; k += 1) up[(n * 4 + k) * 3 + 1] = 1;
    // Seen from above whichever way it is turned: the corners go round it to the left.
    index.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
  }
  const places = new BufferAttribute(at, 3).setUsage(DynamicDrawUsage);
  const inks = new BufferAttribute(ink, 4).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', places);
  geometry.setAttribute('normal', new BufferAttribute(up, 3));
  geometry.setAttribute('color', inks);
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, smoke);
  mesh.name = 'coast-sun-path';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 4;
  mesh.visible = false;

  return {
    mesh,
    step(elapsedS, camera, level): void {
      const { x: sx, y: height, z: sz } = SKY_INK.sunward.value;
      const strength = smooth(BEGINS, FULL, height) * smooth(DROWNED, 0.015, height);
      // In the morning it stands over the houses.
      mesh.visible = strength > 0.01 && sx < 0;
      if (!mesh.visible) return;
      const flat = Math.hypot(sx, sz) || 1;
      const [ax, az] = [sx / flat, sz / flat];
      const eye = camera.position;
      const high = Math.max(1.6, eye.y);
      const { sunColour } = SKY_INK;
      const lift = (1.9 * strength) / Math.max(0.12, level);
      const [r, g, b] = [sunColour.value.r * lift, sunColour.value.g * lift, sunColour.value.b * lift]; // prettier-ignore
      for (let n = 0; n < GLINTS; n += 1) {
        // As many to a degree under the horizon as to the next one, so more and more a metre.
        const t = (n + chance(n)) / GLINTS;
        const from = Math.max(NEAR_M, high * 1.6);
        const away = 1 / mix(1 / from, 1 / FAR_M, t ** 0.8);
        const spread = away * mix(0.05, 0.022, t) + 1.5;
        const blink = Math.sin(elapsedS * (0.7 + chance(n + 7) * 1.7) + n * 2.4);
        const off = (chance(n + 300) + chance(n + 500) - 1) * spread * 1.7;
        const wide = spread * (0.16 + 0.42 * chance(n + 60)) * (0.75 + 0.25 * blink);
        const deep = Math.min(away * 0.24, ((away * away) / high) * 0.0024 + 0.16);
        const x = eye.x + ax * away - az * off;
        const z = eye.z + az * away + ax * off;
        const isSea = x < shoreAt(z) - 3;
        const alpha = isSea ? strength * smooth(-0.9, 0.7, blink) * mix(0.55, 0.95, t) : 0;
        const c = n * 4;
        const held = Math.min(1, DRAWN_M / away);
        const y = eye.y + (SEA_Y - eye.y) * held;
        const put = (k: number, along: number, across: number, share: number): void => {
          at[(c + k) * 3] = eye.x + (x + ax * along - az * across - eye.x) * held;
          at[(c + k) * 3 + 1] = y;
          at[(c + k) * 3 + 2] = eye.z + (z + az * along + ax * across - eye.z) * held;
          ink[(c + k) * 4] = r;
          ink[(c + k) * 4 + 1] = g;
          ink[(c + k) * 4 + 2] = b;
          ink[(c + k) * 4 + 3] = alpha * share;
        };
        // A splinter: pointed at both ends, across the way to the sun.
        put(0, 0, -wide, 0.2);
        put(1, -deep, 0, 1);
        put(2, 0, wide, 0.2);
        put(3, deep, 0, 1);
      }
      places.needsUpdate = true;
      inks.needsUpdate = true;
    },
  };
}

/** What of the fog on the ocean is taken down in the evening, and put back for everybody else. */
export interface OceanFog {
  /** `down` from 0, as it is seen from the city, to 1, gone below the horizon. */
  lower(down: number): void;
}

/** The sheet is told by where it stands: farther out than any other (`bay/far-land.ts`). */
const OUT_X = -13_000;
export function oceanFog(scene: Scene): OceanFog | null {
  const mesh = scene.getObjectByName('far-land-fog');
  if (!(mesh instanceof Mesh)) return null;
  const { geometry } = mesh as Mesh<BufferGeometry>;
  const places = geometry.getAttribute('position');
  const kinds = geometry.getAttribute('far');
  if (!(places instanceof BufferAttribute) || !(kinds instanceof BufferAttribute)) return null;
  const mine: { readonly n: number; readonly y: number; readonly swell: number }[] = [];
  for (let n = 0; n < places.count; n += 1) {
    if (places.getX(n) < OUT_X) mine.push({ n, y: places.getY(n), swell: kinds.getZ(n) });
  }
  let before = 0;
  return {
    lower(down): void {
      if (Math.abs(down - before) < 0.004 && down !== 0) return;
      if (down === before) return;
      before = down;
      for (const { n, y, swell } of mine) {
        places.setY(n, y > 0 ? mix(y, -20, down) : y);
        kinds.setZ(n, swell * (1 - down));
      }
      places.needsUpdate = true;
      kinds.needsUpdate = true;
    },
  };
}
