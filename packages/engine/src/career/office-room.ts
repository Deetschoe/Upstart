/** What a lobby, an office and the player's room have in common: a shell, lamps, and a floor. */

import type { BufferGeometry } from 'three';

import {
  RoomKit,
  type Hung,
  type Lamp,
  type RoomShell,
  type RoomSize,
  type Spot,
} from '../places/room-kit.js';
import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import type { Blocker } from '../world/blockers.js';
import { buildSigns, type SignSpot } from './office-signs.js';

export interface Origin {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Meshes for the origin they were built for, and everything the layer has to know about them. */
/** One piece that moves, turned and lowered about a point of the room. */
export interface MovingPart {
  readonly geometry: BufferGeometry;
  readonly at: { readonly x: number; readonly y: number; readonly z: number };
  readonly pose: (seconds: number) => { readonly turnRad: number; readonly downM: number };
}

export interface CareerRoom {
  readonly size: RoomSize;
  readonly body: BufferGeometry;
  readonly signs: BufferGeometry | null;
  readonly blockers: readonly Blocker[];
  readonly hung: readonly Hung[];
  readonly moving?: MovingPart;
}

/** Only the front wall of a shop is asked about this, and none of these rooms has one. */
const NO_FRONT: RoomShell['front'] = Object.freeze({
  width: 0,
  body: 0,
  trim: 0,
  door: 0,
  awning: null,
  posts: 0,
  planters: false,
});

export function createKit(
  id: string,
  size: RoomSize,
  light: Pick<RoomShell, 'ambient' | 'lamps'>,
  origin: Origin,
  night: boolean,
): RoomKit {
  return new RoomKit({ id, size, ...light, staff: [], guests: [], front: NO_FRONT }, origin, night);
}

export function finishRoom(kit: RoomKit, signs: readonly SignSpot[]): CareerRoom {
  return {
    size: kit.plan.size,
    body: kit.b.build(),
    signs: signs.length === 0 ? null : buildSigns(signs),
    blockers: kit.blockers,
    hung: kit.hung,
  };
}

/** A lamp every few metres under the ceiling, so no desk is in the dark. */
export function lampGrid(size: RoomSize, lamp: Pick<Lamp, 'power' | 'reachM' | 'tint'>): Lamp[] {
  const columns = Math.max(1, Math.round(size.width / 5));
  const rows = Math.max(1, Math.round(size.depth / 5));
  return Array.from({ length: columns * rows }, (_, i) => ({
    x: ((i % columns) + 0.5 - columns / 2) * (size.width / columns),
    y: size.height - 0.3,
    z: (Math.floor(i / columns) + 0.5) * (size.depth / rows),
    ...lamp,
  }));
}

export function plainWalls(
  kit: RoomKit,
  paint: Paint,
  which: readonly ('back' | 'front' | 'west' | 'east')[],
): void {
  const { width, depth, height } = kit.plan.size;
  for (const wall of which) {
    const across = wall === 'back' || wall === 'front' ? width : depth;
    kit.onWall(wall, () => {
      kit.b.tiledPanel(0, 0, 0, across, height, 1, paint);
      kit.b.box(0, 0, 0.02, across, 0.1, 0.04, { hex: 0x3a3d45 });
    });
  }
}

/** The way out of the elevator, or into it: on a wall, its middle at local x. */
export function addElevator(b: PlaceBuilder, x: number, trim: number): void {
  const [w, h] = [1.3, 2.2];
  b.box(x, h, 0.05, w + 0.3, 0.16, 0.1, { hex: trim });
  for (const side of [-1, 1]) {
    b.box(x + side * (w / 2 + 0.075), 0, 0.05, 0.15, h, 0.1, { hex: trim });
    b.box(x + (side * w) / 4, 0, 0.03, w / 2 - 0.015, h, 0.03, { hex: 0xb7bdc2 });
    b.box(x + side * 0.09, 0.9, 0.05, 0.02, 0.4, 0.02, { hex: 0x8a9197 });
  }
  b.box(x + w / 2 + 0.36, 1.05, 0.02, 0.14, 0.26, 0.03, { hex: 0x8a9197 });
  b.panel(x + w / 2 + 0.36, 1.14, 0.04, 0.07, 0.07, { hex: 0xffd98a, glow: 1.2 });
  b.panel(x, h + 0.04, 0.105, 0.34, 0.08, { hex: 0xffd98a, glow: 1.1 });
}

/** Where somebody stepping out of an elevator at the origin comes to stand. */
export const FROM_ELEVATOR: Spot = Object.freeze({ x: 0, z: 1.05, headingRad: 0 });
