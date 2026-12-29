/** What the coast is put together from: each part has its meshes, its floors and its things to do. */

import type { Mesh } from 'three';

import type { Room } from '../runtime/world-layer.js';
import type { Spot, Step } from '../sights/scene.js';
import type { Blocker } from '../world/blockers.js';
import type { LandSurface } from '../world/sf-landing.js';

/** One object, rewritten every frame. */
export interface CoastNow extends Step {
  /** Of the day the sky is showing. */
  minute: number;
  /** Where the sun is: how high, `1` for overhead, and the way to it on the ground. */
  sunUp: number;
  sunX: number;
  sunZ: number;
}

export interface CoastPart {
  readonly meshes: readonly Mesh[];
  readonly solids?: readonly Blocker[];
  step?(now: Readonly<CoastNow>): void;
  offer?(now: Readonly<CoastNow>): Spot | null;
  /** Its floor at a place, for somebody whose feet were at `y`. */
  floorAt?(x: number, z: number, y: number): number | null;
  surfaceAt?(x: number, z: number): LandSurface | null;
  readonly inSeat?: boolean;
  readonly isSittingDown?: boolean;
  /** The room somebody is in now. */
  readonly room?: Room | null;
  collectMovers?(x: number, z: number, radiusM: number, out: Blocker[]): void;
  setShown(isShown: boolean): void;
  leave?(): void;
  dispose?(): void;
}

/** Always the same answer for the same number, `0`–`1`. */
export const chance = (n: number): number => {
  const wild = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return wild - Math.floor(wild);
};

export const smooth = (from: number, to: number, at: number): number => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export const mix = (from: number, to: number, t: number): number => from + (to - from) * t;

/** A colour `k` times as bright, with a little of its own. */
export function shade(hex: number, k: number): number {
  const part = (by: number): number => Math.min(255, Math.round(((hex >> by) & 255) * k));
  return (part(16) << 16) | (part(8) << 8) | part(0);
}

/** One colour on its way to another. */
export function blend(from: number, to: number, t: number): number {
  const part = (by: number): number => Math.round(mix((from >> by) & 255, (to >> by) & 255, t));
  return (part(16) << 16) | (part(8) << 8) | part(0);
}
