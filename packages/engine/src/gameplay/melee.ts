/**
 * The one reach-and-arc rule every punch target obeys.
 *
 * Extracted from `trash.ts` when players became targets, so bags and people can never
 * drift onto different rules: whatever a punch can reach, it reaches with exactly this
 * test. Pure — no scene, no three — which is what makes the rule testable in Node.
 */

/** How close the player has to be for a punch to connect. */
export const PUNCH_REACH_M = 1.9;

/**
 * How far off dead-ahead a punch still lands, as a cosine.
 *
 * 0.35 is a little over a 69° half-angle — a 138° arc in front of the player. Generous,
 * because the character turns to face travel and there is no lock-on: requiring a tight
 * cone would mean lining up on a sphere, which is not the game.
 */
export const PUNCH_ARC_COS = 0.35;

/** A horizontal spot. `LocalPosition` satisfies it; so does a bag. */
export interface MeleeSpot {
  readonly x: number;
  readonly z: number;
}

/**
 * Whether a punch thrown from `origin` along `headingRad` connects with `target`:
 * within {@link PUNCH_REACH_M}, inside the {@link PUNCH_ARC_COS} arc. A target the
 * player is standing inside has no meaningful direction to it, so the arc test is
 * skipped rather than being decided by floating-point noise.
 */
export function withinPunchArc(origin: MeleeSpot, headingRad: number, target: MeleeSpot): boolean {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const distance = Math.hypot(dx, dz);
  if (distance > PUNCH_REACH_M) return false;
  if (distance <= 1e-3) return true;
  // The mesh faces +z, so heading maps to a direction the way the controller builds it.
  return (dx * Math.sin(headingRad) + dz * Math.cos(headingRad)) / distance >= PUNCH_ARC_COS;
}

export interface MeleeTarget<T> {
  readonly target: T;
  readonly distanceM: number;
}

/**
 * The nearest candidate {@link withinPunchArc}, or `null`. One swing, one victim: hitting
 * everything in the arc would make a crowd an area attack, so whoever calls this hits
 * exactly what it returns and nothing else — the one-bag rule, generalised.
 */
export function nearestInArc<T>(
  origin: MeleeSpot,
  headingRad: number,
  candidates: Iterable<readonly [T, MeleeSpot]>,
): MeleeTarget<T> | null {
  let best: MeleeTarget<T> | null = null;
  for (const [target, spot] of candidates) {
    if (!withinPunchArc(origin, headingRad, spot)) continue;
    const distanceM = Math.hypot(spot.x - origin.x, spot.z - origin.z);
    if (best === null || distanceM < best.distanceM) {
      best = { target, distanceM };
    }
  }
  return best;
}
