/**
 * Where the car is waiting when a session starts.
 *
 * It used to stand a fixed step from the player, which on the lane was half on the pavement against
 * a wall and on Valencia was pushed by the shopfronts onto a street tree, trunk through bonnet.
 * The kerbs near the places a session starts were measured in the bake instead.
 */

import { InstancedMesh, Matrix4, Vector3 } from 'three';
import type { PlacedFeature } from '../stream/delta-layer.js';
import type { ResidentTile } from '../stream/tile-loader.js';

export interface CarSpot {
  readonly startX: number;
  readonly startZ: number;
  readonly startHeadingRad: number;
}

/** Both streets run this far off north. */
const STREET_TURN_RAD = 0.078;

/** Against the kerb, on the side whose traffic goes the way the car faces. */
export const KERB_SPOTS: readonly CarSpot[] = Object.freeze([
  // The lane the game starts on, a few metres behind somebody setting off for 16th.
  Object.freeze({ startX: -113.3, startZ: 1632, startHeadingRad: STREET_TURN_RAD }),
  // Valencia, short of the parklet.
  Object.freeze({ startX: -219.75, startZ: 1698, startHeadingRad: Math.PI + STREET_TURN_RAD }),
]);

/** Any further and it is not the player's car, it is a car. */
const WALK_M = 25;

/** The nearest kerb spot to a spawn, or a step away from it where no kerb is known. */
export function carSpotNear(x: number, z: number): CarSpot {
  let best: CarSpot = { startX: x + 6, startZ: z + 4, startHeadingRad: 0 };
  let bestM = WALK_M;
  for (const spot of KERB_SPOTS) {
    const awayM = Math.hypot(spot.startX - x, spot.startZ - z);
    if (awayM < bestM) {
      best = spot;
      bestM = awayM;
    }
  }
  return best;
}

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Nothing further from the player than this can be under a car brought to them. */
const POSTS_WITHIN_M = 10;
/** Painted on the road: a car may stand on it. */
const PAINT = 'mdl_blockpaint';

/**
 * Every tree trunk, lamp post, meter and the like round a point. For when a car is put down, not
 * for every frame: it reads the instances back off the meshes.
 */
export function postsNear(
  tiles: readonly ResidentTile[],
  features: readonly PlacedFeature[],
  { x, z }: Spot,
): readonly Spot[] {
  const posts: Spot[] = [];
  const consider = (post: Spot): void => {
    if (Math.hypot(post.x - x, post.z - z) < POSTS_WITHIN_M) {
      posts.push({ x: post.x, z: post.z });
    }
  };
  const matrix = new Matrix4();
  const at = new Vector3();
  for (const { scene } of tiles) {
    for (const object of scene.objects) {
      if (object instanceof InstancedMesh) {
        for (let instance = 0; instance < object.count; instance += 1) {
          object.getMatrixAt(instance, matrix);
          consider(at.setFromMatrixPosition(matrix).add(object.position));
        }
      }
    }
  }
  for (const feature of features) {
    if (!feature.modelId.startsWith(PAINT)) {
      consider(feature);
    }
  }
  return posts;
}

/** Half a car, with room for half a trunk and a hand's width between them. */
const CLEAR_ACROSS_M = 1.3;
const CLEAR_ALONG_M = 2.6;

/** Whether a car could be put down here without one of `posts` coming up through it. */
export function isClearOfPosts(
  { x, z, headingRad }: Spot & { readonly headingRad: number },
  posts: readonly Spot[],
): boolean {
  const sin = Math.sin(headingRad);
  const cos = Math.cos(headingRad);
  return !posts.some(
    (post) =>
      Math.abs((post.x - x) * cos - (post.z - z) * sin) < CLEAR_ACROSS_M &&
      Math.abs((post.x - x) * sin + (post.z - z) * cos) < CLEAR_ALONG_M,
  );
}
