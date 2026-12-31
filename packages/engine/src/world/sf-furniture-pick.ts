/**
 * Which of the city's trees and lamps are worth drawing from where the camera is.
 *
 * There are seventy thousand of them and room for a few thousand. A tree is drawn in full within a
 * street's width or two, as a dozen triangles beyond that, and not at all once it is past its own
 * limit. Trees in a park carry much further than those along a street, because from a hill a park
 * is its trees, and the street trees are behind the houses.
 */

import { chanceAt, SF_FURNITURE, slotOf, type SfFurniture } from './sf-furniture.js';

export const MOST_NEAR_TREES = 66;
export const MOST_FAR_TREES = 2400;
export const MOST_FITTINGS = 130;
export const MOST_PALMS = 90;

/** In full up to here. */
const NEAR_TREE_M = 62;
/** Out of the picture, but its shadow may well be in it. */
const SHADOW_M = 26;
/** Shrinks into the ground over the last part of its reach, and so is never seen to go. */
const SHRINK = 7;
/** What a tree takes round its foot. The gums of the great park are the tall ones. */
const TALLEST_M = 14;
const FITTING_M = 8;

/** How far off each kind is drawn, at the least and at the most. A place picks one between. */
const REACH_M: readonly (readonly [number, number])[] = [
  [210, 520],
  [650, 1500],
  [750, 1700],
  [420, 620],
  [150, 150],
  [70, 70],
  [60, 60],
  [220, 220],
  [80, 80],
];

/** Whether something `slackM` round could be seen. */
export type InView = (x: number, y: number, z: number, slackM: number) => boolean;

export interface Eye {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Rewritten by every {@link Picker.pick}. The numbers are places in `SfFurniture`'s lists. */
export interface Picked {
  /** Trees to draw in full, nearest first. */
  readonly near: readonly number[];
  readonly far: readonly number[];
  /** How much of its size each of `far` still has. */
  readonly farSize: readonly number[];
  /** Few enough to be drawn in full however far off: a palm is nothing like {@link far}. */
  readonly palms: readonly number[];
  readonly palmSize: readonly number[];
  /** Everything that is not a tree. */
  readonly fittings: readonly number[];
}

export interface Picker {
  pick(eye: Eye, inView: InView): Picked;
}

export function kindOf(furniture: SfFurniture, index: number): number {
  const { cols, rows, first } = furniture;
  let kind = 0;
  while (index >= first[slotOf(furniture, kind + 1, 0, 0)]! && kind * rows * cols < first.length) {
    kind += 1;
  }
  return kind;
}

export function createPicker(furniture: SfFurniture): Picker {
  const { squareM, minX, minZ, cols, rows, first, x, y, z } = furniture;
  /** Worked out once: it is asked for every tree in sight whenever the camera turns. */
  const reach = new Float32Array(x.length);
  for (let i = 0; i < x.length; i += 1) {
    const [least, most] = REACH_M[kindOf(furniture, i)]!;
    reach[i] = least + (most - least) * chanceAt(x[i]!, z[i]!, 1) ** 2;
  }
  const away = new Float32Array(x.length);
  let near: number[] = [];
  let far: number[] = [];
  let farSize: number[] = [];
  let fittings: number[] = [];
  let palms: number[] = [];
  const BINS = 100;
  const bins = new Uint32Array(BINS + 1);

  function look(kind: number, eye: Eye, inView: InView): void {
    const [, mostM] = REACH_M[kind]!;
    const isTree = kind <= SF_FURNITURE.palm;
    const roundM = isTree ? TALLEST_M : FITTING_M;
    const toCol = Math.min(cols - 1, Math.floor((eye.x + mostM - minX) / squareM));
    const toRow = Math.min(rows - 1, Math.floor((eye.z + mostM - minZ) / squareM));
    const fromCol = Math.max(0, Math.floor((eye.x - mostM - minX) / squareM));
    for (
      let row = Math.max(0, Math.floor((eye.z - mostM - minZ) / squareM));
      row <= toRow;
      row += 1
    ) {
      for (let col = fromCol; col <= toCol; col += 1) {
        const slot = slotOf(furniture, kind, col, row);
        const from = first[slot]!;
        const to = first[slot + 1]!;
        if (from === to) continue;
        const middleX = minX + (col + 0.5) * squareM;
        const middleZ = minZ + (row + 0.5) * squareM;
        const isBeside = Math.hypot(middleX - eye.x, middleZ - eye.z) < squareM * 0.71 + SHADOW_M;
        if (!isBeside && !inView(middleX, y[from]!, middleZ, squareM)) continue;
        for (let i = from; i < to; i += 1) {
          const awayM = Math.hypot(x[i]! - eye.x, y[i]! - eye.y, z[i]! - eye.z);
          if (awayM >= reach[i]!) continue;
          const isShadow = isTree && awayM < SHADOW_M;
          if (!isShadow && !inView(x[i]!, y[i]!, z[i]!, roundM)) continue;
          away[i] = awayM;
          if (kind === SF_FURNITURE.palm) palms.push(i);
          else if (!isTree) fittings.push(i);
          else if (awayM < NEAR_TREE_M) near.push(i);
          else far.push(i);
        }
      }
    }
  }

  const byDistance = (a: number, b: number): number => away[a]! - away[b]! || a - b;

  return {
    pick(eye, inView): Picked {
      near = [];
      far = [];
      farSize = [];
      fittings = [];
      palms = [];
      for (let kind = 0; kind < REACH_M.length; kind += 1) look(kind, eye, inView);
      near.sort(byDistance);
      if (near.length > MOST_NEAR_TREES) far.push(...near.splice(MOST_NEAR_TREES));
      palms.sort(byDistance);
      palms.length = Math.min(palms.length, MOST_PALMS);
      if (fittings.length > MOST_FITTINGS) {
        fittings.sort(byDistance);
        fittings.length = MOST_FITTINGS;
      }

      // Too many, and everybody's reach is shortened by the same share until they fit.
      let share = 1;
      if (far.length > MOST_FAR_TREES) {
        bins.fill(0);
        for (const i of far) bins[Math.floor((away[i]! / reach[i]!) * BINS)]! += 1;
        let kept = 0;
        let bin = 0;
        while (kept + bins[bin]! <= MOST_FAR_TREES) kept += bins[bin++]!;
        share = bin / BINS;
        far = far.filter((i) => away[i]! / reach[i]! < share);
      }
      far.length = Math.min(far.length, MOST_FAR_TREES);
      farSize = far.map((i) => Math.min(1, (1 - away[i]! / reach[i]! / share) * SHRINK));
      const palmSize = palms.map((i) => Math.min(1, (1 - away[i]! / reach[i]!) * SHRINK));
      return { near, far, farSize, palms, palmSize, fittings };
    },
  };
}
