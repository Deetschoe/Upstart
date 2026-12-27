/**
 * Getting a driver's feet back inside the car.
 *
 * The `driving` clip sits its feet at the height of its own root, and the car hangs that root
 * 0.10 m below the road so that the head clears the roof. That puts the soles 0.09 m under the
 * car's origin: hidden by a flat road, and sticking out below the sills the moment the car is
 * over a crest or off the ground. The seat cannot rise and the hands are already on the wheel,
 * so it is the knees that go up.
 */

import { Quaternion, Vector3, type AnimationClip } from 'three';

import { BONE_PREFIX, LOADED_BONE_PREFIX } from './rig.js';

/** The left foot reaches for the floor; the right rests higher, on the pedal. */
export const KNEE_LIFT_RAD: Readonly<Record<'Left' | 'Right', number>> = Object.freeze({
  Left: 0.34,
  Right: 0.17,
});

const HINGE = Object.freeze(new Vector3(1, 0, 0));

/**
 * Raises both thighs of a seated clip in place, once, when it is loaded. Each shin is turned
 * back by as much, so it keeps the angle it was animated at and simply rides up.
 */
export function liftSeatedFeet(clip: AnimationClip): void {
  const turn = new Quaternion();
  const key = new Quaternion();
  for (const track of clip.tracks) {
    for (const side of ['Left', 'Right'] as const) {
      const thigh = isBone(track.name, `${side}UpLeg`);
      if (!thigh && !isBone(track.name, `${side}Leg`)) continue;
      turn.setFromAxisAngle(HINGE, KNEE_LIFT_RAD[side] * (thigh ? 1 : -1));
      const { values } = track;
      for (let at = 0; at + 3 < values.length; at += 4) {
        key.fromArray(values, at);
        if (thigh) key.multiply(turn);
        else key.premultiply(turn);
        key.toArray(values, at);
      }
    }
  }
}

function isBone(track: string, bone: string): boolean {
  return (
    track === `${BONE_PREFIX}${bone}.quaternion` ||
    track === `${LOADED_BONE_PREFIX}${bone}.quaternion`
  );
}
