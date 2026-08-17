import { AnimationClip, Object3D, QuaternionKeyframeTrack } from 'three';
import { describe, expect, it } from 'vitest';

import { createAnimator } from './animator.js';
import type { ClipName } from './clips.js';

/**
 * A minimal but real clip: one bone, one rotation track, a stated duration.
 *
 * The animator is tested against `AnimationMixer` rather than a stub because everything
 * interesting it does — crossfades, weights, `finished` events — is the mixer's behaviour,
 * and a stub would only assert that the calls were made, not that they compose.
 */
function clip(name: string, durationS: number): AnimationClip {
  const track = new QuaternionKeyframeTrack(
    'bone.quaternion',
    [0, durationS],
    [0, 0, 0, 1, 0, 0, 0, 1],
  );
  return new AnimationClip(name, durationS, [track]);
}

function rig(): Object3D {
  const root = new Object3D();
  const bone = new Object3D();
  bone.name = 'bone';
  root.add(bone);
  return root;
}

function clips(names: readonly ClipName[]): Map<ClipName, AnimationClip> {
  return new Map(names.map((name) => [name, clip(name, 1)]));
}

const FULL: readonly ClipName[] = [
  'idle',
  'walking',
  'running',
  'loopedInPlaceWalking',
  'loopedInPlaceRunning',
  'punch',
  'punchCombo',
  'driving',
];

describe('animator', () => {
  it('prefers the looped in-place clips for locomotion', () => {
    const animator = createAnimator(rig(), clips(FULL));
    animator.update(0.1, 5);
    expect(animator.current).toBe('loopedInPlaceRunning');
    animator.update(0.1, 1);
    expect(animator.current).toBe('loopedInPlaceWalking');
  });

  it('falls back to the plain clips when the looped ones are absent', () => {
    // The female pack is deliberately half-complete; a missing clip must degrade rather
    // than leave the character in a bind pose.
    const animator = createAnimator(rig(), clips(['idle', 'walking', 'running', 'punch']));
    animator.update(0.1, 5);
    expect(animator.current).toBe('running');
    animator.update(0.1, 1);
    expect(animator.current).toBe('walking');
  });

  it('does not flicker between gaits at the threshold', () => {
    // A single threshold changes state every time speed crosses it, and speed hovers on it
    // constantly. Walking up to the run threshold and easing back must not oscillate.
    const animator = createAnimator(rig(), clips(FULL));
    animator.update(0.1, 1.5);
    expect(animator.current).toBe('loopedInPlaceWalking');

    // Just under the entry threshold: still walking.
    animator.update(0.1, 3.05);
    expect(animator.current).toBe('loopedInPlaceWalking');
    // Past it: running.
    animator.update(0.1, 3.2);
    expect(animator.current).toBe('loopedInPlaceRunning');
    // Back to just under the *entry* threshold: still running, because leaving costs more.
    animator.update(0.1, 3.05);
    expect(animator.current).toBe('loopedInPlaceRunning');
    // Below the exit threshold: walking again.
    animator.update(0.1, 2.4);
    expect(animator.current).toBe('loopedInPlaceWalking');
  });

  it('lets a one-shot own the pose while speed keeps changing underneath', () => {
    const animator = createAnimator(rig(), clips(FULL));
    animator.update(0.1, 5);
    expect(animator.play('punch')).toBe(true);
    expect(animator.current).toBe('punch');

    // Slowing to a stop mid-punch must not hand the pose back to idle.
    animator.update(0.1, 4);
    animator.update(0.1, 0);
    expect(animator.current).toBe('punch');

    // Once it finishes, locomotion resumes at whatever the speed now says.
    animator.update(1.2, 0);
    expect(animator.current).toBe('idle');
  });

  it('holds a clip regardless of speed until released', () => {
    const animator = createAnimator(rig(), clips(FULL));
    expect(animator.hold('driving')).toBe(true);

    // 20 m/s is well past the run threshold, and the right pose is still `driving`.
    animator.update(0.2, 20);
    expect(animator.current).toBe('driving');
    animator.update(0.2, 20);
    expect(animator.current).toBe('driving');

    animator.hold(null);
    animator.update(0.2, 0);
    expect(animator.current).toBe('idle');
  });

  it('stands a clamped death back up on release, and only on release', () => {
    const animator = createAnimator(rig(), clips([...FULL, 'death']));
    expect(animator.play('death')).toBe(true);
    // The clip finished long ago; `death` clamps and holds — no one stands up on their own.
    animator.update(2, 0);
    expect(animator.current).toBe('death');

    // The respawn: release hands the pose back to locomotion.
    animator.release();
    animator.update(0.2, 0);
    expect(animator.current).toBe('idle');

    // A second release with nothing playing is a no-op, not a fault.
    animator.release();
    animator.update(0.2, 0);
    expect(animator.current).toBe('idle');
  });

  it('refuses to hold or play a clip the character does not have', () => {
    const animator = createAnimator(rig(), clips(['idle', 'walking', 'running']));
    expect(animator.hold('driving')).toBe(false);
    expect(animator.play('punchCombo')).toBe(false);
  });

  it('requires an idle clip', () => {
    expect(() => createAnimator(rig(), clips(['walking']))).toThrow(/idle/);
  });

  it('reports clip durations so callers can time against the asset', () => {
    // The punch cooldown in the runtime is a fraction of the jab rather than a hardcoded
    // number of seconds, so that re-exporting the clip cannot silently invalidate it.
    const animator = createAnimator(rig(), clips(FULL));
    expect(animator.durations.get('punch')).toBe(1);
    expect(animator.durations.get('drunkWalk')).toBeUndefined();
  });

  it('ignores the drunk flag until the drunk clips have actually loaded', () => {
    // The set is a separate megabyte fetched on the first drink. Between the sip and the
    // response, the gait has to stay sober rather than falling into a missing clip.
    const animator = createAnimator(rig(), clips(FULL));
    animator.setDrunk(true);
    animator.update(0.1, 1);
    expect(animator.current).toBe('loopedInPlaceWalking');
    expect(animator.drunk).toBe(true);
  });

  it('swaps the whole locomotion triple once the drunk set arrives', () => {
    const animator = createAnimator(rig(), clips(FULL));
    animator.setDrunk(true);
    animator.addClips(clips(['drunkIdle', 'drunkWalk', 'drunkRunForward']));

    animator.update(0.1, 1);
    expect(animator.current).toBe('drunkWalk');
    animator.update(0.1, 5);
    expect(animator.current).toBe('drunkRunForward');
    animator.update(0.1, 0);
    expect(animator.current).toBe('drunkIdle');

    // The crossover has to be the drunk one, not the sober 3.1 m/s. A drunk character is
    // capped at 1.15 m/s, so against the sober threshold `drunkRunForward` was unreachable
    // — every drunk step, sprinting included, played the 0.63 m/s shuffle at its rate
    // ceiling with the feet sliding to keep up.
    animator.update(0.1, 1.15);
    expect(animator.current).toBe('drunkRunForward');
    animator.update(0.1, 0.76);
    expect(animator.current).toBe('drunkWalk');

    // And sobering up puts every one of them back.
    animator.setDrunk(false);
    animator.update(0.1, 1);
    expect(animator.current).toBe('loopedInPlaceWalking');
    animator.update(0.1, 0);
    expect(animator.current).toBe('idle');
  });

  it('stands in the guard stance while fighting, and only while standing', () => {
    // The stance replaces the idle slot alone. There is no fighting *walk* in either pack,
    // and playing a static guard pose while the character moves would slide it along the
    // ground — so walking out of a fight looks like walking, as it should.
    const animator = createAnimator(rig(), clips([...FULL, 'fightingIdle']));
    animator.setFighting(true);
    expect(animator.fighting).toBe(true);

    animator.update(0.1, 0);
    expect(animator.current).toBe('fightingIdle');
    animator.update(0.1, 1);
    expect(animator.current).toBe('loopedInPlaceWalking');

    animator.setFighting(false);
    animator.update(0.1, 0);
    expect(animator.current).toBe('idle');
  });

  it('keeps a drunk brawler in the stance, and degrades when there is no stance to take', () => {
    const drunkFighter = createAnimator(rig(), clips([...FULL, 'fightingIdle']));
    drunkFighter.setDrunk(true);
    drunkFighter.addClips(clips(['drunkIdle', 'drunkWalk', 'drunkRunForward']));
    drunkFighter.setFighting(true);
    drunkFighter.update(0.1, 0);
    expect(drunkFighter.current).toBe('fightingIdle');

    // The female pack has no `fightingIdle`. It must fall back rather than freeze.
    const unarmed = createAnimator(rig(), clips(FULL));
    unarmed.setFighting(true);
    unarmed.update(0.1, 0);
    expect(unarmed.current).toBe('idle');
  });

  it('does not re-register a clip it already has', () => {
    // Two actions built on one clip both drive the same bones, and the result is a twitch
    // rather than an obvious failure — so the guard is worth an assertion.
    const animator = createAnimator(rig(), clips(FULL));
    const first = clip('idle', 3);
    animator.addClips(new Map([['idle', first]]));
    expect(animator.durations.get('idle')).toBe(1);
  });
});
