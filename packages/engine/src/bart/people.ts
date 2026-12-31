/**
 * The other people down there. Everybody comes with one train and goes with another, some by way of
 * the ticket machines, so nobody has to appear out of nothing. Where they are follows from the
 * clock like the trains do: friends see the same people do the same things.
 */

import type { Mesh } from 'three';

import { regionUv } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import { createFolk, type Actor } from '../valencia/folk.js';
import { buildFigure, figureOf, somebody, type Figure } from '../valencia/folk-shapes.js';
import { hold, sit, stand, strum, walk } from '../valencia/poses.js';
import { laneZ } from './gates.js';
import { callAt, DWELL_S, firstAt, HALF_HOP_S, HEADWAY_S, offsetAt, type Way } from './line.js'; // prettier-ignore
import { HALL, laneX, PLATFORM_Y, STAIR, WELL, type Plan } from './plan.js';
import { CAR_Z, outX, outZ, SEAT_Y, SEATS, trackOf } from './train-plan.js';

const PACE_MPS = 1.3;
const STRIDE_M = 1.35;
/** After the doors, one after the other. */
const OUT_S = 2.2;
const IN_S = 2.6;
const BUY_S = 13;
/** A place where the platform can be crossed, and there is a door on either side of it. */
const CROSSINGS = Object.freeze([-10.5, 38.5, 10.5, -24.5]);
const RIDERS = 5;
const CORNERS = 72_000;

export interface Mark {
  readonly atS: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** From one train to the next. Seconds are counted from when the first one stops. */
export interface Errand {
  readonly from: Way;
  readonly marks: readonly Mark[];
  /** When the train they leave with stops. */
  readonly leavesS: number;
  readonly lastsS: number;
  /** The gates they go through, and when. */
  readonly gates: readonly { readonly lane: number; readonly atS: number }[];
}

const other = (way: Way): Way => (way === 'south' ? 'north' : 'south');

export function errandOf(plan: Plan, from: Way, crossing: number, isUp: boolean): Errand {
  const [side, z] = [trackOf(from), CROSSINGS[crossing % CROSSINGS.length] ?? 10.5];
  const marks: Mark[] = [];
  const gates: { lane: number; atS: number }[] = [];
  let atS = OUT_S;
  const go = (x: number, y: number, toZ: number, mps = PACE_MPS): void => {
    const last = marks.at(-1);
    if (last !== undefined) atS += Math.hypot(x - last.x, y - last.y, toZ - last.z) / mps;
    marks.push({ atS, x, y, z: toZ });
  };
  const wait = (forS: number): void => {
    const last = marks.at(-1);
    atS += forS;
    if (last !== undefined) marks.push({ ...last, atS });
  };
  go(outX(side, 0.2), PLATFORM_Y, z);
  go(side * 3.7, PLATFORM_Y, z);
  if (isUp) {
    const belt = (STAIR.belt.from + STAIR.belt.to) / 2;
    const foot = WELL.head + plan.well.run;
    const end = plan.machines[crossing % 2 === 0 ? 0 : 3];
    const way = Math.sign(end?.z ?? -1);
    const [out, back] = [5, 3].map((lane) => (way < 0 ? lane : lane + 7));
    const through = (lane: number, isOut: boolean): void => {
      const x = laneX(lane % 7);
      go(x, 0, laneZ(lane) + (isOut ? -way : way) * 1.6);
      gates.push({ lane, atS: atS + 1.1 });
      go(x, 0, laneZ(lane) + (isOut ? way : -way) * 1.6);
    };
    go(side * 3.9, PLATFORM_Y, foot + 2.4);
    go(3.9, PLATFORM_Y, foot + 2.4);
    go(belt, PLATFORM_Y, foot + 0.5);
    go(belt, 0, WELL.head - 0.2, STAIR.mps);
    // Round the railing, for whoever goes to the far end.
    if (way > 0) {
      go(4.6, 0, WELL.head - 1.2);
      go(4.6, 0, foot + 1.2);
    }
    through(out ?? 0, true);
    const at = (end?.side ?? -1) * (HALL.x - 1.15);
    go(at, 0, (end?.z ?? -13) + way * 0.2);
    wait(BUY_S);
    through(back ?? 0, false);
    if (way > 0) {
      go(-4.6, 0, foot + 1.2);
      go(-4.6, 0, WELL.head - 1.2);
    }
    go(-belt, 0, WELL.head - 0.2);
    go(-belt, PLATFORM_Y, foot + 0.5, STAIR.mps);
    go(-3.9, PLATFORM_Y, foot + 2.4);
    go(-side * 3.9, PLATFORM_Y, foot + 2.4);
  }
  // Behind the yellow, until there is a train.
  go(-side * 3.6, PLATFORM_Y, z);
  const { index } = plan.station;
  const apart = firstAt(index, other(from)) - firstAt(index, from);
  let leavesS = apart % HEADWAY_S;
  while (leavesS + IN_S < atS) leavesS += HEADWAY_S;
  marks.push({ atS: leavesS + IN_S, x: -side * 3.6, y: PLATFORM_Y, z });
  marks.push({ atS: leavesS + IN_S + 2.6, x: outX(trackOf(other(from)), 0.2), y: PLATFORM_Y, z });
  return { from, marks, gates, leavesS, lastsS: leavesS + DWELL_S + HALF_HOP_S };
}

export interface Whereabouts {
  x: number;
  y: number;
  z: number;
  yawRad: number;
  walkedM: number;
  isWalking: boolean;
}

/** Where somebody is, a while after their first train stopped. `null` before and after. */
export function whereOn(errand: Errand, atS: number, to: Whereabouts): boolean {
  const { marks, leavesS } = errand;
  const [first, last] = [marks[0], marks.at(-1)];
  if (first === undefined || last === undefined) return false;
  to.isWalking = false;
  if (atS <= first.atS || atS >= last.atS) {
    const isIn = atS <= first.atS;
    const offset = offsetAt(isIn ? atS : atS - leavesS);
    if (offset === null) return false;
    const at = isIn ? first : last;
    const track = trackOf(isIn ? errand.from : other(errand.from));
    to.x = at.x;
    to.y = at.y;
    to.z = at.z - track * offset;
    to.yawRad = isIn ? (track > 0 ? -Math.PI / 2 : Math.PI / 2) : track > 0 ? Math.PI : 0;
    return true;
  }
  let [walked, n] = [0, 1];
  for (; n < marks.length; n += 1) {
    const [a, b] = [marks[n - 1], marks[n]];
    if (a === undefined || b === undefined) return false;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    if (atS > b.atS) {
      walked += long;
      continue;
    }
    const by = b.atS > a.atS ? (atS - a.atS) / (b.atS - a.atS) : 1;
    to.x = a.x + (b.x - a.x) * by;
    to.y = a.y + (b.y - a.y) * by;
    to.z = a.z + (b.z - a.z) * by;
    to.walkedM = walked + long * by;
    // On the escalator they let themselves be carried, and at a machine they look at it.
    to.isWalking = long > 0.05 && Math.abs(b.y - a.y) < 0.5;
    if (long > 0.05) to.yawRad = Math.atan2(b.x - a.x, b.z - a.z);
    else to.yawRad = Math.sign(a.x) * (Math.PI / 2);
    return true;
  }
  return false;
}

export interface People {
  /** The case of whoever plays, in metres of the station, or `null` where nobody does. */
  readonly busker: { readonly x: number; readonly z: number } | null;
  /** How far a gate is open for one of them. */
  openAt(lane: number): number;
  /**
   * `x` and `z` are where they are looked at from. Out on the line there is only who sits in the
   * train one is in: `riding`, with `isAlone` where there is no station round it.
   */
  step(nowS: number, x: number, z: number, isPlaying: boolean, riding: Riders | null): void;
  see(isSeen: boolean): void;
  thank(nowS: number): void;
  dispose(): void;
}

export interface Riders {
  readonly way: Way;
  readonly offset: number;
  readonly isAlone: boolean;
}

/** One or two to a car, never on the seats by the middle doors, which are the player's. */
function seatOf(way: Way, k: number): number {
  const place = ((k * 13 + (way === 'south' ? 1 : 6)) % 8) * 4 + (k % 2 === 0 ? 0 : 3);
  return (k % CAR_Z.length) * 32 + place;
}
export const isTaken = (way: Way, seat: number): boolean =>
  Array.from({ length: RIDERS }, (_, k) => seatOf(way, k)).includes(seat);

interface Slot {
  readonly actor: Actor;
  readonly errand: Errand;
  readonly everyS: number;
  readonly shiftS: number;
  readonly seed: number;
}

/** Whoever they are, on the sheet of the interiors and not on the one they were made for. */
function onSheet(figure: Figure): Figure {
  const { u0, v0, u1, v1 } = regionUv('white');
  const uv = new Float32Array(figure.uv.length);
  for (let i = 0; i < uv.length; i += 2) uv.set([(u0 + u1) / 2, (v0 + v1) / 2], i);
  return { ...figure, uv };
}

const guitarCase = (): Figure =>
  figureOf('thing', (b) => [
    () => {
      const [shell, plush] = [{ uv: [0, 0, 1, 1], hex: 0x2b2422 }, { uv: [0, 0, 1, 1], hex: 0x3a5a8a }] as const; // prettier-ignore
      for (const [z, wide] of [[-0.3, 0.42], [0.16, 0.32], [0.52, 0.2]] as const) {
        b.box(0, 0, z, wide, 0.09, z > 0.3 ? 0.4 : 0.46, shell);
        b.box(0, 0.09, z, wide - 0.05, 0.006, z > 0.3 ? 0.36 : 0.44, plush);
      }
      b.quad([-0.21, 0.09, 0.4], [-0.21, 0.09, -0.53], [-0.4, 0.46, -0.53], [-0.4, 0.46, 0.4], plush); // prettier-ignore
      for (let k = 0; k < 6; k += 1) {
        b.box(0.02 * k - 0.1, 0.096, k * 0.09 - 0.45, 0.12, 0.008, 0.055, { uv: [0, 0, 1, 1], hex: k % 2 === 0 ? 0x86a878 : 0xd9b45a }); // prettier-ignore
      }
    },
  ]); // prettier-ignore

/** Those with somebody who plays for them, by station: the others have no luck. */
const BUSKED: readonly number[] = [0, 2, 4, 5];

export function* createPeople(
  host: WorldHost,
  plan: Plan,
  parent: Mesh['parent'],
): Generator<undefined, People> {
  // prettier-ignore
  const folk = createFolk(host.materials.get('interiors'), { x: 0, z: 0 }, CORNERS);
  const { index } = plan.station;
  folk.mesh.name = `bart-people-${String(index)}`;
  host.budget.addMergedStatic(folk.mesh.name, folk.mesh, `whoever is about, ${plan.station.name}`);
  folk.mesh.receiveShadow = false;
  folk.mesh.renderOrder = 1;
  folk.mesh.visible = false;
  parent?.add(folk.mesh);
  yield;
  const slots: Slot[] = [];
  const makes = [
    { from: 'south', crossing: 0, isUp: false, every: 3, shift: 0 },
    { from: 'south', crossing: 1, isUp: false, every: 3, shift: 1 },
    { from: 'north', crossing: 2, isUp: false, every: 3, shift: 0 },
    { from: 'north', crossing: 3, isUp: false, every: 3, shift: 2 },
    { from: 'north', crossing: 2, isUp: true, every: 5, shift: 0 },
    { from: 'south', crossing: 1, isUp: true, every: 5, shift: 1 },
    { from: 'north', crossing: 0, isUp: true, every: 5, shift: 2 },
    { from: 'south', crossing: 3, isUp: true, every: 5, shift: 3 },
  ] as const;
  for (const [n, { from, crossing, isUp, every, shift }] of makes.entries()) {
    const seed = index * 37 + n * 5 + 11;
    const holds = (['phone', 'bag', 'cup', 'phone'] as const)[n % 4];
    const actor = folk.add(onSheet(buildFigure(somebody(seed, holds === undefined ? {} : { holds })))); // prettier-ignore
    yield;
    if (actor === null) continue;
    const errand = errandOf(plan, from, crossing, isUp);
    // Nobody can be on two errands at once.
    const turns = Math.max(every, Math.ceil((errand.lastsS + HALF_HOP_S) / HEADWAY_S));
    slots.push({ actor, errand, everyS: turns * HEADWAY_S, shiftS: shift * HEADWAY_S, seed });
  }
  const seated: { readonly actor: Actor; readonly way: Way; readonly n: number; readonly seed: number }[] = []; // prettier-ignore
  for (const way of ['south', 'north'] as const) {
    for (let k = 0; k < RIDERS; k += 1) {
      // The same people whatever station is round the train just then.
      const seed = k * 7 + (way === 'south' ? 400 : 900);
      const actor = folk.add(onSheet(buildFigure(somebody(seed, {}, true))));
      yield;
      const n = seatOf(way, k);
      if (actor !== null) seated.push({ actor, way, n, seed });
    }
  }
  const at = { x: HALL.x - 1.4, z: plan.machines.some(({ side, z }) => side > 0 && z < 0) ? 22 : -22 }; // prettier-ignore
  const isBusked = BUSKED.includes(index);
  const player = isBusked
    ? folk.add(onSheet(buildFigure(somebody(index + 4, { cut: 'beanie', hat: 0x2f6f6a, top: 0x8a4a2f, legs: 0x2f3f5c, beard: true, holds: 'guitar' }, true))), 1.02) // prettier-ignore
    : null;
  const box = isBusked ? folk.add(onSheet(guitarCase())) : null;
  const busker = player === null ? null : { x: at.x - 1.05, z: at.z };
  if (player !== null && box !== null && busker !== null) {
    Object.assign(player, { x: at.x, y: 0, z: at.z, yawRad: -Math.PI / 2, isShown: true });
    Object.assign(box, { x: busker.x, y: 0, z: busker.z, yawRad: Math.PI / 2, isShown: true });
  }
  yield;
  const opened = new Float32Array(14);
  const now: Whereabouts = { x: 0, y: 0, z: 0, yawRad: 0, walkedM: 0, isWalking: false };
  let thanksS = -9;

  return {
    busker,
    openAt: (lane) => opened[lane] ?? 0,
    step(nowS, x, z, isPlaying, riding): void {
      opened.fill(0);
      const isAlone = riding?.isAlone === true;
      if (player !== null) player.isShown = !isAlone;
      if (box !== null) box.isShown = !isAlone;
      for (const { actor, errand, everyS, shiftS, seed } of slots) {
        if (isAlone) {
          actor.isShown = false;
          continue;
        }
        const start = nowS - firstAt(index, errand.from) - shiftS + HALF_HOP_S;
        const atS = (((start % everyS) + everyS) % everyS) - HALF_HOP_S;
        actor.isShown = whereOn(errand, atS, now);
        if (!actor.isShown) continue;
        actor.x = now.x;
        actor.y = now.y;
        actor.z = now.z;
        const turn = Math.atan2(Math.sin(now.yawRad - actor.yawRad), Math.cos(now.yawRad - actor.yawRad)); // prettier-ignore
        actor.yawRad += turn * 0.2;
        if (now.isWalking) walk(actor.pose, now.walkedM / STRIDE_M);
        else if (seed % 3 === 0) hold(actor.pose, nowS, seed);
        else stand(actor.pose, nowS, seed);
        for (const { lane, atS: gateS } of errand.gates) {
          const by = Math.min(1, Math.max(0, 1.9 - Math.abs(atS - gateS) * 1.5));
          opened[lane] = Math.max(opened[lane] ?? 0, by);
        }
      }
      for (const { actor, way, n, seed } of seated) {
        const seat = SEATS[n];
        const isHere = riding !== null && riding.way === way;
        const offset = isHere
          ? riding.offset
          : isAlone
            ? null
            : offsetAt(callAt(index, way, nowS).sinceS);
        actor.isShown = seat !== undefined && offset !== null;
        if (seat === undefined || offset === null) continue;
        const track = trackOf(way);
        actor.x = outX(track, seat.x);
        actor.y = PLATFORM_Y;
        actor.z = outZ(track, seat.z, offset);
        actor.yawRad = track * seat.way > 0 ? Math.PI : 0;
        sit(actor.pose, nowS, seed, SEAT_Y);
      }
      if (player !== null) {
        strum(player.pose, nowS, isPlaying);
        const bow = Math.sin(Math.min(1, Math.max(0, (nowS - thanksS) / 1.6)) * Math.PI);
        player.pose.lean += bow * 0.35;
        player.pose.up += bow * 0.2;
      }
      folk.write(x, z);
    },
    see(isSeen): void {
      folk.mesh.visible = isSeen && folk.count > 0;
    },
    thank(nowS): void {
      thanksS = nowS;
    },
    dispose(): void {
      folk.mesh.removeFromParent();
      host.budget.remove(folk.mesh.name);
      folk.dispose();
    },
  };
}
