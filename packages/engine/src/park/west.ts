/**
 * The far end of the park, where it runs out into the sea wind: the two windmills with the tulips
 * under one of them, the lake for model boats, and the Polo Field.
 */

import type { Mesh } from 'three';

import { type Paint, PlaceBuilder, type Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, lathe, layOut, meshOf, outlined, strut } from '../sights/shapes.js';
import { createMurmur } from '../sights/sounds.js';
import type { Blocker } from '../world/blockers.js';
import type { Post, Trail } from './folk.js';
import { createHelm, follow, lookedAt } from './helm.js';
import { curved } from './laid.js';
import { DUTCH_MILL, holds, MURPHY_MILL, outOf, POLO_FIELD, sideOf, TULIP_GARDEN, type Ring, type Site, type Spot2 } from './park-plan.js'; // prettier-ignore
import {
  bench,
  ease,
  IRON,
  paint,
  PALE_STONE,
  putUp,
  railing,
  round,
  WHITE,
  WOOD,
  type ParkPlace,
  type ParkSite,
} from './parts.js';
import { createPetals } from './petals.js';
import { flowerBed } from './plants.js';
import { createPuppets, type Body } from './puppets.js';

interface MillLook {
  readonly name: string;
  readonly at: Site;
  /** Half across at the ground, at the gallery and under the cap. */
  readonly foot: number;
  readonly waist: number;
  readonly neck: number;
  readonly gallery: number;
  readonly galleryR: number;
  readonly high: number;
  /** From the hub to the end of a sail. */
  readonly sail: number;
  readonly base: readonly Paint[];
  readonly skin: readonly Paint[];
  readonly deck: Paint;
  readonly hasFantail: boolean;
  /** Turns a minute, over sixty, times a whole turn. */
  readonly radps: number;
}

const shades = (...of: number[]): readonly Paint[] => of.map(paint);
const DUTCH: MillLook = Object.freeze({
  name: 'dutch-mill',
  at: DUTCH_MILL,
  foot: 5.4,
  waist: 4.7,
  neck: 3.2,
  gallery: 6.6,
  galleryR: 8.4,
  high: 19.6,
  sail: 15.4,
  base: shades(0x6f655a, 0x7a6e61, 0x665c52),
  skin: shades(0x93836e, 0x867662, 0x9d8d78, 0x7e705e),
  deck: paint(0x4a4038),
  hasFantail: true,
  radps: 0.62,
});
const MURPHY: MillLook = Object.freeze({
  name: 'murphy-mill',
  at: MURPHY_MILL,
  foot: 6.2,
  waist: 5.2,
  neck: 3.5,
  gallery: 7.8,
  galleryR: 11,
  high: 23.5,
  sail: 17.4,
  base: shades(0x8d5a48, 0x9a6450, 0x82513f),
  skin: shades(0x7d878e, 0x88929a, 0x737d85, 0x929ca3),
  deck: paint(0x7a2f28),
  hasFantail: false,
  radps: 0.5,
});

/** Four lattice arms on an axle that points along +z. */
function sails(b: PlaceBuilder, long: number): void {
  b.tin(0, 0, 0, 0.01, 0.01, 0.01, IRON, { sides: 3 });
  strut(b, [0, 0, -2.2], [0, 0, 0.55], 0.55, IRON, 4);
  const [bar, slat] = [paint(0xf1efe8), paint(0xd9d6cc)];
  for (let arm = 0; arm < 4; arm += 1) {
    const a = (arm / 4) * Math.PI * 2;
    const at = (r: number, w: number, z = 0): Point => [Math.sin(a) * r + Math.cos(a) * w, Math.cos(a) * r - Math.sin(a) * w, 0.2 + z]; // prettier-ignore
    strut(b, at(0, 0), at(long, 0), 0.36, bar, 4);
    // The frame trails its spar, a little twisted to catch the wind.
    const [near, wide] = [2.6, 2];
    for (const w of [wide * 0.5, wide]) strut(b, at(near, w, -0.12 * w), at(long, w, -0.12 * w), 0.1, bar, 3); // prettier-ignore
    const rungs = Math.round((long - near) / 0.62);
    for (let k = 0; k <= rungs; k += 1) {
      const r = near + ((long - near) * k) / rungs;
      strut(b, at(r, 0), at(r, wide, -0.12 * wide), 0.075, slat, 3);
    }
    strut(b, at(near, -0.35), at(long, -0.35), 0.3, bar, 3);
  }
}

function* mill(
  look: MillLook,
  host: WorldHost,
  moveTo: (x: number, z: number, headingRad: number, y: number) => void,
  beds: boolean,
): Building<ParkPlace> {
  // prettier-ignore
  const { at, foot, waist, neck, gallery, galleryR, high } = look;
  const laid = layOut(at, at.yawRad);
  const roll = dice(1903);
  const b = new PlaceBuilder();
  const pick = (from: readonly Paint[]): Paint => from[Math.floor(roll() * from.length)]!;
  const SIDES = 16;
  // Course upon course, no two shingles of one shade.
  const courses = (
    r0: number,
    y0: number,
    r1: number,
    y1: number,
    rows: number,
    from: readonly Paint[],
  ): void => {
    // prettier-ignore
    lathe(b, 0, 0, 0, Array.from({ length: rows + 1 }, (_, i) => [r0 + ((r1 - r0) * i) / rows, y0 + ((y1 - y0) * i) / rows] as const), () => pick(from), SIDES); // prettier-ignore
  };
  courses(foot, -0.8, waist, gallery, 7, look.base);
  yield;
  courses(waist, gallery, neck, high, 13, look.skin);
  yield;
  // The gallery all round it, on slanting struts.
  lathe(b, 0, 0, 0, [[waist, gallery - 0.24], [galleryR, gallery - 0.24], [galleryR, gallery], [waist - 0.2, gallery]], (ring) => (ring === 1 ? look.deck : ring === 0 ? paint(0x5a4a3e) : look.deck), 24); // prettier-ignore
  round(12, galleryR - 0.35, (x, z) => {
    const share = (foot * 0.94) / (galleryR - 0.35);
    strut(b, [x, gallery - 0.2, z], [x * share, gallery - 3.1, z * share], 0.24, look.deck, 4);
  });
  const ring = Array.from({ length: 25 }, (_, i): Point => {
    const a = (i / 24) * Math.PI * 2;
    return [Math.sin(a) * (galleryR - 0.12), gallery, Math.cos(a) * (galleryR - 0.12)];
  });
  railing(b, ring, 1.05, look.deck, 1.1);
  yield;
  // Its door, one on the gallery too, and the windows up the tower.
  const outward = (y: number): number => (y < gallery ? foot + ((waist - foot) * y) / gallery : waist + ((neck - waist) * (y - gallery)) / (high - gallery)); // prettier-ignore
  const [glass, frame] = [paint(0x33424a), WHITE];
  const door = (y: number, turn: number): void => {
    const r = outward(y + 1.1) + 0.02;
    b.at(Math.sin(turn) * r, y, Math.cos(turn) * r, turn, () => {
      b.box(0, 0, 0, 1.3, 2.3, 0.3, frame);
      b.box(0, 0, 0.1, 1, 2.1, 0.2, paint(0x3f5a48));
    });
  };
  door(0, 0.5);
  door(gallery, 0.5);
  for (const [i, up] of [0.28, 0.55, 0.8].entries())
    for (const turn of [0.9 + i * 0.3, 0.9 + i * 0.3 + Math.PI]) {
      const y = gallery + (high - gallery) * up;
      const r = outward(y + 0.6) - 0.06;
      b.at(Math.sin(turn) * r, y, Math.cos(turn) * r, turn, () => {
        b.box(0, 0, 0, 0.95, 1.35, 0.3, frame);
        b.box(0, 0.12, 0.06, 0.7, 1.1, 0.24, glass);
      });
    }
  // The cap: a round one with a wheel at its back, or a plain drum.
  const cap = look.hasFantail
    ? ([[neck + 0.35, high - 0.1], [neck + 0.35, high + 0.7], [neck, high + 1.9], [neck * 0.62, high + 2.8], [0, high + 3.2]] as const) // prettier-ignore
    : ([[neck + 0.45, high - 0.1], [neck + 0.45, high + 1.1], [neck + 0.1, high + 1.3], [neck - 0.1, high + 2.6], [neck * 0.55, high + 3.4], [0, high + 3.7]] as const); // prettier-ignore
  lathe(b, 0, 0, 0, cap, (n, side) => (look.hasFantail ? pick(look.skin) : n === 0 ? WHITE : side % 2 === 0 ? paint(0x8d979e) : paint(0x9aa4ab)), 18); // prettier-ignore
  const hubY = high + 1.1;
  if (look.hasFantail) {
    b.box(0, high + 0.4, -neck - 1.6, 1.6, 0.16, 3.4, look.deck);
    railing(b, [[-0.75, high + 0.56, -neck], [-0.75, high + 0.56, -neck - 3.2], [0.75, high + 0.56, -neck - 3.2], [0.75, high + 0.56, -neck]], 0.9, look.deck, 1); // prettier-ignore
    for (const s of [-0.5, 0.5]) strut(b, [s, high + 0.5, -neck - 3], [0, high + 3.6, -neck - 3], 0.12, look.deck, 3); // prettier-ignore
    round(10, 1.5, (dx, dy) => {
      strut(b, [0, high + 3.6, -neck - 3], [dx * 0.99, high + 3.6 + dy, -neck - 3.1], 0.24, paint(0x6f7a80), 3); // prettier-ignore
    });
  }
  yield;
  const petals = beds ? createPetals(host, 'tulip-petals', TULIPS) : null;
  if (beds) yield* tulips(host, b, at, laid.into);
  else yield* cottage(host, b, at, laid.into);
  const body = putUp(host, look.name, b.finish(), at);
  body.mesh.rotation.y = at.yawRad;
  yield;
  const s = new PlaceBuilder();
  sails(s, look.sail);
  const [hx, hz] = laid.out(0, neck + 1.6);
  const wheel: Mesh = meshOf(host, `park-${look.name}-sails`, s.build(), { x: hx, y: at.y + hubY, z: hz }); // prettier-ignore
  wheel.castShadow = true;
  wheel.rotation.order = 'YXZ';
  const tower: Blocker = outlined(Array.from({ length: 12 }, (_, i) => { const a = -(i / 12) * Math.PI * 2; return [at.x + Math.sin(a) * foot, at.z + Math.cos(a) * foot] as const; }), at.y + gallery - 1); // prettier-ignore
  const core: Blocker = outlined(Array.from({ length: 12 }, (_, i) => { const a = -(i / 12) * Math.PI * 2; return [at.x + Math.sin(a) * waist, at.z + Math.cos(a) * waist] as const; }), at.y + high); // prettier-ignore
  const rails = Array.from({ length: 16 }, (_, i) => {
    const p = (k: number): Spot2 => [Math.sin((k / 16) * Math.PI * 2) * (galleryR - 0.1), Math.cos((k / 16) * Math.PI * 2) * (galleryR - 0.1)]; // prettier-ignore
    const [[x0, z0], [x1, z1]] = [p(i), p(i + 1)];
    return laid.fence(x0, z0, x1, z1, gallery + 1.05, 0.2);
  });
  const creak = createMurmur(host.mixer, [['ambWind', 0.5]]);
  const [doorX, doorZ] = [Math.sin(0.5), Math.cos(0.5)];
  const [outX, outZ] = laid.out(doorX * (foot + 1.3), doorZ * (foot + 1.3));
  const [upX, upZ] = laid.out(doorX * (waist + 1.1), doorZ * (waist + 1.1));
  const floorY = at.y + gallery;
  const go = (isUp: boolean): Spot => ({
    prompt: isUp ? 'to climb to the gallery' : 'to go down',
    run: () => {
      host.mixer.cue('carDoorOpen', { strength: 0.35, rate: 0.7 });
      host.mixer.cue('stepWood', { strength: 0.7, delayS: 0.25 });
      host.mixer.cue('stepWood', { strength: 0.6, delayS: 0.6 });
      if (isUp) moveTo(upX, upZ, at.yawRad + 0.5, floorY);
      else moveTo(outX, outZ, at.yawRad + 0.5, host.groundAt(outX, outZ));
    },
  });
  const [climb, descend] = [go(true), go(false)];
  const smell: Spot = {
    prompt: 'to smell the tulips',
    run: () => {
      if (petals === null) return;
      petals.puff(nose[0], host.groundAt(nose[0], nose[1]) + 0.7, nose[1]);
      host.mixer.cue('windChime', { strength: 0.35, rate: 1.1 });
    },
  };
  let nose: Spot2 = [0, 0];
  let turn = 0.4;
  let isNear = false;
  let glow = 1;
  return {
    meshes: petals === null ? [body.mesh, wheel] : [body.mesh, wheel, petals.mesh],
    solids: beds ? [tower] : [tower, ...COTTAGE_WALLS],
    above: [core, ...rails],
    landAt(x, z, y): number | null {
      const away = Math.hypot(x - at.x, z - at.z);
      return y > floorY - 1.5 && away < galleryR ? floorY : null;
    },
    leave(): void {
      creak.stop();
      isNear = false;
    },
    step(now): void {
      glow = ease(glow, now.night ? Math.min(2, now.boost) : 1.08, 2, now.deltaS);
      body.light(glow);
      // It comes and goes with the wind.
      const wind = 0.75 + 0.25 * Math.sin(now.elapsedS * 0.11 + at.x) + 0.12 * Math.sin(now.elapsedS * 0.37); // prettier-ignore
      turn = (turn - look.radps * wind * now.deltaS) % (Math.PI * 2);
      wheel.rotation.set(-0.1, at.yawRad, turn);
      petals?.step(now);
      const wanted = Math.hypot(now.x - at.x, now.z - at.z) < (isNear ? 34 : 28);
      if (wanted === isNear) return;
      isNear = wanted;
      if (isNear) creak.start();
      else creak.stop();
    },
    offer(now): Spot | null {
      if (!now.onFoot) return null;
      if (now.y > floorY - 1) return Math.hypot(now.x - upX, now.z - upZ) < 1.8 ? descend : null;
      if (Math.hypot(now.x - outX, now.z - outZ) < 2) return climb;
      if (!beds) return null;
      const [fx, fz] = [now.x + Math.sin(now.headingRad) * 1.1, now.z + Math.cos(now.headingRad) * 1.1]; // prettier-ignore
      if (bedAt(fx, fz) === null) return null;
      nose = [fx, fz];
      return smell;
    },
  };
}

const TULIPS = [0xd8322f, 0xf2a23a, 0xf4d13f, 0xe86a9a, 0x8a4fa8, 0xf3f0e6] as const;
const TULIP_PAINTS = TULIPS.map(paint);
/** The beds of the Dutch garden: broad bands that bend with its edge, and grass in the middle. */
function bedAt(x: number, z: number): Paint | null {
  if (!holds(TULIP_GARDEN, x, z)) return null;
  const inward = sideOf(TULIP_GARDEN, x, z);
  if (inward < 1.2 || (inward > 5.6 && inward < 8.2)) return null;
  const turn = Math.atan2(x + 7920, z - 960);
  // Ways through, to walk between them.
  const part = ((turn / (Math.PI * 2) + 1) * 7) % 1;
  if (part < 0.13) return null;
  const sector = Math.floor(((turn / (Math.PI * 2) + 1) * 7) % 7);
  if (inward >= 8.2) return TULIP_PAINTS[2]!;
  return TULIP_PAINTS[(sector + Math.floor((inward - 1.2) / 1.5) * 2) % TULIP_PAINTS.length]!;
}

function* tulips(
  host: WorldHost,
  b: PlaceBuilder,
  at: Site,
  into: (x: number, z: number) => Spot2,
): Building<void> {
  // prettier-ignore
  const roll = dice(1902);
  const out = (x: number, z: number): Spot2 => outOf(at, x, z);
  const ground = (x: number, z: number): number => host.groundAt(...out(x, z)) - at.y;
  const box = TULIP_GARDEN.map(([x, z]) => into(x, z));
  const [xs, zs] = [box.map(([x]) => x), box.map(([, z]) => z)];
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  const strips = 6;
  for (let i = 0; i < strips; i += 1) {
    const [a, c] = [x0 + ((x1 - x0) * i) / strips, x0 + ((x1 - x0) * (i + 1)) / strips];
    flowerBed(b, ground, (x, z) => bedAt(...out(x, z)), [a, z0, c, z1], 0.72, roll);
    yield;
  }
  bench(b, ...onGround(ground, into, -7913, 936), 2);
}
function onGround(
  ground: (x: number, z: number) => number,
  into: (x: number, z: number) => Spot2,
  wx: number,
  wz: number,
): readonly [number, number, number] {
  // prettier-ignore
  const [x, z] = into(wx, wz);
  return [x, ground(x, z), z];
}

const COTTAGE: Site = Object.freeze({ x: -7853, y: 0, z: 1526, yawRad: -0.42 });
const COTTAGE_WALLS: readonly Blocker[] = Object.freeze([
  layOut(COTTAGE, COTTAGE.yawRad).solid(-5, -7, 5, 7, 40),
]);
/** The millwright's house, all of brick. */
function* cottage(
  host: WorldHost,
  b: PlaceBuilder,
  at: Site,
  into: (x: number, z: number) => Spot2,
): Building<void> {
  // prettier-ignore
  const [x, z] = into(COTTAGE.x, COTTAGE.z);
  const y = host.groundAt(COTTAGE.x, COTTAGE.z) - at.y;
  const [brick, slate] = [paint(0x9b5a48), paint(0x6b6f74)];
  b.at(x, y, z, COTTAGE.yawRad - at.yawRad, () => {
    b.box(0, -0.8, 0, 10, 5.2, 14, brick);
    for (const s of [1, -1]) {
      b.triangle([s * -5, 4.4, s * 7], [s * 5, 4.4, s * 7], [0, 8.8, s * 7], brick);
      b.quad([s * 5.3, 4.2, s * 7.3], [s * 5.3, 4.2, s * -7.3], [0, 9, s * -7.3], [0, 9, s * 7.3], slate); // prettier-ignore
      b.quad([0, 8.85, s * 7.3], [0, 8.85, s * -7.3], [s * 5.3, 4.05, s * -7.3], [s * 5.3, 4.05, s * 7.3], WHITE); // prettier-ignore
      for (const [wx, up] of [
        [-2.6, 1.2],
        [2.6, 1.2],
        [0, 5],
      ] as const) {
        // prettier-ignore
        b.box(wx, up, s * 7.02, 1.7, 1.9, 0.12, WHITE);
        b.box(wx, up + 0.18, s * 7.06, 1.3, 1.54, 0.12, paint(0x33424a));
        b.box(wx, up + 0.9, s * 7.09, 1.3, 0.08, 0.12, WHITE);
      }
      for (const wz of [-4, 0, 4]) {
        b.box(s * 5.02, 1.2, wz, 0.12, 1.9, 1.6, WHITE);
        b.box(s * 5.06, 1.38, wz, 0.12, 1.54, 1.2, paint(0x33424a));
      }
    }
    b.box(2.4, 7, -3, 1.1, 3.2, 1.1, brick);
  });
  yield;
}

// prettier-ignore
export const SPRECKELS: Ring = Object.freeze([
  [-6578, 941.5], [-6535, 906], [-6523, 885.5], [-6484, 870], [-6466, 843], [-6448, 829], [-6454, 813],
  [-6551, 821], [-6623, 810], [-6659, 817], [-6711, 814], [-6717, 826.5], [-6715, 860], [-6690.5, 878],
  [-6710, 895], [-6707, 908], [-6655, 914], [-6639, 937], [-6626, 943.5],
]);
const YARD: Site = Object.freeze({ x: -6640, y: 41, z: 872, yawRad: 0 });
const isOnSpreckels = (x: number, z: number): boolean =>
  holds(SPRECKELS, x, z) && sideOf(SPRECKELS, x, z) > 1.6 && Math.hypot(x + 6600, z - 880) > 3;
/** Where the sailors stand, at the western end. */
const DOCK: Spot2 = [-6700, 912];
// prettier-ignore
const COURSE = curved([
  [-6690, 900], [-6660, 900], [-6630, 925], [-6595, 925], [-6555, 900], [-6530, 875], [-6500, 850],
  [-6560, 836], [-6625, 828], [-6690, 830], [-6700, 850], [-6672, 876],
], 5, true);

const yacht = (hull: number, sail: number): Body => ({
  joints: [[0, 0, 0], [0, 0.1, 0.05]], // prettier-ignore
  build(b, mark): void {
    ball(b, 0, 0.06, 0, [0.16, 0.11, 0.7], paint(hull), 6, 5);
    b.box(0, 0.12, 0, 0.2, 0.02, 0.95, paint(0xc79a62));
    mark();
    strut(b, [0, 0.1, 0.08], [0, 1.75, 0.02], 0.03, WHITE, 3);
    for (const s of [1, -1]) {
      const wears = paint(sail);
      const [p, q, r]: Point[] = [
        [0, 0.22, 0.05],
        [0.02, 0.22, -0.62],
        [0, 1.72, 0.02],
      ];
      const [u, v, w]: Point[] = [
        [0, 0.2, 0.62],
        [0.02, 0.22, 0.12],
        [0, 1.45, 0.06],
      ];
      if (s > 0) {
        b.triangle(p!, q!, r!, wears);
        b.triangle(u!, v!, w!, WHITE);
      } else {
        b.triangle(q!, p!, r!, wears);
        b.triangle(v!, u!, w!, WHITE);
      }
    }
    mark();
  },
});
/** A fast one with a motor, and the water that stands up beside it. */
const racer = (hex: number): Body => ({
  joints: [[0, 0, 0], [0, 0, -0.2]], // prettier-ignore
  build(b, mark): void {
    ball(b, 0, 0.09, 0.08, [0.2, 0.12, 0.72], paint(hex), 6, 5);
    b.box(0, 0.15, -0.12, 0.24, 0.14, 0.34, WHITE);
    b.box(0, 0.2, 0.08, 0.2, 0.08, 0.06, paint(0x33424a));
    strut(b, [0, 0.2, -0.4], [0, 0.55, -0.5], 0.015, IRON, 3);
    mark();
    for (const s of [1, -1]) {
      const [p, q, r]: Point[] = [[s * 0.16, 0.02, 0.35], [s * 0.6, 0.02, -1.3], [s * 0.34, 0.34, -0.55]]; // prettier-ignore
      b.triangle(p!, q!, r!, WHITE);
      b.triangle(q!, p!, r!, WHITE);
      const [u, v, w]: Point[] = [
        [0, 0.03, -0.6],
        [s * 0.4, 0.03, -2.6],
        [s * 0.1, 0.05, -2.4],
      ];
      b.triangle(u!, v!, w!, paint(0xe6f0f0));
      b.triangle(v!, u!, w!, paint(0xe6f0f0));
    }
    mark();
  },
});

function* spreckels(host: WorldHost): Building<ParkPlace> {
  const at = YARD;
  const b = new PlaceBuilder();
  const roll = dice(1904);
  const ground = (x: number, z: number): number => host.groundAt(x, z) - at.y;
  const near = SPRECKELS.map(([x, z]) => host.groundAt(x, z)).sort((p, q) => p - q);
  // The level of the water, from the lower part of its rim.
  const water = near[Math.floor(near.length * 0.3)] ?? at.y;
  // The clubhouse, green and white, with its boats behind the glass.
  b.at(-6726 - at.x, ground(-6726, 966), 966 - at.z, 0.25, () => {
    const [green, roof] = [paint(0x57705c), paint(0x6a5a4c)];
    b.box(0, -0.6, 0, 9, 4, 24, green);
    for (const s of [1, -1]) {
      b.quad([s * 5.1, 3.2, s * 12.5], [s * 5.1, 3.2, s * -12.5], [0, 5.6, s * -12.5], [0, 5.6, s * 12.5], roof); // prettier-ignore
      b.triangle([s * -4.5, 3.4, s * 12], [s * 4.5, 3.4, s * 12], [0, 5.5, s * 12], WHITE);
      for (let i = -4; i <= 4; i += 1) {
        b.box(s * 4.52, 0.8, i * 2.5, 0.1, 1.7, 1.6, WHITE);
        b.box(s * 4.56, 0.92, i * 2.5, 0.1, 1.46, 1.36, paint(0x33424a));
      }
      b.box(0, 0, s * 12.02, 2, 2.4, 0.14, WHITE);
    }
  });
  yield;
  // The low rim of stone round the water, and the float that the turtles have for themselves.
  for (let i = 0; i < SPRECKELS.length; i += 1) {
    const [[ax, az], [bx, bz]] = [SPRECKELS[i]!, SPRECKELS[(i + 1) % SPRECKELS.length]!];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 7));
    for (let k = 0; k < n; k += 1) {
      const p = (t: number): Point => [ax + (bx - ax) * t - at.x, water - at.y + 0.02, az + (bz - az) * t - at.z]; // prettier-ignore
      strut(b, p(k / n), p((k + 1) / n), 0.42, k % 2 === 0 ? PALE_STONE : paint(0xcfc4aa), 4);
    }
  }
  const [fx, fz, fy] = [-6600 - at.x, 880 - at.z, water - at.y];
  b.tin(fx, fy - 0.1, fz, 1.9, 1.6, 0.34, paint(0x9a8f7c), { sides: 11 });
  for (let i = 0; i < 9; i += 1) {
    const [a, r] = [i * 2.4, 0.3 + (i % 3) * 0.5];
    b.at(fx + Math.sin(a) * r, fy + 0.24, fz + Math.cos(a) * r, roll() * 6, () => {
      ball(b, 0, 0.08, 0, [0.15, 0.1, 0.2], paint(i % 2 === 0 ? 0x4a5638 : 0x5d6542), 6, 4);
      ball(b, 0, 0.14, 0.22, [0.045, 0.045, 0.07], paint(0x7f8a50), 5, 3);
    });
  }
  // The landing for the boats.
  const [dx, dz] = [DOCK[0] - at.x, DOCK[1] - at.z];
  b.box(dx + 2, water - at.y + 0.02, dz - 5, 7, 0.16, 2, WOOD);
  bench(b, dx - 3, ground(DOCK[0] - 3, DOCK[1] + 3), dz + 3, Math.PI);
  bench(b, dx + 9, ground(DOCK[0] + 9, DOCK[1] + 5), dz + 5, Math.PI);
  b.box(dx + 4, ground(DOCK[0] + 4, DOCK[1] + 1), dz + 1, 1.6, 0.6, 0.6, paint(0x2f6fa8));
  const body = putUp(host, 'spreckels', b.finish(), at);
  yield;
  const fleet = createPuppets(host, 'model-boats', [
    racer(0xd0342c),
    yacht(0x1f4f7a, 0xf3f1ea),
    yacht(0xb8322a, 0xe8c25a),
    racer(0xe8a23a),
    yacht(0x2f6b4a, 0xf3f1ea),
    racer(0x2f6fa8),
  ]);
  const lengths = [0];
  for (let i = 1; i < COURSE.length; i += 1)
    lengths.push(lengths[i - 1]! + Math.hypot(COURSE[i]![0] - COURSE[i - 1]![0], COURSE[i]![1] - COURSE[i - 1]![1])); // prettier-ignore
  const long = lengths[lengths.length - 1]!;
  const helm = createHelm({ isClear: isOnSpreckels, topMps: 7.5, turnRadps: 1.7, gather: 0.9, reachM: 0.9 }); // prettier-ignore
  const buzz = createMurmur(host.mixer, [['ambWater', 0.4]]);
  let isOn = false;
  let putterS = 0;
  const off = (): void => {
    if (!isOn) return;
    isOn = false;
    buzz.stop();
  };
  const take: Spot = {
    prompt: 'to steer a model boat',
    run: () => {
      Object.assign(helm.at, { x: DOCK[0] + 6, z: DOCK[1] - 14, yaw: Math.PI * 0.8, mps: 1 });
      isOn = true;
      buzz.start();
      host.mixer.cue('splash', { strength: 0.2, rate: 1.6 });
      const [x, z] = DOCK;
      host.movePlayer({ x, z, headingRad: Math.PI * 0.8, lookRad: Math.PI * 0.8 });
    },
  };
  const bring: Spot = {
    prompt: 'to bring it in',
    run: () => {
      off();
      host.mixer.cue('wade', { strength: 0.3 });
    },
  };
  function pose(i: number, x: number, z: number, yaw: number, mps: number, t: number): void {
    const boat = fleet.all[i]!;
    const heel = Math.sin(t * 0.7 + i) * 0.06;
    Object.assign(boat, { x, z, yaw, y: water + 0.02 + Math.sin(t * 2 + i) * 0.02, tilt: heel, lean: -Math.min(0.12, mps * 0.014) }); // prettier-ignore
    boat.out[1] = i === 1 || i === 2 || i === 4 ? 0.16 + heel : 0;
    fleet.pose(i);
  }
  return {
    meshes: [body.mesh, fleet.mesh],
    solids: [layOut({ x: -6726, y: 0, z: 966 }, 0.25).solid(-4.5, -12, 4.5, 12, at.y + 6)],
    get inSeat() {
      return isOn;
    },
    leave: off,
    step(now): void {
      body.light(now.night ? Math.min(2, now.boost) : 1.05);
      const t = now.elapsedS;
      for (let i = 1; i < 6; i += 1) {
        if (now.night) {
          fleet.hide(i);
          continue;
        }
        const mps = i === 3 || i === 5 ? 5.2 : 1.3 + i * 0.12;
        const s = (t * mps + (i * long) / 5) % long;
        let k = 0;
        while (k + 2 < lengths.length && lengths[k + 1]! < s) k += 1;
        const [p, q] = [COURSE[k]!, COURSE[k + 1]!];
        const u = (s - lengths[k]!) / (lengths[k + 1]! - lengths[k]! || 1);
        const aside = (i - 3) * 1.6;
        const yaw = Math.atan2(q[0] - p[0], q[1] - p[1]);
        pose(i, p[0] + (q[0] - p[0]) * u + Math.cos(yaw) * aside, p[1] + (q[1] - p[1]) * u - Math.sin(yaw) * aside, yaw, mps, t); // prettier-ignore
      }
      if (isOn) {
        if (helm.step(now.deltaS, lookedAt(now))) host.mixer.cue('stepWood', { strength: 0.4, rate: 1.6 }); // prettier-ignore
        const { x, z, yaw, mps } = helm.at;
        pose(0, x, z, yaw, mps, t);
        follow(now, helm.at, water, 3.6, 1.35);
        putterS -= now.deltaS * (0.6 + mps * 0.35);
        if (putterS <= 0) {
          putterS = 1;
          host.mixer.cue('wade', { strength: 0.12, rate: 1.7 });
        }
      } else pose(0, DOCK[0] + 6, DOCK[1] - 8.4, Math.PI * 0.8, 0, t);
      fleet.send();
    },
    offer(now): Spot | null {
      if (isOn) return bring;
      if (!now.onFoot || now.night) return null;
      return Math.hypot(now.x - DOCK[0], now.z - DOCK[1]) < 4.5 ? take : null;
    },
  };
}

const FIELD: Site = Object.freeze({ x: -6470, y: 41.5, z: 1196, yawRad: -0.35 });
/** The cinder track round the field, a few metres in from its edge. */
export const POLO_TRAIL: Trail = Object.freeze({
  line: Object.freeze(POLO_FIELD.map(([x, z]): Spot2 => {
    const [dx, dz] = [FIELD.x - x, FIELD.z - z];
    const away = Math.hypot(dx, dz) || 1;
    return [x + (dx / away) * 9, z + (dz / away) * 9];
  })), // prettier-ignore
  isClosed: true,
  halfM: 2.6,
  hasWheels: true,
});

function* polo(host: WorldHost): Building<ParkPlace> {
  const at = FIELD;
  const laid = layOut(at, at.yawRad);
  const b = new PlaceBuilder();
  const y = (x: number, z: number): number => host.groundAt(...laid.out(x, z)) - at.y;
  const line = curved(POLO_TRAIL.line, 3, true);
  // Tan cinders, with a kerb on the inside.
  const track = paint(0xb59a78);
  for (let i = 0; i + 1 < line.length; i += 1) {
    const edge = (k: number, side: number): Point => {
      const [p, q, r] = [line[(k + line.length - 2) % (line.length - 1)]!, line[k]!, line[(k + 1) % (line.length - 1)]!]; // prettier-ignore
      const long = Math.hypot(r[0] - p[0], r[1] - p[1]) || 1;
      const [wx, wz] = [q[0] + ((r[1] - p[1]) / long) * side, q[1] - ((r[0] - p[0]) / long) * side];
      const [x, z] = laid.into(wx, wz);
      return [x, y(x, z) + 0.06, z];
    };
    b.quad(edge(i, 3), edge(i, -3), edge(i + 1, -3), edge(i + 1, 3), track);
    if (i % 24 === 0) yield;
  }
  const white = paint(0xf1f0ea);
  const chalk = (x0: number, z0: number, x1: number, z1: number): void => {
    const steps = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 12));
    const [nx, nz] = z0 === z1 ? [0, 0.07] : [0.07, 0];
    for (let k = 0; k < steps; k += 1) {
      const p = (t: number, s: number): Point => { const [x, z] = [x0 + (x1 - x0) * t + nx * s, z0 + (z1 - z0) * t + nz * s]; return [x, y(x, z) + 0.05, z]; }; // prettier-ignore
      const [t, u] = [k / steps, (k + 1) / steps];
      b.quad(p(t, 1), p(u, 1), p(u, -1), p(t, -1), white);
      b.quad(p(u, 1), p(t, 1), p(t, -1), p(u, -1), white);
    }
  };
  const solids: Blocker[] = [];
  // Football pitches side by side, with their goals.
  for (const cx of [-110, 0, 110]) {
    const [w, d] = [45, 32];
    chalk(cx - w, -d, cx + w, -d);
    chalk(cx - w, d, cx + w, d);
    chalk(cx, -d, cx, d);
    for (const s of [-1, 1]) {
      chalk(cx + s * w, -d, cx + s * w, d);
      const x = cx + s * w;
      const gy = y(x, 0);
      for (const z of [-3.6, 3.6]) {
        strut(b, [x, gy, z], [x, gy + 2.4, z], 0.12, white);
        strut(b, [x, gy + 2.4, z], [x + s * 1.9, gy, z], 0.06, white, 3);
      }
      strut(b, [x, gy + 2.4, -3.6], [x, gy + 2.4, 3.6], 0.12, white);
      strut(b, [x + s * 1.9, gy + 0.05, -3.6], [x + s * 1.9, gy + 0.05, 3.6], 0.06, white, 3);
      for (let n = -8; n <= 8; n += 1) strut(b, [x + s * 0.05, gy + 2.35, n * 0.44], [x + s * 1.88, gy, n * 0.44], 0.014, paint(0xd8dcdc), 3); // prettier-ignore
      solids.push(laid.fence(x, -3.6, x + s * 0.2, 3.6, gy + 2.4, 0.2));
    }
    yield;
  }
  // The steps of concrete along the northern side, from the days of the horse races.
  for (let i = 0; i < 7; i += 1) {
    const z = -112 - i * 0.95;
    b.box(20, y(20, -112) - 0.4, z, 84, 0.4 + 0.45 * (i + 1), 0.95, i % 2 === 0 ? paint(0xb9b3a6) : paint(0xaaa497)); // prettier-ignore
  }
  solids.push(laid.solid(-22, -118.2, 62, -111.5, y(20, -112) + 3));
  const body = putUp(host, 'polo-field', b.finish(), at, false);
  body.mesh.rotation.y = at.yawRad;
  return { meshes: [body.mesh], solids };
}

const at2 = (x: number, z: number, yaw: number, doing: Post['doing']): Post => ({ x, z, yaw, doing, when: 'day' }); // prettier-ignore
export const WEST_POSTS: readonly Post[] = Object.freeze([
  at2(-7914, 939, 2.4, 'look'),
  at2(-7911, 971, -2, 'look'),
  at2(-7909.6, 970, -2.2, 'stand'),
  at2(-7932, 961, 0.6, 'look'),
  at2(-7866, 1562, 3.4, 'look'),
  at2(DOCK[0] + 5, DOCK[1] + 0.4, Math.PI * 0.85, 'look'),
  at2(DOCK[0] + 8, DOCK[1] + 1.2, Math.PI * 0.9, 'look'),
  at2(DOCK[0] - 3.4, DOCK[1] + 3, Math.PI, 'sit'),
  at2(DOCK[0] + 9.4, DOCK[1] + 5, Math.PI, 'sit'),
  // A game that is never quite a game, in the middle field.
  ...[[-14, -6], [-4, 5], [6, -10], [15, 7], [24, -3], [-24, 9]].map(([x, z], i): Post => {
    const [wx, wz] = outOf(FIELD, x!, z!);
    return at2(wx, wz, i * 1.1, i % 2 === 0 ? 'stand' : 'look');
  }), // prettier-ignore
]);

const siteFor = (name: string, at: Site, seenM: number, build: ParkSite['build']): ParkSite =>
  Object.freeze({ name, x: at.x, z: at.z, seenM, build });
export const WEST_SITES: readonly ParkSite[] = Object.freeze([
  siteFor('dutch-mill', DUTCH_MILL, 420, (host, { moveTo }) => mill(DUTCH, host, moveTo, true)),
  siteFor('murphy-mill', MURPHY_MILL, 420, (host, { moveTo }) => mill(MURPHY, host, moveTo, false)),
  siteFor('spreckels', YARD, 260, spreckels),
  siteFor('polo', FIELD, 330, polo),
]);
