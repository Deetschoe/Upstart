/**
 * A few swings at the plate. The button calls for a ball, and pressed again as it comes over the
 * plate it swings. Hit just right it goes over the wall of right field and into the Bay, with the
 * camera behind it all the way; a little early or late it stays in the park.
 */

import type { BufferAttribute, Mesh } from 'three';

import { PlaceBuilder } from '../../places/place-builder.js';
import { dice } from '../../places/sheet.js';
import type { SightHost, Spot, Step } from '../scene.js';
import { ball, meshesOf, meshOf } from '../shapes.js';
import { noise, playSound, sound } from '../sounds.js';
import type { Crowd } from './ball-crowd.js';
import { drawCount } from './ball-field.js';
import { DIRT_Y, FOOT, MOUND, onDiamond, type Flat } from './ball-plan.js';

const WIND_UP_S = 1.15;
const PITCH_S = 0.95;
/** From the press to the bat being over the plate. */
const SWING_S = 0.1;
const RIGHT_ON_S = 0.12;
const TOUCHED_S = 0.27;
const FLIGHT_S = 4.3;
const LINGER_S = 2.3;
const APEX_M = 36;
/** Whoever walks this far off while the ball is on its way does not want it. */
const LEAVES_M = 1.3;
const REACH_M = 2.6;
const PLATE_UP_M = DIRT_Y + 0.92;
/** Out over the wall, east and south of the middle, and the water there. */
const COVE: Flat = [76, 92];
const WATER_Y = -FOOT.y;

type Play = 'idle' | 'pitched' | 'missed' | 'inPlay' | 'gone' | 'splashed';

export interface Batting {
  readonly meshes: readonly Mesh[];
  readonly isWatching: boolean;
  readonly isUp: boolean;
  offer(now: Readonly<Step>): Spot | null;
  step(now: Readonly<Step>): void;
  stop(): void;
}

const crack = (): Float32Array =>
  sound('ball-crack', 0.22, () => {
    const hiss = noise(0.2);
    return (t) =>
      (Math.sin(t * 2 * Math.PI * 1150) * 0.5 + Math.sin(t * 2 * Math.PI * 720) * 0.5) *
        Math.exp(-t * 48) +
      hiss() * Math.exp(-t * 130) * 0.9;
  });
/** Some thousands of people at once, who saw where it went. */
export const roar = (): Float32Array =>
  sound('ball-roar', 4.6, () => {
    const [low, high] = [noise(0.93), noise(0.7)];
    return (t) => {
      const swell = Math.min(1, t / 0.7) * (t < 2.2 ? 1 : Math.exp(-(t - 2.2) * 1.3));
      const flutter = 1 + 0.16 * Math.sin(t * 23) * Math.sin(t * 9.1);
      return (low() * 2.4 + high() * 0.42) * swell * flutter;
    };
  });
const sigh = (): Float32Array =>
  sound('ball-sigh', 1.5, () => {
    const low = noise(0.95);
    return (t) => low() * 2.2 * Math.sin(Math.min(1, t / 1.5) * Math.PI) ** 1.5;
  });

const eased = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

export function createBatting(sight: SightHost, crowd: Crowd): Batting {
  const { host } = sight;
  const { mixer, haptics } = host;
  const b = new PlaceBuilder();
  ball(b, 0, 0, 0, [0.075, 0.075, 0.075], { hex: 0xffffff, glow: 2.4 }, 8, 6);
  const flying = meshOf(host, 'sight-ball-ball', b.build(), FOOT);
  const c = new PlaceBuilder();
  const wood = { hex: 0xd9ab68 };
  // Along +z from the hands.
  for (const [z0, z1, r0, r1] of [
    [-0.08, 0.3, 0.02, 0.02],
    [0.3, 0.62, 0.02, 0.036],
    [0.62, 0.94, 0.036, 0.036],
  ] as const) {
    for (let i = 0; i < 6; i += 1) {
      const at = (k: number, r: number, z: number): readonly [number, number, number] => [
        Math.sin((k / 6) * Math.PI * 2) * r,
        Math.cos((k / 6) * Math.PI * 2) * r,
        z,
      ];
      c.quad(at(i, r0, z0), at(i + 1, r0, z0), at(i + 1, r1, z1), at(i, r1, z1), wood);
    }
  }
  const bat = meshOf(host, 'sight-ball-bat', c.build(), FOOT);
  bat.rotation.order = 'YXZ';
  const d = new PlaceBuilder();
  const roll = dice(5);
  for (let i = 0; i < 26; i += 1) {
    const turn = roll() * Math.PI * 2;
    const [out, up] = [0.2 + roll() * 0.8, roll()];
    const s = 0.07 + roll() * 0.09;
    d.box(Math.sin(turn) * out, up * (1.2 - out), Math.cos(turn) * out, s, s * 2, s, {
      hex: roll() < 0.6 ? 0xf4fbff : 0xbfe2ec,
      glow: 1.1,
    });
  }
  d.tin(0, 0, 0, 1.25, 0.9, 0.02, { hex: 0xdff2f7, glow: 1 }, { sides: 16 });
  const splash = meshOf(host, 'sight-ball-splash', d.build(), FOOT);
  let count = 7;
  const drawn = new PlaceBuilder();
  drawCount(drawn, count);
  const [, figures] = meshesOf(host, 'sight-ball-count', drawn.finish(), FOOT);
  const meshes = [flying, bat, splash, ...(figures === undefined ? [] : [figures])];
  for (const one of [flying, bat, splash]) {
    one.visible = false;
    one.frustumCulled = false;
  }

  const plate = onDiamond(0, 0);
  const half = Math.SQRT1_2;
  const yawOf = (from: Flat, to: Flat): number => Math.atan2(to[0] - from[0], to[1] - from[1]);
  const outYaw = yawOf(plate, MOUND);
  // From first base's side, which is the short way to the water.
  const box = onDiamond(half * 0.98, -half * 0.98);
  const faces = yawOf(box, plate);

  let play: Play = 'idle';
  let atS = 0;
  let swungS: number | null = null;
  let isStruck = false;
  let from: Flat = plate;
  let fromUp = PLATE_UP_M;
  let to: Flat = COVE;
  let apex = APEX_M;
  let lastsS = FLIGHT_S;
  let serves = 0;

  const put = (x: number, y: number, z: number): void => {
    flying.visible = true;
    flying.position.set(FOOT.x + x, FOOT.y + y, FOOT.z + z);
  };
  const tally = (): void => {
    count = (count + 1) % 100;
    if (figures === undefined) return;
    const next = new PlaceBuilder();
    drawCount(next, count);
    const { art, body } = next.finish();
    body.dispose();
    if (art === null) return;
    const uv = figures.geometry.getAttribute('uv') as BufferAttribute;
    uv.array.set(art.getAttribute('uv').array);
    uv.needsUpdate = true;
    art.dispose();
  };
  const enter = (next: Play): void => {
    play = next;
    atS = 0;
  };
  const stop = (): void => {
    enter('idle');
    swungS = null;
    flying.visible = bat.visible = splash.visible = false;
  };

  const call: Spot = {
    prompt: 'to step up to the plate',
    run(): void {
      host.movePlayer(
        { x: FOOT.x + box[0], z: FOOT.z + box[1], headingRad: faces, lookRad: outYaw },
        FOOT.y + DIRT_Y,
      );
      serves += 1;
      swungS = null;
      isStruck = false;
      enter('pitched');
      if (!mixer.cue('pickup')) mixer.play('placeItem');
    },
  };
  const swing: Spot = {
    prompt: 'to swing',
    run(): void {
      if (swungS !== null) return;
      swungS = atS;
      if (!mixer.cue('swing', { strength: 1.4, rate: 0.85 })) mixer.play('placeItem');
      haptics.play('punchSwing');
    },
  };

  /** The bat is over the plate now, and the ball is `offS` away from it. */
  function meet(offS: number): void {
    const off = Math.abs(offS);
    if (off > TOUCHED_S) return;
    isStruck = true;
    playSound(mixer, crack(), off < RIGHT_ON_S ? 0.7 : 0.4);
    haptics.play('punchHit');
    from = plate;
    fromUp = PLATE_UP_M;
    if (off < RIGHT_ON_S) {
      const wide = ((serves * 7) % 5) - 2;
      to = [COVE[0] + wide * 3, COVE[1] + wide * -1.6];
      [apex, lastsS] = [APEX_M, FLIGHT_S];
      enter('gone');
      crowd.cheer(FLIGHT_S + 3);
      playSound(mixer, roar(), 0.55);
      return;
    }
    // Early goes to right field and late to left, and neither goes far.
    const [first, third] = offS < 0 ? [58, 14] : [16, 60];
    to = onDiamond(first, third);
    [apex, lastsS] = [off < 0.19 ? 13 : 5, 2.1];
    enter('inPlay');
    crowd.cheer(0.9);
    mixer.cue('applause', { strength: 0.35, delayS: 0.7 });
  }

  function throwBall(): void {
    const t = (atS - WIND_UP_S) / PITCH_S;
    if (t < 0) {
      flying.visible = false;
      return;
    }
    const start = PLATE_UP_M + 0.5;
    const y = start + (PLATE_UP_M - start) * t + Math.sin(Math.min(1, t) * Math.PI) * 0.35;
    put(
      MOUND[0] + (plate[0] - MOUND[0]) * t,
      Math.max(0.95, y),
      MOUND[1] + (plate[1] - MOUND[1]) * t,
    );
    if (t > 1.45) {
      // Past him, and into the pads.
      mixer.cue('punch', { strength: 0.4, rate: 0.7 });
      if (swungS !== null) playSound(mixer, sigh(), 0.3);
      enter('missed');
    }
  }

  function flight(): number {
    const t = Math.min(1, atS / lastsS);
    const end = play === 'inPlay' ? 0.86 : WATER_Y;
    put(
      from[0] + (to[0] - from[0]) * t,
      fromUp + (end - fromUp) * t + 4 * apex * t * (1 - t),
      from[1] + (to[1] - from[1]) * t,
    );
    // It is seen from a hundred metres off, and would be gone after twenty.
    flying.scale.setScalar(play === 'inPlay' ? 1.4 : 1 + eased(t * 3) * 4.2);
    return t;
  }

  /** Behind the ball and a little over it, so that the park goes by below, then the wall, then the bay. */
  function follow(now: Readonly<Step>): void {
    const far = Math.hypot(to[0] - plate[0], to[1] - plate[1]);
    const [ux, uz] = [(to[0] - plate[0]) / far, (to[1] - plate[1]) / far];
    const t = play === 'splashed' ? 1 : Math.min(1, atS / lastsS);
    const along = far * t - 7 - 16 * eased(t * 2.5);
    const { camera } = now;
    const { x, y: up, z } = flying.position;
    camera.position.set(
      FOOT.x + plate[0] + ux * along + uz * 3,
      up + 1.8 + 5.4 * eased(t * 1.4),
      FOOT.z + plate[1] + uz * along - ux * 3,
    );
    camera.lookAt(x, up, z);
  }

  return {
    meshes,
    get isWatching() {
      return (play === 'gone' && atS > 0.12) || play === 'splashed';
    },
    get isUp() {
      return play !== 'idle' && play !== 'inPlay';
    },
    offer(now): Spot | null {
      if (play === 'pitched') return swungS === null ? swing : null;
      if (play !== 'idle') return null;
      return Math.hypot(now.x - FOOT.x - plate[0], now.z - FOOT.z - plate[1]) < REACH_M
        ? call
        : null;
    },
    step(now): void {
      if (play === 'idle') return;
      atS += now.deltaS;
      if (
        play === 'pitched' &&
        atS > 0.3 &&
        Math.hypot(now.x - FOOT.x - box[0], now.z - FOOT.z - box[1]) > LEAVES_M
      ) {
        stop();
        return;
      }
      const isAtBat = play !== 'gone' && play !== 'splashed' && play !== 'inPlay';
      if (play === 'pitched') {
        if (swungS !== null && !isStruck && atS - swungS >= SWING_S) {
          const offS = swungS + SWING_S - (WIND_UP_S + PITCH_S);
          swungS += SWING_S;
          isStruck = true;
          meet(offS);
        }
      }
      if (play === 'pitched') {
        flying.scale.setScalar(1.5);
        throwBall();
      }
      // The bat goes from behind his shoulder round over the plate and on to where he looks.
      const since =
        swungS === null ? 0 : isAtBat ? (isStruck ? atS - swungS + SWING_S : atS - swungS) : 1;
      const round = eased(since / 0.24);
      bat.visible = play !== 'splashed' && !(play === 'gone' && atS > 0.12);
      const turn = Math.atan2(Math.sin(outYaw - faces), Math.cos(outYaw - faces));
      bat.rotation.set(
        -1.05 * (1 - eased(since / 0.1)) - 0.7 * eased((since - 0.2) / 0.2),
        faces - turn * (1 - round * 2.15),
        0,
      );
      bat.position.set(
        FOOT.x + box[0] + Math.sin(faces) * 0.32,
        FOOT.y + DIRT_Y + 1.12,
        FOOT.z + box[1] + Math.cos(faces) * 0.32,
      );
      if (play === 'missed') {
        flying.visible = false;
        if (atS > 0.7) stop();
      } else if (play === 'inPlay') {
        if (flight() === 1 && atS > lastsS + 0.8) stop();
      } else if (play === 'gone') {
        if (flight() === 1) {
          enter('splashed');
          flying.visible = false;
          splash.visible = true;
          splash.position.set(FOOT.x + to[0], 0.02, FOOT.z + to[1]);
          mixer.cue('splash', { strength: 1.3 });
          mixer.cue('foghorn', { strength: 0.8, delayS: 0.35 });
          mixer.cue('applause', { strength: 1, delayS: 0.5 });
          haptics.play('landing');
          tally();
        }
      } else if (play === 'splashed') {
        const t = Math.min(1, atS / 1.5);
        splash.scale.set(0.8 + t * 3.4, 0.2 + Math.sin(t * Math.PI) * 4.2, 0.8 + t * 3.4);
        if (atS > LINGER_S) stop();
      }
      if (play === 'splashed' || (play === 'gone' && atS > 0.12)) follow(now);
    },
    stop,
  };
}
