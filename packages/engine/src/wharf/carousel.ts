/** The carousel in the middle of the pier: it turns, the horses go up and down, and one is free. */

import { type BufferAttribute, DynamicDrawUsage, type Mesh, Quaternion, Vector3 } from 'three';

import { type Paint, PlaceBuilder } from '../places/place-builder.js';
import { choose, dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot, Step } from '../sights/scene.js';
import {
  ball,
  facingOut,
  lathe,
  meshesOf,
  outlined,
  strut,
  type Origin,
} from '../sights/shapes.js';
import type { Blocker } from '../world/blockers.js';
import { WARM, WHITE } from './decking.js';
import { buildVisitor } from './folk.js';
import { createOrgan, tuneOrgan } from './organ.js';
import { ART } from './wharf-art.js';
import { CAROUSEL } from './wharf-plan.js';

const FLOOR = 0.34;
const EAVES = 4.1;
const SIDES = 16;
const TURN_RADPS = 0.42;
const MOUNT_M = 1.9;
const RINGS = Object.freeze([
  { r: 4.5, count: 10, rise: 0.24 },
  { r: 2.85, count: 7, rise: 0.18 },
]);
const GOLD: Paint = Object.freeze({ hex: 0xe0ae45 });
const COATS = [0xf5f1e8, 0x3a2c26, 0xc08a50, 0xe9dcc4, 0x7d5236, 0x9aa1a6] as const;
const SADDLES = [0xc8375a, 0x2f6fa8, 0x2f7a5c, 0xe0702c, 0x6a4a94] as const;

/** One wooden horse at full gallop along +z, its saddle a metre and a bit over its hoofs. */
function horse(b: PlaceBuilder, roll: () => number): void {
  const coat: Paint = { hex: choose(roll, COATS, COATS[0]) };
  const mane: Paint = { hex: choose(roll, [0x2a1f1a, 0xf2ead8, 0xc79a55], 0x2a1f1a) };
  const cloth: Paint = { hex: choose(roll, SADDLES, SADDLES[0]) };
  ball(b, 0, 0.92, 0, [0.2, 0.24, 0.5], coat, 7, 5);
  strut(b, [0, 0.98, 0.32], [0, 1.48, 0.62], 0.2, coat);
  strut(b, [0, 1.52, 0.56], [0, 1.32, 0.92], 0.15, coat);
  strut(b, [0, 1.16, 0.26], [0, 1.62, 0.52], 0.09, mane);
  strut(b, [0, 1.04, -0.46], [0, 0.72, -0.86], 0.1, mane);
  for (const s of [-1, 1]) {
    b.triangle(
      [s * 0.05 - 0.03, 1.56, 0.58],
      [s * 0.05 + 0.03, 1.56, 0.58],
      [s * 0.06, 1.7, 0.56],
      coat,
    );
    const [fore, hind] = [s > 0 ? 0.86 : 0.7, s > 0 ? -0.74 : -0.86];
    strut(b, [s * 0.11, 0.86, 0.36], [s * 0.12, 0.62, fore], 0.1, coat, 3);
    strut(b, [s * 0.12, 0.62, fore], [s * 0.12, 0.3, fore - 0.2], 0.075, coat, 3);
    strut(b, [s * 0.11, 0.86, -0.36], [s * 0.12, 0.56, hind + 0.1], 0.11, coat, 3);
    strut(b, [s * 0.12, 0.56, hind + 0.1], [s * 0.12, 0.2, hind - 0.1], 0.075, coat, 3);
  }
  b.box(0, 1.1, -0.04, 0.46, 0.05, 0.44, cloth);
  b.box(0, 1.14, -0.04, 0.26, 0.07, 0.34, { hex: 0x6b3b22 });
  b.box(0, 0.86, 0.37, 0.4, 0.09, 0.07, GOLD);
}

interface Mount {
  readonly r: number;
  readonly turn: number;
  readonly rise: number;
  readonly beat: number;
  readonly from: number;
  readonly to: number;
  readonly isTaken: boolean;
}

export interface Carousel {
  readonly meshes: readonly Mesh[];
  readonly solid: Blocker;
  readonly isRidden: boolean;
  offer(now: Readonly<Step>): Spot | null;
  step(now: Readonly<Step>): void;
  stop(): void;
}

/** `boards` in place of the pictures of the pier, for one that stands somewhere else. */
export function* createCarousel(
  host: WorldHost,
  name: string,
  at: Origin,
  boards: readonly Paint[] | null = null,
): Building<Carousel> {
  const b = new PlaceBuilder();
  const roll = dice(1905);
  const r = CAROUSEL.r;
  lathe(
    b,
    0,
    0,
    0,
    [
      [r + 0.15, 0],
      [r + 0.15, FLOOR],
      [1.2, FLOOR],
    ],
    (ring) => (ring === 0 ? { hex: 0xb23a3f } : { hex: 0xc9a878 }),
    24,
  );
  // The drum with the machinery, dressed up with looking glasses.
  lathe(
    b,
    0,
    FLOOR,
    0,
    [
      [1.35, 0],
      [1.35, 0.7],
      [1.25, 0.8],
      [1.25, 2.9],
      [1.5, 3.2],
      [1.5, EAVES - FLOOR],
    ],
    (ring, side) =>
      ring === 3
        ? side % 2 === 0
          ? { hex: 0xbfd9df }
          : { hex: 0xf6e7c6 }
        : ring % 2 === 0
          ? { hex: 0x2f6fa8 }
          : GOLD,
    12,
  );
  yield;
  // The ceiling, and the boards round the edge with their little pictures.
  const at2 = (i: number, radius: number, y: number): readonly [number, number, number] => {
    const a = (i / SIDES) * Math.PI * 2;
    return [Math.sin(a) * radius, y, Math.cos(a) * radius];
  };
  const [u0, v0, u1, v1] = ART.rounding;
  for (let i = 0; i < SIDES; i += 1) {
    b.quad(
      at2(i + 1, r + 0.2, EAVES),
      at2(i, r + 0.2, EAVES),
      at2(i, 1.4, EAVES),
      at2(i + 1, 1.4, EAVES),
      { hex: 0xf3e3bd },
    );
    const part = (i % 4) / 4;
    const uv = [u0 + (u1 - u0) * part, v0, u0 + (u1 - u0) * (part + 0.25), v1] as const;
    b.quad(
      at2(i, r + 0.22, EAVES - 0.25),
      at2(i + 1, r + 0.22, EAVES - 0.25),
      at2(i + 1, r + 0.42, EAVES + 0.85),
      at2(i, r + 0.42, EAVES + 0.85),
      boards?.[i % boards.length] ?? { uv },
    );
    b.quad(
      at2(i + 1, r + 0.2, EAVES - 0.25),
      at2(i, r + 0.2, EAVES - 0.25),
      at2(i, r + 0.2, EAVES + 0.1),
      at2(i + 1, r + 0.2, EAVES + 0.1),
      GOLD,
    );
    const cloth: Paint = i % 2 === 0 ? { hex: 0x2c62a3 } : WHITE;
    b.quad(
      at2(i, r + 0.46, EAVES + 0.85),
      at2(i + 1, r + 0.46, EAVES + 0.85),
      at2(i + 1, 1.5, EAVES + 2.35),
      at2(i, 1.5, EAVES + 2.35),
      cloth,
    );
    b.triangle(
      at2(i, 1.5, EAVES + 2.35),
      at2(i + 1, 1.5, EAVES + 2.35),
      [0, EAVES + 3.5, 0],
      cloth,
    );
    b.shining(() => {
      const [x, y, z] = at2(i, r + 0.44, EAVES + 0.92);
      ball(b, x, y, z, [0.1, 0.1, 0.1], WARM, 4, 3);
      const [lx, ly, lz] = at2(i + 0.5, r + 0.3, EAVES - 0.3);
      ball(b, lx, ly, lz, [0.075, 0.075, 0.075], WARM, 4, 2);
    });
  }
  ball(b, 0, EAVES + 3.75, 0, [0.36, 0.36, 0.36], { hex: 0xc8322f }, 8, 6);
  yield;
  const mounts: Mount[] = [];
  for (const [ring, { r: radius, count, rise }] of RINGS.entries()) {
    for (let i = 0; i < count; i += 1) {
      const turn = ((i + ring * 0.4) / count) * Math.PI * 2;
      const [x, z] = [Math.sin(turn) * radius, Math.cos(turn) * radius];
      strut(b, [x, FLOOR, z], [x, EAVES, z], 0.055, GOLD, 3);
      const from = b.triangles * 3;
      const isTaken = ring === 0 ? i % 3 !== 1 : i % 3 === 0;
      b.at(x, FLOOR + 0.28, z, turn + Math.PI / 2, () => {
        horse(b, roll);
        if (!isTaken) return;
        const size = 0.7 + roll() * 0.26;
        b.at(0, 1.2 - 0.82 * size, -0.05, 0, () => {
          buildVisitor(b, roll, { size, hasPhone: false, isSeated: true }, () => undefined);
        });
      });
      mounts.push({
        r: radius,
        turn,
        rise,
        beat: i * 2.4 + ring,
        from,
        to: b.triangles * 3,
        isTaken,
      });
      yield;
    }
  }
  const built = b.finish();
  yield;
  yield* tuneOrgan();
  const position = built.body.getAttribute('position') as BufferAttribute;
  position.setUsage(DynamicDrawUsage);
  const flat = Float32Array.from(position.array);
  const meshes = meshesOf(host, name, built, at);
  const body = meshes[0];
  if (body !== undefined) body.castShadow = true;
  const organ = createOrgan(host, at.x, at.z);
  const free = mounts.flatMap((one, i) => (one.isTaken || one.r < 4 ? [] : [i]));

  let turn = 0;
  let ridden: Mount | null = null;
  /** What has to be added to the way the camera looks for ahead to be ahead of the horse. */
  let aheadRad = 0;
  let isFirst = false;
  let boosted = 1;
  const spin = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const bobOf = (one: Mount, t: number): number => Math.sin(t * 1.9 + one.beat) * one.rise;

  const ride: Spot = {
    prompt: 'to ride',
    run: () => {
      const next = free.shift();
      if (next === undefined) return;
      free.push(next);
      ridden = mounts[next] ?? null;
      isFirst = true;
      host.mixer.cue('cableCarBell', { strength: 0.35, rate: 1.5 });
    },
  };
  const getOff: Spot = {
    prompt: 'to get off',
    run: () => {
      ridden = null;
      host.mixer.cue('stepWood', { strength: 0.8 });
    },
  };
  const wall: Blocker = outlined(
    facingOut(
      Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return [at.x + Math.sin(a) * (r + 0.4), at.z + Math.cos(a) * (r + 0.4)] as const;
      }),
    ),
    at.y + 3,
  );

  return {
    meshes,
    solid: wall,
    get isRidden(): boolean {
      return ridden !== null;
    },
    offer(now): Spot | null {
      if (ridden !== null) return getOff;
      const away = Math.hypot(now.x - at.x, now.z - at.z);
      return away < r + MOUNT_M && Math.abs(now.y - at.y) < 1.5 ? ride : null;
    },
    step(now): void {
      const eye = now.camera.position;
      const away = Math.hypot(eye.x - at.x, eye.z - at.z);
      turn = (turn + now.deltaS * TURN_RADPS) % (Math.PI * 2);
      for (const mesh of meshes) mesh.rotation.y = turn;
      organ.step(now, ridden !== null);
      if (Math.abs(now.boost - boosted) > 0.04) {
        boosted = now.boost;
        built.light(boosted);
      }
      if (away < 60) {
        const out = position.array;
        for (const one of mounts) {
          const lift = bobOf(one, now.elapsedS);
          for (let k = one.from * 3 + 1; k < one.to * 3; k += 3) out[k] = (flat[k] ?? 0) + lift;
        }
        position.needsUpdate = true;
      }
      if (ridden === null) return;
      const { camera } = now;
      const angle = turn + ridden.turn;
      if (isFirst) {
        isFirst = false;
        const look = camera.matrixWorld.elements;
        aheadRad =
          ridden.turn + turn + Math.PI / 2 - Math.atan2(-(look[8] ?? 0), -(look[10] ?? 1)) - turn;
      }
      camera.quaternion.premultiply(spin.setFromAxisAngle(up, aheadRad + turn));
      // On the back of it, a little behind the pole and outside of it.
      const [px, pz] = [Math.sin(angle), Math.cos(angle)];
      const [out, back] = [ridden.r + 0.34, 1.05];
      camera.position.set(
        at.x + px * out - pz * back,
        at.y + FLOOR + 2.3 + bobOf(ridden, now.elapsedS),
        at.z + pz * out + px * back,
      );
    },
    stop(): void {
      ridden = null;
      organ.stop();
    },
  };
}
