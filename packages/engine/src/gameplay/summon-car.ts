/**
 * `/car` — bring the car to the player instead of walking back to it.
 *
 * There is one car in the world, it is where you last left it, and the walk back from the far
 * side of the bake is nine hundred metres of nothing happening. This command closes that
 * distance: the car appears just ahead, pointing the way you are pointing, so getting in and
 * driving off is two steps and a keypress rather than two steps and a three-point turn.
 *
 * Positions are local ENU metres, and headings follow the convention `vehicle/vehicle-math.ts`
 * states once and everything else obeys: `+x` East, `+z` **South**, forward for a heading `θ`
 * is `(sin θ, cos θ)`, so `θ = 0` faces South. The character controller heads the same way —
 * it integrates `sin`/`cos` of its own heading into `x`/`z` — which is what makes the player's
 * facing directly usable as the car's heading here, with no conversion and no minus sign.
 *
 * The command does not own the car. It works out one spot and hands it over, the same split
 * `teleport.ts` and `sf-tour.ts` use: the arithmetic is here and testable in Node, the scene
 * graph is in the runtime.
 */

import type { ChatCommand, ChatReply } from '../ui/chat.js';

/** Where the car ends up, in local ENU metres. */
export interface SummonSpot {
  readonly x: number;
  readonly z: number;
  readonly headingRad: number;
}

/**
 * How far in front of the player the car is put, in metres.
 *
 * Measured against the two numbers in `runtime/runtime.ts` that decide whether this feels
 * right. `CAR_HALF_LENGTH_M` is 2.2, and the car arrives facing away, so its rear bumper
 * lands 1.8 m from the player's centre — about 1.45 m clear of the 0.35 m `PLAYER_RADIUS_M`,
 * which is the part that matters: a car that materialises overlapping the player is a car
 * that shoves them out of the way, or worse, runs them over on its first metre.
 *
 * `VEHICLE_ENTER_REACH_M` is 1.6, measured from the body rather than the centre, so at 4 m
 * the door is a single step outside boarding range. That is deliberate rather than tight:
 * summoning a car already in reach makes the boarding key fire on whatever the player presses
 * next, and the car appearing *around* you reads as a bug even when it is not.
 */
export const SUMMON_DISTANCE_M = 4;

/**
 * The spot `distanceM` ahead of a player facing `facingRad`.
 * Pure arithmetic, so it is the part that gets tested.
 */
export function summonSpot(
  playerX: number,
  playerZ: number,
  facingRad: number,
  distanceM: number,
): SummonSpot {
  return {
    x: playerX + Math.sin(facingRad) * distanceM,
    z: playerZ + Math.cos(facingRad) * distanceM,
    // The car's heading is the player's, not the reverse of it: you walk to the back of the
    // car, get in, and the road is already in front of the bonnet.
    headingRad: facingRad,
  };
}

export interface SummonCarCommandOptions {
  /** Where the player is and which way they are looking, sampled when the command runs. */
  readonly player: () => { readonly x: number; readonly z: number; readonly facingRad: number };
  /** Puts the car there. The runtime owns the car; this command only asks. */
  readonly place: (spot: SummonSpot) => void;
}

const USAGE = 'Usage: /car — parks the car just in front of you, facing your way.';

export function summonCarCommand(options: SummonCarCommandOptions): ChatCommand {
  const { player, place } = options;

  return {
    name: 'car',
    usage: USAGE,
    summary: 'Park the car in front of you.',
    group: 'travel',
    run(args: readonly string[]): ChatReply {
      const [first] = args;
      if (first !== undefined) {
        return { tone: 'error', text: `Not something /car takes: "${first}". ${USAGE}` };
      }

      const here = player();
      place(summonSpot(here.x, here.z, here.facingRad, SUMMON_DISTANCE_M));
      return {
        tone: 'system',
        text: `Car parked ${SUMMON_DISTANCE_M} m ahead, facing the same way you are.`,
      };
    },
  };
}
