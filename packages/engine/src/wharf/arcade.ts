/**
 * The penny arcade in the shed: a long low room of old machines, and four of them still go for a
 * coin. The fat lady laughs, the teller deals a card, the arm wrestles, the piano plays itself.
 */

import type { BufferAttribute, Mesh } from 'three';

import { type Bake, type Paint, PlaceBuilder } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import { innerDoor } from '../sights/inner-door.js';
import type { Building, Hall, SightHost, Spot, Step } from '../sights/scene.js';
import {
  armThrough,
  ball,
  layOut,
  meshesOf,
  meshOf,
  solid,
  strut,
  type Origin,
} from '../sights/shapes.js';
import { createEcho, createMurmur } from '../sights/sounds.js';
import { createCrowd, type Role } from './crowd.js';
import { DARK, IRON, WARM, WHITE } from './decking.js';
import { keysDown, tunePiano, PIANO_S, playPiano } from './piano.js';
import { ART, MACHINES, machineUv, type Machine } from './wharf-art.js';

const HALF_W = 8;
const DEEP = 13;
const TOP = 4.3;
const COIN = 1;
const REACH_M = 1.55;
const BRASS: Paint = Object.freeze({ hex: 0xd0a04a });
const WOOD: Paint = Object.freeze({ hex: 0x5f3d22 });
const SKIN: Paint = Object.freeze({ hex: 0xf0bd98 });

/** Each of the four by the middle of its front, and the way it looks. */
const PLACES: Readonly<Record<Machine, { x: number; z: number; yaw: number }>> = Object.freeze({
  laugh: { x: 0, z: DEEP - 1.25, yaw: Math.PI },
  fortune: { x: -HALF_W + 1.15, z: 6.6, yaw: Math.PI / 2 },
  arm: { x: HALF_W - 1.2, z: 6.6, yaw: -Math.PI / 2 },
  piano: { x: -4.6, z: DEEP - 0.95, yaw: Math.PI },
});
/** The others stand along the walls and only shine. */
const OTHERS: readonly (readonly [x: number, z: number, yaw: number])[] = Object.freeze([
  ...[2, 3.5, 9.4, 10.9].map((z) => [-HALF_W + 0.45, z, Math.PI / 2] as const),
  ...[2, 3.5, 9.4, 10.9].map((z) => [HALF_W - 0.45, z, -Math.PI / 2] as const),
  ...[3.4, 5, 6.6].map((x) => [x, DEEP - 0.45, Math.PI] as const),
  // Back to back on both sides of the way in, which looks straight at the lady.
  ...[-2.9, 2.9].flatMap((x) =>
    [-1, 1].map((s) => [x + s * 0.45, 5.2, (s * Math.PI) / 2] as const),
  ),
]);

const bakeFor =
  (night: boolean): Bake =>
  ([x, y, z], [, ny], out) => {
    // Bulbs in rows under the ceiling, and dark in the corners.
    const corner = Math.min(1, 0.55 + Math.min(HALF_W - Math.abs(x), z, DEEP - z) * 0.16);
    const high = 0.72 + Math.min(1, Math.max(0, y) / 3) * 0.3;
    const level = (ny < -0.5 ? 0.62 : high) * corner * (night ? 0.92 : 1);
    out.r = level * 1.12;
    out.g = level * 0.98;
    out.b = level * 0.8;
  };

/** A cabinet as high as a man: what it is painted with in front, its sides and a crown on top. */
function cabinet(b: PlaceBuilder, one: Machine, tint: number): void {
  b.box(0, 0, -0.36, 1.06, 1.96, 0.72, { hex: tint });
  b.shining(() => {
    b.panel(0, 0.1, 0.012, 1.02, 1.8, { uv: machineUv(one) });
  });
  b.tin(0, 1.96, -0.36, 0.5, 0.2, 0.18, BRASS, { sides: 4 });
}

/** She sits in a case of glass, wider than she ought to be, in a flowered dress. */
function lady(b: PlaceBuilder): void {
  b.tin(0, 0, 0, 0.62, 0.46, 0.75, { hex: 0xc23b52 }, { sides: 10 });
  ball(b, 0, 0.72, 0.03, [0.5, 0.36, 0.42], { hex: 0xc23b52 }, 10, 6);
  for (let i = 0; i < 14; i += 1) {
    const a = i * 2.4;
    ball(
      b,
      Math.sin(a) * 0.5,
      0.16 + (i % 5) * 0.12,
      Math.cos(a) * 0.46,
      [0.05, 0.05, 0.05],
      { hex: 0xf7e2b0 },
      5,
      3,
    );
  }
  for (const s of [-1, 1]) {
    strut(b, [s * 0.42, 0.82, 0.05], [s * 0.66, 0.5, 0.32], 0.2, { hex: 0xc23b52 });
    strut(b, [s * 0.66, 0.5, 0.32], [s * 0.34, 0.52, 0.56], 0.14, SKIN);
    ball(b, s * 0.3, 0.52, 0.58, [0.1, 0.08, 0.09], WHITE, 6, 4);
  }
  b.tin(0, 0.98, 0.02, 0.24, 0.16, 0.12, { hex: 0xf4eedd }, { sides: 9 });
}
function ladysHead(b: PlaceBuilder): void {
  ball(b, 0, 0.24, 0, [0.25, 0.28, 0.24], SKIN, 10, 8);
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 1.5 + Math.PI * 0.25;
    ball(
      b,
      Math.sin(a + Math.PI / 4 + 0.4) * 0.23,
      0.36,
      Math.cos(a + Math.PI / 4 + 0.4) * 0.19 - 0.04,
      [0.12, 0.13, 0.12],
      { hex: 0xb4502a },
      6,
      4,
    );
  }
  ball(b, 0, 0.46, -0.03, [0.23, 0.14, 0.22], { hex: 0xb4502a }, 8, 5);
  b.tin(0.05, 0.54, 0, 0.32, 0.3, 0.04, { hex: 0x2f5f94 }, { sides: 10 });
  b.tin(0.05, 0.58, 0, 0.17, 0.15, 0.14, { hex: 0x2f5f94 }, { sides: 9 });
  ball(b, 0.2, 0.62, 0.08, [0.07, 0.07, 0.07], { hex: 0xf2b134 }, 6, 4);
  for (const s of [-1, 1]) {
    ball(b, s * 0.095, 0.3, 0.215, [0.045, 0.05, 0.03], WHITE, 6, 4);
    ball(b, s * 0.09, 0.3, 0.24, [0.02, 0.026, 0.016], DARK, 5, 3);
    ball(b, s * 0.15, 0.2, 0.19, [0.06, 0.05, 0.04], { hex: 0xe58878 }, 6, 4);
  }
  // Wide open, with a gap between her teeth.
  ball(b, 0, 0.12, 0.2, [0.12, 0.075, 0.05], { hex: 0x5a1512 }, 9, 5);
  for (const x of [-0.055, 0.055]) b.box(x, 0.145, 0.235, 0.05, 0.035, 0.02, WHITE);
}

function teller(b: PlaceBuilder): void {
  b.tin(0, -0.5, 0, 0.3, 0.22, 0.5, { hex: 0x3f6b5c }, { sides: 9 });
  ball(b, 0, 0.18, 0, [0.14, 0.18, 0.15], { hex: 0xd9a27c }, 9, 7);
  ball(b, 0, 0.26, -0.02, [0.17, 0.13, 0.17], { hex: 0xa3301f }, 9, 5);
  ball(b, 0, 0.32, 0.13, [0.035, 0.035, 0.03], { hex: 0xf0c040 }, 6, 4);
  for (const s of [-1, 1]) {
    ball(b, s * 0.055, 0.18, 0.135, [0.02, 0.018, 0.015], DARK, 5, 3);
    ball(b, s * 0.15, 0.08, 0, [0.03, 0.03, 0.03], { hex: 0xf0c040 }, 5, 3);
    strut(b, [s * 0.24, -0.1, 0.02], [s * 0.2, -0.36, 0.34], 0.1, { hex: 0x3f6b5c });
    ball(b, s * 0.17, -0.36, 0.38, [0.06, 0.035, 0.07], { hex: 0xd9a27c }, 6, 4);
  }
}

/** The pictures the teller deals: what is coming, for whoever can read it. */
const CARDS = [ART.wheel, ART.mark, ART.view, ART.pier] as const;
const LADY_S = 9;
const CARD_S = 6;

interface Play {
  readonly where: { readonly x: number; readonly z: number };
  readonly isGoing: () => boolean;
  start(): void;
}

export function* arcadeHall({ host }: SightHost, at: Origin, night: boolean): Building<Hall> {
  yield* tunePiano();
  const b = new PlaceBuilder(bakeFor(night));
  b.tiledFloor(0, 0, DEEP / 2, HALF_W * 2, DEEP, 2, { uv: ART.floor });
  innerDoor(b, { half: HALF_W, top: TOP, paint: { hex: 0x8c3a2e }, mat: 0x5a1f1c }, night);
  for (const [x, z, yaw, wide] of [
    [-HALF_W, DEEP / 2, Math.PI / 2, DEEP],
    [HALF_W, DEEP / 2, -Math.PI / 2, DEEP],
    [0, DEEP, Math.PI, HALF_W * 2],
  ] as const)
    b.at(x, 0, z, yaw, () => {
      b.tiledPanel(0, 0, 0, wide, TOP, 2, { uv: ART.wall });
      b.box(0, 0, 0.03, wide, 0.95, 0.06, WOOD);
      b.box(0, 0.95, 0.05, wide, 0.07, 0.1, BRASS);
    });
  b.quad([-HALF_W, TOP, 0], [HALF_W, TOP, 0], [HALF_W, TOP, DEEP], [-HALF_W, TOP, DEEP], {
    hex: 0x3a2a24,
  });
  yield;
  for (const x of [-5, 0, 5]) {
    b.box(x, TOP - 0.3, DEEP / 2, 0.24, 0.3, DEEP, WOOD);
    b.shining(() => {
      for (let z = 1; z < DEEP; z += 1.25)
        ball(b, x, TOP - 0.4, z, [0.08, 0.1, 0.08], { ...WARM, glow: 1.9 }, 6, 4);
    });
  }
  OTHERS.forEach(([x, z, yaw], i) => {
    b.at(x, 0, z, yaw, () => {
      cabinet(
        b,
        MACHINES[(i * 3 + 1) % 3 === 0 ? 0 : ((i % 3) as 0 | 1 | 2)] ?? 'fortune',
        [0x6b2f28, 0x2f4a63, 0x3f5a3a, 0x6b4527][i % 4] ?? 0x6b4527,
      );
    });
  });
  yield;

  // The lady's case, open in front but for its bars.
  b.at(PLACES.laugh.x, 0, PLACES.laugh.z, PLACES.laugh.yaw, () => {
    b.box(0, 0, -0.55, 2.2, 0.7, 1.3, { hex: 0x7d2f2a });
    b.box(0, 0.62, 0.06, 2.24, 0.1, 0.16, BRASS);
    b.panel(0, 0.7, -1.18, 2.2, 2.1, { hex: 0xe8c27a });
    for (const s of [-1, 1]) {
      b.box(s * 1.06, 0.7, -0.55, 0.1, 2.1, 1.3, { hex: 0x7d2f2a });
    }
    b.box(0, 2.8, -0.55, 2.3, 0.55, 1.4, { hex: 0x7d2f2a });
    b.shining(() => {
      for (let i = 0; i < 9; i += 1)
        ball(b, -1 + i * 0.25, 2.83, 0.2, [0.06, 0.06, 0.06], { ...WARM, glow: 1.9 }, 5, 3);
      // Her name is the top strip of the picture of her machine.
      const [u0, v0, u1, v1] = machineUv('laugh');
      b.panel(0, 2.92, 0.17, 1.9, 0.4, { uv: [u0, v1 - (v1 - v0) * 0.17, u1, v1] });
    });
    slot(b, 0.8, 0.36, 0.12);
  });
  b.at(PLACES.fortune.x, 0, PLACES.fortune.z, PLACES.fortune.yaw, () => {
    b.box(0, 0, -0.5, 1.3, 0.95, 1, { hex: 0x4a2d58 });
    b.box(0, 0.93, -0.5, 1.4, 0.07, 1.1, BRASS);
    for (const s of [-1, 1])
      for (const z of [-0.96, -0.04]) b.box(s * 0.62, 1, z, 0.08, 1.2, 0.08, BRASS);
    b.panel(0, 1, -0.97, 1.24, 1.2, { hex: 0x5b2b70 });
    b.box(0, 2.2, -0.5, 1.45, 0.3, 1.15, { hex: 0x4a2d58 });
    b.tin(0, 2.5, -0.5, 0.75, 0.1, 0.45, { hex: 0xa3301f }, { sides: 8 });
    ball(b, 0, 2.98, -0.5, [0.09, 0.09, 0.09], BRASS, 6, 4);
    b.shining(() => {
      ball(b, 0, 1.12, -0.18, [0.12, 0.12, 0.12], { hex: 0xcfe6ff, glow: 1.7 }, 10, 7);
    });
    b.tin(0, 1, -0.18, 0.12, 0.07, 0.05, BRASS, { sides: 8 });
    slot(b, 0.4, 0.6, 0.02);
    b.box(-0.2, 0.55, 0.01, 0.5, 0.05, 0.05, DARK);
  });
  yield;
  b.at(PLACES.arm.x, 0, PLACES.arm.z, PLACES.arm.yaw, () => {
    b.box(0, 0, -0.45, 1.5, 1.02, 0.9, { hex: 0x2f4a63 });
    b.box(0, 1, -0.45, 1.6, 0.06, 1, WOOD);
    b.box(0, 1.06, -0.86, 1.5, 1.5, 0.12, { hex: 0x203448 });
    b.shining(() => {
      ['#58a56b', '#c9d058', '#f2b134', '#f08a3c', '#e8553d'].forEach((_, i) => {
        const hex = [0x58a56b, 0xc9d058, 0xf2b134, 0xf08a3c, 0xe8553d][i] ?? 0xffffff;
        b.tin(
          -0.5 + i * 0.25,
          2.24 + Math.sin((i / 4) * Math.PI) * 0.12,
          -0.79,
          0.09,
          0.09,
          0.03,
          { hex, glow: 1.6 },
          { sides: 8 },
        );
      });
    });
    // Himself, down to the elbow.
    ball(b, 0.42, 1.45, -0.62, [0.32, 0.34, 0.2], { hex: 0xe9e2d0 }, 9, 6);
    ball(b, 0.42, 1.92, -0.62, [0.16, 0.19, 0.16], SKIN, 9, 7);
    ball(b, 0.42, 2.02, -0.65, [0.17, 0.12, 0.16], DARK, 8, 4);
    strut(b, [0.26, 1.84, -0.45], [0.58, 1.84, -0.45], 0.06, DARK);
    slot(b, -0.55, 0.6, 0.02);
  });
  b.at(PLACES.piano.x, 0, PLACES.piano.z, PLACES.piano.yaw, () => {
    b.box(0, 0, -0.45, 1.9, 0.72, 0.85, WOOD);
    b.box(0, 0.72, -0.62, 1.9, 1.05, 0.5, { hex: 0x6b4527 });
    b.box(0, 0.66, -0.1, 1.9, 0.08, 0.5, WOOD);
    b.box(0, 1.77, -0.62, 2, 0.08, 0.6, BRASS);
    b.shining(() => {
      b.panel(0, 0.98, -0.36, 1.1, 0.66, { hex: 0xf3e6c4, glow: 1.2 });
    });
    for (const s of [-1, 1]) b.box(s * 0.9, 0.7, -0.12, 0.1, 0.18, 0.5, WOOD);
    slot(b, 0.72, 1.2, -0.35);
  });
  yield;
  const built = b.finish();
  yield;
  const meshes: Mesh[] = [...meshesOf(host, 'wharf-arcade', built, at)];

  const moving = (
    name: string,
    one: keyof typeof PLACES,
    x: number,
    y: number,
    z: number,
    build: (b: PlaceBuilder) => void,
  ): Mesh => {
    const own = new PlaceBuilder();
    build(own);
    const { x: px, z: pz, yaw } = PLACES[one];
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const geometry = own.build();
    const mesh = meshOf(host, `wharf-${name}`, geometry, {
      x: at.x + px + x * c + z * s,
      y: at.y + y,
      z: at.z + pz - x * s + z * c,
    });
    mesh.rotation.set(0, yaw, 0, 'YXZ');
    meshes.push(mesh);
    return mesh;
  };
  const body = moving('lady', 'laugh', 0, 0.7, -0.6, lady);
  const head = moving('lady-head', 'laugh', 0, 1.74, -0.58, ladysHead);
  const seer = moving('teller', 'fortune', 0, 1.6, -0.62, teller);
  yield;
  const fist = moving('arm', 'arm', 0.02, 1.08, -0.3, (own) => {
    // Both of them, elbow to fist.
    strut(own, [0.05, 0, -0.1], [0.02, 0.44, -0.02], 0.13, SKIN);
    strut(own, [-0.05, 0, 0.16], [-0.02, 0.42, 0.03], 0.12, { hex: 0xc98c66 });
    ball(own, 0, 0.5, 0, [0.12, 0.1, 0.11], SKIN, 8, 5);
    ball(own, -0.03, 0.5, 0.05, [0.1, 0.085, 0.09], { hex: 0xc98c66 }, 8, 5);
  });
  // The four pictures lie in one mesh, and the ones not dealt are folded away to nothing.
  const cards = CARDS.map((uv, i) => {
    const own = new PlaceBuilder();
    own.box(0, 0, 0, 0.3, 0.42, 0.012, { hex: 0xf7efdc });
    const isWide = uv === ART.pier || uv === ART.view;
    const { art, body: back } = splitCard(own, uv, isWide);
    const spot: Origin = { x: at.x + PLACES.fortune.x, y: at.y, z: at.z + PLACES.fortune.z };
    const made = [
      meshOf(host, `wharf-card-${String(i)}`, back, spot),
      ...(art === null ? [] : [meshOf(host, `wharf-card-face-${String(i)}`, art, spot, 'sights')]),
    ];
    for (const mesh of made) {
      mesh.visible = false;
      mesh.rotation.y = PLACES.fortune.yaw;
      meshes.push(mesh);
    }
    return made;
  });
  const own = new PlaceBuilder();
  const ends: number[] = [];
  for (let i = 0; i < KEYS; i += 1) {
    own.box(-0.8 + (i + 0.5) * (1.6 / KEYS), 0, 0, 1.6 / KEYS - 0.006, 0.04, 0.3, WHITE);
    ends.push(own.triangles * 3);
  }
  const keysMesh = meshOf(host, 'wharf-keys', own.build(), {
    x: at.x + PLACES.piano.x,
    y: at.y + 0.76,
    z: at.z + PLACES.piano.z + 0.06,
  });
  keysMesh.rotation.y = PLACES.piano.yaw;
  meshes.push(keysMesh);
  const keyAt = keysMesh.geometry.getAttribute('position') as BufferAttribute;
  const keyFlat = Float32Array.from(keyAt.array);
  yield;

  const guests: readonly Role[] = [
    { doing: 'watch', path: [[1.5, DEEP - 4.2]], yaw: -0.3 },
    { doing: 'watch', path: [[2.2, DEEP - 3.8]], yaw: -0.5, isChild: true },
    { doing: 'watch', path: [[4.9, DEEP - 1.75]], yaw: 0 },
  ];
  const crowd = yield* createCrowd(host, 'wharf-arcade-people', at, layOut(at, 0), guests);
  meshes.push(...crowd.meshes);

  // ---- What they do.
  const roll = dice(25);
  let ladyS = 0;
  let nextLaughS = 0;
  let cardS = 0;
  let dealt = 0;
  let pianoS = 0;
  let isPianoStill = true;
  /** −1 is the player's hand flat on the table, 1 the other one's. */
  let arm = 0;
  let isFighting = false;
  let armRestS = 0;
  const pay = (then: () => void) => (): void => {
    if (!host.wallet.spend(COIN)) {
      host.mixer.cue('refused');
      return;
    }
    host.mixer.cue('coinsIn', { strength: 0.8 });
    then();
  };
  const plays: Readonly<Record<Machine, Play>> = {
    laugh: {
      where: PLACES.laugh,
      isGoing: () => ladyS > 0,
      start: () => {
        ladyS = LADY_S;
        nextLaughS = 0.5;
      },
    },
    fortune: {
      where: PLACES.fortune,
      isGoing: () => cardS > 0,
      start: () => {
        cardS = CARD_S;
        dealt = (dealt + 1 + Math.floor(roll() * (CARDS.length - 1))) % CARDS.length;
        host.mixer.cue('windChime', { strength: 0.8, delayS: 0.4 });
        host.mixer.cue('bagged', { strength: 0.5, delayS: 2.1 });
      },
    },
    arm: {
      where: PLACES.arm,
      isGoing: () => isFighting || armRestS > 0,
      start: () => {
        isFighting = true;
        arm = 0;
      },
    },
    piano: {
      where: PLACES.piano,
      isGoing: () => pianoS > 0,
      start: () => {
        pianoS = PIANO_S;
        playPiano(host.mixer);
      },
    },
  };
  const spots = MACHINES.map((one) => ({
    one,
    spot: { prompt: `to play, $${String(COIN)}`, run: pay(plays[one].start) } satisfies Spot,
  }));
  const push: Spot = {
    prompt: 'to push',
    run: () => {
      arm += 0.17;
      host.mixer.cue('swing', { strength: 0.35, rate: 1.1 + arm * 0.3 });
    },
  };
  const standsAt = (one: Machine, now: Readonly<Step>): boolean => {
    const { x, z, yaw } = PLACES[one];
    return (
      Math.hypot(at.x + x + Math.sin(yaw) * 0.75 - now.x, at.z + z + Math.cos(yaw) * 0.75 - now.z) <
      REACH_M
    );
  };

  const echo = createEcho(host.mixer, 0.08);
  const murmur = createMurmur(host.mixer, [['ambCafe', 0.8]]);
  const box = (x: number, z: number, w: number, d: number, high = 3) => solid(at, x, z, w, d, high);
  const blockers = [
    box(0, -0.5, HALF_W * 2, 1, 9),
    box(0, DEEP + 0.5, HALF_W * 2, 1, 9),
    box(-HALF_W - 0.5, DEEP / 2, 1, DEEP, 9),
    box(HALF_W + 0.5, DEEP / 2, 1, DEEP, 9),
    box(PLACES.laugh.x, DEEP - 0.6, 2.4, 1.5),
    box(PLACES.piano.x, DEEP - 0.4, 2, 1.3),
    box(PLACES.fortune.x - 0.5, PLACES.fortune.z, 1.2, 1.5),
    box(PLACES.arm.x + 0.5, PLACES.arm.z, 1.2, 1.7),
    ...OTHERS.map(([x, z, yaw]) =>
      Math.abs(Math.sin(yaw)) > 0.5
        ? box(x - Math.sin(yaw) * 0.36, z, 0.75, 1.1)
        : box(x, z + 0.36, 1.1, 0.75),
    ),
    ...guests.map(({ path: [p] }) => box(p?.[0] ?? 0, p?.[1] ?? 0, 0.44, 0.44, 1.8)),
  ];

  function moveLady(now: Readonly<Step>): void {
    ladyS = Math.max(0, ladyS - now.deltaS);
    const t = now.elapsedS;
    const much = Math.min(1, ladyS) * Math.min(1, (LADY_S - ladyS) * 2) * (ladyS > 0 ? 1 : 0);
    const idle = Math.sin(t * 0.7) * 0.015;
    body.rotation.x = idle - much * (0.08 + Math.abs(Math.sin(t * 5.4)) * 0.16);
    body.rotation.z = much * Math.sin(t * 2.7) * 0.13;
    body.position.y = at.y + 0.7 + much * Math.abs(Math.sin(t * 10.8)) * 0.035;
    // The head goes where the neck does, and nods on its own.
    const [rx, rz] = [body.rotation.x, body.rotation.z];
    const yaw = PLACES.laugh.yaw;
    const [ox, oz] = [-Math.sin(rz) * 1.04, Math.sin(rx) * 1.04];
    head.position.set(
      body.position.x + ox * Math.cos(yaw) + oz * Math.sin(yaw),
      body.position.y + Math.cos(rx) * Math.cos(rz) * 1.04,
      body.position.z - ox * Math.sin(yaw) + oz * Math.cos(yaw),
    );
    head.rotation.x = rx * 1.3 + much * Math.sin(t * 10.8) * 0.12;
    head.rotation.z = rz * 1.6;
    if (ladyS <= 0.8) return;
    nextLaughS -= now.deltaS;
    if (nextLaughS > 0) return;
    nextLaughS = 1.5;
    host.mixer.cue('laugh', { rate: 1.22 + Math.sin(t * 3) * 0.12, strength: 1 });
    crowd.laugh(at.x, at.z + DEEP - 1);
  }

  function moveCard(now: Readonly<Step>): void {
    const was = cardS;
    cardS = Math.max(0, cardS - now.deltaS);
    const t = now.elapsedS;
    const much = cardS > 0 ? 1 : 0.2;
    seer.rotation.y = PLACES.fortune.yaw + Math.sin(t * (0.6 + much)) * 0.4 * much;
    seer.rotation.x = much * (0.06 + Math.sin(t * 2.3) * 0.06);
    if (was <= 0) return;
    const shown = CARD_S - cardS - 2;
    const share = Math.max(0, Math.min(1, shown / 0.7, cardS / 0.3));
    const up = share * share * (3 - 2 * share);
    cards.forEach((made, i) => {
      for (const mesh of made) {
        mesh.visible = i === dealt && up > 0.02;
        mesh.scale.setScalar(Math.max(0.05, up));
        mesh.position.set(
          at.x + PLACES.fortune.x + 0.1 + up * 0.32,
          at.y + 0.6 + up * 0.6,
          at.z + PLACES.fortune.z,
        );
      }
    });
  }

  function moveArm(now: Readonly<Step>): void {
    armRestS = Math.max(0, armRestS - now.deltaS);
    if (isFighting) {
      // He tires a little when he is nearly down, or nobody would ever win.
      arm -= now.deltaS * (0.5 - Math.max(0, arm) * 0.18 + Math.sin(now.elapsedS * 1.7) * 0.16);
      if (Math.abs(arm) >= 1 || !standsAt('arm', now)) {
        isFighting = false;
        armRestS = 1.8;
        host.mixer.cue('putDown', { strength: 1 });
        if (arm >= 1) {
          host.mixer.cue('applause', { strength: 0.8, delayS: 0.15 });
          host.mixer.cue('arrived', { strength: 0.7, delayS: 0.2 });
        } else if (arm <= -1) host.mixer.cue('laugh', { rate: 0.8, strength: 0.7, delayS: 0.2 });
      }
    } else if (armRestS <= 0) arm *= Math.exp(-now.deltaS * 3);
    const shown = Math.max(-1, Math.min(1, arm));
    fist.rotation.z = shown * 1.25 + (isFighting ? Math.sin(now.elapsedS * 31) * 0.02 : 0);
  }

  function movePiano(now: Readonly<Step>): void {
    if (pianoS <= 0 && isPianoStill) return;
    pianoS = Math.max(0, pianoS - now.deltaS);
    isPianoStill = pianoS <= 0;
    const down = pianoS > 0 ? keysDown(PIANO_S - pianoS, KEYS) : 0;
    const out = keyAt.array;
    let k = 0;
    ends.forEach((end, i) => {
      const drop = (down & (1 << i)) !== 0 ? -0.022 : 0;
      for (; k < end; k += 1) out[k * 3 + 1] = (keyFlat[k * 3 + 1] ?? 0) + drop;
    });
    keyAt.needsUpdate = true;
  }

  return {
    meshes,
    light: { sky: 2.3, sun: 0.5 },
    farM: 34,
    room: {
      id: 'wharf-arcade',
      floorAt: () => at.y,
      blockers,
      armClear: (from, to) =>
        armThrough(
          from,
          to,
          (x, y, z) =>
            Math.abs(x - at.x) < HALF_W - 0.3 &&
            z - at.z > 0.25 &&
            z - at.z < DEEP - 0.3 &&
            y > at.y + 0.15 &&
            y < at.y + TOP - 0.45,
        ),
    },
    exits: [{ x: at.x, z: at.z, headingRad: Math.PI, door: 0 }],
    step(now): void {
      murmur.start();
      echo(now);
      crowd.step(now);
      moveLady(now);
      moveCard(now);
      moveArm(now);
      movePiano(now);
    },
    offer(now): Spot | null {
      if (isFighting) return push;
      return spots.find(({ one }) => standsAt(one, now) && !plays[one].isGoing())?.spot ?? null;
    },
    leave(): void {
      murmur.stop();
      ladyS = 0;
      isFighting = false;
    },
  };
}

const KEYS = 21;

function slot(b: PlaceBuilder, x: number, y: number, z: number): void {
  b.box(x, y, z, 0.16, 0.22, 0.04, BRASS);
  b.box(x, y + 0.08, z + 0.02, 0.02, 0.09, 0.02, IRON);
}

function splitCard(
  own: PlaceBuilder,
  uv: (typeof CARDS)[number],
  isWide: boolean,
): {
  readonly body: ReturnType<PlaceBuilder['build']>;
  readonly art: ReturnType<PlaceBuilder['build']> | null;
} {
  own.panel(0, isWide ? 0.175 : 0.08, 0.008, 0.26, isWide ? 0.07 : 0.26, { uv });
  const { body, art } = own.finish();
  return { body, art };
}
