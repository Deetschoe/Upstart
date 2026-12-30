/**
 * Who is out at Ocean Beach: surfers who wait beyond the break and ride in on the very waves of
 * `./surf.ts`, people along the water, dogs, kites, and those who sit round the fires in the
 * evening. The same few are met everywhere, for the beach is two miles long: each belongs to a
 * place that repeats, and is drawn where that comes nearest to the player.
 */

import type { Extra, ExtraClothes } from '../people/extras.js';
import type { PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { ball, strut } from '../sights/shapes.js';
import { playSound, sound } from '../sights/sounds.js';
import type { Spot } from '../sights/scene.js';
import { paintFace } from '../wharf/face.js';
import { buildVisitor, PARTS } from '../wharf/folk.js';
import { BEACH, DUNES_Z, shoreAt } from './coast-plan.js';
import { FIRES, nearFire } from './fires.js';
import { chance, mix, smooth, type CoastNow } from './part.js';
import { LANE_M, roadX } from './park-road.js';
import { EVERY_S, LINES, waveAt, type WaveNow } from './surf.js';
import { nearest, stride, type Member } from './troupe.js';

const LONG_M = 420;
/** Somebody who sits is built on a chair, and this much of it is under the sand. */
const SUNK_M = 0.32;
const wave: WaveNow = { out: 0, high: 0, broken: 0, up: 0 };
const isOnBeach = (z: number): boolean => z > BEACH.fromZ + 55 && z < BEACH.toZ - 14;

type Build = Member['build'];
const visitor =
  (size = 1, isSeated = false): Build =>
  (b, roll, mark) =>
    buildVisitor(b, roll, { size, hasPhone: false, isSeated }, mark);

const SUIT = { hex: 0x1d2229 };
const SKIN = [0xd9a57c, 0x8a5a3a, 0xc98f62] as const;
const HAIR = 0x2a1d16;
/** As much of it as a street has words for. */
const dressed = (
  skin: number,
  top: number,
  legs: number,
  hat: Extra['clothes']['hat'] = 'none',
  accent = legs,
): Extra['clothes'] => ({
  skin,
  top,
  legs,
  hair: HAIR,
  shoe: 0xf2efe6,
  isBare: false,
  isLongHaired: false,
  hat,
  hasPack: false,
  accent,
});
const BOARDS = [0xf6efe0, 0xf0c04a, 0xe4704a, 0x7cc4c9, 0xf6efe0] as const;

/** In black rubber from the neck down, on a board that is part of him. */
function surfer(
  b: PlaceBuilder,
  n: number,
  isUp: boolean,
  mark: (part: number) => void,
): Extra['clothes'] {
  const skin = { hex: SKIN[n % SKIN.length]! };
  const board = { hex: BOARDS[n % BOARDS.length]! };
  const long = 1.15;
  const y = isUp ? -0.06 : 0.62;
  for (const s of [-1, 1]) {
    b.triangle([0, y, long], [s * 0.27, y, 0.2], [s * -0.27, y, 0.2], board);
  }
  b.quad([-0.27, y, -0.7], [0.27, y, -0.7], [0.27, y, 0.2], [-0.27, y, 0.2], board);
  b.triangle([-0.27, y, 0.2], [0.27, y, 0.2], [0, y + 0.05, long], board);
  b.quad([-0.2, y, -1.05], [0.2, y, -1.05], [0.27, y, -0.7], [-0.27, y, -0.7], board);
  b.quad([0.27, y - 0.07, -0.7], [-0.27, y - 0.07, -0.7], [-0.27, y - 0.07, 0.2], [0.27, y - 0.07, 0.2], board); // prettier-ignore
  b.tin(0, 0.84, 0, 0.15, 0.2, 0.58, SUIT, { sides: 6 });
  mark(0);
  b.tin(0, 1.42, 0, 0.06, 0.06, 0.1, skin, { sides: 5, top: null });
  ball(b, 0, 1.62, 0.01, [0.105, 0.135, 0.118], skin, 6, 4);
  ball(b, 0, 1.68, -0.02, [0.12, 0.1, 0.125], { hex: HAIR }, 5, 3);
  paintFace(b, { y: 1.62, z: 0.01, half: [0.105, 0.135, 0.118], skin: skin.hex, hair: HAIR });
  mark(1);
  for (const s of [1, -1]) {
    strut(b, [s * 0.2, 1.4, 0], [s * 0.26, 1.12, 0], 0.11, SUIT, 3);
    strut(b, [s * 0.26, 1.13, 0], [s * 0.24, 0.82, 0.03], 0.085, SUIT, 3);
    b.box(s * 0.24, 0.74, 0.03, 0.08, 0.09, 0.08, skin);
    mark(s > 0 ? 2 : 3);
  }
  for (const s of [1, -1]) {
    if (isUp) {
      strut(b, [s * 0.08, 0.86, 0], [s * 0.14, 0.42, s * 0.26 + 0.06], 0.14, SUIT);
      strut(b, [s * 0.14, 0.44, s * 0.26 + 0.06], [s * 0.05, 0, s * 0.36], 0.12, SUIT);
    } else {
      strut(b, [s * 0.09, 0.84, 0], [s * 0.3, 0.72, 0.3], 0.14, SUIT);
      strut(b, [s * 0.3, 0.74, 0.3], [s * 0.32, 0.3, 0.3], 0.11, SUIT);
    }
    mark(s > 0 ? 4 : 5);
  }
  return dressed(skin.hex, SUIT.hex, SUIT.hex);
}

/** Seconds after its line has set out between which somebody stands on the wave. */
const RIDE = Object.freeze({ from: 29, to: 43.5 });

/** Waits, sees his wave, rides it in along its face, and paddles out again. */
function rider(n: number, isUp: boolean): Member {
  const line = (n * 2 + 1) % LINES;
  const home = 45 + n * 60;
  const way = n % 2 === 0 ? 1 : -1;
  const round = EVERY_S * LINES;
  return {
    seenM: 330,
    // On the wave he is past before anybody can say a word.
    ...(isUp ? {} : { meets: { place: 'beach', doing: 'swim', keepsFigure: true } as const }),
    build: (b, _roll, mark) => surfer(b, n, isUp, mark),
    move(now, pose): boolean {
      if (now.sunUp < -0.06) return false;
      const s = (((now.elapsedS + line * EVERY_S) % round) + round) % round;
      const isRiding = s > RIDE.from && s < RIDE.to;
      const t = isRiding ? s - RIDE.from : 0;
      const z0 = nearest(home, now.z, LONG_M);
      if (!isOnBeach(z0)) return false;
      const rideM = (RIDE.to - RIDE.from) * 6.4;
      if (isRiding) {
        const z = z0 + way * t * 6.4;
        waveAt(line, z, now.elapsedS, wave);
        const carve = Math.sin(t * 1.5);
        pose.x = shoreAt(z) - wave.out + 1.5 + carve * 0.35;
        pose.z = z;
        pose.y = wave.high * (0.62 + carve * 0.18) - 0.02;
        pose.yaw = (way > 0 ? 0 : Math.PI) + way * (0.5 - carve * 0.4);
        pose.roll = way * (0.25 + carve * 0.22);
        pose.turns[0] = 0.32;
        pose.turns[2] = -1.1 + carve * 0.3;
        pose.turns[3] = 0.9 - carve * 0.3;
        return isUp;
      }
      // Back out against the waves, lying down, and then he sits and waits.
      const back = s >= RIDE.to ? s - RIDE.to : s + round - RIDE.to;
      const k = smooth(0, 34, back);
      const z = z0 + way * rideM * (1 - k);
      const out = mix(34, 98 + (n % 3) * 8, k);
      pose.x = shoreAt(z) - out;
      pose.z = z;
      let y = 0;
      for (let one = 0; one < LINES; one += 1) {
        waveAt(one, z, now.elapsedS, wave);
        const off = wave.out - out;
        y = Math.max(y, wave.high * Math.exp(-((off / 4.5) ** 2)));
      }
      const isLying = k < 0.98;
      pose.y = y * 0.8 - 0.66;
      pose.yaw = isLying ? Math.atan2(-1, way * 0.9) : -Math.PI / 2 + Math.sin(now.elapsedS * 0.2 + n) * 0.3; // prettier-ignore
      pose.pitch = isLying ? 0 : -0.04;
      if (isLying) {
        pose.turns[0] = 1.35;
        pose.turns[2] = -2 + Math.sin(now.elapsedS * 3.4) * 0.7;
        pose.turns[3] = -2 - Math.sin(now.elapsedS * 3.4) * 0.7;
      }
      return !isUp;
    },
  };
}

function walker(host: WorldHost, n: number): Member {
  const isWet = n % 3 === 0;
  const isRunner = n % 5 === 2;
  const mps = (isRunner ? 2.9 : 1.05 + chance(n) * 0.35) * (n % 2 === 0 ? 1 : -1);
  const home = n * 61;
  const inland = isWet ? 5 + chance(n) * 7 : 14 + chance(n + 1) * 26;
  // A child at somebody's hand.
  const isChild = n % 4 === 3;
  return {
    size: isChild ? 0.68 : 1,
    build: visitor(isChild ? 0.68 : 1),
    meets: { place: 'beach', doing: isRunner ? 'jog' : 'walk', isChild, mps: Math.abs(mps) },
    move(now, pose): boolean {
      if (now.sunUp < -0.2 && n % 3 !== 1) return false;
      const walked = now.elapsedS * mps;
      const z = nearest(home + walked, now.z, LONG_M);
      pose.x = shoreAt(z) + inland + Math.sin(z * 0.05 + n) * 2;
      pose.z = z;
      if (!isOnBeach(z)) return false;
      pose.y = host.groundAt(pose.x, z);
      pose.yaw = mps > 0 ? 0 : Math.PI;
      stride(pose.turns, walked / (isRunner ? 1.6 : isChild ? 0.68 : 1), isRunner ? 0.9 : 0.5);
      if (isRunner) pose.pitch = 0.12;
      return true;
    },
  };
}

/** On the road by the dunes, which has no cars any more. */
function stroller(host: WorldHost, n: number): Member {
  const mps = (n % 4 === 1 ? 2.7 : 1.1 + chance(n) * 0.3) * (n % 2 === 0 ? 1 : -1);
  const off = (n % 2 === 0 ? 1 : -1) * (LANE_M - 1.6 + chance(n + 3) * 3.2);
  return {
    build: visitor(),
    meets: { place: 'beach', doing: n % 4 === 1 ? 'jog' : 'walk', mps: Math.abs(mps) },
    move(now, pose): boolean {
      if (now.sunUp < -0.25) return false;
      const walked = now.elapsedS * mps;
      const z = nearest(n * 53 + walked, now.z, LONG_M);
      if (z < DUNES_Z.from || z > DUNES_Z.to - 16) return false;
      pose.x = roadX(z) + off;
      pose.z = z;
      pose.y = host.groundAt(pose.x, z);
      pose.yaw = (mps > 0 ? 0 : Math.PI) + 0.06;
      stride(pose.turns, walked / (Math.abs(mps) > 2 ? 1.6 : 1), Math.abs(mps) > 2 ? 0.9 : 0.5);
      return true;
    },
  };
}

function cyclist(host: WorldHost, n: number): Member {
  const mps = (4.6 + chance(n)) * (n % 2 === 0 ? 1 : -1);
  const paint = { hex: [0xd9502f, 0x2f6fa8, 0x2f7a5c][n % 3]! };
  const dark = { hex: 0x23262b };
  return {
    meets: {
      place: 'beach',
      doing: 'ride',
      mps: Math.abs(mps),
      fit(extra): void {
        // Hip to hip on the saddle, bent to the bars, and the legs from there.
        extra.x -= Math.sin(extra.yaw) * 0.49;
        extra.z -= Math.cos(extra.yaw) * 0.49;
        extra.y += 0.14;
        extra.lean = 0.4;
        extra.swing[2] = extra.swing[3] = 1.08;
        extra.swing[4]! += 0.74;
        extra.swing[5]! += 0.74;
      },
    },
    joints: [
      [1, 0],
      [1.6, 0.1],
      [1.5, 0.1],
      [1.5, 0.1],
      [0.95, -0.15],
      [0.95, -0.15],
    ],
    build(b, roll, mark): ExtraClothes {
      for (const z of [-0.55, 0.55]) {
        for (let k = 0; k < 10; k += 1) {
          const [a, c] = [(k / 10) * Math.PI * 2, ((k + 1) / 10) * Math.PI * 2];
          strut(b, [0, 0.35 + Math.sin(a) * 0.33, z + Math.cos(a) * 0.33], [0, 0.35 + Math.sin(c) * 0.33, z + Math.cos(c) * 0.33], 0.04, dark, 3); // prettier-ignore
        }
      }
      strut(b, [0, 0.35, -0.55], [0, 0.85, -0.2], 0.05, paint, 3);
      strut(b, [0, 0.35, 0], [0, 0.9, -0.2], 0.05, paint, 3);
      strut(b, [0, 0.35, 0], [0, 0.85, 0.42], 0.05, paint, 3);
      strut(b, [0, 0.85, -0.2], [0, 0.85, 0.42], 0.05, paint, 3);
      strut(b, [0, 0.35, 0.55], [0, 1, 0.4], 0.05, paint, 3);
      strut(b, [-0.24, 1.02, 0.4], [0.24, 1.02, 0.4], 0.04, dark, 3);
      mark(PARTS);
      const top = { hex: [0xefb23c, 0x5aa6b4, 0xe48aa0, 0xf4efe4][Math.floor(roll() * 4)]! };
      strut(b, [0, 0.95, -0.18], [0, 1.45, 0.12], 0.32, top);
      mark(0);
      ball(b, 0, 1.65, 0.18, [0.11, 0.14, 0.12], { hex: SKIN[n % 3]! }, 6, 4);
      ball(b, 0, 1.73, 0.16, [0.14, 0.1, 0.16], paint, 6, 3);
      paintFace(b, { y: 1.65, z: 0.18, half: [0.11, 0.14, 0.12], skin: SKIN[n % 3]!, hair: HAIR });
      mark(1);
      for (const s of [1, -1]) strut(b, [s * 0.18, 1.42, 0.1], [s * 0.2, 1.05, 0.4], 0.09, top, 3);
      mark(2);
      for (const s of [1, -1]) {
        strut(b, [s * 0.1, 0.95, -0.15], [s * 0.1, 0.62, 0.2], 0.13, dark, 3);
        strut(b, [s * 0.1, 0.64, 0.2], [s * 0.1, 0.24, 0.05], 0.1, { hex: SKIN[n % 3]! }, 3);
        mark(s > 0 ? 4 : 5);
      }
      return dressed(SKIN[n % 3]!, top.hex, dark.hex, 'helmet', paint.hex);
    },
    move(now, pose): boolean {
      if (now.sunUp < -0.2) return false;
      const rolled = now.elapsedS * mps;
      const z = nearest(n * 97 + rolled, now.z, LONG_M);
      if (z < DUNES_Z.from || z > DUNES_Z.to - 16) return false;
      pose.x = roadX(z) + (mps > 0 ? -LANE_M : LANE_M) + Math.sin(z * 0.06 + n) * 0.6;
      pose.z = z;
      pose.y = host.groundAt(pose.x, z);
      pose.yaw = mps > 0 ? 0 : Math.PI;
      pose.turns[4] = Math.sin(rolled * 1.6) * 0.32;
      pose.turns[5] = -pose.turns[4];
      return true;
    },
  };
}

const COATS = [0xb9813f, 0x2d2a28, 0xe8dcc4] as const;
const DOG_JOINTS = [[0.45, 0], [0.62, 0.3], [0.58, -0.34], [0, 0], [0.42, 0.24], [0.42, -0.24]] as const; // prettier-ignore

function dogShape(n: number): Build {
  return (b, _roll, mark) => {
    const coat = { hex: COATS[n % COATS.length]! };
    b.box(0, 0.4, -0.02, 0.22, 0.24, 0.66, coat);
    b.box(0, 0.42, 0.22, 0.26, 0.26, 0.24, coat);
    b.box(0, 0.6, 0.29, 0.13, 0.05, 0.05, { hex: 0xc4472f });
    mark(0);
    b.box(0, 0.62, 0.42, 0.18, 0.18, 0.22, coat);
    b.box(0, 0.62, 0.58, 0.09, 0.09, 0.14, coat);
    b.box(0, 0.67, 0.655, 0.05, 0.04, 0.02, { hex: 0x17181a });
    for (const s of [-1, 1]) b.box(s * 0.09, 0.7, 0.36, 0.04, 0.13, 0.09, { hex: 0x6b4826 });
    mark(1);
    strut(b, [0, 0.6, -0.33], [0, 0.82, -0.56], 0.06, coat, 3);
    mark(2);
    for (const s of [-1, 1]) b.box(s * 0.08, 0, 0.24, 0.07, 0.44, 0.08, coat);
    mark(4);
    for (const s of [-1, 1]) b.box(s * 0.08, 0, -0.26, 0.07, 0.44, 0.09, coat);
    mark(5);
    return null;
  };
}

const bark = (): Float32Array =>
  sound('coast-bark', 0.42, () => {
    let phase = 0;
    return (t) => {
      const one = t % 0.21;
      const loud = Math.min(1, one * 90) * Math.exp(-one * 26);
      phase += (560 - one * 1500) / 22050;
      return loud * (Math.sin(phase * Math.PI * 2) * 0.6 + (2 * ((phase * 2.02) % 1) - 1) * 0.35);
    };
  });

export interface BeachLife {
  readonly cast: readonly Member[];
  offer(now: Readonly<CoastNow>): Spot | null;
}

/** One dog of them comes along when a stick is thrown for it. */
export function beachLife(host: WorldHost): BeachLife {
  const at = { x: 0, z: 0, isThere: false };
  const game = { startS: -1, x0: 0, z0: 0, x1: 0, z1: 0, dogX: 0, dogZ: 0, isWoof: false };
  const FLIES_S = 1.1;
  const RUNS_S = 2.6;
  const BACK_S = 2.8;
  const total = 0.5 + RUNS_S + BACK_S;

  const dog = (n: number): Member => ({
    joints: DOG_JOINTS,
    seenM: 150,
    build: dogShape(n),
    move(now, pose): boolean {
      const z0 = nearest(70 + n * 140, now.z, LONG_M);
      const t = now.elapsedS - game.startS;
      const isPlaying = n === 0 && game.startS >= 0 && t < total;
      if (!isOnBeach(z0) || now.sunUp < -0.25) {
        if (n === 0) at.isThere = false;
        return false;
      }
      if (isPlaying) {
        const out = smooth(0.35, RUNS_S + 0.5, t);
        const back = smooth(RUNS_S + 0.5, total, t);
        const [fx, fz] = [mix(game.dogX, game.x1, out), mix(game.dogZ, game.z1, out)];
        pose.x = mix(fx, game.x0 + (game.x1 - game.x0) * 0.09, back);
        pose.z = mix(fz, game.z0 + (game.z1 - game.z0) * 0.09, back);
        const [gx, gz] = back > 0 ? [game.x0 - game.x1, game.z0 - game.z1] : [game.x1 - game.dogX, game.z1 - game.dogZ]; // prettier-ignore
        pose.yaw = Math.atan2(gx, gz);
        if (t > total - 0.2 && !game.isWoof) {
          game.isWoof = true;
          playSound(host.mixer, bark(), 0.35);
        }
      } else {
        // Round and round, down to the water and up again.
        const a = now.elapsedS * 0.62 * (n % 2 === 0 ? 1 : -1) + n * 2;
        pose.x = shoreAt(z0) + 13 + Math.sin(a) * 7;
        pose.z = z0 + Math.cos(a) * 11;
        pose.yaw = Math.atan2(Math.cos(a) * 7, -Math.sin(a) * 11) + (n % 2 === 0 ? 0 : Math.PI);
      }
      pose.y = Math.max(0.05, host.groundAt(pose.x, pose.z));
      const gallop = now.elapsedS * 15;
      pose.turns[4] = Math.sin(gallop) * 0.8;
      pose.turns[5] = Math.sin(gallop + 1.4) * 0.8;
      pose.turns[2] = Math.sin(now.elapsedS * 12) * 0.35;
      pose.turns[1] = Math.sin(gallop) * 0.08;
      pose.pivotY = 0.4;
      pose.pitch = Math.sin(gallop + 0.7) * 0.09;
      if (n === 0) {
        at.x = pose.x;
        at.z = pose.z;
        at.isThere = true;
      }
      return true;
    },
  });

  const stick: Member = {
    joints: [[0, 0]],
    build(b, _roll, mark): null {
      strut(b, [-0.24, 0, 0], [0.24, 0.02, 0], 0.045, { hex: 0x7a5a3a }, 3);
      mark(0);
      return null;
    },
    move(now, pose): boolean {
      const t = now.elapsedS - game.startS;
      if (game.startS < 0 || t > total + 0.3) return false;
      const k = Math.min(1, t / FLIES_S);
      if (t < RUNS_S + 0.45) {
        pose.x = mix(game.x0, game.x1, k);
        pose.z = mix(game.z0, game.z1, k);
        pose.y = Math.max(0.05, host.groundAt(pose.x, pose.z)) + 0.05 + (1 - k) * 1.4 + Math.sin(k * Math.PI) * 3.4; // prettier-ignore
        pose.yaw = k < 1 ? t * 14 : 0.6;
      } else {
        // In its mouth, crosswise.
        const yaw = Math.atan2(game.x0 - game.x1, game.z0 - game.z1);
        pose.x = at.x + Math.sin(yaw) * 0.62;
        pose.z = at.z + Math.cos(yaw) * 0.62;
        pose.y = Math.max(0.05, host.groundAt(at.x, at.z)) + 0.66;
        pose.yaw = yaw;
      }
      return true;
    },
  };

  const flyer = (n: number): readonly Member[] => {
    const HAND = 1.35;
    const hold = (now: Readonly<CoastNow>): readonly [number, number, number] | null => {
      const z = nearest(30 + n * 105, now.z, LONG_M);
      if (!isOnBeach(z) || now.sunUp < 0) return null;
      const x = shoreAt(z) + 27 + (n % 2) * 6;
      return [x, host.groundAt(x, z), z];
    };
    /** Over the dunes, for the wind comes off the sea. */
    const flies = (now: Readonly<CoastNow>): readonly [number, number, number] => {
      const t = now.elapsedS * 0.5 + n * 3;
      return [24 + Math.sin(t * 0.8) * 4, 25 + n * 4 + Math.sin(t * 1.7) * 3, Math.sin(t) * 11];
    };
    const ink = [
      [0xe4502f, 0xf2c14e],
      [0x2f7fb8, 0xf4efe4],
      [0x8a4f9e, 0x67c1a8],
    ][n % 3]!;
    return [
      {
        size: n === 1 ? 0.7 : 1,
        build: visitor(n === 1 ? 0.7 : 1),
        meets: { place: 'beach', doing: 'kite', isChild: n === 1 },
        move(now, pose): boolean {
          const at = hold(now);
          if (at === null) return false;
          [pose.x, pose.y, pose.z] = at;
          const [dx, , dz] = flies(now);
          pose.yaw = Math.atan2(dx, dz);
          pose.turns[0] = -0.1;
          pose.turns[1] = -0.35;
          pose.turns[2] = pose.turns[3] = -1.9 + Math.sin(now.elapsedS * 2.2) * 0.12;
          return true;
        },
      },
      {
        joints: [[0, 0]],
        seenM: 240,
        build(b, _roll, mark): null {
          strut(b, [0, 0, 0], [0, 0, 1], 0.035, { hex: 0xf2eee4 }, 3);
          mark(0);
          return null;
        },
        move(now, pose): boolean {
          const at = hold(now);
          if (at === null) return false;
          const [dx, dy, dz] = flies(now);
          const up = dy - HAND;
          [pose.x, pose.y, pose.z] = [at[0], at[1] + HAND * (n === 1 ? 0.8 : 1), at[2]];
          pose.yaw = Math.atan2(dx, dz);
          pose.pitch = -Math.atan2(up, Math.hypot(dx, dz));
          pose.long = Math.hypot(dx, up, dz);
          return true;
        },
      },
      {
        joints: [
          [0, 0],
          [0, -0.9],
        ],
        seenM: 420,
        build(b, _roll, mark): null {
          const [a, c] = [{ hex: ink[0]! }, { hex: ink[1]! }];
          for (const s of [-1, 1]) {
            // Both sides, a wing each.
            b.triangle([0, 0, 1.1], [s * 1.5, 0.2, -0.5], [0, 0, -0.7], s < 0 ? a : c);
            b.triangle([0, 0, 1.1], [0, 0, -0.7], [s * 1.5, 0.2, -0.5], s < 0 ? c : a);
          }
          mark(0);
          for (let k = 0; k < 7; k += 1) {
            const [z0, z1] = [-0.7 - k * 0.55, -1.25 - k * 0.55];
            const w = 0.17 - k * 0.017;
            b.quad([-w, 0, z1], [w, 0, z1], [w, 0, z0], [-w, 0, z0], k % 2 === 0 ? a : c);
            b.quad([w, 0, z1], [-w, 0, z1], [-w, 0, z0], [w, 0, z0], k % 2 === 0 ? a : c);
          }
          mark(1);
          return null;
        },
        move(now, pose): boolean {
          const at = hold(now);
          if (at === null) return false;
          const [dx, dy, dz] = flies(now);
          [pose.x, pose.y, pose.z] = [at[0] + dx, at[1] + dy, at[2] + dz];
          pose.yaw = -Math.PI / 2 + Math.sin(now.elapsedS * 0.5 + n * 3) * 0.4;
          pose.pitch = -0.7;
          pose.roll = Math.sin(now.elapsedS * 1.3 + n) * 0.3;
          pose.turns[1] = Math.sin(now.elapsedS * 5 + n) * 0.25;
          return true;
        },
      },
    ];
  };

  const warm = (n: number): Member => ({
    build: visitor(1, true),
    meets: {
      place: 'beach',
      doing: 'fire',
      isSeated: true,
      fit(extra): void {
        extra.floor = extra.y + SUNK_M;
      },
    },
    move(now, pose): boolean {
      const fire = nearFire(now.z, Math.floor(n / 3) - 1);
      if (fire === null || now.sunUp > FIRES.litBelow) return false;
      const a = 0.9 + (n % 3) * 1.25 + fire.z;
      pose.x = fire.x + Math.sin(a) * FIRES.seatM;
      pose.z = fire.z + Math.cos(a) * FIRES.seatM;
      pose.y = fire.y - SUNK_M;
      pose.yaw = a + Math.PI;
      const t = now.elapsedS * 0.7 + n * 2;
      pose.turns[0] = 0.12 + Math.sin(t) * 0.03;
      pose.turns[1] = Math.sin(t * 0.6) * 0.2;
      // Hands to the warmth, now and then.
      const reach = smooth(0.1, 0.7, Math.sin(t * 0.45));
      pose.turns[2] = -0.5 - reach * 0.8;
      pose.turns[3] = -0.5 - reach * 0.75;
      return true;
    },
  });

  const cast: Member[] = [];
  for (let n = 0; n < 7; n += 1) cast.push(rider(n, true), rider(n, false));
  for (let n = 0; n < 9; n += 1) cast.push(walker(host, n));
  for (let n = 0; n < 9; n += 1) cast.push(stroller(host, n));
  for (let n = 0; n < 4; n += 1) cast.push(cyclist(host, n));
  for (let n = 0; n < 3; n += 1) cast.push(dog(n));
  cast.push(stick);
  for (let n = 0; n < 3; n += 1) cast.push(...flyer(n));
  for (let n = 0; n < 9; n += 1) cast.push(warm(n));

  return {
    cast,
    offer(now): Spot | null {
      const isIdle = game.startS < 0 || now.elapsedS - game.startS > total + 0.3;
      if (!isIdle || !at.isThere || !now.onFoot) return null;
      if (Math.hypot(at.x - now.x, at.z - now.z) > 11) return null;
      return {
        prompt: 'to throw the stick',
        run(): void {
          game.startS = now.elapsedS;
          [game.x0, game.z0, game.dogX, game.dogZ] = [now.x, now.z, at.x, at.z];
          game.x1 = now.x + Math.sin(now.headingRad) * 17;
          game.z1 = now.z + Math.cos(now.headingRad) * 17;
          // Not out where a dog would have to swim.
          game.x1 = Math.max(game.x1, shoreAt(game.z1) - 1);
          game.isWoof = false;
          host.mixer.cue('flyWind', { strength: 0.4, rate: 1.8 });
          playSound(host.mixer, bark(), 0.3);
        },
      };
    },
  };
}
