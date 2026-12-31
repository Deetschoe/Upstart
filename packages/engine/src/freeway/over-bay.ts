/** Who is near enough to the Bay Bridge to see it as it is. Its roads are laid by `./bay-line.ts`. */

import { BRIDGE } from './bay-line.js';

/** Seen from farther than this it is all haze, and a few strokes do (`../bay/far-places.ts`). */
const SEEN_M = 3300;
export const isBayBridgeNear = (x: number, z: number): boolean =>
  Math.hypot(x - BRIDGE.at.x, z - BRIDGE.at.z) < SEEN_M;
