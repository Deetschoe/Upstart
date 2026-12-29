/**
 * The burning sky over the ocean in the realistic look: a sheet of colour far out behind the sun and
 * long clouds lit from below. The printed look paints an evening of its own on the dome and needs
 * none of this, and in the city nobody pays for it: the sheet hangs in front of the beach only.
 */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, type Material, type PerspectiveCamera } from 'three'; // prettier-ignore

import { fogRoundAt } from '../bay/fog.js';
import { CLEAR_AIR } from '../render/clear-air.js';
import { SKY_INK } from '../render/sky-paint.js';
import { pictureLook } from '../ui/picture-look.js';
import { shoreAt } from './coast-plan.js';
import { chance, mix, smooth } from './part.js';
import { clearM } from './sun-path.js';

/** As far out as it is written. It is then drawn in to {@link clearM}. */
const AWAY_M = 1000;
/** Of the sheet, degrees: from the sun to either side, and up from the horizon. */
const SIDE = 84;
const COLUMNS = 25;
const RISE = Object.freeze([-1.5, 0, 1.5, 4, 8, 14, 23, 36]);
const CLOUDS = 15;
const LONG = 11;
const RAD = Math.PI / 180;

type Ink = readonly [number, number, number];
const GOLD: Ink = [2.5, 1.12, 0.2];
const EMBER: Ink = [1.22, 0.37, 0.09];
const ROSE: Ink = [0.6, 0.17, 0.15];
const MAUVE: Ink = [0.23, 0.14, 0.24];
const SUN: Ink = [7, 3, 0.7];
/** The sun in rings from its middle: how far out in degrees, and how much of it is left there. */
const RINGS = Object.freeze([[0, 1], [1.15, 1], [1.3, 0.3], [3.2, 0.1], [7, 0]] as const); // prettier-ignore
const ROUND = 25;

export interface EveningSky {
  readonly mesh: Mesh;
  step(camera: PerspectiveCamera): void;
  /** Nobody is here any more: the mist comes back. */
  leave(): void;
}

export function createEveningSky(smoke: Material): EveningSky {
  const sheet = COLUMNS * RISE.length;
  const sun = sheet + CLOUDS * LONG * 3;
  const corners = sun + ROUND * RINGS.length;
  const at = new Float32Array(corners * 3);
  const up = new Float32Array(corners * 3);
  const ink = new Float32Array(corners * 4);
  const index: number[] = [];
  const weave = (first: number, across: number, rows: number): void => {
    for (let row = 0; row + 1 < rows; row += 1) {
      for (let k = 0; k + 1 < across; k += 1) {
        const a = first + row * across + k;
        index.push(a, a + 1, a + across + 1, a, a + across + 1, a + across);
      }
    }
  };
  weave(0, COLUMNS, RISE.length);
  for (let n = 0; n < CLOUDS; n += 1) weave(sheet + n * LONG * 3, LONG, 3);
  weave(sun, ROUND, RINGS.length);
  for (let n = 0; n < corners; n += 1) up[n * 3 + 1] = 1;
  const places = new BufferAttribute(at, 3).setUsage(DynamicDrawUsage);
  const inks = new BufferAttribute(ink, 4).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', places);
  geometry.setAttribute('normal', new BufferAttribute(up, 3));
  geometry.setAttribute('color', inks);
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, smoke);
  mesh.name = 'coast-evening-sky';
  mesh.frustumCulled = false;
  // Behind the foam, the spray and the smoke of the fires.
  mesh.renderOrder = -4;
  mesh.visible = false;
  const look = pictureLook();
  let painted = 9;
  let open = 1;

  /** Everything is written round the eye once for a height of the sun; between, the mesh moves. */
  const paint = (height: number, ax: number, az: number): void => {
    const strength = smooth(0.4, 0.1, height) * smooth(-0.17, -0.02, height) * open;
    /** From gold to red as it goes under. */
    const red = smooth(0.12, -0.06, height);
    const put = (c: number, side: number, rise: number, alpha: number, rgb: Ink): void => {
      const [s, r] = [side * RAD, rise * RAD];
      const [on, off] = [Math.cos(r) * Math.cos(s) * AWAY_M, Math.cos(r) * Math.sin(s) * AWAY_M];
      at[c * 3] = ax * on - az * off;
      at[c * 3 + 1] = Math.sin(r) * AWAY_M;
      at[c * 3 + 2] = az * on + ax * off;
      ink.set(rgb, c * 4);
      ink[c * 4 + 3] = alpha * strength;
    };
    const colour = (side: number, rise: number): Ink => {
      const far = Math.hypot(side * 0.62, rise);
      const [a, b, t] =
        far < 11
          ? [GOLD, EMBER, far / 11]
          : far < 24
            ? [EMBER, ROSE, (far - 11) / 13]
            : [ROSE, MAUVE, Math.min(1, (far - 24) / 26)];
      const dim = 1 - 0.35 * red;
      const mixed = (k: 0 | 1 | 2): number => mix(a[k], b[k], t) * dim;
      return [mixed(0), mixed(1) * (1 - 0.3 * red), mixed(2)];
    };
    RISE.forEach((rise, row) => {
      for (let k = 0; k < COLUMNS; k += 1) {
        // Closer together round the sun, where the colour changes fastest.
        const t = (k / (COLUMNS - 1)) * 2 - 1;
        const side = Math.sign(t) * Math.abs(t) ** 1.5 * SIDE;
        const edge = smooth(SIDE, SIDE * 0.35, Math.abs(side)) * smooth(36, 5, rise);
        put(row * COLUMNS + k, side, rise, 0.86 * edge, colour(side, rise));
      }
    });
    for (let n = 0; n < CLOUDS; n += 1) {
      const middle = (chance(n + 11) * 2 - 1) * 58;
      const rise = 3.4 + 15 * ((n + chance(n + 40)) / CLOUDS);
      const half = 9 + 17 * chance(n + 70);
      const thick = 0.35 + rise * 0.05 * (0.6 + chance(n + 90));
      for (let k = 0; k < LONG; k += 1) {
        const t = (k / (LONG - 1)) * 2 - 1;
        const side = middle + t * half;
        const bend = Math.sin(t * 3 + n) * thick * 0.7 + (chance(n * 13 + k) - 0.5) * thick * 0.8;
        const body = (1 - t * t) * (0.55 + 0.45 * chance(n * 7 + k));
        const [r, g, b] = colour(side, rise);
        const c = sheet + n * LONG * 3 + k;
        // Lit from below: the under edge burns, and what is over it is in its own shade.
        put(c, side, rise + bend - thick * 0.5 * body, 0, [r * 2, g * 1.6, b * 1.2]);
        put(c + LONG, side, rise + bend, 0.85 * body, [r * 1.6, g * 1.2, b * 1.1]);
        put(c + LONG * 2, side, rise + bend + thick * 1.9 * body + 0.1, 0, [r * 0.5, g * 0.42, b * 0.8]); // prettier-ignore
      }
    }
    const risen = Math.asin(height) / RAD;
    RINGS.forEach(([out, alpha], ring) => {
      for (let k = 0; k < ROUND; k += 1) {
        const a = (k / (ROUND - 1)) * Math.PI * 2;
        const rgb: Ink = [SUN[0], SUN[1] * (1 - 0.35 * red), SUN[2] * (1 - 0.6 * red)];
        put(sun + ring * ROUND + k, out * Math.cos(a), risen + out * Math.sin(a), alpha, rgb);
      }
    });
    places.needsUpdate = true;
    inks.needsUpdate = true;
  };

  return {
    mesh,
    step(camera): void {
      const { x, y: height, z } = SKY_INK.sunward.value;
      mesh.visible = look.name === 'real' && x < 0 && height < 0.38 && height > -0.165;
      if (!mesh.visible) {
        CLEAR_AIR.share = 0;
        return;
      }
      // The wind off the sea keeps the mist away from the beach. Inland it is there again.
      const inland = camera.position.x - shoreAt(camera.position.z);
      CLEAR_AIR.share = 0.93 * smooth(420, 160, inland) * smooth(0.38, 0.2, height) * smooth(-0.165, -0.08, height); // prettier-ignore
      mesh.position.copy(camera.position);
      mesh.scale.setScalar(clearM(camera.position.z) / AWAY_M);
      // In the thick of the southern bank there is no sky to burn.
      const eye = camera.position;
      const seen = 1 - smooth(0, 0.3, fogRoundAt(eye.x, eye.y, eye.z));
      if (Math.abs(height - painted) < 0.0012 && Math.abs(seen - open) < 0.02) return;
      painted = height;
      open = seen;
      const flat = Math.hypot(x, z) || 1;
      paint(height, x / flat, z / flat);
    },
    leave(): void {
      mesh.visible = false;
      CLEAR_AIR.share = 0;
    },
  };
}
