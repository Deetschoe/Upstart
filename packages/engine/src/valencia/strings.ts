/** Lamps on a string under the frames of the parklets, warm from dusk until the street is empty. */

import { Mesh, type Material } from 'three';

import { parklets } from '../district/parklets.js';
import type { Place } from '../district/place.js';
import { toWorld } from '../district/plan.js';
import { PlaceBuilder, type Point } from '../places/place-builder.js';
import { strut } from '../sights/shapes.js';

import { paint } from './shopfront.js';

/** Corner to corner of a frame of `parklets.ts`, and once down its middle. */
const [NEAR_U, FAR_U, HALF_M, TOP_M] = [5.4, 7.2, 3.5, 2.5];
const LAMPS = 10;
const WARM: readonly [number, number, number] = [1, 0.72, 0.36];
const OFF: readonly [number, number, number] = [0.9, 0.87, 0.78];

export interface Strings {
  readonly mesh: Mesh;
  /** @param lamp What paint has to be multiplied with to look lit, 1 by day. */
  shine(lamp: number, minutes: number): void;
  dispose(): void;
}

export function createStrings(
  material: Material,
  place: Place,
  shift: { readonly x: number; readonly z: number },
): Strings {
  const [ox, oz] = toWorld(0, 540);
  const b = new PlaceBuilder();
  const glass: { readonly from: number; readonly to: number }[] = [];
  for (const { v, side, seed } of parklets()) {
    // The same half of them that has a frame at all.
    if (Math.floor(seed * 7919) % 2 === 0) continue;
    const at = (u: number, along: number, up: number): Point => {
      const [x, z] = toWorld(side * u, v + along);
      return [x - ox, place.groundAt(x, z) + place.lift(z) + up, z - oz];
    };
    for (const [u0, u1] of [[NEAR_U, FAR_U], [FAR_U, NEAR_U], [6.3, 6.3]] as const) {
      const point = (t: number, below = 0): Point =>
        at(u0 + (u1 - u0) * t, (t * 2 - 1) * HALF_M, TOP_M - 0.34 * (1 - (2 * t - 1) ** 2) - below);
      for (let k = 0; k < 5; k += 1) strut(b, point(k / 5), point((k + 1) / 5), 0.012, paint(0x26231f));
      const from = b.triangles;
      for (let k = 0; k < LAMPS; k += 1) {
        const [x, y, z] = point((k + 0.5) / LAMPS, 0.02);
        b.tin(x, y - 0.1, z, 0.022, 0.045, 0.055, paint(0xffffff), { sides: 5, under: paint(0xffffff) });
        b.tin(x, y - 0.045, z, 0.045, 0.014, 0.05, paint(0xffffff), { sides: 5 });
      }
      glass.push({ from, to: b.triangles });
    }
  } // prettier-ignore
  const { body, art } = b.finish();
  body.dispose();
  const mesh = new Mesh(art ?? undefined, material);
  mesh.position.set(ox + shift.x, 0, oz + shift.z);
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  let before = '';
  return {
    mesh,
    shine(lamp, minutes): void {
      if (art === null) return;
      const isOn = lamp > 1.25 && !(minutes > 125 && minutes < 5 * 60);
      const by = isOn ? lamp * 1.25 : 1;
      const key = by.toFixed(1);
      if (key === before) return;
      before = key;
      const colour = art.getAttribute('color');
      const rgb = isOn ? WARM : OFF;
      for (const { from, to } of glass) {
        for (let i = from * 9; i < to * 9; i += 1) colour.array[i] = (rgb[i % 3] ?? 1) * by;
      }
      colour.needsUpdate = true;
    },
    dispose(): void {
      mesh.geometry.dispose();
    },
  };
}
