/**
 * The deterministic benchmark route — a scripted drive that is a pure function of
 * simulated time.
 *
 * A benchmark that lets a human drive measures the human. Two runs differ because the
 * second one clipped a kerb, and the 4 ms regression you were chasing disappears into the
 * difference between two laps. So the route is data: a list of segments holding constant
 * axes, sampled by elapsed time. Same clock, same line, every run, on every machine.
 *
 * ## Why the axes are constant inside a segment
 *
 * There is deliberately no smoothing here. `updateSteerAngle` already rate-limits the
 * wheels and the car's mass already resists the throttle, and those two are precisely
 * what the benchmark exists to exercise. Pre-smoothing the input would hide the steer rate
 * limit behind a second, softer curve and the run would stop measuring the thing we ship.
 * A segment boundary is a step input, which is the harshest honest test of both.
 *
 * ## Why these segments, and why these durations
 *
 * Each one buys a specific claim Phase 0 makes, and the durations were chosen by
 * integrating `stepVehicle` with {@link DEFAULT_VEHICLE_TUNING} rather than by taste:
 *
 * - **launch** (6 s) reaches ~24 m/s. Worth knowing: the *practical* top speed is ~27 m/s,
 *   not the tuned 45 m/s cap, because the engine's top-speed taper and quadratic drag
 *   reach equilibrium there. Six seconds puts the car deep into that taper, where the
 *   force curve is flattest and a tuning mistake shows up as a car that will not pull.
 * - **sweepers** (4 s each) sit exactly on the 13 m/s² grip ceiling, so the lateral clamp
 *   in `yawRateRadPerS` is live for eight continuous seconds. They run right-then-left
 *   because `+z` is South and the yaw rate carries a sign flip because of it; a mirrored
 *   pair is the cheapest way for an asymmetry bug to show up as a route that drifts.
 * - **threshold brake** (1.75 s) is sized to just stop the car from ~27 m/s. That is the
 *   frame where `integrateSpeed`'s zero-crossing guard fires, and the segment ends within
 *   a whisker of standstill rather than driving away backwards.
 * - **reverse flick** (1.25 s) uses the same negative axis one segment later. Now that the
 *   car is stopped, `resolveDriveInput` reads it as reverse instead of brake — the exact
 *   hand-off that makes a hand-rolled arcade controller feel broken when it is wrong.
 * - **chicane** (1.5 s each) runs at 4-9 m/s, where the speed-sensitive steer limit is
 *   near its 0.62 rad maximum, so full lock is genuinely reachable.
 * - **handbrake hairpin** (1.5 s) is a closed-throttle full-lock turn: the pass where
 *   lateral load and the tightest turn radius coincide.
 * - **prop straight** (6.25 s) is a flat-out run with no steering, aimed down the dense
 *   prop field. This is the segment that proves the 10,000 instances are on screen and
 *   being submitted, not culled off to the side while the frame time looks great.
 * - **stop / rest** (2.25 s together) bleed the speed back off so the loop closes.
 *
 * ## Why it closes the loop
 *
 * Integrating the route repeatedly shows lap 2 and lap 3 ending at the same speed as
 * lap 1, to the digit: the launch saturates against the drag equilibrium and washes out
 * whatever small speed the previous lap left behind. That makes the route a fixed point,
 * so a 90 s run really is three comparable laps and not one lap plus two increasingly
 * fast ones.
 *
 * Every duration is a multiple of 0.25 s, which is exact in binary floating point, so
 * {@link BENCHMARK_ROUTE_DURATION_S} sums to exactly 30 with no drift to apologise for.
 *
 * Pure by construction: no `Date`, no `Math.random`, no `three`.
 */

/** One phase of the scripted drive. Axes are held constant for the whole segment. */
export interface RouteSegment {
  readonly durationS: number;
  /** `-1` full back, `+1` full forward. Fed to `resolveDriveInput`, not to the throttle. */
  readonly forwardAxis: number;
  /** `-1` full left, `+1` full right, matching `VehicleInput.steer`. */
  readonly steerAxis: number;
  /**
   * Whether the handbrake is held.
   *
   * A route-level intent the harness translates into `VehicleInput.handbrake`. It was
   * declared here before the vehicle had a handbrake channel at all, precisely so that
   * adding one later would not invalidate every recorded run by forcing a new route — and
   * that is exactly how it played out: the channel arrived, the route did not move.
   */
  readonly handbrake: boolean;
  /**
   * Short human name, e.g. `'sweeper left'`.
   *
   * The point of the label is diagnosis: "the worst frame landed in `prop straight`"
   * names a suspect, where "the worst frame was at t=24.1 s" names nothing.
   */
  readonly label: string;
}

function segment(
  label: string,
  durationS: number,
  forwardAxis: number,
  steerAxis: number,
  handbrake = false,
): RouteSegment {
  return Object.freeze({ durationS, forwardAxis, steerAxis, handbrake, label });
}

/**
 * The route itself.
 *
 * The sweepers use 0.35 rather than full lock because at ~26 m/s the steer limit has
 * already narrowed to ~0.21 rad; asking for full lock there would command an angle the
 * car cannot give and turn a sustained sweeper into a clipped one.
 */
export const BENCHMARK_ROUTE: readonly RouteSegment[] = Object.freeze([
  segment('launch', 6.0, 1, 0),
  segment('sweeper right', 4.0, 1, 0.35),
  segment('sweeper left', 4.0, 1, -0.35),
  segment('threshold brake', 1.75, -1, 0),
  segment('reverse flick', 1.25, -1, -0.6),
  segment('chicane left', 1.5, 0.5, -1),
  segment('chicane right', 1.5, 0.5, 1),
  segment('handbrake hairpin', 1.5, 0, 1, true),
  segment('prop straight', 6.25, 1, 0),
  segment('stop', 1.75, -1, 0),
  segment('rest', 0.5, 0, 0),
]);

function totalDurationS(route: readonly RouteSegment[]): number {
  let total = 0;
  for (const entry of route) {
    total += entry.durationS;
  }
  return total;
}

/**
 * Exactly 30 s, computed rather than asserted.
 *
 * Summing the segments means editing a duration cannot leave a stale total behind, which
 * would silently desynchronise the loop point from the drive.
 */
export const BENCHMARK_ROUTE_DURATION_S: number = totalDurationS(BENCHMARK_ROUTE);

/**
 * The segment active at `elapsedS`.
 *
 * Wraps past the end so a long soak run keeps driving, and clamps at the front so the
 * warm-up period before measurement starts — which the harness runs at negative elapsed
 * time — sits on the start line rather than somewhere in the middle of the lap.
 */
export function routeSegmentAt(
  elapsedS: number,
  route: readonly RouteSegment[] = BENCHMARK_ROUTE,
): RouteSegment {
  const first = route[0];
  if (first === undefined) {
    throw new Error(
      'routeSegmentAt: the route is empty; a benchmark route needs at least one segment.',
    );
  }

  const total = totalDurationS(route);
  // `!(elapsedS > 0)` also catches NaN, which a caller can produce from an uninitialised
  // clock. Showing that as "on the start line" beats indexing the route with garbage.
  if (total <= 0 || !(elapsedS > 0)) {
    return first;
  }

  let cursorS = elapsedS % total;
  for (const candidate of route) {
    if (cursorS < candidate.durationS) {
      return candidate;
    }
    cursorS -= candidate.durationS;
  }

  // Unreachable for the shipped route, whose durations sum exactly. A caller-supplied
  // route with inexact durations can leave a few ULPs past the last boundary; finishing
  // the lap is the right answer there, and it keeps the function total.
  return route[route.length - 1] ?? first;
}

/** The driver intent at `elapsedS`. What the harness feeds the vehicle each frame. */
export function routeAxesAt(
  elapsedS: number,
  route: readonly RouteSegment[] = BENCHMARK_ROUTE,
): { readonly forwardAxis: number; readonly steerAxis: number; readonly handbrake: boolean } {
  const active = routeSegmentAt(elapsedS, route);
  return {
    forwardAxis: active.forwardAxis,
    steerAxis: active.steerAxis,
    handbrake: active.handbrake,
  };
}
