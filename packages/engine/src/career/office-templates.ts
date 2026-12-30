/** The six kinds of office, as numbers and colours. What is in a company's own comes on top. */

import type { OfficeTemplate } from '@upstart/shared';

import type { LabExtra } from './lab-room.js';
import { WARM, WHITE, type Lamp } from '../places/room-kit.js';

export type OfficeExtra =
  | 'lockers'
  | 'beams'
  | 'rug'
  | 'pendants'
  | 'whiteboard'
  | 'beanbags'
  | 'stripe'
  | 'shelves'
  | 'robots'
  | LabExtra;

export interface OfficeLook {
  readonly heightM: number;
  /** One is chosen for each company. */
  readonly walls: readonly number[];
  readonly floors: readonly number[];
  readonly ceiling: number;
  readonly trim: number;
  readonly deskTop: number;
  readonly deskM: { readonly w: number; readonly d: number };
  /** Two rows face to face, or everybody facing the elevator. */
  readonly pairs: boolean;
  /** Desks side by side before there is a gap. One of these is chosen. */
  readonly across: readonly number[];
  /** A bench has none: it has glassware, and a shelf of bottles along its far edge. */
  readonly screen: 'laptop' | 'monitor' | 'bench';
  readonly chair: 'chair' | 'stool';
  /** Glass on three sides, or a window here and there. */
  readonly glass: boolean;
  readonly extras: readonly OfficeExtra[];
  /** Room behind the last row, for what is deeper than a shelf. */
  readonly behindM?: number;
  readonly ambient: readonly [number, number, number];
  readonly lamp: Pick<Lamp, 'power' | 'reachM' | 'tint'>;
}

export const OFFICE_LOOKS: Readonly<Record<OfficeTemplate, OfficeLook>> = Object.freeze({
  'shared-desk': {
    heightM: 3.1,
    walls: [0xe9e3d6, 0xdfe6e0, 0xe6dcd0],
    floors: [0xb9a88e, 0xa9a59b, 0xc2ab8a],
    ceiling: 0xe8e4da,
    trim: 0x4a4e57,
    deskTop: 0xd8b487,
    deskM: { w: 1.25, d: 0.7 },
    pairs: true,
    across: [2, 3],
    screen: 'laptop',
    chair: 'chair',
    glass: false,
    extras: ['lockers', 'pendants'],
    ambient: [0.62, 0.6, 0.56],
    lamp: { power: 0.5, reachM: 3.2, tint: WARM },
  },
  loft: {
    heightM: 4.1,
    walls: [0xa9614a, 0x9c5a46, 0xb06d50],
    floors: [0x8a6242, 0x7b563a, 0x96704c],
    ceiling: 0x5a4636,
    trim: 0x2c2a2b,
    deskTop: 0xb98650,
    deskM: { w: 1.6, d: 0.8 },
    pairs: false,
    across: [1, 2],
    screen: 'monitor',
    chair: 'chair',
    glass: false,
    extras: ['beams', 'rug', 'pendants'],
    ambient: [0.58, 0.54, 0.48],
    lamp: { power: 0.62, reachM: 3.4, tint: WARM },
  },
  'startup-floor': {
    heightM: 3.4,
    walls: [0xf1f0ea, 0xe7edf2, 0xf2ebe4],
    floors: [0x8d949c, 0x9a9c98, 0x7f8c93],
    ceiling: 0x6d737b,
    trim: 0x30343c,
    deskTop: 0xf0eee6,
    deskM: { w: 1.4, d: 0.75 },
    pairs: true,
    across: [2, 3],
    screen: 'monitor',
    chair: 'chair',
    glass: false,
    extras: ['whiteboard', 'beanbags', 'stripe'],
    ambient: [0.66, 0.67, 0.68],
    lamp: { power: 0.46, reachM: 3.6, tint: WHITE },
  },
  lab: {
    heightM: 3.5,
    walls: [0xe6ebec, 0xdde5e6, 0xeceae2],
    floors: [0xb4babb, 0xa5adae, 0xbdbcb4],
    ceiling: 0xd9dddd,
    trim: 0x5b666b,
    deskTop: 0xcfd6d8,
    deskM: { w: 1.8, d: 0.9 },
    pairs: false,
    across: [1, 2],
    screen: 'laptop',
    chair: 'stool',
    glass: false,
    extras: ['shelves', 'robots', 'stripe'],
    ambient: [0.7, 0.72, 0.73],
    lamp: { power: 0.44, reachM: 3.6, tint: WHITE },
  },
  'wet-lab': {
    heightM: 3.5,
    walls: [0xeff2f0, 0xe6eef0, 0xf1efe8],
    floors: [0xc3cbc9, 0xb7c4c6, 0xcbc8bd],
    ceiling: 0xe4e8e7,
    trim: 0x6d7a80,
    // Black resin: nothing that is spilled on it leaves a mark, or so they are told.
    deskTop: 0x2b3034,
    deskM: { w: 1.7, d: 0.85 },
    pairs: true,
    across: [2],
    screen: 'bench',
    chair: 'stool',
    glass: false,
    extras: ['glass-front', 'hoods', 'freezers', 'robot-bench', 'coats', 'elements', 'stripe'],
    behindM: 2.5,
    ambient: [0.72, 0.75, 0.76],
    lamp: { power: 0.44, reachM: 3.6, tint: WHITE },
  },
  tower: {
    heightM: 3.2,
    walls: [0xe4e2dc, 0xd8dcdf, 0xe2dbd2],
    floors: [0x4f5a66, 0x5b5f63, 0x54504c],
    ceiling: 0xe9e8e3,
    trim: 0x3b4149,
    deskTop: 0xe7e1d6,
    deskM: { w: 1.5, d: 0.75 },
    pairs: true,
    across: [2],
    screen: 'monitor',
    chair: 'chair',
    glass: true,
    extras: ['rug'],
    ambient: [0.68, 0.68, 0.67],
    lamp: { power: 0.42, reachM: 3.4, tint: WHITE },
  },
});
