/**
 * The Stonemill door chime: a two-note bell when the player steps into the café's doorway
 * radius, re-armed on leaving.
 *
 * Only the *when* lives here. The bell itself is `audio/mixer.ts`'s, which owns the one
 * `AudioContext` — so the chime obeys the mute and follows the sound to a controller.
 */

export interface Chime {
  /** Call once a frame with the player's position. */
  update(x: number, z: number): void;
  /** How many times the chime has actually rung. Tests read this. */
  readonly rings: number;
}

export interface ChimeOptions {
  readonly x: number;
  readonly z: number;
  readonly radiusM?: number;
  /** Makes the sound. */
  readonly ring: () => void;
}

export function createDoorChime(options: ChimeOptions): Chime {
  const radius = options.radiusM ?? 6;
  let inside = false;
  let rings = 0;

  return {
    update(x: number, z: number): void {
      const near = Math.hypot(x - options.x, z - options.z) < radius;
      if (near && !inside) {
        options.ring();
        rings += 1;
      }
      inside = near;
    },
    get rings(): number {
      return rings;
    },
  };
}
