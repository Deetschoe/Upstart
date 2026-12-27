/**
 * What moving about sounds like, read off the same numbers the vibration is.
 *
 * A pure step: the state in, what to start and how loud each running sound should be out.
 * `event-sounds.ts` plays it.
 */

import { clamp, inverseLerpClamped } from '../core/math.js';
import type { HapticMode, HapticSources } from '../input/haptics.js';
import type { CueName } from './cues.js';

export interface Cued {
  readonly name: CueName;
  readonly strength?: number;
  readonly delayS?: number;
}

/** The sounds that last as long as what makes them. */
export const STATE_LOOPS = ['tyreRoll', 'burnout', 'bikeFreewheel', 'flyWind'] as const;
export type StateLoop = (typeof STATE_LOOPS)[number];
export type LoopLevels = Record<StateLoop, { level: number; rate: number }>;

/** Speeds at which a car changes up. There is no gearbox; this is where one would. */
const GEARS_MPS = [7, 14, 22] as const;
const HEARTBEAT_BELOW = 0.3;
const HEARTBEAT_S = 1.15;
/** Then it has been said, until the next time you are hurt that badly. */
const HEARTBEATS = 8;
/** Below this a pedal is what is moving the bicycle, above it the chain runs free. */
const COASTING = 0.15;

const NOTHING: readonly Cued[] = Object.freeze([]);

/** Getting in and out, by what was left and what was taken. */
export function changeOver(from: HapticMode, to: HapticMode, isDoorOpen = false): readonly Cued[] {
  if (from === to) return NOTHING;
  const cues: Cued[] = [];
  if (from === 'flying' && to === 'onFoot') cues.push({ name: 'flyLand' });
  if (from === 'driving' || from === 'passenger') {
    cues.push({ name: 'carDoorOpen' }, { name: 'carDoorClose', delayS: 0.55 });
  }
  if (from === 'cycling' || to === 'cycling') cues.push({ name: 'bikeMount' });
  if (to === 'flying') cues.push({ name: 'flyStart' });
  if (to === 'driving') {
    // Somebody was pulled out through it a moment ago, and left the engine running.
    if (isDoorOpen) cues.push({ name: 'carDoorClose', delayS: 0.25 });
    else {
      cues.push(
        { name: 'carDoorPull' },
        { name: 'carDoorClose', delayS: 0.7 },
        { name: 'engineStart', delayS: 1 },
      );
    }
  }
  if (to === 'passenger') {
    cues.push({ name: 'carDoorOpen' }, { name: 'carDoorClose', delayS: 0.7 });
  }
  return cues;
}

export interface StateSounds {
  /** The last answer's levels are the same object every time. */
  readonly loops: Readonly<LoopLevels>;
  /** @param sources `null` while the world is stopped: loops go quiet, nothing starts. */
  step(deltaS: number, sources: HapticSources | null): readonly Cued[];
}

export function createStateSounds(): StateSounds {
  const loops: LoopLevels = {
    tyreRoll: { level: 0, rate: 1 },
    burnout: { level: 0, rate: 1 },
    bikeFreewheel: { level: 0, rate: 1 },
    flyWind: { level: 0, rate: 1 },
  };
  let mode: HapticMode | null = null;
  let gear = 0;
  let boosting = false;
  let isSpinning = false;
  let sinceBeatS = Infinity;
  let beats = 0;

  return {
    loops,
    step(deltaS, sources) {
      for (const name of STATE_LOOPS) loops[name].level = 0;
      if (sources === null) return NOTHING;

      const cues: Cued[] =
        mode === null ? [] : [...changeOver(mode, sources.mode, sources.isDoorOpen)];
      mode = sources.mode;
      const speed = Math.abs(sources.speedMps ?? 0);
      const throttle = sources.throttle ?? 0;

      if (mode === 'driving') {
        const now = GEARS_MPS.filter((mps) => speed > mps).length;
        if (now > gear && throttle > 0) cues.push({ name: 'gearShift' });
        // Half a gear of slack going down, or a steady speed on the line would change for ever.
        if (now > gear || speed < (GEARS_MPS[gear - 1] ?? 0) * 0.8) gear = now;
        loops.tyreRoll.level = inverseLerpClamped(1, 26, speed);
        loops.tyreRoll.rate = 0.8 + clamp(speed / 40, 0, 1) * 0.5;
        const slide = inverseLerpClamped(0.12, 0.5, Math.abs(sources.slipRad ?? 0));
        const spin = clamp(sources.wheelspin ?? 0, 0, 1);
        // A tyre can howl at a standstill: then it is its own speed that matters, not the car's.
        loops.burnout.level = Math.max(slide * clamp(speed / 8, 0, 1), spin * 0.9);
        loops.burnout.rate = 0.9 + Math.max(clamp(speed / 40, 0, 1) * 0.25, spin * 0.14);
        if (spin > 0.3 && !isSpinning) cues.push({ name: 'tyreSqueal', strength: 0.8 });
        isSpinning = spin > 0.3 || (isSpinning && spin > 0.05);
      } else {
        gear = 0;
        isSpinning = false;
      }
      if (mode === 'cycling') {
        loops.tyreRoll.level = 0.35 * inverseLerpClamped(1, 9, speed);
        loops.tyreRoll.rate = 1.25;
        loops.bikeFreewheel.level = throttle < COASTING ? inverseLerpClamped(0.8, 5, speed) : 0;
        loops.bikeFreewheel.rate = 0.7 + clamp(speed / 9, 0, 1) * 0.5;
      }
      if (mode === 'flying') {
        loops.flyWind.level = 0.12 + 0.88 * inverseLerpClamped(3, 40, speed);
        loops.flyWind.rate = 0.85 + clamp(speed / 40, 0, 1) * 0.4;
        if (sources.boosting === true && !boosting) cues.push({ name: 'flyBoost' });
      }
      boosting = sources.boosting === true;

      const health = sources.health ?? 1;
      sinceBeatS += deltaS;
      if (health <= 0 || health >= HEARTBEAT_BELOW) {
        beats = 0;
      } else if (beats < HEARTBEATS && sinceBeatS >= HEARTBEAT_S) {
        sinceBeatS = 0;
        beats += 1;
        cues.push({ name: 'healthLow', strength: 1 - health / HEARTBEAT_BELOW / 2 });
      }
      return cues.length === 0 ? NOTHING : cues;
    },
  };
}
