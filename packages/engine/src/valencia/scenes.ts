/**
 * What goes on along Valencia Street: people at the tables of its parklets, somebody playing for
 * them at a corner, the line outside the bakery before work, and dogs being walked.
 */

import { hash2 } from '../airport/hash.js';
import { PARKLET_TABLE_M, parklets } from '../district/parklets.js';
import type { Place } from '../district/place.js';
import { toPlan } from '../district/plan.js';
import { ball } from '../sights/shapes.js';
import { playSound, sound } from '../sights/sounds.js';

import { dogOf } from './beasts.js';
import { buildFigure, figureOf, somebody } from './folk-shapes.js';
import type { Actor } from './folk.js';
import { frontagesOf } from './frontage.js';
import { heel, hold, sit, stand, strum, tell, trot, walk } from './poses.js';
import { OUT_M, paint, planOf } from './shopfront.js';
import { yawOf, type Playing, type Scene, type Stage } from './stage.js';

const HOUR = 60;
/** Hours after midnight belong to the evening before. */
const lateOf = (minutes: number): number => (minutes < 5 * HOUR ? minutes + 24 * HOUR : minutes);
const between = (minutes: number, from: number, to: number): boolean => {
  const at = lateOf(minutes);
  return at >= from * HOUR && at < to * HOUR;
};

// --- Tables --------------------------------------------------------------------------------------

/** The middle of a table on a deck, from the middle of the road, and its three places along it. */
const TABLE_U = PARKLET_TABLE_M;
const TABLES: readonly number[] = Object.freeze([-1.9, 0.2, 2.1]);
const SEAT_M = 0.68;

/** The share of the tables that are taken. */
function busyAt(minutes: number): number {
  const h = lateOf(minutes) / HOUR;
  if (h < 8 || h > 26) return 0;
  if (h < 10) return 0.45;
  if (h < 14.5) return 0.65;
  if (h < 17) return 0.5;
  if (h < 23) return 0.7;
  return 0.4;
}

/** Plates, a glass each and a candle. */
const tableware = (seed: number) =>
  figureOf('thing', (b) => [
    () => {
      for (const end of [-1, 1]) {
        const z = end * 0.19;
        b.tin(0.02, 0, z, 0.105, 0.115, 0.012, paint(0xf6f1e4), { sides: 10, top: paint(0xe9e0cc) });
        const what = Math.floor(hash2(seed, end + 3) * 3);
        if (what === 0) ball(b, 0.02, 0.03, z, [0.06, 0.035, 0.05], paint(0xc88a45), 7, 4);
        else if (what === 1) for (let k = 0; k < 3; k += 1) b.box(-0.03 + k * 0.045, 0.012, z, 0.035, 0.045, 0.07, paint([0xd9563a, 0xe9b63c, 0x5f8f45][k] ?? 0xd9563a)); // prettier-ignore
        else ball(b, 0.02, 0.02, z, [0.075, 0.03, 0.06], paint(0x7fa35c), 7, 4);
        b.tin(-0.17, 0, z - 0.05, 0.03, 0.036, 0.11, paint([0xe0a23c, 0x9c2f3c, 0xcfe3e6][what] ?? 0xe0a23c), { sides: 7, top: paint(0xf9f3df) }); // prettier-ignore
      }
      b.tin(0.18, 0, 0, 0.032, 0.036, 0.06, paint(0xb8412f), { sides: 7, top: paint(0xffe9a8) });
      b.tin(0.18, 0.06, 0, 0.012, 0.002, 0.045, paint(0xffd873), { sides: 5 });
    },
  ]); // prettier-ignore

function table(v: number, side: 1 | -1, seed: number): Scene {
  const share = hash2(seed, 5);
  return {
    u: side * TABLE_U,
    v,
    corners: 8_600,
    isOn: (minutes) => share < busyAt(minutes),
    *open(stage: Stage) {
      const pair: { readonly actor: Actor; readonly seed: number; readonly cup: boolean }[] = [];
      const things = stage.add(tableware(seed), 1, true);
      if (things !== null) {
        stage.put(things, side * TABLE_U, v, 0.78);
        things.yawRad = yawOf(0, 1);
      }
      yield;
      for (const end of [-1, 1]) {
        const cup = hash2(seed, end + 9) < 0.45;
        const actor = stage.add(
          buildFigure(somebody(seed * 2 + end, cup ? { holds: 'cup' } : {}, true)), // prettier-ignore
          0.96 + hash2(seed, end) * 0.08,
          true,
        );
        yield;
        if (actor === null) continue;
        stage.put(actor, side * TABLE_U, v + end * SEAT_M);
        actor.yawRad = yawOf(0, -end);
        pair.push({ actor, seed: seed + end * 3, cup });
      }
      if (hash2(seed, 31) < 0.25) {
        const dog = stage.add(dogOf(seed), 0.9, true);
        yield;
        if (dog !== null) {
          stage.put(dog, side * (TABLE_U + 0.62), v + 0.25);
          dog.yawRad = yawOf(side * 0.6, 0.5);
          return { step: ({ t }) => { talkOver(pair, t); heel(dog.pose, t + seed, 0.3); } }; // prettier-ignore
        }
      }
      return { step: ({ t }) => { talkOver(pair, t); } }; // prettier-ignore
    },
  };
}

/** One has the word and the other one listens, and then the other way about. */
function talkOver(
  pair: readonly { readonly actor: Actor; readonly seed: number; readonly cup: boolean }[],
  t: number,
): void {
  pair.forEach(({ actor, seed, cup }, n) => {
    const { pose } = actor;
    sit(pose, t, seed);
    const turn = Math.sin((t + seed) * 0.35) * (n === 0 ? 1 : -1);
    const much = Math.min(1, Math.max(0, turn * 3));
    pose.look *= 0.5;
    if (cup) hold(pose, t, seed);
    tell(pose, t, seed, much * 0.6);
    // Whoever listens nods at it.
    if (turn < -0.2) pose.up += Math.max(0, Math.sin(t * 3.4 + seed)) * -0.1;
    if (turn < -0.7) pose.lean -= 0.08;
  });
}

// --- Music ---------------------------------------------------------------------------------------

const BUSKER = Object.freeze({ u: -8.35, v: 446.5 });
/** Half steps over the low E, two to a beat. Nobody's song. */
const TUNE: readonly number[] = Object.freeze([
  8, 20, 15, 24, 20, 15, 12, 15, 5, 17, 12, 21, 17, 12, 24, 12,
  10, 17, 14, 22, 17, 14, 26, 24, 8, 20, 15, 24, 27, 24, 20, 15,
]); // prettier-ignore
const NOTE_S = 0.24;
const HEARD_M = 34;

/** A string plucked over a wooden box: noise going round and getting duller. */
function pluck(half: number): Float32Array {
  return sound(`valencia-string-${String(half)}`, 1.5, () => {
    const long = Math.round(22050 / (82.41 * 2 ** (half / 12)));
    const ring = new Float32Array(long);
    let state = half + 11;
    for (let i = 0; i < long; i += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      ring[i] = state / 2147483648 - 1;
    }
    let at = 0;
    let body = 0;
    return (t) => {
      const next = (at + 1) % long;
      const here = ring[at] ?? 0;
      ring[at] = (here * 0.5 + (ring[next] ?? 0) * 0.5) * 0.9965;
      at = next;
      body += (here - body) * 0.45;
      return body * 0.7 * Math.min(1, (1.5 - t) * 2);
    };
  });
}

const busker = (): Scene => ({
  ...BUSKER,
  corners: 20_000,
  isOn: (minutes) => between(minutes, 11, 23),
  *open(stage) {
    const { host } = stage;
    const player = stage.add(
      buildFigure(somebody(4, { cut: 'cap', hat: 0x7a4a2a, top: 0x3f6f8a, under: 0xe8dfc8, legs: 0x5a4636, shoes: 0x3a2419, beard: true, hair: 0x5a3a26, skin: 0xc68a5c, holds: 'guitar' }, true)), // prettier-ignore
      1.02,
      true,
    );
    yield;
    const box = stage.add(guitarCase(), 1, true);
    if (player !== null) {
      stage.put(player, BUSKER.u, BUSKER.v);
      player.yawRad = yawOf(-1, 0.12);
    }
    if (box !== null) {
      stage.put(box, BUSKER.u - 0.95, BUSKER.v + 0.1);
      box.yawRad = yawOf(0.15, 1);
    }
    yield;
    const crowd: Actor[] = [];
    for (const [n, [du, dv]] of (
      [
        [-2.45, 1.05],
        [-2.75, 0.2],
        [-2.3, -1.3],
      ] as const
    ).entries()) {
      const one = stage.add(buildFigure(somebody(60 + n, n === 1 ? { holds: 'cup' } : {})), 0.95 + n * 0.04); // prettier-ignore
      yield;
      if (one === null) continue;
      stage.put(one, BUSKER.u + du, BUSKER.v + dv);
      one.yawRad = yawOf(-du, -dv);
      crowd.push(one);
    }
    let note = 0;
    let nextS = 0;
    let away = Infinity;
    let thanksS = 0;
    return {
      step({ deltaS, t, u, v, isAfoot }): void {
        away = isAfoot ? Math.hypot(u - BUSKER.u + 0.95, v - BUSKER.v) : Infinity;
        const far = Math.hypot(u - BUSKER.u, v - BUSKER.v);
        thanksS = Math.max(0, thanksS - deltaS);
        // Between two rounds of the tune the strings are left to ring.
        const isPlaying = note % (TUNE.length * 2 + 8) < TUNE.length * 2;
        if (player !== null) {
          strum(player.pose, t, isPlaying);
          const bow = Math.sin((thanksS / 1.6) * Math.PI);
          player.pose.lean += bow * 0.35;
          player.pose.up += bow * 0.2;
        }
        crowd.forEach((one, n) => {
          stand(one.pose, t, n + 3);
          one.pose.look *= 0.35;
          one.pose.up += isPlaying ? Math.sin(t * 13.1) * 0.05 : 0;
          if (n === 1) hold(one.pose, t, n);
        });
        nextS -= deltaS;
        if (nextS > 0) return;
        nextS = Math.max(0, nextS + NOTE_S * (note % 2 === 0 ? 1.08 : 0.92));
        const half = TUNE[note % TUNE.length] ?? 12;
        note += 1;
        if (!isPlaying || far > HEARD_M || host.isCovered?.() === true) return;
        const loud = (1 - far / HEARD_M) ** 2;
        playSound(host.mixer, pluck(half), loud * (note % 8 === 1 ? 0.5 : 0.36));
      },
      prompt: () => (away < 1.5 && host.wallet.dollars > 0 ? 'to give a dollar' : null),
      interact(): boolean {
        if (away >= 1.5 || !host.wallet.spend(1)) return false;
        host.mixer.cue('coinsOut');
        thanksS = 1.6;
        return true;
      },
    } satisfies Playing;
  },
});

/** Open on the pavement, red inside, with what he has made so far. */
const guitarCase = () =>
  figureOf('thing', (b) => [
    () => {
      const [shell, plush] = [paint(0x2b2422), paint(0xa8323a)];
      for (const [z, wide] of [[-0.3, 0.42], [0.16, 0.32], [0.52, 0.2]] as const) {
        b.box(0, 0, z, wide, 0.09, z > 0.3 ? 0.4 : 0.46, shell);
        b.box(0, 0.09, z, wide - 0.05, 0.006, z > 0.3 ? 0.36 : 0.44, plush);
      }
      b.quad([-0.21, 0.09, 0.4], [-0.21, 0.09, -0.53], [-0.4, 0.46, -0.53], [-0.4, 0.46, 0.4], plush); // prettier-ignore
      b.quad([-0.22, 0.09, -0.53], [-0.22, 0.09, 0.4], [-0.41, 0.46, 0.4], [-0.41, 0.46, -0.53], shell); // prettier-ignore
      for (let k = 0; k < 9; k += 1) {
        const [x, z] = [hash2(k, 1) * 0.28 - 0.14, hash2(k, 2) * 0.5 - 0.42];
        if (k % 3 === 0) b.box(x, 0.096, z, 0.12, 0.008, 0.055, paint(0x86a878));
        else b.tin(x, 0.096, z, 0.014, 0.014, 0.005, paint(k % 2 === 0 ? 0xd9b45a : 0xc9ccd0), { sides: 6, top: paint(0xe9ddb0) }); // prettier-ignore
      }
    },
  ]); // prettier-ignore

// --- Before work ---------------------------------------------------------------------------------

const LINE_LONG = 6;
const LINE_STEP_M = 0.95;
const TURN_S = 11;

/**
 * The line along the bakery's window. Every few seconds the first goes in, whoever was inside
 * comes out with a loaf and walks away, and joins on again once out of sight.
 */
function bakery(place: Place): Scene | null {
  const front = frontagesOf(place).find(({ shop }) => shop.room === 'arizmendi');
  if (front === undefined) return null;
  const { doorX } = planOf(front.shop, front.wide);
  const [s, c] = [Math.sin(front.yawRad), Math.cos(front.yawRad)];
  const [doorU, doorV] = toPlan(front.x + doorX * c + OUT_M * s, front.z - doorX * s + OUT_M * c);
  const u = doorU + 0.75;
  return {
    u,
    v: doorV,
    corners: 24_000,
    isOn: (minutes) => between(minutes, 7, 11),
    *open(stage) {
      const line: { readonly actor: Actor; at: number; isIn: boolean }[] = [];
      for (let n = 0; n < LINE_LONG; n += 1) {
        const actor = stage.add(buildFigure(somebody(80 + n, n % 2 === 0 ? { holds: 'loaf' } : { holds: 'bag' })), 0.94 + hash2(n, 80) * 0.1); // prettier-ignore
        yield;
        if (actor !== null) line.push({ actor, at: n * LINE_STEP_M, isIn: false });
      }
      let turnS = TURN_S;
      let first = 0;
      const order = (n: number): number => (n - first + line.length) % line.length;
      return {
        step({ deltaS, t }): void {
          turnS -= deltaS;
          if (turnS < 0) {
            turnS = TURN_S;
            first = (first + 1) % line.length;
          }
          line.forEach((one, n) => {
            const { actor } = one;
            // The last in the order is the one who has just been served.
            const isServed = order(n) === line.length - 1;
            const passed = TURN_S - turnS;
            if (isServed) {
              const gone = (passed - 5) * 1.25;
              if (passed < 0.9) {
                actor.yawRad = yawOf(-1, 0);
                stage.put(actor, u - passed * 1.3, doorV);
                walk(actor.pose, passed * 0.9);
              } else if (gone < 0 || gone > 6.8) actor.isShown = false;
              else {
                const out = Math.min(1.5, gone);
                actor.yawRad = gone < 1.5 ? yawOf(1, 0) : yawOf(0.05, 1);
                stage.put(actor, u - 0.75 + out, doorV + Math.max(0, gone - 1.5));
                walk(actor.pose, gone / 1.35);
                actor.pose.right.fore = 0.5;
                actor.pose.right.bend = 0.9;
              }
              one.at = line.length * LINE_STEP_M;
              return;
            }
            const goal = order(n) * LINE_STEP_M;
            const isGoing = one.at > goal + 0.02;
            if (isGoing) one.at = Math.max(goal, one.at - deltaS * 0.95);
            stage.put(actor, u, doorV - one.at - 0.1);
            actor.yawRad = yawOf(Math.sin(n * 2.1) * 0.25 - 0.1, 1);
            if (isGoing) walk(actor.pose, one.at / 1.3, 0.7);
            else {
              stand(actor.pose, t, n * 3 + 1);
              if (n % 3 === 1) tell(actor.pose, t, n, Math.max(0, Math.sin(t * 0.4 + n)));
            }
            // Nobody has bought anything yet: what they will carry hangs by their side.
            actor.pose.right.bend = 0;
          });
        },
      };
    },
  };
}

// --- Dogs ----------------------------------------------------------------------------------------

const STROLL_MPS = 1.05;

/** Somebody and a dog, up and down one stretch of pavement. It stops for whoever stops for it. */
function stroll(u: number, from: number, to: number, seed: number): Scene {
  let v = from + hash2(seed, 40) * (to - from);
  let way: 1 | -1 = 1;
  return {
    u,
    get v() {
      return v;
    },
    corners: 6_000,
    isOn: (minutes) => between(minutes, 7, 23),
    *open(stage) {
      const { host } = stage;
      const walker = stage.add(buildFigure(somebody(seed + 120)), 0.98);
      yield;
      const dog = stage.add(dogOf(seed, true), 0.86 + hash2(seed, 6) * 0.35);
      yield;
      let phase = 0;
      let still = 0;
      let gladS = 0;
      let away = Infinity;
      return {
        step({ deltaS, t, u: pu, v: pv, isAfoot, speed }): void {
          away = isAfoot && dog !== null ? Math.hypot(pu - u + way * 0.55, pv - v - way * 0.4) : Infinity; // prettier-ignore
          const isMet = away < 2.1 && speed < 2.2;
          gladS = Math.max(0, gladS - deltaS);
          still += ((isMet ? 1 : 0) - still) * Math.min(1, deltaS * 5);
          if (still < 0.5) {
            v += way * STROLL_MPS * deltaS;
            phase += (STROLL_MPS / 1.3) * deltaS;
            if (v > to || v < from) {
              way = way === 1 ? -1 : 1;
              v = Math.min(to, Math.max(from, v));
            }
          }
          if (walker !== null) {
            stage.put(walker, u, v);
            walker.yawRad = yawOf(0, way);
            if (still < 0.5) walk(walker.pose, phase, 0.85);
            else stand(walker.pose, t, seed);
            walker.pose.right.fore = 0.35;
            walker.pose.right.bend = 0.35;
          }
          if (dog !== null) {
            stage.put(dog, u - way * 0.55, v + way * 0.35);
            dog.yawRad = yawOf(0, way);
            if (still < 0.5) trot(dog.pose, phase * 2.1, t);
            else heel(dog.pose, t, 0.6 + Math.min(0.4, gladS));
          }
        },
        prompt: () => (away < 1.5 && gladS <= 0 ? 'to pat the dog' : null),
        interact(): boolean {
          if (away >= 1.5 || gladS > 0) return false;
          gladS = 5;
          playSound(host.mixer, yap(), 0.3);
          return true;
        },
      } satisfies Playing;
    },
  };
}

/** Two small yaps, pleased. */
export const yap = (): Float32Array =>
  sound('valencia-yap', 0.42, () => {
    let turn = 0;
    return (t) => {
      const s = t < 0.2 ? t : t - 0.22;
      if (s < 0 || s > 0.13) return 0;
      const hz = 620 + 520 * Math.sin((s / 0.13) * Math.PI);
      turn += hz / 22050;
      const saw = (turn % 1) * 2 - 1;
      return (Math.sin(turn * Math.PI * 2) * 0.6 + saw * 0.25) * Math.sin((s / 0.13) * Math.PI) * 0.6;
    };
  }); // prettier-ignore

/** Everything that goes on, whatever the hour: each says when. */
export function scenesOf(place: Place): readonly Scene[] {
  const line = bakery(place);
  return [
    ...parklets().flatMap(({ v, side }) =>
      TABLES.map((off, n) => table(v + off, side, Math.round(v) * 3 + n + (side > 0 ? 1 : 0))),
    ),
    busker(),
    ...(line === null ? [] : [line]),
    stroll(9.9, 612, 738, 1),
    stroll(-9.9, 240, 388, 2),
    stroll(-9.8, 775, 920, 3),
    stroll(9.9, 420, 566, 4),
    stroll(9.8, 60, 205, 0),
  ];
}
