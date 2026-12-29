/**
 * The city's sound: what is underfoot, what is in the air, and what goes past.
 *
 * A layer like the others, and the last of them, so it hears about a place after the place has
 * been built. It draws nothing and answers to nothing.
 */

import type { CueLoop } from '../audio/cue-player.js';
import { createStorySounds } from '../audio/story-sounds.js';
import type { CueGroup } from '../audio/cues.js';
import {
  inPark,
  roadAround,
  roofM,
  roadDistanceM,
  stepStrength,
  strideM,
  SEA_FEET_Y,
  surfaceUnder,
  type StepCue,
} from '../audio/surfaces.js';
import {
  AMBIENT_LOOPS,
  mixAmbience,
  whatPasses,
  type AmbientLoop,
  type AmbientMix,
  type Place,
} from '../audio/surroundings.js';
import { FRONT_X, DOOR_Z } from '../airport/site.js';
import { WATER_Y } from '../airport/land.js';
import { FOOT_Z } from '../outer/ground.js';
import { CUE_BANK } from '../audio/cue-bank.js';
import { isNight, solarPosition } from '../render/solar.js';
import type {
  RoadLine,
  WorldFrame,
  WorldHost,
  WorldKind,
  WorldLayer,
} from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

/** The street first. Nobody has taken a step yet. */
const LOAD_AFTER_S = 2;
/** In the order they are likely to be needed. */
const GROUPS: readonly Exclude<CueGroup, 'ambience'>[] = Object.freeze([
  'ui',
  'body',
  'car',
  'street',
  'build',
  'story',
  'shop',
]);
const AIRPORT_NEAR_M = 1500;
/** Surroundings change at walking pace. Ears do not need them sixty times a second. */
const LOOK_EVERY_S = 0.5;
const ROADS_EVERY_S = 4;
/** Roads further than this are nobody's nearest. */
const ROADS_WITHIN_M = 400;
const FADE_S = 1.6;
/** A loop nobody has heard for this long gives its memory back. */
const FORGET_AFTER_S = 45;
/** Standing in the air. Steps wait for the ground. */
const AIRBORNE_M = 0.35;
/** A jump over two metres in a frame is a trip and not a step. */
const JUMPED_M = 2;
/** Between one thing passing and the next. */
const QUIET_S = { least: 7, most: 19 } as const;
const PEOPLE_WITHIN_M = 9;
/** Wider than a person, it is a car. */
const PERSON_M = 1.1;

interface Running {
  loop: CueLoop | null;
  unheardS: number;
}

export function createSoundLayer(host: WorldHost): WorldLayer {
  const { mixer } = host;
  const running = new Map<AmbientLoop, Running>();
  const mix = Object.fromEntries(AMBIENT_LOOPS.map((name) => [name, 0])) as AmbientMix;
  const near: RoadLine[] = [];
  const movers: Blocker[] = [];

  let startedS: number | null = null;
  let asked = false;
  let askedAirport = false;
  let lookInS = 0;
  let roadsInS = 0;
  let passInS = QUIET_S.least;
  let night = false;
  let nightInS = 0;
  let lastX = Infinity;
  let lastZ = Infinity;
  let sinceStepM = 0;
  let isWet = false;
  let place: Place | null = null;
  let rideSurface: StepCue | null = null;
  const story = createStorySounds(mixer);

  function load(frame: WorldFrame): void {
    startedS ??= frame.elapsedS;
    if (!asked && frame.elapsedS - startedS > LOAD_AFTER_S) {
      asked = true;
      for (const group of GROUPS) mixer.loadCues(group);
    }
    if (
      !askedAirport &&
      frame.world === 'city' &&
      Math.hypot(frame.player.x - FRONT_X, frame.player.z - DOOR_Z) < AIRPORT_NEAR_M
    ) {
      askedAirport = true;
      mixer.loadCues('airport');
    }
  }

  function findRoads(x: number, z: number): void {
    near.length = 0;
    for (const road of host.roads()) {
      if (roadDistanceM([road], x, z) < ROADS_WITHIN_M) near.push(road);
    }
  }

  /**
   * Street level under somebody. The city's ground is one sheet with the roofs in it, so there it
   * is the nearest road's instead, for anybody too high above that to be on a hill.
   */
  function streetUnder(world: WorldKind, x: number, y: number, z: number): number {
    const street = host.streetAt(x, z);
    if (world !== 'city' || z > FOOT_Z || y - street > 2 || inPark(world, x, z)) return street;
    const road = roadAround(host.isRoad, x, z);
    if (road === null) return street;
    return street - roofM(street, host.streetAt(road.x, road.z), road.awayM);
  }

  function under(frame: WorldFrame, x: number, y: number, z: number): StepCue {
    return surfaceUnder({
      world: frame.world,
      x,
      y,
      z,
      room: host.room?.()?.id ?? null,
      streetY: streetUnder(frame.world, x, y, z),
      isRoad: host.isRoad(x, z),
      roadM: roadDistanceM(near, x, z),
    });
  }

  function walk(frame: WorldFrame, movedM: number): void {
    const { player } = frame;
    const isWalking =
      player.mode === 'onFoot' && player.alive && !player.flying && player.speedMps > 0.4;
    const inWater =
      frame.world === 'city' &&
      player.y < (player.z > FOOT_Z ? WATER_Y + 0.4 : SEA_FEET_Y) &&
      !player.flying;
    if (inWater && !isWet && player.mode === 'onFoot') mixer.cue('splash');
    isWet = inWater;
    if (!isWalking) {
      // The first step of the next walk comes soon, not a whole stride in.
      sinceStepM = strideM(1) * 0.6;
      return;
    }
    sinceStepM += movedM;
    if (sinceStepM < strideM(player.speedMps)) return;
    const floor = host.room?.()?.floorAt(player.x, player.z) ?? host.groundAt(player.x, player.z);
    if (player.y - floor > AIRBORNE_M) return;
    sinceStepM = 0;
    const step = under(frame, player.x, player.y, player.z);
    const strength = stepStrength(player.speedMps);
    mixer.cue(step, { strength });
    if (host.room?.()?.id !== 'city-hall') return;
    // Marble answers, and then the dome does.
    mixer.cue(step, { strength: strength * 0.32, delayS: 0.17, rate: 0.94 });
    mixer.cue(step, { strength: strength * 0.14, delayS: 0.41, rate: 0.86 });
  }

  /** Up on the pavement, or down off it. */
  function drive(frame: WorldFrame): void {
    const { ride } = frame;
    if (ride === null) {
      rideSurface = null;
      return;
    }
    const now = under(frame, ride.x, ride.y, ride.z);
    const isKerb =
      (rideSurface === 'stepTar' && now === 'stepPavement') ||
      (rideSurface === 'stepPavement' && now === 'stepTar');
    if (isKerb && Math.abs(ride.speedMps) > 2.5) {
      mixer.cue('kerb', { strength: Math.min(1, 0.4 + Math.abs(ride.speedMps) / 20) });
    }
    rideSurface = now;
  }

  function look(frame: WorldFrame): Place {
    const { x, y, z } = frame.player;
    const room = host.room?.()?.id ?? null;
    return {
      world: frame.world,
      x,
      z,
      upM: room === null ? Math.max(0, y - streetUnder(frame.world, x, y, z)) : 0,
      room,
      isNight: night,
      roadM: Math.min(roadDistanceM(near, x, z), roadAround(host.isRoad, x, z)?.awayM ?? Infinity),
    };
  }

  function ambience(sinceS: number): void {
    for (const name of AMBIENT_LOOPS) {
      const level = mix[name];
      const known = running.get(name);
      if (level > 0.03) {
        const entry = known ?? { loop: null, unheardS: 0 };
        running.set(name, entry);
        entry.unheardS = 0;
        if (entry.loop === null) {
          entry.loop = mixer.cueLoop(name, { strength: level, fadeInS: FADE_S });
        } else {
          entry.loop.setGain(level, FADE_S);
        }
      } else if (known !== undefined) {
        known.loop?.stop(FADE_S);
        known.loop = null;
        known.unheardS += sinceS;
        if (known.unheardS > FORGET_AFTER_S) {
          running.delete(name);
          CUE_BANK.forget(name);
        }
      }
    }
  }

  /** Somebody near enough to overhear, or whatever else the street has. */
  function pass(at: Place): void {
    movers.length = 0;
    if (at.room === null) host.moversNear?.(at.x, at.z, PEOPLE_WITHIN_M, movers);
    const people = movers.filter((box) => box.maxX - box.minX < PERSON_M);
    const person = people[Math.floor(Math.random() * people.length)];
    if (person !== undefined && Math.random() < 0.45) {
      mixer.cue(Math.random() < 0.75 ? 'laugh' : 'sniff', {
        at: { x: (person.minX + person.maxX) / 2, z: (person.minZ + person.maxZ) / 2 },
      });
      return;
    }
    const passing = whatPasses(at, Math.random);
    if (passing === null) return;
    mixer.cue(passing.name, {
      ...(passing.awayM === 0 ? {} : { at: mixer.earshot(passing.awayM) }),
      ...(passing.strength === undefined ? {} : { strength: passing.strength }),
    });
  }

  function hush(): void {
    for (const entry of running.values()) entry.loop?.stop(0.4);
    running.clear();
  }

  return {
    id: 'sound',

    update(frame) {
      load(frame);
      const { player, deltaS } = frame;
      mixer.listen({
        x: player.x,
        z: player.z,
        forwardX: frame.forwardX,
        forwardZ: frame.forwardZ,
      });

      roadsInS -= deltaS;
      const movedM = Math.hypot(player.x - lastX, player.z - lastZ);
      const hasJumped = movedM > JUMPED_M && player.mode === 'onFoot' && !player.flying;
      lastX = player.x;
      lastZ = player.z;
      if (roadsInS <= 0 || hasJumped) {
        roadsInS = ROADS_EVERY_S;
        findRoads(player.x, player.z);
        lookInS = 0;
      }
      story(frame.story, player.alive);
      if (!frame.held) {
        walk(frame, hasJumped ? 0 : movedM);
        drive(frame);
      }

      nightInS -= deltaS;
      if (nightInS <= 0) {
        nightInS = 3;
        night = isNight(solarPosition(host.skyMs?.() ?? Date.now()).altitudeRad);
      }
      lookInS -= deltaS;
      if (lookInS <= 0) {
        lookInS = LOOK_EVERY_S;
        place = look(frame);
        mixAmbience(place, mix);
        ambience(LOOK_EVERY_S);
      }

      if (frame.held || place === null) return;
      passInS -= deltaS;
      if (passInS <= 0) {
        passInS = QUIET_S.least + Math.random() * (QUIET_S.most - QUIET_S.least);
        pass(place);
      }
    },

    dispose: hush,
  };
}
