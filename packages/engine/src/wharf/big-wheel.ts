/** The great white wheel beside the wharf: it goes round all day, and there is a car free on it. */

import type { Mesh } from 'three';

import { type Paint, PlaceBuilder, type Point } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot, Step } from '../sights/scene.js';
import { ball, lathe, meshOf, strut, type Origin } from '../sights/shapes.js';
import { IRON, railing, WARM, WHITE } from './decking.js';
import type { Hung } from './lively.js';
import { BIG_WHEEL, SHORE_Y } from './wharf-plan.js';

const { x: X, z: Z, r: R, hub: HUB } = BIG_WHEEL;
const CARS = 20;
const TURN_RADPS = 0.085;
const HALF_DEEP = 1.15;
const CAR: Paint = Object.freeze({ hex: 0xf4f6f6 });
const GLASS: Paint = Object.freeze({ hex: 0x4c7286 });
const FAR_M = 620;

const angleOf = (i: number, t: number): number => (i / CARS) * Math.PI * 2 + t * TURN_RADPS;

function car(b: PlaceBuilder): void {
  // Hangs from nought: glass all round between a floor and a round roof.
  strut(b, [0, 0, -HALF_DEEP], [0, 0, HALF_DEEP], 0.14, IRON);
  b.tin(0, -0.62, 0, 0.98, 0.4, 0.44, CAR, { sides: 8 });
  b.tin(0, -1.62, 0, 0.92, 0.98, 1, GLASS, { sides: 8, top: null });
  b.tin(0, -2.42, 0, 0.72, 0.94, 0.8, CAR, { sides: 8, under: { hex: 0xb9c2c4 } });
  // From within: the wall up to the hand, a rail of brass, and slim posts between the panes.
  lathe(
    b,
    0,
    -2.36,
    0,
    [
      [0.7, 0],
      [0.9, 0.78],
    ],
    () => ({ hex: 0x2c4a68 }),
    8,
    true,
  );
  lathe(
    b,
    0,
    -1.6,
    0,
    [
      [0.9, 0],
      [0.8, 0.05],
    ],
    () => ({ hex: 0xd0a04a }),
    8,
  );
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    strut(
      b,
      [Math.sin(a) * 0.9, -1.62, Math.cos(a) * 0.9],
      [Math.sin(a) * 0.95, -0.62, Math.cos(a) * 0.95],
      0.05,
      WHITE,
      3,
    );
  }
}

/** The cars, which stay upright while the wheel goes round. */
export const CARS_HUNG: readonly Hung[] = Object.freeze(
  Array.from({ length: CARS }, (_, i) => ({
    farM: FAR_M,
    build: car,
    place(out: { x: number; y: number; z: number }, t: number): void {
      const a = angleOf(i, t);
      out.x = X + Math.sin(a) * R;
      out.y = SHORE_Y + HUB + Math.cos(a) * R;
      out.z = Z;
    },
  })),
);

/** The legs, the platform and the gate, which stand still. `b` stands at sea level at `at`. */
export function standWheel(b: PlaceBuilder, at: Origin): void {
  b.at(X - at.x, SHORE_Y - at.y, Z - at.z, 0, () => {
    for (const s of [-1, 1]) {
      for (const x of [-9.5, 9.5]) strut(b, [x, 0, s * 4.4], [0, HUB, s * 1.9], 0.62, WHITE);
      strut(b, [-5.2, HUB * 0.45, s * 3.3], [5.2, HUB * 0.45, s * 3.3], 0.3, WHITE);
      railing(b, [-11, s * 6], [s > 0 ? -1.6 : 11, s * 6], 0, 0, WHITE);
    }
    railing(b, [1.6, 6], [11, 6], 0, 0, WHITE);
    for (const x of [-11, 11]) railing(b, [x, -6], [x, 6], 0, 0, WHITE);
    b.box(0, 0, 0, 13, 0.45, 5.2, { hex: 0x9aa3a6 });
    // A little hut for the tickets.
    b.box(3.4, 0, 7.4, 1.7, 2.3, 1.5, { hex: 0x23394a });
    b.shining(() => {
      b.panel(3.4, 1.1, 8.17, 1.1, 0.8, WARM);
    });
    b.tin(3.4, 2.3, 7.4, 1.5, 0.1, 0.7, { hex: 0xc23b32 }, { sides: 4 });
  });
}

export interface BigWheel {
  readonly meshes: readonly Mesh[];
  readonly isRidden: boolean;
  offer(now: Readonly<Step>): Spot | null;
  step(now: Readonly<Step>): void;
  stop(): void;
}

export function* createBigWheel(host: WorldHost, name: string): Building<BigWheel> {
  const b = new PlaceBuilder();
  const on = (a: number, r: number, z: number): Point => [Math.sin(a) * r, Math.cos(a) * r, z];
  for (let i = 0; i < CARS; i += 1) {
    const [a, next] = [angleOf(i, 0), angleOf(i + 1, 0)];
    for (const z of [-HALF_DEEP, HALF_DEEP]) {
      const [half, r] = [(a + next) / 2, R / Math.cos(Math.PI / CARS / 2)];
      strut(b, on(a, R, z), on(half, r, z), 0.24, WHITE);
      strut(b, on(half, r, z), on(next, R, z), 0.24, WHITE);
      strut(b, on(a, R - 2.4, z), on(next, R - 2.4, z), 0.15, WHITE, 3);
      strut(b, on(a, 0.8, z * 1.2), on(a, R, z), 0.13, WHITE, 3);
      strut(b, on(a, R - 2.4, z), on(half, r, z), 0.1, WHITE, 3);
      strut(b, on(half, r, z), on(next, R - 2.4, z), 0.1, WHITE, 3);
      b.shining(() => {
        for (const [angle, radius] of [
          [a, R],
          [half, r],
          [a, R * 0.72],
          [a, R * 0.46],
        ] as const) {
          const [x, y] = on(angle, radius, z);
          b.box(x, y - 0.15, z * 1.22, 0.3, 0.3, 0.12, WARM);
        }
      });
    }
    strut(b, on(a, R - 2.4, -HALF_DEEP), on(a, R - 2.4, HALF_DEEP), 0.13, WHITE, 3);
  }
  yield;
  ball(b, 0, 0, 0, [1.5, 1.5, 2.1], { hex: 0xc23b32 }, 10, 6);
  const built = b.finish();
  const mesh = meshOf(host, name, built.body, { x: X, y: SHORE_Y + HUB, z: Z });
  let boosted = 1;
  let seat: number | null = null;
  let clockS = 0;
  const ride: Spot = {
    prompt: 'to ride',
    run: () => {
      // Whichever car is just down at the platform.
      let best = 0;
      for (let i = 1; i < CARS; i += 1) {
        if (Math.cos(angleOf(i, clockS)) < Math.cos(angleOf(best, clockS))) best = i;
      }
      seat = best;
      host.mixer.cue('shopBell', { strength: 0.6 });
    },
  };
  const getOff: Spot = {
    prompt: 'to get off',
    run: () => {
      seat = null;
      host.mixer.cue('stepWood', { strength: 0.7 });
    },
  };
  return {
    meshes: [mesh],
    get isRidden(): boolean {
      return seat !== null;
    },
    offer(now): Spot | null {
      if (seat !== null) return getOff;
      return Math.abs(now.x - X) < 3.2 && Math.abs(now.z - Z - 5.6) < 2.8 && now.y > 0
        ? ride
        : null;
    },
    step(now): void {
      clockS = now.elapsedS;
      mesh.rotation.z = -clockS * TURN_RADPS;
      if (Math.abs(now.boost - boosted) > 0.04) {
        boosted = now.boost;
        built.light(boosted);
      }
      if (seat === null) return;
      const a = angleOf(seat, clockS);
      // At the glass on the side towards the water, or wherever it is looked out of.
      now.camera.position.set(
        X + Math.sin(a) * R,
        SHORE_Y + HUB + Math.cos(a) * R - 1.05,
        Z + 0.42,
      );
    },
    stop(): void {
      seat = null;
    },
  };
}
