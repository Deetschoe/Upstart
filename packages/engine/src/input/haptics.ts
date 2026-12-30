/**
 * Vibration: everything the player should feel, mixed down to two motors.
 *
 * The browser offers one buzz at a time. `playEffect` *replaces* whatever is playing, so a game
 * that calls it from wherever something happens loses the engine under every punch and the punch
 * under every pickup. So nothing here talks to the pad directly. Named one-shots and continuous
 * sources are layered in software, sixty times a second, and the one result is sent as a chain
 * of overlapping buzzes.
 *
 * {@link createHapticMixer} is pure — effects and sources in, motor levels out — and is where
 * the feel is. {@link createHaptics} is the half that owns the pad, the clock and the page.
 *
 * Three rules decided the numbers below:
 *
 * - **The heavy motor is mass, the light one is detail.** A fist, a wall and the ground are
 *   heavy. A latch, a crumb, grit under a tyre and a menu cursor are light. An effect that uses
 *   both puts them at different moments, or it is only a louder buzz.
 * - **Heavy plus light stays near one.** On macOS, Chromium drives some pads through a single
 *   channel and adds the two together, clipping at one. Levels of 0.9 and 0.8 are then a flat
 *   square block, with the shape that made them a punch clipped off the top.
 * - **Ordinary walking is silent and driving is quiet.** Hands stop noticing a vibration that
 *   never stops, and after ten minutes of it a crash is only more of the same.
 */

import { clamp, inverseLerpClamped } from '../core/math.js';
import type { VibrationStrength } from './controller-settings.js';
import type { PadActuator, PadDevice } from './gamepad.js';

/** Motor levels, `0`–`1`. The triggers exist only on pads that report `trigger-rumble`. */
export interface HapticOutput {
  /** The heavy, low motor. */
  readonly strong: number;
  /** The light, high one. */
  readonly weak: number;
  readonly leftTrigger: number;
  readonly rightTrigger: number;
}

export const HAPTIC_SILENCE: HapticOutput = Object.freeze({
  strong: 0,
  weak: 0,
  leftTrigger: 0,
  rightTrigger: 0,
});

/** One rise and fall. Times in seconds, levels at the top of it. */
interface Beat {
  /** From the start of the effect. */
  readonly at: number;
  /** Zero for anything that is a collision: an impact with a fade-in is a push. */
  readonly attack?: number;
  readonly hold: number;
  readonly release: number;
  readonly strong?: number;
  readonly weak?: number;
  readonly leftTrigger?: number;
  readonly rightTrigger?: number;
}

interface EffectSpec {
  /**
   * `ui` effects play in menus and while paused. `world` effects belong to the simulation: they
   * stop when it does, and are not started while it is stopped.
   */
  readonly channel: 'world' | 'ui';
  readonly beats: readonly Beat[];
}

function world(...beats: readonly Beat[]): EffectSpec {
  return Object.freeze({ channel: 'world', beats: Object.freeze(beats) });
}

function ui(...beats: readonly Beat[]): EffectSpec {
  return Object.freeze({ channel: 'ui', beats: Object.freeze(beats) });
}

/**
 * Every one-shot, by what happened rather than by how it feels.
 *
 * Nothing is shorter than about 30 ms, which is roughly what a spinning weight needs before it
 * can be felt at all, and nothing but a death or a finished chapter lasts past a second.
 */
export const HAPTIC_EFFECTS = Object.freeze({
  // The arm leaving. A third of a hit at most, or a miss would feel like a hit; the trigger
  // answers the finger that pulled it.
  punchSwing: world({ at: 0, hold: 0.03, release: 0.06, weak: 0.16, rightTrigger: 0.3 }),
  // Heavy and over in about a tenth of a second. The light motor marks the skin of the contact.
  punchHit: world(
    { at: 0, hold: 0.05, release: 0.09, strong: 0.72, rightTrigger: 0.5 },
    { at: 0, hold: 0.02, release: 0.04, weak: 0.28 },
  ),
  // The same fist with the whole body behind it: full level, twice the tail, then a small
  // aftershock, which is what separates it from two quick jabs.
  comboFinisher: world(
    { at: 0, hold: 0.09, release: 0.16, strong: 1, rightTrigger: 0.8 },
    { at: 0.17, hold: 0.03, release: 0.09, weak: 0.38 },
  ),
  // Hollow metal rocking and settling: each knock lighter than the last, and closer to it.
  binWobble: world(
    { at: 0.07, hold: 0.03, release: 0.05, weak: 0.36 },
    { at: 0.19, hold: 0.03, release: 0.05, weak: 0.24 },
    { at: 0.29, hold: 0.03, release: 0.05, weak: 0.14 },
  ),
  // It gives way, and then everything in it lands.
  binBurst: world(
    { at: 0, hold: 0.08, release: 0.18, strong: 0.9 },
    { at: 0.14, hold: 0.03, release: 0.04, weak: 0.5 },
    { at: 0.23, hold: 0.03, release: 0.04, weak: 0.36 },
    { at: 0.31, hold: 0.03, release: 0.08, weak: 0.22 },
  ),
  // Two rising ticks: something arrived.
  pickup: world(
    { at: 0, hold: 0.03, release: 0.03, weak: 0.22 },
    { at: 0.08, hold: 0.035, release: 0.05, weak: 0.36 },
  ),
  // Three uneven bites. Even ones are a machine.
  eat: world(
    { at: 0, hold: 0.04, release: 0.05, weak: 0.34, strong: 0.12 },
    { at: 0.26, hold: 0.035, release: 0.05, weak: 0.26 },
    { at: 0.47, hold: 0.035, release: 0.06, weak: 0.2 },
  ),
  // Gulps, not bites: soft at both ends and on the low motor.
  drink: world(
    { at: 0, attack: 0.05, hold: 0.05, release: 0.09, strong: 0.24 },
    { at: 0.32, attack: 0.05, hold: 0.05, release: 0.09, strong: 0.2 },
    { at: 0.64, attack: 0.05, hold: 0.04, release: 0.12, strong: 0.16 },
  ),
  // The smallest thing here, because the hotbar is the thing cycled most.
  slotTick: ui({ at: 0, hold: 0.03, release: 0.015, weak: 0.14 }),
  menuMove: ui({ at: 0, hold: 0.03, release: 0.015, weak: 0.12 }),
  menuConfirm: ui({ at: 0, hold: 0.04, release: 0.06, weak: 0.32, strong: 0.12 }),
  // A push rather than a hit, and faint: people jump constantly.
  jump: world({ at: 0, attack: 0.02, hold: 0.02, release: 0.06, strong: 0.14 }),
  // Played at `landingStrength` of the fall, so this is the hardest one there is.
  landing: world(
    { at: 0, hold: 0.07, release: 0.16, strong: 0.95 },
    { at: 0.09, hold: 0.03, release: 0.06, weak: 0.25 },
  ),
  // Sharp first, heavy after. The reverse of a punch thrown, so the two cannot be confused.
  hurt: world(
    { at: 0, hold: 0.05, release: 0.05, weak: 0.65, strong: 0.2 },
    { at: 0.06, hold: 0.08, release: 0.16, strong: 0.75 },
  ),
  // The blow, the body reaching the ground, and one last slow beat.
  death: world(
    { at: 0, hold: 0.16, release: 0.3, strong: 1 },
    { at: 0.62, hold: 0.07, release: 0.2, strong: 0.6, weak: 0.15 },
    { at: 1.15, attack: 0.04, hold: 0.05, release: 0.3, strong: 0.26 },
  ),
  // The only one that swells: the opposite of an impact.
  respawn: world(
    { at: 0, attack: 0.35, hold: 0.05, release: 0.15, weak: 0.3 },
    { at: 0.42, hold: 0.05, release: 0.12, strong: 0.36 },
  ),
  // The latch, then the weight of the door.
  carDoor: world(
    { at: 0, hold: 0.03, release: 0.03, weak: 0.34 },
    { at: 0.13, hold: 0.05, release: 0.1, strong: 0.55 },
  ),
  // Played at `crashStrength`. The rattle afterwards is the bodywork.
  crash: world(
    { at: 0, hold: 0.12, release: 0.28, strong: 1, leftTrigger: 0.7, rightTrigger: 0.7 },
    { at: 0.2, hold: 0.05, release: 0.22, weak: 0.45 },
  ),
  // The bite of the lever. `slipRad` carries the slide itself for as long as it lasts.
  handbrake: world(
    { at: 0, hold: 0.04, release: 0.05, strong: 0.32 },
    { at: 0.04, hold: 0.1, release: 0.16, weak: 0.34, leftTrigger: 0.4 },
  ),
  // Steel that does not give: nearly all light motor, and it rings.
  lockHit: world(
    { at: 0, hold: 0.03, release: 0.03, weak: 0.62, strong: 0.35 },
    { at: 0.08, hold: 0.02, release: 0.1, weak: 0.24 },
  ),
  // The snap, a gap, and the chain on the pavement. The gap is what says it broke.
  lockBreak: world(
    { at: 0, hold: 0.06, release: 0.08, strong: 0.85, weak: 0.15 },
    { at: 0.2, hold: 0.03, release: 0.04, weak: 0.42 },
    { at: 0.29, hold: 0.03, release: 0.04, weak: 0.3 },
    { at: 0.37, hold: 0.03, release: 0.07, weak: 0.18 },
  ),
  // Set down, and settles.
  buildingPlaced: world(
    { at: 0, hold: 0.08, release: 0.16, strong: 0.6 },
    { at: 0.12, hold: 0.03, release: 0.06, weak: 0.18 },
  ),
  // The same thing backwards: it loosens, then the weight goes.
  buildingRemoved: world(
    { at: 0, attack: 0.08, hold: 0.03, release: 0.04, weak: 0.3 },
    { at: 0.13, hold: 0.04, release: 0.1, strong: 0.38 },
  ),
  // Two rising taps, felt through a card on screen, so on the `ui` side.
  objectiveDone: ui(
    { at: 0, hold: 0.05, release: 0.05, weak: 0.3 },
    { at: 0.16, hold: 0.07, release: 0.14, weak: 0.42, strong: 0.3 },
  ),
  // Three taps climbing into one long swell. Rare enough to be allowed the time.
  chapterComplete: ui(
    { at: 0, hold: 0.05, release: 0.05, weak: 0.3 },
    { at: 0.17, hold: 0.05, release: 0.05, weak: 0.38 },
    { at: 0.34, hold: 0.05, release: 0.05, weak: 0.46 },
    { at: 0.52, attack: 0.08, hold: 0.2, release: 0.45, strong: 0.7, weak: 0.2 },
  ),
  // Time slowing down: a hit that sinks, each beat further from the last and heavier than light.
  focusIn: ui(
    { at: 0, hold: 0.03, release: 0.08, weak: 0.4 },
    { at: 0.1, attack: 0.03, hold: 0.09, release: 0.5, strong: 0.72 },
    { at: 0.86, hold: 0.04, release: 0.16, strong: 0.24 },
  ),
  // And let go: it winds up, and the last of it is a click.
  focusOut: ui(
    { at: 0, attack: 0.34, hold: 0.02, release: 0.05, strong: 0.36 },
    { at: 0.38, hold: 0.035, release: 0.07, weak: 0.5 },
  ),
  // A sample for the settings panel, played when the strength is changed: one of each motor.
  sample: ui(
    { at: 0, hold: 0.08, release: 0.12, strong: 0.7 },
    { at: 0.24, hold: 0.05, release: 0.08, weak: 0.5 },
  ),
} satisfies Readonly<Record<string, EffectSpec>>);

export type HapticEffect = keyof typeof HAPTIC_EFFECTS;

export interface HapticPlayOptions {
  /** Scales every level in the effect, `0`–`1`. Zero plays nothing. */
  readonly strength?: number;
  /** Holds it back to the moment it belongs to, as the mixer does with a sound. */
  readonly delayS?: number;
}

/** What the player is doing, for the vibration that lasts as long as it does. */
export type HapticMode = 'onFoot' | 'flying' | 'driving' | 'passenger' | 'cycling';

/** Read every frame. Anything left out is not happening. */
export interface HapticSources {
  readonly mode: HapticMode;
  /** Ground speed, or air speed while flying. Negative in reverse is fine. */
  readonly speedMps?: number;
  /** `-1` (braking or reversing) to `1`. */
  readonly throttle?: number;
  readonly boosting?: boolean;
  /** The car's `slipRad`: how far it is travelling from where it points. */
  readonly slipRad?: number;
  /** `0`–`1`: how hard the driven tyres are spinning on the spot or out of a corner. */
  readonly wheelspin?: number;
  /** Getting into a car whose door somebody has just come out of. */
  readonly isDoorOpen?: boolean;
  /** `0`–`1`. Omitted is healthy; exactly zero is dead, which has no heartbeat. */
  readonly health?: number;
  /** `0`–`1`. */
  readonly drunkenness?: number;
}

export interface HapticMixer {
  play(effect: HapticEffect, options?: HapticPlayOptions): void;
  /** @param sources `null` while the simulation is stopped: only `ui` effects sound. */
  step(deltaS: number, sources: HapticSources | null): HapticOutput;
  clear(): void;
}

/** The quietest scaled hit worth playing. Below it the motors only tick. */
const FAINTEST_IMPACT = 0.22;

/** Stepping off a kerb. Below this a landing is walking, and walking is silent. */
const LANDING_FLOOR_MPS = 4;
/** About nine metres of falling, which is as hard as a landing gets. */
const LANDING_FULL_MPS = 20;

/**
 * How hard to play `landing`. A hop lands at 6.2 m/s and is a tap; the curve is squared above
 * that so a hop repeated all the way down a street stays one.
 */
export function landingStrength(fallSpeedMps: number): number {
  const ramp = inverseLerpClamped(LANDING_FLOOR_MPS, LANDING_FULL_MPS, Math.abs(fallSpeedMps));
  return ramp > 0 ? FAINTEST_IMPACT + (1 - FAINTEST_IMPACT) * ramp * ramp : 0;
}

/** A nudge against a wall while parking. */
const CRASH_FLOOR_MPS = 2;
/** Sixty kilometres an hour gone in one frame. Nearly every real crash is under it. */
const CRASH_FULL_MPS = 17;

/**
 * How hard to play `crash`, from the speed the wall took. Linear, where the rebound is squared:
 * a street bump at 8 m/s barely moves the car, so the hands are the only place it registers.
 */
export function crashStrength(speedLostMps: number): number {
  const ramp = inverseLerpClamped(CRASH_FLOOR_MPS, CRASH_FULL_MPS, Math.abs(speedLostMps));
  return ramp > 0 ? FAINTEST_IMPACT + (1 - FAINTEST_IMPACT) * ramp : 0;
}

interface Voice {
  readonly name: HapticEffect;
  readonly spec: EffectSpec;
  readonly strength: number;
  delayS: number;
  /**
   * `null` until the first frame it sounds, which is always frame zero of the envelope. Counting
   * from the call instead would let a long frame step clean over a 30 ms tick.
   */
  ageS: number | null;
}

/** A pile-up backstop. Nothing in play gets near it. */
const MAX_VOICES = 16;
/** Inside this, a second copy of a sounding effect is the same event reported twice. */
const SAME_EVENT_S = 0.1;

function beatLevel(beat: Beat, ageS: number): number {
  const attack = beat.attack ?? 0;
  const early = beat.at - ageS;
  // Frames add up in binary, so a beat due now may be asked for a billionth of a second early.
  if (early > 1e-6) {
    return 0;
  }
  const at = Math.max(0, -early);
  if (at < attack) {
    return at / attack;
  }
  const past = at - attack - beat.hold;
  if (past <= 0) {
    return 1;
  }
  const left = 1 - past / beat.release;
  // Squared, so it falls away quickly and leaves a tail. A straight line reads as a fade.
  return left <= 0 ? 0 : left * left;
}

function lengthS(spec: EffectSpec): number {
  return Math.max(
    ...spec.beats.map((beat) => beat.at + (beat.attack ?? 0) + beat.hold + beat.release),
  );
}

/** Two layers on one motor. Never past one, and the louder is never masked by the quieter. */
function layer(a: number, b: number): number {
  return 1 - (1 - a) * (1 - b);
}

/** A level this module can trust, whatever the simulation hands it. */
function unit(value: number): number {
  return Number.isFinite(value) ? clamp(value, 0, 1) : 0;
}

/** A repeatable `0`–`1` per whole number. */
function grain(cell: number): number {
  const wave = Math.sin(cell * 127.1) * 43758.5453;
  return wave - Math.floor(wave);
}

/** Smooth noise: random at whole numbers and eased between them. */
function noise(at: number): number {
  const cell = Math.floor(at);
  const t = at - cell;
  return grain(cell) + (grain(cell + 1) - grain(cell)) * t * t * (3 - 2 * t);
}

/** Speed a car reaches on its own engine. Boosted it goes on to about 44 m/s. */
const ROAD_FULL_MPS = 27;
/** A flat-out pedal, from `vehicle/bike.ts`. */
const CYCLE_FULL_MPS = 9.5;
/** A bump every couple of metres: a dozen a second at full speed, which is texture, not tone. */
const ROAD_GRAIN_M = 2.2;
/** Tyres scrub from here, and by half a radian they are as loose as they feel. */
const SLIP_FLOOR_RAD = 0.06;
const SLIP_FULL_RAD = 0.55;
/** Unboosted flight is 8 m/s and boosted is 40. The wind belongs to the second. */
const WIND_FLOOR_MPS = 5;
const WIND_FULL_MPS = 40;
/** A heartbeat under a third of the bar: early enough to act on, rare enough to alarm. */
const HEARTBEAT_BELOW = 0.3;
/** What impacts leave of the continuous layer. Not silence: the engine has to still be there. */
const DUCK = 0.7;

/** Lub, then dub: the second softer and close behind. Times in seconds from the beat. */
const HEARTBEAT: readonly Beat[] = Object.freeze([
  { at: 0, hold: 0.05, release: 0.09, strong: 1 },
  { at: 0.2, hold: 0.04, release: 0.09, strong: 0.65 },
]);

export function createHapticMixer(pace: () => number = () => 1): HapticMixer {
  let voices: Voice[] = [];
  let timeS = 0;
  let distanceM = 0;
  let heartS = 0;

  function engine(sources: HapticSources, speed: number, idle: number): [number, number] {
    const throttle = unit(sources.throttle ?? 0);
    const revs = unit(speed / ROAD_FULL_MPS);
    const boost = sources.boosting === true ? 1 : 0;
    // Mostly the pedal and not the speed: cruising should fade under the hands, and leaning on
    // it should be answered. Boost flutters, so it cannot be mistaken for more of the same.
    const flutter = 0.75 + 0.25 * Math.sin(timeS * 2 * Math.PI * 7);
    return [
      idle + 0.09 * throttle + 0.04 * revs + 0.2 * boost * flutter,
      0.05 * revs * throttle + 0.08 * boost,
    ];
  }

  function continuous(sources: HapticSources, deltaS: number): HapticOutput {
    const reported = Math.abs(sources.speedMps ?? 0);
    const speed = Number.isFinite(reported) ? reported : 0;
    let strong = 0;
    let weak = 0;
    let leftTrigger = 0;
    let rightTrigger = 0;

    const vehicle =
      sources.mode === 'driving' || sources.mode === 'passenger' || sources.mode === 'cycling';
    if (vehicle) {
      distanceM += speed * deltaS;
      const cycling = sources.mode === 'cycling';
      const pace = unit(speed / (cycling ? CYCLE_FULL_MPS : ROAD_FULL_MPS));
      // Cubed noise is mostly flat with the odd bump, which is what a street is. A bicycle has
      // no springs and no engine to hide it, so the road is nearly all there is to feel.
      const bump = noise(distanceM / ROAD_GRAIN_M) ** 3;
      weak = layer(weak, (cycling ? 0.3 : 0.17) * bump * Math.sqrt(pace));

      if (!cycling) {
        const [low, high] = engine(sources, speed, 0.045);
        // From the passenger seat it is somebody else's engine.
        const share = sources.mode === 'passenger' ? 0.6 : 1;
        strong = layer(strong, low * share);
        weak = layer(weak, high * share);
        if (sources.mode === 'driving') {
          rightTrigger = sources.boosting === true ? 0.3 : 0.08 * unit(sources.throttle ?? 0);
        }
      }

      const slip = inverseLerpClamped(
        SLIP_FLOOR_RAD,
        SLIP_FULL_RAD,
        Math.abs(sources.slipRad ?? 0),
      );
      // Faded in over walking pace, or a car stopped at an angle would go on skidding.
      const slide = unit(slip) * unit(speed / 6);
      const judder = 0.7 + 0.3 * noise(timeS * 14 + 500);
      weak = layer(weak, 0.42 * slide * judder);
      strong = layer(strong, 0.14 * slide);
      leftTrigger = 0.3 * slide;
      const spin = unit(sources.wheelspin ?? 0);
      if (spin > 0) {
        // Rubber catching and letting go, over an engine held near the top of its range.
        const chatter = 0.6 + 0.4 * noise(timeS * 23 + 1300);
        strong = layer(strong, 0.34 * spin * chatter);
        weak = layer(weak, 0.5 * spin * chatter);
        rightTrigger = Math.max(rightTrigger, 0.34 * spin * chatter);
        leftTrigger = Math.max(leftTrigger, 0.16 * spin);
      }
    } else if (sources.mode === 'flying') {
      const wind = unit(inverseLerpClamped(WIND_FLOOR_MPS, WIND_FULL_MPS, speed));
      // Slow gusts. A steady level would be an engine, and there is no engine.
      const gust = 0.6 + 0.4 * noise(timeS * 2.5 + 900);
      weak = layer(weak, 0.3 * wind * gust);
      strong = layer(strong, 0.08 * wind * (1.6 - gust));
    }

    const health = unit(sources.health ?? 1);
    if (health > 0 && health < HEARTBEAT_BELOW) {
      const danger = 1 - health / HEARTBEAT_BELOW;
      // 66 beats a minute up to 115, and louder as it goes.
      const period = 0.91 - 0.39 * danger;
      const beat = HEARTBEAT.reduce(
        (loudest, part) => Math.max(loudest, beatLevel(part, heartS) * (part.strong ?? 0)),
        0,
      );
      strong = layer(strong, beat * (0.24 + 0.2 * danger));
      heartS += deltaS;
      if (heartS >= period) {
        heartS = 0;
      }
    } else {
      heartS = 0;
    }

    const drunk = unit(sources.drunkenness ?? 0);
    if (drunk > 0) {
      // A slow roll between the motors, so the pad itself seems to lean. Two waves that never
      // line up, because one alone is a pattern the hands learn to ignore.
      const roll = 0.6 * Math.sin(timeS * 1.7) + 0.4 * Math.sin(timeS * 1.05 + 1);
      strong = layer(strong, 0.16 * drunk * Math.max(0, roll));
      weak = layer(weak, 0.12 * drunk * Math.max(0, -roll));
    }

    return { strong, weak, leftTrigger, rightTrigger };
  }

  return {
    play(name: HapticEffect, options: HapticPlayOptions = {}): void {
      const strength = unit(options.strength ?? 1);
      if (strength === 0) {
        return;
      }
      const delayS = Math.max(0, options.delayS ?? 0);
      if (delayS === 0) {
        const sounding = voices.find((voice) => voice.name === name && voice.delayS <= 0);
        if (
          sounding !== undefined &&
          (sounding.ageS ?? 0) < SAME_EVENT_S &&
          sounding.strength > strength
        ) {
          // A car leaning on a wall reports a small crash every frame after the big one, and
          // the small ones must not cut it off.
          return;
        }
        voices = voices.filter((voice) => voice !== sounding);
      }
      if (voices.length >= MAX_VOICES) {
        voices.shift();
      }
      voices.push({ name, spec: HAPTIC_EFFECTS[name], strength, delayS, ageS: null });
    },

    step(deltaS: number, sources: HapticSources | null): HapticOutput {
      timeS += deltaS;
      if (sources === null) {
        voices = voices.filter((voice) => voice.spec.channel === 'ui');
        heartS = 0;
      }

      let strong = 0;
      let weak = 0;
      let leftTrigger = 0;
      let rightTrigger = 0;
      for (const voice of voices) {
        if (voice.delayS > 0) {
          // It waits for a fist or a foot, and those may be slowed. The buzz itself is not.
          voice.delayS -= deltaS * pace();
          if (voice.delayS > 1e-6) {
            continue;
          }
        }
        voice.ageS = voice.ageS === null ? 0 : voice.ageS + deltaS;
        for (const beat of voice.spec.beats) {
          const level = beatLevel(beat, voice.ageS) * voice.strength;
          strong = layer(strong, level * (beat.strong ?? 0));
          weak = layer(weak, level * (beat.weak ?? 0));
          leftTrigger = layer(leftTrigger, level * (beat.leftTrigger ?? 0));
          rightTrigger = layer(rightTrigger, level * (beat.rightTrigger ?? 0));
        }
      }
      voices = voices.filter((voice) => (voice.ageS ?? 0) < lengthS(voice.spec));

      if (sources === null) {
        return { strong, weak, leftTrigger, rightTrigger };
      }
      const under = continuous(sources, deltaS);
      const room = 1 - DUCK * Math.max(strong, weak);
      return {
        strong: layer(strong, under.strong * room),
        weak: layer(weak, under.weak * room),
        leftTrigger: layer(leftTrigger, under.leftTrigger * room),
        rightTrigger: layer(rightTrigger, under.rightTrigger * room),
      };
    },

    clear(): void {
      voices = [];
      heartS = 0;
    },
  };
}

/** Light is well under half: a motor at half its level still feels like more than half. */
const STRENGTH_GAIN: Readonly<Record<VibrationStrength, number>> = Object.freeze({
  off: 0,
  light: 0.45,
  full: 1,
});

/**
 * How long each buzz is asked to last. Longer than the gap to the next one, so that a slow
 * frame is covered, and short enough that a tab which freezes stops shaking by itself.
 */
export const HAPTIC_BUZZ_MS = 400;
/** When an unchanged level is sent again. Half the buzz, so one missed refresh is no gap. */
const REFRESH_MS = 200;
/**
 * The fastest it follows a level that is falling or wandering: thirty a second, which is as
 * fine as the motors can draw and half the messages that sending every frame would be.
 */
const MIN_SEND_MS = 33;
/** A rise this big is something happening, and goes out on the frame it happens. */
const ONSET = 0.08;
/** A change smaller than this cannot be felt. */
const SMALLEST_CHANGE = 0.02;
/** Below this the motors do not turn, so it is a stop. */
const FLOOR = 0.012;
/** The longest step taken in one frame, so that returning to a tab does not skip an effect. */
const MAX_FRAME_S = 0.1;

const CHANNELS = Object.freeze(['strong', 'weak', 'leftTrigger', 'rightTrigger'] as const);

/** The slice of `document` that says whether anybody is looking. */
export interface HapticPage {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

export interface HapticsOptions {
  /** The pad to vibrate, or `null`. Usually `() => gamepad.device`. */
  readonly device: () => PadDevice | null;
  /** Usually `() => controllerSettings.vibration`. Read every frame. */
  readonly strength: () => VibrationStrength;
  /** How fast the player's own time goes, for what is felt a moment after it is asked for. */
  readonly pace?: () => number;
  /** Milliseconds. Injected for tests. */
  readonly now?: () => number;
  readonly page?: HapticPage | null;
}

export interface Haptics {
  play(effect: HapticEffect, options?: HapticPlayOptions): void;
  /** `landing`, scaled by how fast the ground arrived. */
  land(fallSpeedMps: number): void;
  /** `crash`, scaled by the speed it cost. */
  crash(speedLostMps: number): void;
  /**
   * Call once every frame, paused or not. It keeps its own clock, because the simulation's stops
   * in a menu and a menu tick must not.
   *
   * @param sources `null` in a menu or while paused: everything but `ui` effects stops at once.
   * @param inHand Whether the player is using the pad. A pad on the desk while somebody types
   * should not buzz its way off the edge.
   */
  update(sources: HapticSources | null, inHand?: boolean): void;
  /** Silence now, and forget everything queued. */
  stop(): void;
  dispose(): void;
}

function browserPage(): HapticPage | null {
  return typeof document === 'undefined' ? null : document;
}

export function createHaptics(options: HapticsOptions): Haptics {
  const { device, strength, pace = () => 1, now = () => performance.now() } = options;
  const page = options.page === undefined ? browserPage() : options.page;
  const mixer = createHapticMixer(pace);
  let updatedMs: number | null = null;
  /** The motors last spoken to, kept so they can still be stopped once the pad has changed. */
  let actuator: PadActuator | null = null;
  let padKey: string | null = null;
  let sent: HapticOutput = HAPTIC_SILENCE;
  let sentMs = 0;
  /** Set when the pad turns out not to do what its name promised. */
  let triggersRefused = false;
  let disposed = false;

  function transmit(type: 'dual-rumble' | 'trigger-rumble', level: HapticOutput): void {
    const key = padKey;
    try {
      const { strong, weak, leftTrigger, rightTrigger } = level;
      void actuator
        ?.playEffect(type, {
          startDelay: 0,
          duration: HAPTIC_BUZZ_MS,
          strongMagnitude: strong,
          weakMagnitude: weak,
          ...(type === 'trigger-rumble' ? { leftTrigger, rightTrigger } : {}),
        })
        .catch((reason: unknown) => {
          // Unplugged mid-buzz, or a hidden tab: nothing to recover. Except a pad that lists
          // triggers it cannot drive, which still has handles.
          if (
            type === 'trigger-rumble' &&
            key === padKey &&
            reason instanceof Error &&
            reason.name === 'NotSupportedError'
          ) {
            triggersRefused = true;
          }
        });
    } catch {
      // Some browsers throw where the others reject. Feedback is garnish either way.
    }
  }

  function silence(): void {
    if (sent === HAPTIC_SILENCE) {
      return;
    }
    sent = HAPTIC_SILENCE;
    if (typeof actuator?.reset !== 'function') {
      transmit('dual-rumble', HAPTIC_SILENCE);
      return;
    }
    try {
      void actuator.reset().catch(() => {
        // Already gone, which is as quiet as it gets.
      });
    } catch {
      // As above.
    }
  }

  function stop(): void {
    mixer.clear();
    silence();
  }

  const onVisibility = (): void => {
    // The frame loop stops with the tab, so nothing else would.
    if (page?.hidden === true) {
      stop();
    }
  };
  page?.addEventListener('visibilitychange', onVisibility);

  function send(level: HapticOutput, triggers: boolean, timeMs: number): void {
    if (CHANNELS.every((channel) => level[channel] < FLOOR)) {
      silence();
      return;
    }
    const since = timeMs - sentMs;
    let change = 0;
    let rise = 0;
    for (const channel of CHANNELS) {
      const step = level[channel] - sent[channel];
      change = Math.max(change, Math.abs(step));
      rise = Math.max(rise, step);
    }
    const due =
      sent === HAPTIC_SILENCE ||
      rise >= ONSET ||
      since >= REFRESH_MS ||
      (since >= MIN_SEND_MS && change >= SMALLEST_CHANGE);
    if (!due) {
      return;
    }
    sent = level;
    sentMs = timeMs;
    transmit(triggers ? 'trigger-rumble' : 'dual-rumble', level);
  }

  function play(effect: HapticEffect, playOptions?: HapticPlayOptions): void {
    if (!disposed) {
      mixer.play(effect, playOptions);
    }
  }

  return {
    play,

    land(fallSpeedMps: number): void {
      play('landing', { strength: landingStrength(fallSpeedMps) });
    },

    crash(speedLostMps: number): void {
      play('crash', { strength: crashStrength(speedLostMps) });
    },

    update(sources: HapticSources | null, inHand = true): void {
      if (disposed) {
        return;
      }
      const timeMs = now();
      const deltaS = clamp((timeMs - (updatedMs ?? timeMs)) / 1000, 0, MAX_FRAME_S);
      updatedMs = timeMs;

      const pad = device();
      const key = pad === null ? null : `${String(pad.index)}:${pad.id}`;
      if (key !== padKey) {
        // The old motors first, while there is still a reference to them. What was queued goes
        // too, unless this is only the first pad arriving: that was meant for it.
        if (padKey !== null) {
          stop();
        }
        padKey = key;
        triggersRefused = false;
      }
      actuator = pad?.vibrationActuator ?? null;

      const gain = STRENGTH_GAIN[strength()];
      if (actuator === null || !inHand || gain === 0 || page?.hidden === true) {
        // Dropped, not saved up: a punch from a minute ago is not owed to anybody.
        stop();
        return;
      }
      const mixed = mixer.step(deltaS, sources);
      const triggers = !triggersRefused && actuator.effects?.includes('trigger-rumble') === true;
      // Zero without trigger motors, so that a level nobody can feel is not a reason to send.
      const triggerGain = triggers ? gain : 0;
      send(
        {
          strong: mixed.strong * gain,
          weak: mixed.weak * gain,
          leftTrigger: mixed.leftTrigger * triggerGain,
          rightTrigger: mixed.rightTrigger * triggerGain,
        },
        triggers,
        timeMs,
      );
    },

    stop,

    dispose(): void {
      if (disposed) {
        return;
      }
      stop();
      disposed = true;
      page?.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
