/**
 * Gives a sound to everything the player already feels.
 *
 * `input/haptics.ts` is told about every punch, landing, crash and door in the game by name. A
 * second list of the same calls beside each of them would only drift from the first, so this
 * stands in front of it: the vibration is passed on untouched, and the sound that goes with it
 * is played on the way.
 */

import { crashStrength, type HapticEffect, type Haptics } from '../input/haptics.js';
import { LANDING_HARD_MPS } from './surfaces.js';
import type { CueLoop } from './cue-player.js';
import type { Mixer } from './mixer.js';
import { createStateSounds, STATE_LOOPS, type Cued, type StateLoop } from './state-sounds.js';

/** Menus are not here: `ui/menu-pad.ts` reports those itself, for the mouse and the keys too. */
export const EFFECT_CUES: Readonly<Partial<Record<HapticEffect, readonly Cued[]>>> = Object.freeze({
  punchSwing: [{ name: 'swing' }],
  punchHit: [{ name: 'punch' }],
  comboFinisher: [{ name: 'punchFinisher' }],
  binWobble: [{ name: 'binHit' }],
  binBurst: [
    { name: 'binBurst' },
    { name: 'rubbishLand', delayS: 0.38 },
    { name: 'binFall', delayS: 0.5 },
    { name: 'rubbishLand', delayS: 0.62, strength: 0.7 },
  ],
  pickup: [{ name: 'pickup' }],
  // The second mouthful. The first is `sfx.ts`'s, and plays at once.
  eat: [{ name: 'eat', delayS: 0.45 }],
  drink: [{ name: 'drink', delayS: 0.4 }],
  slotTick: [{ name: 'slot' }],
  jump: [{ name: 'jump' }],
  hurt: [{ name: 'hurt' }],
  death: [{ name: 'knockOut' }],
  respawn: [{ name: 'respawn' }, { name: 'getUp', delayS: 0.7 }],
  lockHit: [{ name: 'lockHit' }],
  lockBreak: [{ name: 'lockBreak' }],
  buildingPlaced: [{ name: 'buildPlace' }],
  buildingRemoved: [{ name: 'buildRemove' }],
  objectiveDone: [{ name: 'objectiveDone' }],
  chapterComplete: [{ name: 'chapterDone' }, { name: 'applause', delayS: 1.1 }],
  sample: [{ name: 'uiSample' }],
  focusIn: [{ name: 'focusIn' }],
  focusOut: [{ name: 'focusOut' }],
});

/** After a crash, how long a smaller one is only the same car still against the same wall. */
const SAME_CRASH_S = 0.6;
const ALARM_S = 5;
/** Down the street from the crash, not in your lap. */
const ALARM_AWAY_M = 22;

/** Which of three crashes a jolt is, and what comes with it. */
export function crashCues(strength: number): readonly Cued[] {
  if (strength <= 0) return [];
  if (strength < 0.45) return [{ name: 'crashSoft', strength: 0.5 + strength }];
  if (strength < 0.75) {
    return [
      { name: 'crashMid', strength: 0.4 + strength * 0.8 },
      { name: 'crashDebris', strength: 0.6, delayS: 0.12 },
    ];
  }
  return [{ name: 'crashHard' }, { name: 'crashDebris', delayS: 0.18 }];
}

/** @param nowS Seconds that never go back. Injected for tests. */
export function withEventSounds(
  haptics: Haptics,
  mixer: Mixer,
  nowS: () => number = () => performance.now() / 1000,
): Haptics {
  const state = createStateSounds();
  const loops = new Map<StateLoop, CueLoop>();
  let speedMps = 0;
  let lastCrashS = -Infinity;
  let lastCrash = 0;
  let lastS = nowS();
  let alarm: { readonly sound: CueLoop; readonly untilS: number } | null = null;

  function sound(cues: readonly Cued[], strength = 1, delayS = 0): void {
    for (const cue of cues) {
      mixer.cue(cue.name, {
        strength: strength * (cue.strength ?? 1),
        delayS: delayS + (cue.delayS ?? 0),
      });
    }
  }

  function quiet(): void {
    for (const loop of loops.values()) loop.stop(0.15);
    loops.clear();
    alarm?.sound.stop(0.2);
    alarm = null;
  }

  return {
    ...haptics,

    play(effect, options = {}) {
      haptics.play(effect, options);
      const cues = EFFECT_CUES[effect];
      if (cues !== undefined) sound(cues, options.strength ?? 1, options.delayS ?? 0);
      if (effect === 'handbrake' && speedMps > 6) {
        sound([{ name: 'tyreSqueal', strength: Math.min(1, speedMps / 18) }]);
      }
    },

    land(fallSpeedMps) {
      haptics.land(fallSpeedMps);
      const fall = Math.abs(fallSpeedMps);
      // Running downhill is a string of little drops. A hop comes down at 6.
      if (fall < 4.5) return;
      sound([
        fall < LANDING_HARD_MPS
          ? { name: 'landSoft', strength: 0.5 + fall / 20 }
          : { name: 'landHard', strength: Math.min(1, fall / 18) },
      ]);
    },

    crash(speedLostMps) {
      haptics.crash(speedLostMps);
      const strength = crashStrength(speedLostMps);
      const now = nowS();
      if (strength <= 0) return;
      if (now - lastCrashS < SAME_CRASH_S && strength <= lastCrash) {
        sound([{ name: 'scrape', strength: 0.4 + strength * 0.6 }]);
        return;
      }
      lastCrashS = now;
      lastCrash = strength;
      sound(crashCues(strength));
      if (strength > 0.85 && alarm === null) {
        alarm = {
          sound: mixer.cueLoop('carAlarm', { at: mixer.earshot(ALARM_AWAY_M), fadeInS: 0.05 }),
          untilS: now + ALARM_S,
        };
      }
    },

    update(sources, inHand) {
      haptics.update(sources, inHand);
      const now = nowS();
      const deltaS = Math.min(0.1, Math.max(0, now - lastS));
      lastS = now;
      speedMps = Math.abs(sources?.speedMps ?? 0);
      sound(state.step(deltaS, sources));
      for (const name of STATE_LOOPS) {
        const { level, rate } = state.loops[name];
        const running = loops.get(name);
        if (level < 0.02) {
          running?.stop(0.2);
          loops.delete(name);
        } else if (running === undefined) {
          loops.set(name, mixer.cueLoop(name, { strength: level, rate, fadeInS: 0.12 }));
        } else {
          running.setGain(level, 0.1);
          running.setRate(rate);
        }
      }
      if (alarm !== null && now > alarm.untilS) {
        alarm.sound.stop(0.3);
        alarm = null;
      }
    },

    stop() {
      haptics.stop();
      quiet();
    },

    dispose() {
      quiet();
      haptics.dispose();
    },
  };
}
