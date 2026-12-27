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
  /** Given for both, somebody on another floor is out of reach: shops are under the street. */
  readonly y?: number;
  /** Reach to its middle, for something bigger than a person. A punch's reach when absent. */
  readonly reachM?: number;
}

/** More than a slope can put between two people within arm's reach, less than a storey. */
const FLOOR_GAP_M = 2.2;

function onAnotherFloor(a: MeleeSpot, b: MeleeSpot): boolean {
  return a.y !== undefined && b.y !== undefined && Math.abs(a.y - b.y) > FLOOR_GAP_M;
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
  if (distance > PUNCH_REACH_M || onAnotherFloor(origin, target)) return false;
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

/** How much farther a full half turn makes a target count, when choosing what to swing at. */
const TURN_PENALTY_M = 1.5;

/**
 * The heading that points a swing at the best thing in reach, or `null` with nothing there.
 *
 * A stick aims in the direction it walks, and nobody walks into a bin to line up a punch: they
 * stop beside it and press the button. Without this the fist goes past whatever they were
 * looking at. Near beats far, and in front beats behind; `maxTurnRad` keeps somebody running
 * past from being spun round.
 */
export function headingToTarget(
  origin: MeleeSpot,
  headingRad: number,
  candidates: Iterable<MeleeSpot>,
  maxTurnRad: number,
): number | null {
  let best: number | null = null;
  let bestCost = Infinity;
  for (const spot of candidates) {
    const dx = spot.x - origin.x;
    const dz = spot.z - origin.z;
    const distance = Math.hypot(dx, dz);
    if (distance > (spot.reachM ?? PUNCH_REACH_M) || distance <= 1e-3) continue;
    if (onAnotherFloor(origin, spot)) continue;
    const heading = Math.atan2(dx, dz);
    const turn = Math.abs(
      Math.atan2(Math.sin(heading - headingRad), Math.cos(heading - headingRad)),
    );
    const cost = distance + (turn / Math.PI) * TURN_PENALTY_M;
    if (turn <= maxTurnRad && cost < bestCost) {
      best = heading;
      bestCost = cost;
    }
  }
  return best;
}
