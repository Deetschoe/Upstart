/**
 * Where there is no beach for a wave to run up on: it bursts on the sea wall of the baths, on the
 * headland and the ledges under the Cliff House, and washes white round the rocks farther out.
 */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, type Material } from 'three';

import { SEA_ROCKS, TUNNEL } from './coast-plan.js';
import { chance, mix, smooth, type CoastNow } from './part.js';
import { LINES, sinceAt, washAt } from './surf.js';

export interface Site {
  readonly x: number;
  readonly z: number;
  /** How far round it the water is white, and how high it is thrown. */
  readonly wide: number;
  readonly high: number;
  /** Metres from the line where the waves end. */
  readonly out: number;
}

const wall = (z: number, wide: number, high: number): Site => ({ x: washAt(z) - 0.8, z, wide, high, out: 0 }); // prettier-ignore
/** In front of the gap in the tunnel's side, where the sea comes in under the rock. */
export const GAP: Site = Object.freeze({ x: TUNNEL.x - 5, z: TUNNEL.cleftZ + 0.5, wide: 1.3, high: 1.7, out: 0 }); // prettier-ignore
export const SITES: readonly Site[] = Object.freeze([
  GAP,
  ...[-262, -228].map((z) => wall(z, 6, 6)),
  ...[-172, -148, -122, -96].map((z) => wall(z, 5, 4)),
  ...[-34, -8, 20, 46, 70].map((z) => wall(z, 6, 5)),
  ...SEA_ROCKS.slice(0, 5).map(({ x, z, rx, rz }) => ({
    x: x - rx * 0.72, z, wide: rz * 0.9, high: 6.5, out: Math.min(225, Math.max(0, washAt(z) - x)),
  })),
]); // prettier-ignore

/** Seconds since the last crest came to a place, and how strong it was. */
export function burstAt(site: Site, elapsedS: number): number {
  let last = 99;
  for (let line = 0; line < LINES; line += 1) {
    const s = sinceAt(line, site.z, site.out, elapsedS);
    if (s >= 0 && s < last) last = s;
  }
  return last;
}

const PUFFS = 6;
const CORNERS = 6;
const ROUND = 9;
const EACH = PUFFS * (CORNERS + 1) + ROUND * 2;
const FLIES_S = 1.9;

export interface Breakers {
  readonly mesh: Mesh;
  step(now: Readonly<CoastNow>): void;
}

export function createBreakers(smoke: Material): Breakers {
  const at = new Float32Array(SITES.length * EACH * 3);
  const ink = new Float32Array(SITES.length * EACH * 4);
  const up = new Float32Array(SITES.length * EACH * 3);
  const index: number[] = [];
  for (let n = 0; n < SITES.length * EACH; n += 1) up[n * 3 + 1] = 1;
  SITES.forEach((_, s) => {
    const first = s * EACH;
    for (let p = 0; p < PUFFS; p += 1) {
      const middle = first + p * (CORNERS + 1);
      for (let k = 0; k < CORNERS; k += 1)
        index.push(middle, middle + 1 + k, middle + 1 + ((k + 1) % CORNERS));
    }
    const ring = first + PUFFS * (CORNERS + 1);
    for (let k = 0; k < ROUND; k += 1) {
      const [a, b] = [ring + k * 2, ring + ((k + 1) % ROUND) * 2];
      index.push(a, b, b + 1, a, b + 1, a + 1);
    }
  });
  const places = new BufferAttribute(at, 3).setUsage(DynamicDrawUsage);
  const inks = new BufferAttribute(ink, 4).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', places);
  geometry.setAttribute('normal', new BufferAttribute(up, 3));
  geometry.setAttribute('color', inks);
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, smoke);
  mesh.name = 'coast-breakers';
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;

  const put = (c: number, x: number, y: number, z: number, alpha: number): void => {
    at[c * 3] = x;
    at[c * 3 + 1] = y;
    at[c * 3 + 2] = z;
    ink[c * 4] = 1.04;
    ink[c * 4 + 1] = 1.02;
    ink[c * 4 + 2] = 0.96;
    ink[c * 4 + 3] = alpha;
  };

  return {
    mesh,
    step({ elapsedS, camera }): void {
      const { x: ex, y: ey, z: ez } = camera.position;
      SITES.forEach((site, s) => {
        const first = s * EACH;
        const since = burstAt(site, elapsedS);
        const [dx, dy, dz] = [ex - site.x, ey - 1, ez - site.z];
        const flat = Math.hypot(dx, dz) || 1;
        const long = Math.hypot(flat, dy) || 1;
        // Across the way to whoever looks, and upright to it.
        const [rx, rz] = [dz / flat, -dx / flat];
        const [ux, uy, uz] = [(-dx / flat) * (dy / long), flat / long, (-dz / flat) * (dy / long)];
        const wave = Math.floor((elapsedS - since) * 0.7);
        for (let p = 0; p < PUFFS; p += 1) {
          const seed = p * 7 + s * 31 + wave;
          const t = Math.max(0, since - chance(seed + 3) * 0.3);
          const life = Math.min(1, t / FLIES_S);
          const throws = Math.sqrt(site.high * 19.6) * (0.55 + 0.45 * chance(seed));
          const y = Math.max(-0.4, throws * t - 4.9 * t * t);
          const off = (p / (PUFFS - 1) - 0.5) * 1.7 * site.wide;
          const [x, z] = [site.x - 1 + t * (chance(seed + 1) - 0.3) * 1.6, site.z + off];
          const size = mix(0.35, 1, life) * site.high * 0.34 * (0.7 + 0.6 * chance(seed + 2));
          const alpha = life >= 1 ? 0 : 0.95 * (1 - life) ** 0.8 * smooth(0, 0.06, t);
          const middle = first + p * (CORNERS + 1);
          put(middle, x, y, z, alpha);
          for (let k = 0; k < CORNERS; k += 1) {
            const a = (k / CORNERS) * Math.PI * 2 + seed;
            const r = size * (0.75 + 0.5 * chance(seed + k * 3));
            const [c, d] = [Math.cos(a) * r, Math.sin(a) * r * 1.35];
            put(middle + 1 + k, x + rx * c + ux * d, Math.max(0, y + uy * d), z + rz * c + uz * d, 0); // prettier-ignore
          }
        }
        const ring = first + PUFFS * (CORNERS + 1);
        const wash = Math.max(0.3, 1 - since / 6);
        const grown = 1 + 0.25 * smooth(0, 5, since);
        for (let k = 0; k < ROUND; k += 1) {
          const a = -(k / ROUND) * Math.PI * 2;
          const [c, d] = [Math.cos(a), Math.sin(a)];
          const r = 0.86 + 0.3 * chance(k + s * 13);
          put(ring + k * 2, site.x + c * site.wide * 1.15 * r * grown, 0.05, site.z + d * site.wide * 1.35 * r * grown, 0); // prettier-ignore
          put(ring + k * 2 + 1, site.x + c * site.wide * 0.5, 0.06, site.z + d * site.wide * 0.8, 0.72 * wash); // prettier-ignore
        }
      });
      places.needsUpdate = true;
      inks.needsUpdate = true;
    },
  };
}
