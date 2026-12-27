/**
 * Where a cart may stand.
 *
 * The scatter is a ring of points around the player that knows nothing about the city, and
 * around the Mission spawn about half of that ring is *rooftops*: a height probe answers with
 * the roof, so the cart was put there, fourteen metres over the street. This module is the
 * part that looks at the city and picks a better spot nearby: the pavement, and never the
 * carriageway, a building or a walled back yard. A cart with no pavement in reach goes away and
 * comes back where there is one.
 *
 * Two sources, both injected. A height probe is always there. A {@link SurfaceProbe} knows
 * what the ground *is* and exists only over baked tiles; without it the rule falls back to
 * "can somebody walk from the player to here", which needs nothing but heights and so also
 * works on the full-size San Francisco model.
 */

import {
  BatchedMesh,
  InstancedMesh,
  Mesh,
  Raycaster,
  Vector3,
  type BufferAttribute,
  type InterleavedBufferAttribute,
  type Intersection,
  type Object3D,
} from 'three';

export type GroundSurface = 'pavement' | 'road' | 'yard' | 'building' | 'unknown';

export type HeightProbe = (x: number, z: number) => number;
export type SurfaceProbe = (x: number, z: number) => GroundSurface;

/** Half a cart plus a hand's width: the clearance kept from walls. */
const CLEARANCE_M = 0.5;
/** More than this across a cart's own footprint and it is standing on an edge. */
const MAX_FOOTPRINT_STEP_M = 0.45;
/** A pace. The walk test samples this often, so a wall thinner than it can be missed. */
const WALK_STEP_M = 1;
/** Steeper than any San Francisco pavement, and far shorter than any wall. */
const MAX_WALK_RISE_M = 0.8;
/** How far from the asked-for point a better one is looked for. */
const SEARCH_RADIUS_M = 12;
export const SITE_ATTEMPTS = 36;
/** The golden angle: successive candidates never line up, so a thin pavement gets hit. */
const GOLDEN_ANGLE_RAD = 2.399963;

/** Beside a wall is where the pavement is, so this is how "pavement" is said in heights. */
const WALL_DISTANCES_M: readonly number[] = Object.freeze([1.5, 3]);
const WALL_RISE_M = 2.5;

/** How far from a perched player the street is looked for, and how far below. */
const STREET_RADII_M: readonly number[] = Object.freeze([8, 16, 24, 32]);
const PERCHED_ABOVE_M = 5;

/** How far out the carriageway is looked for. Mission pavements are 3 to 5 m wide. */
const KERB_DISTANCES_M: readonly number[] = Object.freeze([1.2, 3]);

const RAY_FROM_M = 400;
const DOWN = new Vector3(0, -1, 0);

/** Lighter than this is pavement, darker than the other is asphalt. */
const PAVEMENT_LEVEL = 0.4;
const ROAD_LEVEL = 0.3;
/** Grass and earth have this much less blue in them than red and green. */
const YARD_WARMTH = 0.03;

/**
 * What the ground is, from its vertex colour.
 *
 * A tile stores no surface type, only colour. It has two sets of them: the bake's (asphalt about
 * 0.22, yards a greenish 0.38, pavement 0.50) and what `stream/city-surface.ts` repaints them in
 * where it recognises a street (0.10, a green 0.24, and 0.43). A repainted yard is as dark as
 * baked asphalt, so it takes the hue as well as the level to tell those apart.
 */
export function surfaceFromColour(red: number, green: number, blue: number): GroundSurface {
  const level = (red + green + blue) / 3;
  if (level > PAVEMENT_LEVEL) {
    return 'pavement';
  }
  return level < ROAD_LEVEL && (red + green) / 2 - blue < YARD_WARMTH ? 'road' : 'yard';
}

/**
 * A {@link SurfaceProbe} over streamed tiles.
 *
 * @param objectsAt The covering tile's scene objects, or `null` where there is no tile.
 */
export function createTileSurfaceProbe(
  objectsAt: (x: number, z: number) => readonly Object3D[] | null,
): SurfaceProbe {
  const ray = new Raycaster();
  const origin = new Vector3();
  const targets: Object3D[] = [];
  const hits: Intersection[] = [];

  return (x, z) => {
    const objects = objectsAt(x, z);
    if (objects === null) {
      return 'unknown';
    }
    targets.length = 0;
    for (const object of objects) {
      // Instanced props are street trees: a cart under a canopy is still on the pavement.
      if (!(object instanceof InstancedMesh)) {
        targets.push(object);
      }
    }
    ray.set(origin.set(x, RAY_FROM_M, z), DOWN);
    hits.length = 0;
    ray.intersectObjects(targets, false, hits);
    const hit = hits[0];
    if (hit === undefined) {
      return 'unknown';
    }
    if (hit.object instanceof BatchedMesh) {
      return 'building';
    }
    const colour: BufferAttribute | InterleavedBufferAttribute | undefined =
      hit.object instanceof Mesh ? hit.object.geometry.getAttribute('color') : undefined;
    if (colour === undefined || hit.face === null || hit.face === undefined) {
      return 'unknown';
    }
    const vertex = hit.face.a;
    return surfaceFromColour(colour.getX(vertex), colour.getY(vertex), colour.getZ(vertex));
  };
}

/** True when the ground from `from` to `(x, z)` never jumps by more than a person can step. */
export function isWalkable(
  fromX: number,
  fromZ: number,
  x: number,
  z: number,
  heightAt: HeightProbe,
): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(x - fromX, z - fromZ) / WALK_STEP_M));
  let previous = heightAt(fromX, fromZ);
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    const height = heightAt(fromX + (x - fromX) * t, fromZ + (z - fromZ) * t);
    if (Math.abs(height - previous) > MAX_WALK_RISE_M) {
      return false;
    }
    previous = height;
  }
  return true;
}

/**
 * Where a walk to a cart should start for a player at `(x, z)`.
 *
 * Usually that is the player. But somebody on a roof, or flying over one, can walk nowhere,
 * and the street he is looking down at is still where the bins belong. So when the lowest
 * ground nearby is a storey or more down and out of reach, it is the start instead.
 */
export function streetNear(
  x: number,
  z: number,
  heightAt: HeightProbe,
): { readonly x: number; readonly z: number } {
  let lowestX = x;
  let lowestZ = z;
  const own = heightAt(x, z);
  let lowest = own;
  for (const radius of STREET_RADII_M) {
    for (let step = 0; step < 8; step += 1) {
      const angle = (step / 8) * Math.PI * 2;
      const sampleX = x + Math.sin(angle) * radius;
      const sampleZ = z + Math.cos(angle) * radius;
      const height = heightAt(sampleX, sampleZ);
      if (height < lowest) {
        lowest = height;
        lowestX = sampleX;
        lowestZ = sampleZ;
      }
    }
  }
  const perched = own - lowest > PERCHED_ABOVE_M && !isWalkable(x, z, lowestX, lowestZ, heightAt);
  return perched ? { x: lowestX, z: lowestZ } : { x, z };
}

/** The heading away from a wall close by, or `null` in the open. */
export function wallHeading(x: number, z: number, heightAt: HeightProbe): number | null {
  const height = heightAt(x, z);
  for (const distance of WALL_DISTANCES_M) {
    for (let step = 0; step < 8; step += 1) {
      const angle = (step / 8) * Math.PI * 2;
      const rise = heightAt(x + Math.sin(angle) * distance, z + Math.cos(angle) * distance);
      if (rise - height > WALL_RISE_M) {
        return angle + Math.PI;
      }
    }
  }
  return null;
}

/** The `attempt`th place to look around a point. Zero is the point itself. */
export function siteCandidate(
  x: number,
  z: number,
  attempt: number,
): { readonly x: number; readonly z: number } {
  const radius = SEARCH_RADIUS_M * Math.sqrt(attempt / SITE_ATTEMPTS);
  const angle = attempt * GOLDEN_ANGLE_RAD;
  return { x: x + Math.sin(angle) * radius, z: z + Math.cos(angle) * radius };
}

export type SiteVerdict = 'good' | 'fallback' | 'refused';

/**
 * Whether a cart may stand at `(x, z)`.
 *
 * @param canReach Asked only where the surface is unknown.
 *
 * Ordered cheapest first, because each probe is a ray against a tile and most candidates
 * fall at the first one.
 */
export function judgeSite(
  x: number,
  z: number,
  heightAt: HeightProbe,
  surfaceAt: SurfaceProbe | null,
  canReach: (x: number, z: number) => boolean,
): SiteVerdict {
  const surface = surfaceAt?.(x, z) ?? 'unknown';
  // Yards go with the buildings: nearly every one in the Mission is walled in by houses.
  // On the carriageway the cars drive through it.
  if (surface === 'building' || surface === 'yard' || surface === 'road') {
    return 'refused';
  }
  const height = heightAt(x, z);
  for (let side = 0; side < 4; side += 1) {
    const sideX = x + (side === 0 ? CLEARANCE_M : side === 1 ? -CLEARANCE_M : 0);
    const sideZ = z + (side === 2 ? CLEARANCE_M : side === 3 ? -CLEARANCE_M : 0);
    if (Math.abs(heightAt(sideX, sideZ) - height) > MAX_FOOTPRINT_STEP_M) {
      return 'refused';
    }
  }
  if (surface === 'pavement') {
    return 'good';
  }
  // Nothing says what this is, so ask whether anybody could get to it, and take the foot of
  // a wall over open ground, which is as likely as not the middle of a road.
  if (!canReach(x, z)) {
    return 'refused';
  }
  return wallHeading(x, z, heightAt) === null ? 'fallback' : 'good';
}

/**
 * The heading that turns a cart's front to the nearest carriageway, or `null`.
 *
 * Carts are put out facing the truck. It is a small thing that makes a row of them look
 * placed instead of dropped, and it shows the player the side with the mark on it.
 */
export function kerbHeading(x: number, z: number, surfaceAt: SurfaceProbe): number | null {
  for (const distance of KERB_DISTANCES_M) {
    for (let step = 0; step < 8; step += 1) {
      const angle = (step / 8) * Math.PI * 2;
      if (surfaceAt(x + Math.sin(angle) * distance, z + Math.cos(angle) * distance) === 'road') {
        return angle;
      }
    }
  }
  return null;
}
