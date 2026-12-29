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
import { SAND_Y, shoreAt } from './coast-plan.js';
import { chance, mix, smooth } from './part.js';

const GLINTS = 230;
const NEAR_M = 7;
/** Under the glints a glow, in rows from the eye to the horizon, three corners to a row. */
const ROWS = 16;
const GLOW = ROWS * 3;
const FAR_M = 14_000;
/** The long shadow of whoever stands there and looks: rows from the feet, three corners to a row. */
const CAST = 7;
const TALL_M = 1.75;
/**
 * Beyond this the haze takes every colour, and in the south the bank of fog behind the Sunset, which
 * begins at about z 1700, does so sooner. What lies there is held up closer by, in the same line of
 * sight. Nothing but the sea lies between.
 */
export const clearM = (z: number): number => Math.min(2700, Math.max(280, 1430 - z));
const SEA_Y = 0.02;
/** The sand that shines, up from the edge of the sea. */
const WET_M = 13;
/** How high the sun is, as a sine: nothing above, all of it below, gone under. */
const BEGINS = 0.42;
const FULL = 0.14;
const DROWNED = -0.03;

interface Stander {
  readonly x: number;
  readonly z: number;
}

export interface SunPath {
  readonly mesh: Mesh;
  /** `who` stands on the sand, or null: then nobody throws a shadow. */
  step(elapsedS: number, camera: PerspectiveCamera, level: number, who: Readonly<Stander> | null): void; // prettier-ignore
}

export function createSunPath(
  smoke: Material,
  groundAt: (x: number, z: number) => number,
): SunPath {
  const cast = GLINTS * 4 + GLOW;
  const corners = cast + CAST * 3;
  const at = new Float32Array(corners * 3);
  const up = new Float32Array(corners * 3);
  const ink = new Float32Array(corners * 4);
  const index: number[] = [];
  for (let n = 0; n < GLINTS; n += 1) {
    for (let k = 0; k < 4; k += 1) up[(n * 4 + k) * 3 + 1] = 1;
    // Seen from above whichever way it is turned: the corners go round it to the left.
    index.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
  }
  for (let n = 0; n < GLOW + CAST * 3; n += 1) up[(GLINTS * 4 + n) * 3 + 1] = 1;
  for (let row = 0; row + 1 < ROWS; row += 1) {
    for (let k = 0; k < 2; k += 1) {
      const a = GLINTS * 4 + row * 3 + k;
      index.push(a, a + 1, a + 4, a, a + 4, a + 3);
    }
  }
  for (let row = 0; row + 1 < CAST; row += 1) {
    for (let k = 0; k < 2; k += 1) {
      const a = cast + row * 3 + k;
      index.push(a, a + 4, a + 1, a, a + 3, a + 4);
    }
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
  // Over the wet sand and the foam, which shine too.
  mesh.renderOrder = 6;
  mesh.visible = false;

  return {
    mesh,
    step(elapsedS, camera, level, who): void {
      const { x: sx, y: height, z: sz } = SKY_INK.sunward.value;
      const strength = smooth(BEGINS, FULL, height) * smooth(DROWNED, 0.015, height);
      // In the morning it stands over the houses.
      mesh.visible = strength > 0.01 && sx < 0;
      if (!mesh.visible) return;
      const flat = Math.hypot(sx, sz) || 1;
      const [ax, az] = [sx / flat, sz / flat];
      const eye = camera.position;
      const high = Math.max(1.6, eye.y);
      const drawnM = clearM(eye.z);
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
        const inland = x - shoreAt(z);
        const alpha = shines(inland) * strength * smooth(-0.9, 0.7, blink) * mix(0.55, 0.95, t);
        const c = n * 4;
        const held = Math.min(1, drawnM / away);
        const y = eye.y + (heightOf(inland) - eye.y) * held;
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
      const glow = GLINTS * 4;
      for (let row = 0; row < ROWS; row += 1) {
        const away = 3 * (FAR_M / 3) ** (row / (ROWS - 1));
        const held = Math.min(1, drawnM / away);
        for (let k = 0; k < 3; k += 1) {
          const off = (k - 1) * (away * 0.075 + 1.3);
          const [dx, dz] = [ax * away - az * off, az * away + ax * off];
          const inland = eye.x + dx - shoreAt(eye.z + dz);
          const c = glow + row * 3 + k;
          at[c * 3] = eye.x + dx * held;
          at[c * 3 + 1] = eye.y + (heightOf(inland) - eye.y) * held;
          at[c * 3 + 2] = eye.z + dz * held;
          ink[c * 4] = r;
          ink[c * 4 + 1] = g;
          ink[c * 4 + 2] = b;
          ink[c * 4 + 3] = k === 1 ? 0.42 * strength * shines(inland) * smooth(2, 12, away) : 0;
        }
      }
      // The city's own shadow is let go of when the sun is this low, just when it is the longest.
      const long = Math.min(17, TALL_M / Math.max(0.05, height));
      const dark = who === null ? 0 : 0.5 * smooth(0.3, 0.16, height) * smooth(-0.02, 0.03, height);
      for (let row = 0; row < CAST; row += 1) {
        const t = row / (CAST - 1);
        const [px, pz] = [(who?.x ?? 0) - ax * long * t, (who?.z ?? 0) - az * long * t];
        for (let k = 0; k < 3; k += 1) {
          // Two legs and a coat, then a head: narrow, wide, narrow.
          const off = (k - 1) * (0.2 + 0.22 * Math.sin(Math.min(1, t * 1.15) * Math.PI) + 0.12 * t);
          const [x, z] = [px - az * off, pz + ax * off];
          const c = cast + row * 3 + k;
          at[c * 3] = x;
          at[c * 3 + 1] =
            Math.max(dark > 0 ? groundAt(x, z) : 0, heightOf(Math.min(9, x - shoreAt(z)))) + 0.03;
          at[c * 3 + 2] = z;
          ink[c * 4] = 0.1;
          ink[c * 4 + 1] = 0.06;
          ink[c * 4 + 2] = 0.15;
          ink[c * 4 + 3] = k === 1 ? dark * (1 - 0.75 * t) : 0;
        }
      }
      places.needsUpdate = true;
      inks.needsUpdate = true;
    },
  };
}

/** The sea all of it, wet sand less and less. */
const shines = (inland: number): number =>
  inland < -2 ? 1 : 0.6 * (1 - smooth(WET_M * 0.45, WET_M, inland));
/** The sand begins flat and then climbs. */
const heightOf = (inland: number): number =>
  inland < -2 ? SEA_Y : SAND_Y + 0.07 + Math.max(0, inland - 6) * 0.03;

/** What of the fog on the ocean is taken down in the evening, and put back for everybody else. */
export interface OceanFog {
  /** `down` from 0, as it is seen from the city, to 1, gone below the horizon. */
  lower(down: number): void;
}

/** The sheet is told by where it stands: farther out than any other (`bay/far-land.ts`). */
const OUT_X = -13_000;
/**
 * And the end of the southern bank that reaches out over the water, where the winter sun goes down:
 * from `x` on it slopes away, and at `outX` it is gone.
 */
const SOUTH_END = Object.freeze({ x: -7100, outX: -8900, z: 1500 });
export function oceanFog(scene: Scene): OceanFog | null {
  const mesh = scene.getObjectByName('far-land-fog');
  if (!(mesh instanceof Mesh)) return null;
  const { geometry } = mesh as Mesh<BufferGeometry>;
  const places = geometry.getAttribute('position');
  const kinds = geometry.getAttribute('far');
  if (!(places instanceof BufferAttribute) || !(kinds instanceof BufferAttribute)) return null;
  const mine: {
    readonly n: number;
    readonly y: number;
    readonly swell: number;
    readonly share: number;
  }[] = [];
  for (let n = 0; n < places.count; n += 1) {
    const x = places.getX(n);
    const slope = places.getZ(n) > SOUTH_END.z ? smooth(SOUTH_END.x, SOUTH_END.outX, x) : 0;
    const share = x < OUT_X ? 1 : slope;
    if (share > 0) mine.push({ n, y: places.getY(n), swell: kinds.getZ(n), share });
  }
  let before = 0;
  return {
    lower(down): void {
      if (Math.abs(down - before) < 0.004 && down !== 0) return;
      if (down === before) return;
      before = down;
      for (const { n, y, swell, share } of mine) {
        places.setY(n, y > 0 ? mix(y, -20, down * share) : y);
        kinds.setZ(n, swell * (1 - down * share));
      }
      places.needsUpdate = true;
      kinds.needsUpdate = true;
    },
  };
}
