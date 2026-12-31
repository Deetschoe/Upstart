/** Who is near enough to the Bay Bridge to see it as it is. Its roads are laid by `./bay-line.ts`. */

import { BRIDGE, LOOP, toWorld } from './bay-line.js';

/** Seen from farther than this it is all haze, and a few strokes do (`../bay/far-places.ts`). */
const SEEN_M = 3300;
export const isBayBridgeNear = (x: number, z: number): boolean =>
  Math.hypot(x - BRIDGE.at.x, z - BRIDGE.at.z) < SEEN_M;

/** The island has a hill of its own for whoever comes near, and is part of the far shore before. */
const ISLAND_M = 2000;
/** Fetched a little earlier than it is seen. */
const AHEAD_M = 250;
const ISLAND = toWorld(LOOP.midX, 0);
const fromIsland = (x: number, z: number): number => Math.hypot(x - ISLAND.x, z - ISLAND.z);
export const isIslandNear = (x: number, z: number): boolean =>
  isBayBridgeNear(x, z) && fromIsland(x, z) < ISLAND_M;
export const isIslandAhead = (x: number, z: number): boolean =>
  fromIsland(x, z) < ISLAND_M + AHEAD_M;

/** Nearer to the island than to the city: its shore is the one to be brought to from here. */
const SIDE_M = 1500;
export const isIslandSide = (x: number, z: number): boolean => fromIsland(x, z) < SIDE_M;
