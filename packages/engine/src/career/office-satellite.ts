/** The spare one, on a string over the desks. It goes round once a minute and photographs lunch. */

import type { BufferGeometry } from 'three';

import { PlaceBuilder } from '../places/place-builder.js';

/** From its middle up to the ceiling. */
export const HUNG_M = 0.85;
const ROUND_S = 60;
const GOLD = 0xd9a441;
const SILVER = 0xdfe3e6;
const CELL = 0x27407e;

export function buildSatellite(accent: number): BufferGeometry {
  const b = new PlaceBuilder();
  b.box(0, 0.26, 0, 0.012, HUNG_M - 0.26, 0.012, { hex: 0x8a8f96 });
  b.box(0, -0.26, 0, 0.4, 0.52, 0.4, { hex: GOLD });
  for (const y of [-0.27, 0.22]) b.box(0, y, 0, 0.44, 0.05, 0.44, { hex: SILVER });
  // What it looks down with.
  b.tin(0, -0.5, 0, 0.17, 0.12, 0.23, { hex: SILVER }, { sides: 12, under: { hex: 0x1a2230 } });
  b.panel(0, -0.06, 0.205, 0.22, 0.12, { hex: accent });
  for (const side of [-1, 1]) {
    b.box(side * 0.3, -0.02, 0, 0.2, 0.04, 0.04, { hex: SILVER });
    for (const nth of [0, 1]) {
      const x = side * (0.62 + nth * 0.5);
      b.box(x, -0.2, 0, 0.47, 0.4, 0.025, { hex: SILVER });
      for (const face of [-1, 1]) {
        b.at(x, -0.2, face * 0.014, face > 0 ? 0 : Math.PI, () => {
          for (let cell = 0; cell < 8; cell += 1) {
            const at = [(cell % 4) * 0.11 - 0.165, 0.025 + Math.floor(cell / 4) * 0.18] as const;
            b.panel(at[0], at[1], 0.001, 0.1, 0.17, { hex: cell % 3 === 0 ? 0x35549c : CELL });
          }
        });
      }
    }
  }
  return b.build();
}

export function satellitePose(seconds: number): { readonly turnRad: number; readonly downM: 0 } {
  return { turnRad: ((seconds / ROUND_S) % 1) * Math.PI * 2, downM: 0 };
}
