/** Containers: how one is painted, and blocks of them of which only the outside is drawn. */

import { lineWidth, strokeText } from '../airport/lettering.js';
import { IRON, paint } from '../park/parts.js';
import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import type { Laid } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { BLOCK, BLOCK_M, BOX, type Block } from './port-plan.js';

/** What a side is painted, and the same in the folds of the sheet. */
const HUES = [
  [paint(0xa8482f), paint(0x8c3a26)],
  [paint(0x2f6f8c), paint(0x275c75)],
  [paint(0xc9a43c), paint(0xa98831)],
  [paint(0x5f7d4f), paint(0x4e6841)],
  [paint(0x9aa0a0), paint(0x7f8585)],
  [paint(0x6d3443), paint(0x592a37)],
  [paint(0xc7713a), paint(0xa65c2e)],
] as const;
const PALE = paint(0xf1ead8);
const FOLDS = 7;
/** This little of a block is in the ground, which is never quite level. */
const SUNK_M = 0.25;

/** Writes on whatever faces +z, its middle at the origin's x and its foot on `y`. */
export function write(b: PlaceBuilder, text: string, y: number, z: number, high: number, wears: Paint = PALE): void {
  const left = (-lineWidth(text) * high) / 2;
  strokeText(text, 0.9, (corners) => {
    const [p, q, r, s] = corners.map(([u, v]) => [left + u * high, y + v * high, z] as const);
    b.quad(p!, q!, r!, s!, wears);
  });
} // prettier-ignore

/** Which faces of a container can be seen. */
interface Shown {
  readonly front: boolean;
  readonly back: boolean;
  readonly west: boolean;
  readonly east: boolean;
  readonly top: boolean;
}
const ALL: Shown = { front: true, back: true, west: true, east: true, top: true };

/** One container along x, standing on `y`. */
export function container(b: PlaceBuilder, x: number, y: number, z: number, hue: number, shown = ALL): void {
  const [flat, fold] = HUES[hue % HUES.length]!;
  const [l, w, h] = [BOX.longM / 2, BOX.wideM / 2, BOX.highM];
  b.at(x, y, z, 0, () => {
    for (const s of [1, -1]) {
      if (s === 1 ? !shown.front : !shown.back) continue;
      for (let n = 0; n < FOLDS; n += 1) {
        const [from, to] = [-l + (n / FOLDS) * l * 2, -l + ((n + 1) / FOLDS) * l * 2];
        b.quad([from * s, 0, w * s], [to * s, 0, w * s], [to * s, h, w * s], [from * s, h, w * s], n % 2 === 0 ? flat : fold);
      }
    }
    for (const s of [1, -1]) {
      if (s === 1 ? !shown.east : !shown.west) continue;
      for (const [from, to, wears] of [[-w, -0.06, flat], [-0.06, 0.06, IRON], [0.06, w, flat]] as const)
        b.quad([l * s, 0, -from * s], [l * s, 0, -to * s], [l * s, h, -to * s], [l * s, h, -from * s], wears);
    }
    if (shown.top) b.quad([-l, h, w], [l, h, w], [l, h, -w], [-l, h, -w], fold);
  });
} // prettier-ignore

/** A block of them, higher in the middle than at its ends, on ground that may fall. */
export function boxBlock(
  b: PlaceBuilder,
  yard: Laid,
  [cx, cz, westY, eastY]: Block,
  roll: () => number,
  solids: Blocker[],
  mostHigh = 4,
): void {
  const { long, wide } = BLOCK;
  const high = Array.from({ length: long }, (_, i) => {
    const most = i === 0 || i === long - 1 ? mostHigh - 1 : mostHigh;
    return Array.from({ length: wide }, () => Math.max(1, most - Math.floor(roll() * roll() * 4)));
  });
  const at = (i: number, j: number): number => high[i]?.[j] ?? 0;
  for (let i = 0; i < long; i += 1) {
    const share = (i + 0.5) / long;
    const x = cx + (share - 0.5) * BLOCK_M.long;
    const y = westY + (eastY - westY) * share - SUNK_M;
    for (let j = 0; j < wide; j += 1) {
      const z = cz + ((j + 0.5) / wide - 0.5) * BLOCK_M.wide;
      for (let k = 0; k < at(i, j); k += 1) {
        container(b, x, y + k * BOX.highM, z, Math.floor(roll() * HUES.length), {
          front: at(i, j + 1) <= k,
          back: at(i, j - 1) <= k,
          west: at(i - 1, j) <= k,
          east: at(i + 1, j) <= k,
          top: k === at(i, j) - 1,
        });
      }
    }
    const half = BLOCK_M.long / long / 2;
    solids.push(
      yard.solid(
        x - half,
        cz - BLOCK_M.wide / 2,
        x + half,
        cz + BLOCK_M.wide / 2,
        y + Math.max(...high[i]!) * BOX.highM,
      ),
    );
  }
}
