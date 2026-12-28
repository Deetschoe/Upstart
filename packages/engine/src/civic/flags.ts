/**
 * The flags of Civic Center. Cloth of five folds by six bands, two-sided, all of them one mesh whose
 * corners are moved while somebody is near enough to see them move.
 */

import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage } from 'three';

import type { FlagKind } from './plaza-plan.js';

const FOLDS = 5;
const BANDS = 6;

export interface FlagSpot {
  readonly x: number;
  /** The height of its upper corner. */
  readonly y: number;
  readonly z: number;
  readonly longM: number;
  readonly highM: number;
  readonly flag: FlagKind;
}

const RED = 0xb8323a;
const WHITE = 0xf1eee6;
const BLUE = 0x2c3f73;
const RAINBOW = [0xd8343a, 0xe88a2e, 0xf0cf3f, 0x3f9a50, 0x3465ad, 0x74408c] as const;

/** The colour of one patch, `fold` out from the pole and `band` down from the top. */
export function flagColour(flag: FlagKind, fold: number, band: number): number {
  switch (flag) {
    case 'us':
      if (fold < 2 && band < 3) return BLUE;
      return band % 2 === 0 ? RED : WHITE;
    case 'california':
      if (band === BANDS - 1) return RED;
      if (fold === 0 && band === 0) return RED;
      return (fold === 2 || fold === 3) && (band === 2 || band === 3) ? 0x7a5233 : WHITE;
    case 'city':
      if (band === 0 || band === BANDS - 1 || fold === FOLDS - 1 || fold === 0) return 0xd9a63a;
      return fold === 2 && band < 4 ? 0x2f3134 : WHITE;
    case 'pine':
      return fold < 2 && band < 3 ? (band === 2 ? 0x6b4a2f : 0x3d6b45) : WHITE;
    case 'rainbow':
      return RAINBOW[band] ?? WHITE;
  }
}

export interface Flags {
  readonly geometry: BufferGeometry;
  /** @param timeS Seconds on any clock that only goes forward. */
  wave(timeS: number): void;
}

/** @param windRad The way the wind blows them. */
export function sewFlags(spots: readonly FlagSpot[], windRad: number): Flags {
  const corners = spots.length * BANDS * FOLDS * 4;
  const positions = new Float32Array(corners * 3);
  const colours = new Float32Array(corners * 3);
  const index = new Uint16Array(spots.length * BANDS * FOLDS * 12);
  const colour = new Color();
  let v = 0;
  let i = 0;
  for (const { flag } of spots) {
    for (let band = 0; band < BANDS; band += 1) {
      for (let fold = 0; fold < FOLDS; fold += 1) {
        colour.set(flagColour(flag, fold, band));
        for (let corner = 0; corner < 4; corner += 1) colour.toArray(colours, (v + corner) * 3);
        index.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], i);
        index.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], i + 6);
        v += 4;
        i += 12;
      }
    }
  }
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setAttribute('lamp', new BufferAttribute(new Float32Array(corners), 1));
  // Flat shading takes its own, and the format still asks for them.
  const normals = new Float32Array(corners * 3);
  for (let n = 1; n < normals.length; n += 3) normals[n] = 1;
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(new BufferAttribute(index, 1));

  const [sin, cos] = [Math.sin(windRad), Math.cos(windRad)];
  const outX = new Float32Array(FOLDS + 1);
  const outZ = new Float32Array(FOLDS + 1);
  const droop = new Float32Array(FOLDS + 1);

  function put(at: number, fold: number, level: number): void {
    positions[at] = outX[fold] ?? 0;
    positions[at + 1] = level - (droop[fold] ?? 0);
    positions[at + 2] = outZ[fold] ?? 0;
  }

  function wave(timeS: number): void {
    let at = 0;
    for (const { x, y, z, longM, highM } of spots) {
      const phase = x * 0.37 + z * 0.21;
      const blow = 0.82 + 0.12 * Math.sin(timeS * 0.5 + phase);
      for (let fold = 0; fold <= FOLDS; fold += 1) {
        const share = fold / FOLDS;
        const side = Math.sin(timeS * 4.2 + phase - share * 5.4) * 0.17 * share * longM;
        const along = share * longM * blow;
        outX[fold] = x + sin * along + cos * side;
        outZ[fold] = z + cos * along - sin * side;
        droop[fold] = share * share * longM * 0.2;
      }
      for (let band = 0; band < BANDS; band += 1) {
        const top = y - (band / BANDS) * highM;
        const low = y - ((band + 1) / BANDS) * highM;
        for (let fold = 0; fold < FOLDS; fold += 1) {
          put(at, fold, top);
          put(at + 3, fold + 1, top);
          put(at + 6, fold, low);
          put(at + 9, fold + 1, low);
          at += 12;
        }
      }
    }
    position.needsUpdate = true;
  }

  wave(0);
  geometry.computeBoundingSphere();
  // Wherever the wind takes them.
  if (geometry.boundingSphere !== null) geometry.boundingSphere.radius += 3;
  return { geometry, wave };
}
