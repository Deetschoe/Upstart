/**
 * Being wanted: the one place where the rules, the police, what is seen and what is heard meet.
 *
 * Only in the whole city, and only where the player roams it freely. While nobody is after them a
 * frame costs one comparison, and the police are drawn by the traffic and the people they are part
 * of, so there is no second way of drawing a car or a person in here.
 */

import { atLevel } from '../freeway/aloft.js';
import { createDoorFade } from '../places/door-fade.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { MapPin } from '../ui/map-pins.js';
import {
  listenForCrimes,
  policeStreets,
  reportArrest,
  reportCustody,
  reportPoliceCars,
  reportPolicePins,
  reportStars,
} from '../wanted/bus.js';
import { createForce, type Force, type PoliceMark, type Suspect } from '../wanted/force.js';
import { createEdgeMarks, type EdgeMarks } from '../wanted/marks.js';
import { createNoise } from '../wanted/noise.js';
import { createWanted, WANTED, type Phase } from '../wanted/rules.js';
import { openSlip, SLIP_LINES, type Slip } from '../wanted/slip.js';
import { createStars, type StarsView } from '../wanted/stars.js';
import { nearestStation } from '../wanted/stations.js';
import { createWantedStore } from '../wanted/store.js';
import { createStrip } from '../wanted/strip.js';

export const FINE_DOLLARS = 50;

const OWN_SIZE = Object.freeze({ halfWidthM: 0.9, halfLengthM: 2.2 });
/** Faster than anything here goes: a trip, a door, a taxi's start. */
const JUMP_MPS = 60;
/** How long somebody who saw the player go in waits at the door. */
const AT_THE_DOOR_S = 45;
/** The cuffs click first, and then it goes dark. */
const DARK_AFTER_S = 0.95;
/** Somebody who fell down lies there for a moment, and is gone before they can get up. */
const DARK_AFTER_DEATH_S = 1.2;
const PINS_EVERY_S = 0.25;
const SAVE_EVERY_S = 5;
/** One lamp, then the other. */
const LAMP_S = 0.26;

const STRIP_TRY_S = 0.4;
/** Missed by this much. The next one is laid further on. */
const STRIP_PAST_M = 45;
const STRIP_AGAIN_S = 9;
/** Slower than this nobody needs spikes. */
const STRIP_FROM_MPS = 10;
/** On four rims: how fast at first, and once the rubber is gone. */
const FLAT_FROM_MPS = 9;
const FLAT_TO_MPS = 3;
const FLAT_OVER_S = 12;

interface Capture {
  atS: number;
  readonly darkAtS: number;
  readonly stars: number;
  hasFaded: boolean;
  slip: Slip | null;
}

export function createPoliceLayer(host: WorldHost): WorldLayer {
  if (!host.isFreeRoam) {
    return { id: 'police', update: () => undefined, dispose: () => undefined };
  }
  const { mixer, haptics, container } = host;
  const random = Math.random;
  const wanted = createWanted();
  const storage = ((): Storage | null => {
    try {
      return globalThis.localStorage;
    } catch {
      return null;
    }
  })();
  const store = createWantedStore(storage, host.isCareer === true ? 'career' : 'free');
  const force: Force = createForce({ world: host, mixer, haptics, random });
  const noise = createNoise(mixer, random);
  const strip = createStrip(host);
  const fade = createDoorFade(container);
  let stars: StarsView | null = null;
  let edges: EdgeMarks | null = null;

  const suspect: Suspect = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    ride: null,
    isPassenger: false,
    isIndoors: false,
    isFlying: false,
  };
  const body = { x: 0, z: 0, headingRad: 0, halfWidthM: 0, halfLengthM: 0 };
  let hasRestored = false;
  let isActive = false;
  let capture: Capture | null = null;
  let slipLine = Math.floor(random() * SLIP_LINES.length);
  let shownStars = 0;
  let phaseBefore: Phase = 'clear';
  let doorS = 0;
  let wasSeen = false;
  let lampS = 0;
  let pinsS = 0;
  let saveS = 0;
  let stripWaitS = 0;
  let before = { x: 0, z: 0 };
  let flat: { readonly ride: object | string; atS: number } | null = null;
  const marks: PoliceMark[] = [];

  const count = (next: number): void => {
    if (next === shownStars) return;
    if (next > shownStars) {
      mixer.cue('wantedStar');
      mixer.cue('stamp', { delayS: 0.12 });
      haptics.play('punchHit');
    }
    shownStars = next;
    reportStars(next);
    mixer.chase(next);
  };

  let owes = false;
  const unwatchDebt = host.wallet.watch((dollars) => {
    // Another pocket altogether is put in before the first frame, and pays nothing back.
    if (owes && dollars >= 0 && hasRestored) mixer.cue('debtPaid');
    owes = dollars < 0;
  });

  listenForCrimes((crime) => {
    if (!isActive || capture !== null || suspect.isIndoors) return;
    if (!wanted.report(crime)) return;
    count(wanted.stars);
    saveS = 0;
  });

  /** Where the player is, for people who can only see the street. */
  function observe(frame: WorldFrame): void {
    const { player, ride, deltaS } = frame;
    suspect.isIndoors = (host.room?.() ?? null) !== null;
    if (suspect.isIndoors) {
      // A room is a place of its own, up in the air. They stand where the door is.
      suspect.vx = 0;
      suspect.vz = 0;
      suspect.ride = null;
      suspect.isPassenger = false;
      return;
    }
    const isIn = player.mode !== 'onFoot';
    if (ride !== null) {
      suspect.vx = Math.sin(ride.headingRad) * ride.speedMps;
      suspect.vz = Math.cos(ride.headingRad) * ride.speedMps;
    } else if (deltaS > 0) {
      const vx = (player.x - suspect.x) / deltaS;
      const vz = (player.z - suspect.z) / deltaS;
      const isJump = Math.hypot(vx, vz) > JUMP_MPS;
      const share = isJump ? 1 : Math.min(1, deltaS * 9);
      suspect.vx += ((isJump ? 0 : vx) - suspect.vx) * share;
      suspect.vz += ((isJump ? 0 : vz) - suspect.vz) * share;
    }
    suspect.x = player.x;
    suspect.y = player.y;
    suspect.z = player.z;
    suspect.isFlying = player.flying;
    suspect.isPassenger = player.mode === 'passenger';
    if (!isIn) {
      suspect.ride = null;
      return;
    }
    body.x = ride?.x ?? player.x;
    body.z = ride?.z ?? player.z;
    if (ride !== null) body.headingRad = ride.headingRad;
    else if (Math.hypot(suspect.vx, suspect.vz) > 1) {
      body.headingRad = Math.atan2(suspect.vx, suspect.vz);
    }
    const size =
      ride?.loan ?? (ride?.kind === 'bike' ? { halfWidthM: 0.35, halfLengthM: 0.9 } : OWN_SIZE);
    body.halfWidthM = size.halfWidthM;
    body.halfLengthM = size.halfLengthM;
    suspect.ride = body;
  }

  /** Behind a door that somebody saw close, nobody is hidden. For a while. */
  function isSeen(deltaS: number): boolean {
    if (!suspect.isIndoors) {
      doorS = 0;
      wasSeen = force.isSeen;
      return wasSeen;
    }
    doorS += deltaS;
    return wasSeen && doorS < AT_THE_DOOR_S;
  }

  function seize(frame: WorldFrame): void {
    const isDown = !frame.player.alive;
    capture = {
      atS: 0,
      darkAtS: isDown ? DARK_AFTER_DEATH_S : DARK_AFTER_S,
      stars: Math.max(1, shownStars),
      hasFaded: false,
      slip: null,
    };
    wanted.clear();
    reportCustody(true);
    mixer.cue('cuffs', { delayS: isDown ? 0.5 : 0 });
    mixer.cue('policeRadio', { delayS: 0.25 });
    if (!isDown) haptics.play('punchHit');
  }

  /** The screen is dark. Everything that has to jump jumps now. */
  function release(): void {
    host.wallet.fine(FINE_DOLLARS);
    // Not before it is paid: whoever quits with the cuffs on is still wanted when they are back.
    store.save(null, Date.now());
    reportArrest({ fineDollars: FINE_DOLLARS });
    force.clear();
    strip.lift();
    noise.hush(0.3);
    flat = null;
    const station = nearestStation(suspect.x, suspect.z);
    // Out of what they took first, or it would be taken away with them in it.
    host.wakeAt?.(station.x, station.z);
    policeStreets()?.confiscate();
    count(0);
    slipLine = (slipLine + 1) % SLIP_LINES.length;
    if (capture !== null) {
      capture.slip = openSlip(host, SLIP_LINES[slipLine] ?? '', FINE_DOLLARS);
    }
  }

  function stepCapture(now: Capture, frame: WorldFrame): void {
    now.atS += frame.deltaS;
    if (!now.hasFaded) {
      if (frame.ride !== null) host.slowRide?.(Math.exp(-frame.deltaS * 6));
      if (now.atS >= now.darkAtS) {
        now.hasFaded = true;
        fade.run(release);
      }
      return;
    }
    if (now.slip === null || now.slip.step(frame.deltaS)) return;
    now.slip.dispose();
    capture = null;
    reportCustody(false);
  }

  /** At the most stars, sooner or later, there is something in the road. */
  function closeRoad(frame: WorldFrame, view: Parameters<Force['update']>[0]): void {
    const { ride, deltaS } = frame;
    stripWaitS -= deltaS;
    if (strip.isOut) {
      const awayM = Math.hypot(suspect.x - strip.x, suspect.z - strip.z);
      if (ride !== null && strip.isCrossed(before, suspect, body.halfWidthM)) {
        flat = { ride: ride.loan ?? 'own', atS: 0 };
        mixer.cue('spikes', { at: { x: suspect.x, z: suspect.z } });
        haptics.play('punchHit');
        stripWaitS = Infinity;
      }
      const isPast =
        (strip.x - suspect.x) * suspect.vx + (strip.z - suspect.z) * suspect.vz < 0 &&
        awayM > STRIP_PAST_M;
      if (isPast || awayM > 320) {
        strip.lift();
        force.unblock();
        stripWaitS = Math.max(stripWaitS, STRIP_AGAIN_S);
      }
    } else if (
      wanted.atMostS > WANTED.spikesS &&
      stripWaitS <= 0 &&
      ride !== null &&
      Math.abs(ride.speedMps) > STRIP_FROM_MPS &&
      !suspect.isFlying
    ) {
      stripWaitS = STRIP_TRY_S;
      const at = force.block(view);
      if (at !== null) {
        atLevel(at.y + 1, () => {
          strip.lay(at.x, at.z, at.headingRad, host.streetAt);
        });
      }
    }
  }

  /** What is left of a car that has been over the spikes. Another one is as good as new. */
  function limp(frame: WorldFrame): void {
    if (flat === null || frame.ride === null) return;
    if (flat.ride !== (frame.ride.loan ?? 'own')) return;
    flat.atS += frame.deltaS;
    const most =
      FLAT_FROM_MPS - (FLAT_FROM_MPS - FLAT_TO_MPS) * Math.min(1, flat.atS / FLAT_OVER_S);
    const speed = Math.abs(frame.ride.speedMps);
    // Not at once: a car at full speed takes a second or two to come down to it.
    if (speed > most) {
      host.slowRide?.(Math.max(most / speed, Math.exp(-frame.deltaS * 1.4)));
    }
  }

  function tellPhase(phase: Phase): void {
    if (phase === phaseBefore) return;
    if (phase === 'searching') mixer.cue('starHidden');
    else if (phase === 'chase' && phaseBefore === 'searching') mixer.cue('starSeen');
    phaseBefore = phase;
  }

  function show(frame: WorldFrame, phase: Phase): void {
    lampS = (lampS + frame.deltaS) % (LAMP_S * 2);
    const isShown = !frame.detached;
    const isCalm = host.lessMotion?.() ?? false;
    stars ??= createStars(container);
    edges ??= createEdgeMarks(container);
    stars.update({
      deltaS: frame.deltaS,
      stars: shownStars,
      phase,
      lostShare: wanted.lostShare,
      isShown,
      isCalm,
    });
    marks.length = 0;
    if (shownStars > 0) {
      for (const car of force.cars) marks.push({ x: car.x, y: car.y, z: car.z, isCar: true });
      for (const who of force.officers) {
        marks.push({ x: who.x, y: who.y, z: who.z, isCar: false });
      }
    }
    const isInTheWay = capture !== null || suspect.isIndoors;
    edges.update(marks, suspect, frame.camera, isCalm || lampS < LAMP_S, isShown && !isInTheWay);
    pinsS -= frame.deltaS;
    if (pinsS <= 0) {
      pinsS = PINS_EVERY_S;
      reportPolicePins(
        marks.length === 0
          ? null
          : marks.map(({ x, z }, index): MapPin => ({
              id: `police-${String(index)}`,
              name: 'Police',
              kind: 'police',
              x,
              z,
            })),
      );
    }
  }

  let camera: WorldFrame['camera'] | null = null;

  /** Nobody is after anybody, as of now. */
  function forget(): void {
    wanted.clear();
    force.clear();
    strip.lift();
    noise.hush(0.4);
    flat = null;
    count(0);
    phaseBefore = 'clear';
    reportPolicePins(null);
    reportPoliceCars(null);
    stars?.update({
      deltaS: 0,
      stars: 0,
      phase: 'clear',
      lostShare: 0,
      isShown: false,
      isCalm: true,
    });
    if (camera !== null) edges?.update([], suspect, camera, false, false);
  }

  return {
    id: 'police',
    get busy() {
      return capture !== null;
    },

    update(frame): void {
      camera = frame.camera;
      fade.step(frame.deltaS);
      const wasActive = isActive;
      isActive = frame.world === 'city';
      if (!isActive) {
        // A story's next chapter took them out of town. The police of one city stay in it.
        if (wasActive && (wanted.stars > 0 || force.cars.length > 0)) {
          forget();
          store.save(null, Date.now());
        }
        return;
      }
      if (!hasRestored) {
        hasRestored = true;
        const kept = store.load(Date.now());
        if (kept !== null) wanted.restore(kept);
        count(wanted.stars);
      }
      before = { x: suspect.x, z: suspect.z };
      observe(frame);
      if (wanted.stars === 0 && capture === null && force.cars.length === 0) {
        if (shownStars > 0 || marks.length > 0) forget();
        return;
      }

      const deltaS = frame.held ? 0 : frame.deltaS;
      const now = deltaS === frame.deltaS ? frame : { ...frame, deltaS };
      if (capture === null && wanted.stars > 0) {
        const ending = wanted.step(deltaS, isSeen(deltaS));
        if (ending === 'away' || ending === 'faded') {
          mixer.cue('gotAway');
          haptics.play('respawn');
          store.save(null, Date.now());
          force.standDown();
          strip.lift();
          flat = null;
          count(0);
        } else if (
          ending === 'caught' ||
          (wanted.stars > 0 && (force.hasCaught || !frame.player.alive))
        ) {
          seize(frame);
        } else {
          count(wanted.stars);
          saveS -= deltaS;
          if (saveS <= 0) {
            saveS = SAVE_EVERY_S;
            store.save(wanted.save(), Date.now());
          }
        }
      }

      const phase: Phase = capture === null ? wanted.phase : 'chase';
      const view = {
        deltaS,
        stars: capture?.stars ?? wanted.stars,
        phase,
        sinceS: wanted.sinceS,
        isNight: CITY_UNIFORMS.night.value > 0.5,
        suspect,
        camera: frame.camera.position,
      };
      force.update(view);
      if (capture === null && wanted.stars > 0) {
        closeRoad(now, view);
        limp(now);
      }
      if (capture !== null) stepCapture(capture, now);
      else tellPhase(phase);
      reportPoliceCars(force.cars.length === 0 ? null : force.cars);
      noise.update({
        deltaS,
        phase,
        sinceS: wanted.sinceS,
        cars: force.cars,
        x: suspect.x,
        z: suspect.z,
      });
      show(now, phase);
    },

    startOver(story): void {
      if (host.isCareer !== true || story !== 'career') return;
      forget();
      // Looked up first: it only clears what it has seen to be of this mode.
      store.load(Date.now());
      store.save(null, Date.now());
    },

    dispose(): void {
      // Whoever leaves in the middle of it is still wanted when they come back a minute later.
      if (hasRestored && capture === null) store.save(wanted.save(), Date.now());
      capture?.slip?.dispose();
      capture = null;
      listenForCrimes(null);
      unwatchDebt();
      force.clear();
      noise.hush(0);
      mixer.chase(0);
      reportStars(0);
      reportCustody(false);
      reportPoliceCars(null);
      reportPolicePins(null);
      strip.dispose();
      fade.dispose();
      stars?.dispose();
      edges?.dispose();
    },
  };
}
