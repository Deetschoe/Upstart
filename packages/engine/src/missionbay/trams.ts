/** Streetcars in red and grey. Two cars of them are the T, between King Street and 19th. */

import { DynamicDrawUsage, InstancedMesh, Matrix4 } from 'three';

import { follow } from '../park/helm.js';
import { ease, paint, parkBuilder } from '../park/parts.js';
import { passingCars, pedestrians } from '../people/presence.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot, Step } from '../sights/scene.js';
import { outlined, facingOut } from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { CAR_M, PLATFORMS, STOPS, TRAIN_WIDE_M, WAY, type Platform, type Stop } from './bay-plan.js'; // prettier-ignore
import { textWide, write } from './letters.js';
import { onLine, type Line, type OnLine } from './line.js';
import { streetOf } from './track.js';
import { createTramMind, type Train, type Turn } from './tram-mind.js';

/** A line of streetcars: where it goes, and with what. */
export interface TramPlan {
  readonly id: string;
  /** What people call it, and what its front says. */
  readonly letter: string;
  readonly sign: string;
  readonly way: Line;
  readonly stops: readonly Stop[];
  readonly turns?: readonly Turn[];
  readonly platforms: readonly Pick<Platform, 'from' | 'to'>[];
  /** Cars to a train, and how many of those there are. */
  readonly cars: number;
  readonly trains: number;
}

const T_THIRD: TramPlan = Object.freeze({
  id: 'mission-bay-trams',
  letter: 'T',
  sign: 'T THIRD',
  way: WAY,
  stops: STOPS,
  platforms: PLATFORMS,
  cars: 2,
  trains: 4,
});

/** Two halves to a car, each with a cab, joined by a bellows. */
const HALF_M = CAR_M / 2;
const COUPLING_M = 0.6;
const SEEN_M = 420;
/** Beyond this nobody is minded, for nobody is there. */
const MINDED_M = 260;
const W = TRAIN_WIDE_M / 2;
const FARE = 3;

const SILVER = paint(0xb9bdbd);
const GREY = paint(0x6d7478);
const RED = paint(0xc32b2f);
const ROOF = paint(0x8f9698);
const BLACK = paint(0x1d2224);
/** Dark by day, and lit from inside once the light is turned up. */
const WINDOW = paint(0x3d3c33);
const DOOR = paint(0xa8242a);

/** One half, its cab at +z, its middle between the two bogies. */
function half(b: PlaceBuilder, sign: string): void {
  const [back, front] = [-HALF_M / 2 + 0.28, HALF_M / 2 - 0.95];
  const tip = HALF_M / 2 - 0.06;
  for (const s of [1, -1]) {
    // From the front of that side: the lower corner nearer the viewer's left first.
    const strip = (
      z0: number,
      z1: number,
      y0: number,
      y1: number,
      wears: typeof RED,
      out = 0,
      inTop = 0,
    ): void => {
      // prettier-ignore
      const x = s * (W + out);
      const top = x - s * inTop;
      const [p, q] = s > 0 ? [z1, z0] : [z0, z1];
      b.quad([x, y0, p], [x, y0, q], [top, y1, q], [top, y1, p], wears);
    };
    strip(back, front, 0.28, 0.62, GREY);
    strip(back, front, 0.62, 1.3, SILVER);
    strip(back, front, 1.3, 2.55, BLACK);
    strip(back, front, 2.55, 2.95, RED);
    strip(back, front, 2.95, 3.3, ROOF, 0, 0.32);
    // The nose leans in on the way to the front.
    const slant = (
      y0: number,
      y1: number,
      wears: typeof RED,
      lean0: number,
      lean1: number,
    ): void => {
      // prettier-ignore
      const [x0, x1] = [s * W, s * (W - 0.34)];
      const [near0, near1]: [Point, Point] = [[x0, y0, front], [x0, y1, front]]; // prettier-ignore
      const [far0, far1]: [Point, Point] = [[x1, y0, tip - lean0], [x1, y1, tip - lean1]]; // prettier-ignore
      if (s > 0) b.quad(far0, near0, near1, far1, wears);
      else b.quad(near0, far0, far1, near1, wears);
    };
    slant(0.28, 1.3, RED, 0, 0.04);
    slant(1.3, 2.55, BLACK, 0.04, 0.42);
    slant(2.55, 2.95, RED, 0.42, 0.55);
    b.triangle(...(s > 0 ? ([[s * (W - 0.34), 2.95, tip - 0.55], [s * W, 2.95, front], [s * (W - 0.32), 3.3, front]] as const) : ([[s * W, 2.95, front], [s * (W - 0.34), 2.95, tip - 0.55], [s * (W - 0.32), 3.3, front]] as const)), ROOF); // prettier-ignore
    b.shining(() => {
      for (const [z0, z1] of [[-4.1, -3.35], [-1.35, 0.3], [0.45, 1.05]] as const) strip(z0, z1, 1.42, 2.42, WINDOW, 0.012); // prettier-ignore
    });
    // Two pairs of doors, with a light over them.
    for (const z of [-2.35, 2.2]) {
      strip(z - 0.82, z + 0.82, 0.34, 2.6, DOOR, 0.015);
      b.shining(() => {
        for (const dz of [-0.4, 0.4]) strip(z + dz - 0.27, z + dz + 0.27, 1.05, 2.4, WINDOW, 0.026);
      });
    }
    strip(-HALF_M / 2 - 0.02, back, 0.5, 3, BLACK, -0.12);
  }
  // The front: a pane, a red chin, two eyes, and where it goes in lights.
  const [f0, f1] = [W - 0.34, W - 0.34];
  const face = (y0: number, y1: number, lean0: number, lean1: number, wears: typeof RED): void =>
    b.quad([-f0, y0, tip - lean0], [f0, y0, tip - lean0], [f1, y1, tip - lean1], [-f1, y1, tip - lean1], wears); // prettier-ignore
  face(0.28, 1.3, 0, 0.04, RED);
  face(1.3, 2.55, 0.04, 0.42, BLACK);
  face(2.55, 2.95, 0.42, 0.55, BLACK);
  b.quad([-f1, 2.95, tip - 0.55], [f1, 2.95, tip - 0.55], [W - 0.32, 3.3, front], [-(W - 0.32), 3.3, front], ROOF); // prettier-ignore
  b.quad([-(W - 0.32), 3.3, front], [W - 0.32, 3.3, front], [W - 0.32, 3.3, back], [-(W - 0.32), 3.3, back], ROOF); // prettier-ignore
  b.box(0, 0.42, tip + 0.04, 1.3, 0.24, 0.24, GREY);
  b.shining(() => {
    for (const s of [-1, 1]) b.box(s * 0.6, 0.82, tip - 0.02, 0.3, 0.12, 0.06, paint(0xf6efd8));
    b.at(0, 2.62, tip - 0.42, 0, () => {
      write(b, sign, Math.min(0.24, 1.5 / textWide(sign, 1)), paint(0xf0a63a), 0.045);
    });
  });
  // What there is on the roof, and the bogies under the floor.
  b.box(0, 3.3, -0.9, 1.3, 0.24, 3, GREY);
  b.box(0, 3.3, 2.1, 1.1, 0.18, 1.3, SILVER);
  for (const z of [-3.2, 2.6]) b.box(0, 0.02, z, 1.7, 0.4, 1.7, BLACK);
}

export interface Trams {
  readonly mesh: InstancedMesh;
  readonly triangles: number;
  step(now: Readonly<Step>): void;
  offer(now: Readonly<Step>): Spot | null;
  readonly inSeat: boolean;
  leave(): void;
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  collectMovers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  dispose(): void;
}

type Box = { -readonly [K in keyof Blocker]: Blocker[K] };

export function* createTrams(
  host: WorldHost,
  moveTo: (x: number, z: number, headingRad: number, y: number) => void,
  plan: TramPlan = T_THIRD,
): Building<Trams> {
  const { letter, way, cars } = plan;
  const HALVES = cars * 2;
  const TRAIN_M = CAR_M * cars + COUPLING_M * (cars - 1);
  const b = parkBuilder();
  half(b, plan.sign);
  const triangles = b.triangles;
  const built = b.finish();
  yield;
  const mesh = new InstancedMesh(built.body, host.materials.get('interiors'), plan.trains * HALVES); // prettier-ignore
  mesh.name = plan.id;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.count = 0;
  const street = streetOf(host);
  const mind = createTramMind(way, plan.stops, TRAIN_M, plan.trains, plan.turns);
  const poses = mind.trains.map(() =>
    Array.from({ length: HALVES }, () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 })),
  );
  const away = mind.trains.map(() => Infinity);
  const stuckS = mind.trains.map(() => 0);
  const [one, two, ahead]: [OnLine, OnLine, OnLine] = [
    { x: 0, z: 0, yaw: 0 },
    { x: 0, z: 0, yaw: 0 },
    { x: 0, z: 0, yaw: 0 },
  ];
  const matrix = new Matrix4();
  let me: Readonly<Step> | null = null;
  let riding: number | null = null;
  let wantsOff = false;
  let moveS = 0;
  let glow = 1;

  /** Where the ends of a half are, counted from the nose. */
  const spanOf = (k: number): readonly [number, number] => {
    const from = k * HALF_M + (k >= 2 ? COUPLING_M : 0);
    return [from, from + HALF_M];
  };

  function place(i: number): void {
    const { s } = mind.trains[i]!;
    for (let k = 0; k < HALVES; k += 1) {
      const [near, far] = spanOf(k);
      // The cab is outward on both ends of a car.
      const isTurned = k % 2 === 1;
      onLine(way, s - (isTurned ? far : near), 0, one);
      onLine(way, s - (isTurned ? near : far), 0, two);
      const pose = poses[i]![k]!;
      pose.x = (one.x + two.x) / 2;
      pose.z = (one.z + two.z) / 2;
      pose.yaw = Math.atan2(one.x - two.x, one.z - two.z);
      const [y1, y2] = [street(one.x, one.z), street(two.x, two.z)];
      pose.y = (y1 + y2) / 2 + 0.05;
      pose.pitch = Math.atan2(y1 - y2, HALF_M);
    }
  }

  /** How far the rails ahead are clear, of the player first and of everybody else. */
  function freeOf(train: Train, lookM: number): number {
    const i = mind.trains.indexOf(train);
    if (me === null || away[i]! > MINDED_M) return Infinity;
    const cars = stuckS[i]! < 14 ? passingCars() : [];
    const walkers = pedestrians();
    for (let m = 0.5; m <= lookM; m += 2) {
      onLine(way, train.s + m, 0, ahead);
      const hits = (x: number, z: number, reachM: number): boolean =>
        Math.hypot(x - ahead.x, z - ahead.z) < reachM;
      if (riding === null && hits(me.x, me.z, me.onFoot ? 1.75 : 2.6)) return m;
      for (const { x, z } of cars) if (hits(x, z, 2.7)) return m;
      for (const { x, z } of walkers) if (hits(x, z, 1.65)) return m;
    }
    return Infinity;
  }

  /** Which platform a train stands at now: that whose name its stop has, and the nearest of them. */
  function besideOf(i: number): { x: number; z: number; yaw: number } | null {
    const train = mind.trains[i]!;
    if (train.dwellS <= 0) return null;
    const middle = onLine(way, train.s - TRAIN_M / 2, 0, { x: 0, z: 0, yaw: 0 });
    let best: { x: number; z: number; yaw: number } | null = null;
    let bestM = 12;
    for (const { from, to } of plan.platforms) {
      const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
      const long = Math.hypot(dx, dz);
      const t = Math.min(long - 5, Math.max(5, ((middle.x - from[0]) * dx + (middle.z - from[1]) * dz) / long)); // prettier-ignore
      const [x, z] = [from[0] + (dx / long) * t, from[1] + (dz / long) * t];
      const far = Math.hypot(x - middle.x, z - middle.z);
      if (far >= bestM) continue;
      bestM = far;
      best = { x, z, yaw: Math.atan2(middle.x - x, middle.z - z) + Math.PI };
    }
    return best;
  }

  function leave(): void {
    riding = null;
    wantsOff = false;
  }

  const boards = mind.trains.map((_, i): Spot => ({
    prompt: `to ride the ${letter}, $${FARE}`,
    run(): void {
      if (!host.wallet.spend(FARE)) {
        host.note(`The ${letter} is $${FARE}`);
        return;
      }
      riding = i;
      wantsOff = false;
      moveS = 0;
      host.mixer.cue('carDoorClose', { strength: 0.5, rate: 0.8 });
    },
  }));
  const bell: Spot = {
    prompt: 'to get off at the next stop',
    run(): void {
      wantsOff = true;
      host.mixer.cue('shopBell', { strength: 0.5 });
    },
  };

  const blockers = mind.trains.map(() => Array.from({ length: HALVES }, () => outlined([[0, 0], [1, 0], [0, 1]], 0))); // prettier-ignore
  const movers = mind.trains.map(() => Array.from({ length: HALVES * 3 }, (): Box => ({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 }))); // prettier-ignore

  return {
    mesh,
    triangles,
    get inSeat() {
      return riding !== null;
    },
    leave,
    step(now): void {
      me = now;
      if (now.deltaS > 0) mind.step(now.deltaS, freeOf);
      glow = ease(glow, now.night ? now.boost * 1.5 : 1, 2, now.deltaS);
      built.light(Math.round(glow * 8) / 8);
      let count = 0;
      mind.trains.forEach((train, i) => {
        const middle = onLine(way, train.s - TRAIN_M / 2, 0, one);
        away[i] = Math.hypot(middle.x - now.x, middle.z - now.z);
        stuckS[i] = train.mps < 0.15 && train.dwellS <= 0 ? stuckS[i]! + now.deltaS : 0;
        if (away[i]! > SEEN_M && riding !== i) return;
        place(i);
        for (const pose of poses[i]!) {
          matrix.makeRotationY(pose.yaw);
          // Up or down with the street, about its own axle.
          const [sp, cp] = [Math.sin(-pose.pitch), Math.cos(pose.pitch)];
          const e = matrix.elements;
          const [zx, zz] = [e[8]!, e[10]!];
          e[8] = zx * cp;
          e[9] = -sp;
          e[10] = zz * cp;
          e[4] = zx * sp;
          e[5] = cp;
          e[6] = zz * sp;
          matrix.setPosition(pose.x, pose.y, pose.z);
          mesh.setMatrixAt(count, matrix);
          count += 1;
        }
        if (train.isLeaving && away[i]! < 90)
          host.mixer.cue('cableCarBell', { strength: 0.35, rate: 1.25, at: { x: middle.x, z: middle.z } }); // prettier-ignore
        const isBlocked = stuckS[i]! > 1.2 && stuckS[i]! < 1.2 + now.deltaS * 1.5;
        if (isBlocked && away[i]! < 60)
          host.mixer.cue('cableCarBell', { strength: 0.6, rate: 1.4, at: { x: middle.x, z: middle.z } }); // prettier-ignore
      });
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (riding === null) return;
      const train = mind.trains[riding]!;
      onLine(way, train.s - TRAIN_M / 2, 0, two);
      const y = street(two.x, two.z);
      const beside = besideOf(riding);
      if (wantsOff && beside !== null && train.dwellS > 1) {
        leave();
        host.mixer.cue('carDoorOpen', { strength: 0.5, rate: 0.8 });
        moveTo(beside.x, beside.z, beside.yaw, street(beside.x, beside.z) + 0.35);
        return;
      }
      follow(now, two, y, 15, 6.4);
      moveS -= now.deltaS;
      if (moveS > 0) return;
      // The city is fetched round him, so he goes along, if not with every frame.
      moveS = 0.4;
      host.movePlayer({ x: two.x, z: two.z, headingRad: two.yaw }, y + 0.4);
    },
    offer(now): Spot | null {
      if (riding !== null) return wantsOff ? null : bell;
      if (!now.onFoot) return null;
      for (const [i, train] of mind.trains.entries()) {
        if (train.dwellS < 0.8 || away[i]! > 60) continue;
        for (const pose of poses[i]!) {
          const [dx, dz] = [now.x - pose.x, now.z - pose.z];
          const [s, c] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
          if (Math.abs(dx * s + dz * c) < HALF_M / 2 && Math.abs(dx * c - dz * s) < W + 1.9)
            return boards[i]!;
        }
      }
      return null;
    },
    collectBlockers(x, z, radiusM, out): void {
      if (riding !== null) return;
      poses.forEach((halves, i) => {
        if (away[i]! > radiusM + TRAIN_M) return;
        halves.forEach((pose, k) => {
          if (Math.hypot(pose.x - x, pose.z - z) > radiusM + HALF_M) return;
          const [s, c] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
          const h = HALF_M / 2;
          const corners = [[-W, -h], [W, -h], [W, h], [-W, h]].map(([u, v]) => [pose.x + u! * c + v! * s, pose.z - u! * s + v! * c] as const); // prettier-ignore
          blockers[i]![k] = outlined(facingOut(corners), pose.y + 3.3);
          out.push(blockers[i]![k]!);
        });
      });
    },
    collectMovers(x, z, radiusM, out): void {
      poses.forEach((halves, i) => {
        if (away[i]! > radiusM + TRAIN_M) return;
        halves.forEach((pose, k) => {
          for (let j = 0; j < 3; j += 1) {
            const v = (j - 1) * (HALF_M / 3);
            const [px, pz] = [pose.x + Math.sin(pose.yaw) * v, pose.z + Math.cos(pose.yaw) * v];
            if (Math.hypot(px - x, pz - z) > radiusM + 1.5) continue;
            const box = movers[i]![k * 3 + j]!;
            box.minX = px - 1.25;
            box.maxX = px + 1.25;
            box.minZ = pz - 1.25;
            box.maxZ = pz + 1.25;
            box.maxY = pose.y + 3.3;
            out.push(box);
          }
        });
      });
    },
    dispose(): void {
      mesh.geometry.dispose();
      mesh.dispose();
    },
  };
}
