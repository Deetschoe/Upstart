/**
 * The clip vocabulary the runtime is allowed to ask for.
 *
 * Names here are the converter's output (see `pipeline/src/characters/convert-character.py`),
 * which derives them from the Mixamo filenames. Anything the runtime references goes in
 * this file so a renamed source file breaks the build rather than silently playing nothing.
 */

/** Present in every character export. Loading fails without these. */
export const REQUIRED_CLIPS = Object.freeze([
  'idle',
  'walking',
  'running',
  'punch',
  'punchCombo',
  'ribHit',
  'death',
] as const);

/**
 * Used when present, skipped when not. The female set is deliberately half-complete
 * (see `docs/GAMEPLAY.md`); a missing clip degrades to the nearest required one rather
 * than blocking the character from loading at all.
 */
export const OPTIONAL_CLIPS = Object.freeze([
  // Mixamo's "In Place" exports. Preferred over `walking`/`running` for the sustained
  // locomotion loop: same stride, but authored as a seamless cycle at a cadence that
  // matches the controller's speeds, so the feet slide far less. See `AUTHORED_SPEED_MPS`
  // in animator.ts for the measured numbers.
  'loopedInPlaceWalking',
  'loopedInPlaceRunning',
  'idleToSprint',
  'runToStop',
  'fightingIdle',
  'standingIdleToFightIdle',
  'fightIdleToStandingIdle',
  'jump',
  // The jump taken at speed. `jump` is a standing hop with a crouch in it, and playing it
  // out of a run reads as the character stopping to jump.
  'runningJump',
  'jumpingUp',
  'hardLanding',
  'fallingToRoll',
  'leftTurn',
  'rightTurn',
  'leftStrafeWalking',
  'rightStrafeWalking',
  'enteringCar',
  'exitingCar',
  'driving',
  // Creative flight, held for as long as the player stays up. Like `driving` it is a pose
  // the controller cannot describe in metres per second, so the animator pins it with
  // `hold()` rather than blending it into the gait.
  'flying',
  // The drunk set, shipped in its own `clips-drunk.glb` and merged into the animator on
  // first drink. Optional because most sessions never load it — see `DRUNK_CLIPS`.
  'drunkIdle',
  'drunkWalk',
  'drunkRunForward',
  'drunkTurn',
] as const);

/**
 * The clips that arrive from `clips-drunk.glb` rather than the character's own GLB.
 *
 * They are a separate download on purpose. Fourteen clips is roughly a megabyte, most
 * sessions never take a drink, and the time-to-first-drive budget is 5 s — so this set is
 * fetched on the first sip and never before.
 */
export const DRUNK_CLIPS = Object.freeze([
  'drunkIdle',
  'drunkWalk',
  'drunkRunForward',
  'drunkTurn',
] as const);

export type RequiredClip = (typeof REQUIRED_CLIPS)[number];
export type OptionalClip = (typeof OPTIONAL_CLIPS)[number];
export type ClipName = RequiredClip | OptionalClip;

/**
 * Names the female pack exports under a different filename. Mapped rather than renamed at
 * source so re-exporting from Mixamo does not silently reintroduce the mismatch.
 */
export const CLIP_ALIASES: Readonly<Record<string, ClipName>> = Object.freeze({
  leftStrafeWalk: 'leftStrafeWalking',
  rightStrafeWalk: 'rightStrafeWalking',
  leftStrafe: 'leftStrafeWalking',
  rightStrafe: 'rightStrafeWalking',
});

/** Clips that play once and hand control back, rather than looping. */
export const ONE_SHOT_CLIPS: ReadonlySet<ClipName> = Object.freeze(
  new Set<ClipName>([
    'punch',
    'punchCombo',
    'ribHit',
    'death',
    'jump',
    'runningJump',
    'jumpingUp',
    'hardLanding',
    'fallingToRoll',
    'enteringCar',
    'exitingCar',
  ]),
);

/**
 * `death` holds its final pose; everything else returns to idle. Without this a corpse
 * springs back to standing the moment the clip ends.
 */
export const CLAMPED_CLIPS: ReadonlySet<ClipName> = Object.freeze(
  new Set<ClipName>(['death', 'driving']),
);

export function isRequiredClip(name: string): name is RequiredClip {
  return (REQUIRED_CLIPS as readonly string[]).includes(name);
}

export function isKnownClip(name: string): name is ClipName {
  return isRequiredClip(name) || (OPTIONAL_CLIPS as readonly string[]).includes(name);
}

/** Resolves an exported clip name to its canonical name, or `null` if unrecognised. */
export function canonicalClipName(exported: string): ClipName | null {
  if (isKnownClip(exported)) {
    return exported;
  }
  const alias = CLIP_ALIASES[exported];
  return alias ?? null;
}
