/** What the water does round the sea lions: rings, drops and the foam at a swimming neck. */

import { type BufferAttribute, DynamicDrawUsage, Sphere, Vector3, type Mesh } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { meshOf, type Origin } from '../sights/shapes.js';
import { isUp, type Lion } from './lion-mind.js';
import { WATER_Y } from './wharf-plan.js';

const SPLASHES = 12;
const DROPS = 14;
const RING = 12;
const SPLASH_S = 1.5;
const FOAMS = 14;
/** Just over the water, which moves a little. */
const SKIN_Y = WATER_Y + 0.035;

interface Splash {
  x: number;
  y: number;
  z: number;
  sinceS: number;
  size: number;
  isWet: boolean;
}

export interface Spray {
  readonly mesh: Mesh;
  /** `isWet` for drops shaken off a coat, that leave no ring. */
  splash(x: number, y: number, z: number, size: number, isWet?: boolean): void;
  step(deltaS: number, lions: readonly Lion[]): void;
}

export function createSpray(host: WorldHost, name: string, at: Origin): Spray {
  const b = new PlaceBuilder();
  const white = { hex: 0xe9f2f1 };
  const none = [0, 0, 0] as const;
  for (let i = 0; i < SPLASHES; i += 1) {
    for (let k = 0; k < DROPS; k += 1) b.triangle(none, none, none, white);
    for (let k = 0; k < RING; k += 1) b.quad(none, none, none, none, white);
  }
  for (let i = 0; i < FOAMS; i += 1)
    for (let k = 0; k < 6; k += 1) b.quad(none, none, none, none, white);
  const geometry = b.build();
  geometry.boundingSphere = new Sphere(new Vector3(), 60);
  const position = geometry.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const mesh = meshOf(host, name, geometry, at);
  const splashes: Splash[] = Array.from({ length: SPLASHES }, () => ({
    x: 0,
    y: 0,
    z: 0,
    sinceS: SPLASH_S,
    size: 1,
    isWet: false,
  }));
  let next = 0;
  const out = position.array;
  let k = 0;
  const put = (x: number, y: number, z: number): void => {
    out[k] = x - at.x;
    out[k + 1] = y - at.y;
    out[k + 2] = z - at.z;
    k += 3;
  };
  /** A piece of a ring on the water, as the builder lays a quad: two triangles. */
  const piece = (
    x: number,
    z: number,
    a0: number,
    a1: number,
    inner: number,
    outer: number,
    long = 1,
    yaw = 0,
  ): void => {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const corner = (a: number, r: number): void => {
      const [p, q] = [Math.sin(a) * r, Math.cos(a) * r * long];
      put(x + p * c + q * s, SKIN_Y, z - p * s + q * c);
    };
    corner(a0, outer);
    corner(a1, outer);
    corner(a1, inner);
    corner(a0, outer);
    corner(a1, inner);
    corner(a0, inner);
  };

  return {
    mesh,
    splash(x, y, z, size, isWet = false): void {
      const one = splashes[next];
      next = (next + 1) % SPLASHES;
      if (one !== undefined) Object.assign(one, { x, y, z, size, isWet, sinceS: 0 });
    },
    step(deltaS, lions): void {
      k = 0;
      splashes.forEach((one, n) => {
        one.sinceS += deltaS;
        const t = one.sinceS;
        const isOver = t >= SPLASH_S;
        for (let i = 0; i < DROPS; i += 1) {
          const turn = (i / DROPS) * Math.PI * 2 + n;
          const fast = (0.7 + ((i * 7) % 5) * 0.22) * one.size;
          const up = (2.4 + ((i * 5) % 7) * 0.35) * (one.isWet ? 0.45 : 1) * Math.sqrt(one.size);
          const y = one.y + up * t - 4.9 * t * t;
          const r = isOver || y < WATER_Y - 0.1 ? 0 : (one.isWet ? 0.035 : 0.07) * one.size;
          const [x, z] = [one.x + Math.sin(turn) * fast * t, one.z + Math.cos(turn) * fast * t];
          put(x - r, y, z);
          put(x + r, y, z + r);
          put(x, y + r * 1.9, z);
        }
        const thin = Math.max(0, 1 - t / SPLASH_S);
        const wide = one.isWet || isOver ? 0 : (0.25 + t * 1.5) * one.size;
        for (let i = 0; i < RING; i += 1) {
          const [a0, a1] = [(i / RING) * Math.PI * 2, ((i + 1) / RING) * Math.PI * 2];
          piece(one.x, one.z, a0, a1, Math.max(0, wide - 0.22 * thin * one.size), wide);
        }
      });
      let foams = 0;
      for (const lion of lions) {
        if (foams >= FOAMS) break;
        if (lion.raft >= 0 || !isUp(lion) || lion.act === 'leap') continue;
        foams += 1;
        // A collar round the neck, drawn out behind it.
        const ahead = lion.long * 0.31;
        const [x, z] = [lion.x + Math.sin(lion.yaw) * ahead, lion.z + Math.cos(lion.yaw) * ahead];
        const r = 0.09 * lion.long;
        for (let i = 0; i < 6; i += 1) {
          const a0 = Math.PI * 0.35 + (i / 6) * Math.PI * 1.3;
          const back = i === 2 || i === 3 ? 1.4 : 1.2;
          piece(x, z, a0, a0 + (Math.PI * 1.3) / 6, r, r * back, 1.35, lion.yaw);
        }
      }
      for (; k < out.length; k += 1) out[k] = 0;
      position.needsUpdate = true;
    },
  };
}
