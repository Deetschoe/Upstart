/**
 * Fort Funston: the lookout on the bluffs, the people who run off the edge of them under a wing,
 * and more dogs than people. Whoever likes may come along under one of the wings.
 */

import { write } from '../missionbay/letters.js';
import { onRun } from '../northshore/kit.js';
import { dogBody } from '../northshore/movers.js';
import { laidFloor, laidPath } from '../park/laid.js';
import { bench, DARK_WOOD, IRON, paint, railing, round, turnBetween, WHITE } from '../park/parts.js'; // prettier-ignore
import { createPuppets, type Body } from '../park/puppets.js';
import type { PlaceBuilder, Paint, Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, facingOut, outlined, strut } from '../sights/shapes.js';
import { createMurmur, playSound, sound } from '../sights/sounds.js';
import { CONCRETE, pillar, picnic, slab, STEEL, under, WOOD, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { buildVisitor, JOINTS } from '../wharf/folk.js';
import { carsAlong } from './cars.js';
import { createFetch } from './fetch.js';
import { glide, LAP_S, onLap, type Flight, type Lap } from './glide.js';
import { alongLine, lively } from './life.js';
import { FUNSTON } from './west-plan.js';

const COST = 20;
const WINGS = 5;
const WING_M = 4.9;
const BOARDS = [paint(0x9d8a70), paint(0xab987c), paint(0x8f7d64)] as const;
const SAILS: readonly (readonly [number, number])[] = [
  [0xe2503a, 0xf2b63c], [0x2f7fb8, 0x8fd0d8], [0x7b4f9a, 0xe58aa8], [0x2f8f6a, 0xe8d84a], [0xf08a2e, 0x34465e],
  [0xd8352a, 0x2f6fa8],
]; // prettier-ignore
type Clothes = readonly [suit: number, helmet: number, skin: number];
const HIM: Clothes = [0x17697a, 0x3b2318, 0xc98f62];
const PILOTS: readonly Clothes[] = [
  [0x34465e, 0xf3f1ea, 0xe8bb96], [0x8c3b2c, 0xf2b63c, 0x74472c], [0x3b6b4a, 0xd8352a, 0xf0cba6],
]; // prettier-ignore

/** Seen from above and from below. */
function sail(b: PlaceBuilder, p: Point, q: Point, r: Point, wears: Paint): void {
  b.triangle(p, q, r, wears);
  b.triangle(r, q, p, wears);
}

/** Its hang point over nought, where the hips of whoever hangs there are, and its nose to +z. */
function wing(b: PlaceBuilder, [main, other]: readonly [number, number]): void {
  const [one, two, tube] = [paint(main), paint(other), paint(0x3a4046)];
  const [nose, tail, top]: Point[] = [[0, 1.35, 1.9], [0, 1.22, -1.2], [0, 2.15, 0.35]]; // prettier-ignore
  for (const s of [1, -1]) {
    const tip: Point = [s * WING_M, 1.62, -1.25];
    const mid: Point = [s * WING_M * 0.5, 1.56, 0.35];
    const back: Point = [s * WING_M * 0.46, 1.36, -0.85];
    sail(b, nose!, mid, back, one);
    sail(b, nose!, back, tail!, WHITE);
    sail(b, mid, tip, back, two);
    strut(b, nose!, tip, 0.06, tube, 3);
    strut(b, [0, 1.3, 0.3], mid, 0.05, tube, 3);
    strut(b, [0, 1.3, 0.55], [s * 0.72, -0.35, 0.72], 0.04, tube, 3);
    strut(b, top!, mid, 0.015, STEEL, 3);
    strut(b, [s * 0.72, -0.35, 0.72], mid, 0.015, STEEL, 3);
  }
  strut(b, nose!, tail!, 0.06, tube, 3);
  strut(b, [0, 1.3, 0.35], top!, 0.04, tube, 3);
  strut(b, [-0.72, -0.35, 0.72], [0.72, -0.35, 0.72], 0.05, tube, 3);
}

/** Lying in the air, head to +z, with the hands on the bar; the legs are for whoever calls this. */
function flyer(b: PlaceBuilder, [suit, helmet, skin]: Clothes): void {
  ball(b, 0, 0, 0.27, [0.21, 0.15, 0.42], paint(suit), 6, 4);
  strut(b, [0, 0.12, 0.3], [0, 1.28, 0.28], 0.03, IRON, 3);
  for (const s of [1, -1]) strut(b, [s * 0.2, 0, 0.55], [s * 0.3, -0.36, 0.7], 0.1, paint(suit), 3);
  ball(b, 0, 0.06, 0.8, [0.12, 0.14, 0.13], paint(helmet), 6, 4);
  ball(b, 0, 0, 0.86, [0.09, 0.08, 0.1], paint(skin), 5, 3);
}
const legs = (b: PlaceBuilder, [suit]: Clothes, s: number): void => {
  strut(b, [s * 0.09, 0, 0.02], [s * 0.09, -0.02, -0.82], 0.15, paint(suit), 4);
  b.box(s * 0.09, -0.12, -0.9, 0.11, 0.24, 0.1, WHITE);
};

const glider = (colours: readonly [number, number], who: readonly Clothes[]): Body => ({
  joints: Array.from({ length: 4 }, () => [0, 0, 0] as const),
  build(b, mark): void {
    const each = (build: (one: Clothes) => void): void => {
      for (const [i, one] of who.entries()) b.at((i - (who.length - 1) / 2) * 0.62, 0, 0, 0, () => { build(one); }); // prettier-ignore
      mark();
    };
    wing(b, colours);
    mark();
    each((one) => {
      flyer(b, one);
    });
    each((one) => {
      legs(b, one, 1);
    });
    each((one) => {
      legs(b, one, -1);
    });
  },
});

/** A dog on its own legs, on a lead when `hand` says where that ends. */
const hound = (hex: number, high: number, hand: Point | null = null): Body => {
  const hips = [[1, 1], [-1, -1], [-1, 1], [1, -1]].map(([x = 0, z = 0]): Point => [x * high * 0.14, high * 0.72, z * high * 0.38]); // prettier-ignore
  return {
    joints: [[0, 0, 0], ...hips],
    build(b, mark): void {
      dogBody(hex, high)(b);
      if (hand !== null) strut(b, [0, high, high * 0.45], hand, 0.018, paint(0xc4392c), 3);
      mark();
      for (const [x, y, z] of hips) {
        b.box(x, 0, z, high * 0.09, y, high * 0.11, paint(hex));
        mark();
      }
    },
  };
};

const sock: Body = {
  joints: [[0, 0, 0]],
  build(b, mark): void {
    for (let i = 0; i < 5; i += 1) strut(b, [0, -i * i * 0.02, i * 0.5], [0, (i + 1) ** 2 * -0.02, (i + 1) * 0.5], 0.52 - i * 0.07, i % 2 ? WHITE : paint(0xf0742e)); // prettier-ignore
    mark();
  },
};
const toy: Body = {
  joints: [[0, 0, 0]],
  build(b, mark): void {
    ball(b, 0, 0.05, 0, [0.055, 0.055, 0.055], paint(0xd4e24a), 6, 4);
    mark();
  },
};

/** Where the five go round her, how high they are, and what they look like. */
const PACK = [
  [-0.75, 1.5, 0.52, 0xd9b27a], [-0.1, 2.1, 0.36, 0xf0ebe0], [0.65, 1.6, 0.58, 0x3a3230], [1.15, 0.8, 0.26, 0x8a5a34],
  [-1.2, 0.5, 0.46, 0xa8794a],
] as const; // prettier-ignore

const [FIRST_DOG, WALKER] = [WINGS + 1, WINGS + 1 + 5] as const;
const [REX, BALL, SOCK] = [WALKER + 1, WALKER + 2, WALKER + 3] as const;

const woof = (): Float32Array =>
  sound('woof', 0.42, () => (t) => {
    const at = t < 0.2 ? t : t - 0.22;
    if (at < 0) return 0;
    const f = 420 - at * 1100;
    return Math.tanh(3 * Math.sin(t * f * 6) + Math.sin(t * f * 17)) * Math.exp(-at * 22) * 0.6;
  });

/** Boards that go up and down with the dune, to a lookout with eight sides. */
function lookout(site: Site, floorY: number): Point[] {
  const { b, ground, solids } = site;
  const [dx, dz] = FUNSTON.deck;
  const walk = alongLine(FUNSTON.boardwalk, false);
  const at = { x: 0, z: 0, yaw: 0 };
  const tops: Point[] = [];
  for (let s = 0.3, i = 0; s < walk.long; s += 0.62, i += 1) {
    walk.at(s, at);
    const near = Math.max(0, 1 - (walk.long - s) / 6);
    const y = ground(at.x, at.z);
    const top = y + 0.1 + (floorY - y - 0.1) * near;
    if (i % 4 === 0) tops.push([at.x, top, at.z]);
    b.at(at.x, top - 0.09, at.z, at.yaw, () => {
      b.box(0, 0, 0, 2.1, 0.09, 0.57, BOARDS[(i * 7) % 3]!);
    });
  }
  const corners: (readonly [number, number])[] = [];
  round(8, 4.4, (x, z) => corners.push([dx + x, dz + z]), 0.5);
  for (let i = 0; i < 14; i += 1) {
    const z = -4.06 + (i + 0.5) * 0.58;
    const half = Math.min(4.06, 5.75 - Math.abs(z)) - 0.02;
    b.box(dx, floorY - 0.1, dz + z, half * 2, 0.1, 0.55, BOARDS[(i * 5) % 3]!);
  }
  corners.forEach(([x, z], i) => {
    const low = ground(x, z) - 0.3;
    b.box(x, low, z, 0.2, floorY + 1.05 - low, 0.2, DARK_WOOD);
    // Open to the boardwalk.
    if (i === 1) return;
    const [nx, nz] = corners[(i + 1) % 8]!;
    railing(b, [[x, floorY, z], [nx, floorY, nz]], 1, WOOD, 1.7); // prettier-ignore
    const [ox, oz] = [((x + nx) / 2 - dx) * 0.05, ((z + nz) / 2 - dz) * 0.05];
    const wall = [[x, z], [nx, nz], [nx + ox, nz + oz], [x + ox, z + oz]] as const; // prettier-ignore
    solids.push(outlined(facingOut(wall), floorY + 1.1));
  });
  bench(b, dx + 0.6, floorY, dz - 2.6, -Math.PI / 2 - 0.5);
  bench(b, dx + 0.6, floorY, dz + 2.6, -Math.PI / 2 + 0.5);
  return [...tops, [dx + 4, floorY, dz]];
}

/** What the soldiers left: a gate into the dune, painted over by everybody since. */
function battery(site: Site, x: number, z: number, yaw: number): void {
  const { b, ground } = site;
  const y = Math.min(ground(x - 3, z), ground(x + 3, z), ground(x, z)) - 0.3;
  const [grey, dark, turf] = [CONCRETE, paint(0x23272a), paint(0x6b7f45)];
  b.at(x, y, z, yaw, () => {
    b.box(-3.1, 0, 0, 3, 4, 1.2, grey);
    b.box(3.1, 0, 0, 3, 4, 1.2, grey);
    b.box(0, 3, 0, 9.4, 1.3, 1.5, grey);
    b.box(0, 0, -0.5, 3.4, 3.1, 0.2, dark);
    for (let i = 0; i < 6; i += 1) b.box(-1.2 + i * 0.48, 0.3, 0.1, 0.06, 2.7, 0.06, IRON);
    // Turf over the top of it and down its sides.
    const dome: Point[] = [[-7.5, 0, -1], [-4.6, 4.1, -0.6], [4.6, 4.1, -0.6], [7.5, 0, -1]]; // prettier-ignore
    const rear: Point[] = [[-7, 0, -9], [-3, 2.6, -7], [3, 2.6, -7], [7, 0, -9]]; // prettier-ignore
    for (let i = 0; i < 3; i += 1) b.quad(dome[i]!, dome[i + 1]!, rear[i + 1]!, rear[i]!, turf);
    b.quad([3, 2.6, -7], [-3, 2.6, -7], [-8, -0.6, -10.5], [8, -0.6, -10.5], turf);
    for (const s of [0, 2] as const) b.quad([dome[s]![0], 0, -0.7], [dome[s + 1]![0], 0, -0.7], [dome[s + 1]![0], dome[s + 1]![1], -0.6], [dome[s]![0], dome[s]![1], -0.7], grey); // prettier-ignore
    b.at(-3.05, 1.1, 0.62, 0, () => {
      write(b, 'SURF', 0.9, paint(0xe0457a), 0.2);
    });
    b.at(3.05, 1.5, 0.62, 0, () => {
      write(b, 'NO', 0.8, paint(0x2f8fc0), 0.18);
      b.at(0, -0.95, 0, 0, () => {
        write(b, 'PARKING', 0.42, paint(0xf2c23c), 0.1);
      });
    });
  });
  slab(site, [x, z], yaw, 9.4, 1.6, 4);
}

/** Low mats of ice plant, which nobody planted and nobody gets rid of. */
function icePlant(site: Site, roll: () => number): void {
  const { b, ground } = site;
  const [lx, lz] = FUNSTON.launch;
  const [dx, dz] = FUNSTON.deck;
  const [leaf, red] = [paint(0x6d8f4a), paint(0x93663f)];
  for (let i = 0; i < 70; i += 1) {
    const mz = 7085 + roll() * 175;
    const mx = -7432 + (mz - 7085) * 0.27 + roll() * 34;
    const wears = roll() < 0.3 ? red : leaf;
    // A mat is a handful of low cushions that have grown into one another.
    for (let k = 0; k < 5; k += 1) {
      const [x, z] = [mx + (roll() - 0.5) * 2.4, mz + (roll() - 0.5) * 2.4];
      const y = ground(x, z);
      const isLaunch = Math.abs(z - lz) < 6 && x > lx - 22;
      if (y < 50 || isLaunch || Math.hypot(x - dx, z - dz) < 6) continue;
      const r = 0.35 + roll() * 0.5;
      b.tin(x, y - 0.1, z, r, r * 0.55, 0.2, wears, { sides: 6 });
      const petals = paint(i % 3 ? 0xe26aa8 : 0xf0d860);
      if (k < 3) ball(b, x + r * 0.2, y + 0.1, z, [0.05, 0.03, 0.05], petals, 4, 2);
    }
  }
}

export function* funston(site: Site, { host, bring }: SquareTools): Building<SquareLife> {
  const { b, ground } = site;
  const roll = dice(1917);
  const [dx, dz] = FUNSTON.deck;
  const floorY = under(ground, dx, dz, 4.2)[1] + 0.12;
  const boards = lookout(site, floorY);
  yield;
  const [lx, lz] = FUNSTON.launch;
  laidFloor(b, ground, [lx - 14, lz - 4, lx + 5, lz + 4], 1.6, () => paint(0x5f7f46), 0.03);
  laidPath(b, ground, [FUNSTON.field, [-7370, 7155], [-7376, 7158], [lx + 4, lz]], 1.5, paint(0xb39a6c), 0.05); // prettier-ignore
  const [px, pz] = [lx + 4, lz + 8];
  b.tin(px, ground(px, pz) - 0.2, pz, 0.07, 0.05, 5.4, WHITE, { sides: 6 });
  pillar(site, [px, pz], 0.15, 4);
  // Said once, in wood.
  const [sx, sz] = [lx + 7, lz - 5.4];
  b.at(sx, ground(sx, sz), sz, Math.PI / 2, () => {
    for (const x of [-1.5, 1.5]) b.box(x, -0.2, 0, 0.12, 2, 0.12, DARK_WOOD);
    b.box(0, 0.75, 0, 3.4, 1.05, 0.08, paint(0x6b4a2c));
    for (const [text, high, up] of [['NO RUNNING JUMPS', 0.24, 1.35], ['WITHOUT A WING', 0.24, 0.95]] as const) b.at(0, up, 0.05, 0, () => { write(b, text, high, paint(0xf2e2b8)); }); // prettier-ignore
  });
  slab(site, [sx, sz], Math.PI / 2, 3.4, 0.3, 2);
  yield;
  // Along the two long sides of the car park.
  carsAlong(site, [-7338, 7139], [-7222, 7050.7]);
  carsAlong(site, [-7320, 7187.2], [-7196, 7093.4], 0.45);
  yield;
  battery(site, -7352, 7098, -Math.PI / 2 - 0.5);
  icePlant(site, roll);
  yield;
  picnic(site, [-7361, 7181], 0.4);
  // Wings that are being put together, or are waiting for more wind than this.
  for (const [i, [x, z, yaw]] of (
    [
      [-7369, 7139, -1.2],
      [-7377, 7134, -1.8],
    ] as const
  ).entries()) {
    b.at(x, ground(x, z) + 0.45, z, yaw, () => {
      wing(b, SAILS[(i + 2) % 5]!);
    });
    pillar(site, [x, z], 0.8, 2);
  }
  // Logs on a cable: the way down to the beach, and the only one with a view.
  for (let i = 0; i < 46; i += 1) {
    const [x, z] = [-7404 - i * 1.62, 7204 + Math.sin(i * 0.3) * 1.2];
    b.at(x, ground(x, z) - 0.05, z, 0, () => {
      b.box(0, 0, 0, 0.22, 0.2, 1.7, BOARDS[i % 3]!);
    });
  }
  yield;
  const dogs = PACK.map(([x, z, high, hex]) => hound(hex, high, [-x + 0.3, 1, -z + 0.2]));
  const puppets = createPuppets(host, 'funston', [
    ...Array.from({ length: WINGS }, (_, i) => glider(SAILS[i]!, [PILOTS[i % 3]!])),
    glider(SAILS[5]!, [PILOTS[0]!, HIM]),
    ...dogs,
    {
      joints: JOINTS.map(([x, y]) => [x, y, 0] as const),
      build: (into, mark) => void buildVisitor(into, roll, { size: 1, hasPhone: false, isSeated: false }, mark), // prettier-ignore
    },
    hound(0xe3b04b, 0.56),
    toy,
    sock,
  ]);
  bring(puppets.mesh, 'the wings and the dogs of Fort Funston');
  yield;

  const lap: Lap = { doing: 'stands', x: 0, y: 0, z: 0, yaw: 0, bank: 0, climb: 0 };
  const at: Flight = { x: 0, y: 0, z: 0, yaw: 0, mps: 0, climb: 0, bank: 0 };
  const wind = createMurmur(host.mixer, [['flyWind', 0.4]]);
  const rex = createFetch(FUNSTON.dog);
  const leads = alongLine(FUNSTON.dogs, false);
  const on = { x: 0, z: 0, yaw: 0 };
  let herYaw = 0;
  let isFlying = false;
  let airS = 0;
  let moveS = 0;
  let throws = 0;

  function pose(
    i: number,
    it: Readonly<Lap | Flight>,
    y: number,
    upright: number,
    stride: number,
  ): void {
    // prettier-ignore
    const one = puppets.all[i]!;
    Object.assign(one, { x: it.x, y, z: it.z, yaw: it.yaw, tilt: it.bank, lean: -it.climb * 0.07 });
    one.swing[0] = upright * 0.12;
    one.swing[1] = upright * 1.45;
    one.swing[2] = upright * 1.57 + stride;
    one.swing[3] = upright * 1.57 - stride;
    puppets.pose(i);
  }
  function trot(i: number, x: number, z: number, yaw: number, mps: number, t: number): void {
    const one = puppets.all[i]!;
    const step = Math.sin(t * (mps > 4 ? 19 : 11) + i * 1.7) * Math.min(0.85, mps * 0.35);
    Object.assign(one, { x, z, yaw, y: ground(x, z) + Math.abs(step) * 0.07 });
    one.swing[1] = one.swing[2] = step;
    one.swing[3] = one.swing[4] = -step;
    puppets.pose(i);
  }

  /** Back on the ground, wherever that is. */
  function land(x: number, z: number, says: string): void {
    isFlying = false;
    wind.stop();
    puppets.hide(WINGS);
    host.movePlayer({ x, z, headingRad: at.yaw, lookRad: at.yaw }, ground(x, z));
    host.mixer.cue('flyLand', { strength: 0.8 });
    host.haptics.play('menuConfirm');
    host.note(says);
  }
  const clock = (): string => `${Math.floor(airS / 60)}:${String(Math.floor(airS % 60)).padStart(2, '0')} in the air`; // prettier-ignore
  const goDown: Spot = {
    prompt: 'to land',
    run: () => {
      land(FUNSTON.field[0], FUNSTON.field[1], clock());
    },
  };
  const goUp: Spot = {
    prompt: `to fly along, $${COST}`,
    run: () => {
      if (!host.wallet.spend(COST)) {
        host.mixer.cue('refused');
        host.note('Gravity is free. The wing is not');
        return;
      }
      Object.assign(at, { x: lx - 15, y: ground(lx - 15, lz) + 1.6, z: lz, yaw: -Math.PI / 2, mps: 9, climb: 1.2, bank: 0 }); // prettier-ignore
      [isFlying, airS, moveS] = [true, 0, 0];
      host.mixer.cue('coinsOut');
      host.mixer.cue('flyStart', { delayS: 0.2 });
      wind.start();
    },
  };
  const fling: Spot = {
    prompt: 'to throw',
    run: () => {
      const { x, z } = rex.ball;
      const yaw = Math.atan2(rex.dog.x - x, rex.dog.z - z) + (roll() - 0.5) * 1.6;
      // Never off the bluffs: he would go after it.
      let [far, toward] = [15 + roll() * 6, yaw];
      for (let i = 0; i < 12 && ground(x + Math.sin(toward) * (far + 5), z + Math.cos(toward) * (far + 5)) < 53.5; i += 1) [far, toward] = [far * 0.93, toward + 0.6]; // prettier-ignore
      rex.throwTo([x, z], [x + Math.sin(toward) * far, z + Math.cos(toward) * far]);
      throws += 1;
      host.mixer.cue('swing', { strength: 0.6 });
      playSound(host.mixer, woof(), 0.22);
    },
  };

  return lively({
    get inSeat() {
      return isFlying;
    },
    landAt: (x, z, who) => {
      const [ex, ez] = [Math.abs(x - dx), Math.abs(z - dz)];
      return ex < 4.1 && ez < 4.1 && ex + ez < 5.8 && who.y > floorY - 1
        ? floorY
        : onRun(boards, 1.05, x, z);
    },
    step(now): void {
      const t = now.elapsedS;
      for (let i = 0; i < WINGS; i += 1) {
        onLap(t + (i * LAP_S) / WINGS, i * 5, lap);
        if (now.night) {
          puppets.hide(i);
          continue;
        }
        const isUp = lap.doing === 'flies';
        const y = isUp ? lap.y + 1 : ground(lap.x, lap.z) + 1.02;
        const stride = lap.doing === 'runs' ? Math.sin(t * 15) * 0.8 : lap.doing === 'walks' ? Math.sin(t * 6 + i) * 0.4 : 0; // prettier-ignore
        // He lies down in it once he is off the ground, and stands up again to come in.
        const flat = isUp ? Math.min(1, Math.max(0, (lap.y - 55) / 5)) : 0;
        pose(i, lap, y, 1 - flat, stride);
      }
      // She goes to the end of the path and back, and the five go with her.
      const way = (t * 1.15) % (leads.long * 2);
      const isBack = way > leads.long;
      leads.at(isBack ? leads.long * 2 - way : way, on);
      if (now.night) for (let i = FIRST_DOG; i <= WALKER; i += 1) puppets.hide(i);
      else {
        herYaw += turnBetween(herYaw, on.yaw + (isBack ? Math.PI : 0)) * (1 - Math.exp(-now.deltaS * 2)); // prettier-ignore
        const [s, c] = [Math.sin(herYaw), Math.cos(herYaw)];
        PACK.forEach(([x, z], i) => {
          trot(FIRST_DOG + i, on.x + x * c + z * s, on.z - x * s + z * c, herYaw, 1.4, t);
        });
        const her = puppets.all[WALKER]!;
        const step = Math.sin(t * 5.4) * 0.42;
        Object.assign(her, { x: on.x, z: on.z, y: ground(on.x, on.z), yaw: herYaw, lean: -0.08 });
        her.swing.set([0, 0, 0.75, 0.75, step, -step]);
        puppets.pose(WALKER);
      }
      const { dog, ball: his } = rex;
      if (rex.step(now.deltaS, now.x, now.z)) {
        playSound(host.mixer, woof(), 0.3);
        if (throws % 4 === 0) host.note('That is a different ball');
      }
      if (rex.doing === 'waits' && Math.hypot(now.x - dog.x, now.z - dog.z) < 9)
        dog.yaw += turnBetween(dog.yaw, Math.atan2(now.x - dog.x, now.z - dog.z)) * Math.min(1, now.deltaS * 5); // prettier-ignore
      trot(REX, dog.x, dog.z, dog.yaw, dog.mps, t);
      Object.assign(puppets.all[BALL]!, { x: his.x, z: his.z, y: ground(his.x, his.z) + his.up });
      puppets.pose(BALL);
      Object.assign(puppets.all[SOCK]!, { x: px, y: ground(px, pz) + 5.05, z: pz, yaw: Math.PI / 2 + Math.sin(t * 0.7) * 0.22, lean: 0.12 + Math.sin(t * 2.9) * 0.07 }); // prettier-ignore
      puppets.pose(SOCK);
      if (isFlying) {
        airS += now.deltaS;
        glide(at, now.deltaS, now.steerX, now.steerZ);
        const floor = Math.max(0, ground(at.x, at.z));
        pose(WINGS, at, at.y, 0, 0);
        const [s, c] = [Math.sin(at.yaw), Math.cos(at.yaw)];
        const eye = Math.max(floor + 1.2, at.y + 3.4);
        now.camera.position.set(at.x - s * 11.5, Math.max(eye, ground(at.x - s * 11.5, at.z - c * 11.5) + 1), at.z - c * 11.5); // prettier-ignore
        now.camera.lookAt(at.x + s * 9, at.y - 0.4 + at.climb * 0.5, at.z + c * 9);
        now.camera.rotateZ(at.bank * 0.35);
        moveS -= now.deltaS;
        if (at.y - 1 <= floor) {
          // Whoever comes down in the sea wades out of it.
          let x = at.x;
          while (ground(x, at.z) < 1.5 && x < at.x + 400) x += 2;
          land(x, at.z, floor < 1.5 ? 'Wet feet. It counts' : clock());
        } else if (moveS <= 0) {
          moveS = 0.4;
          host.movePlayer({ x: at.x, z: at.z, headingRad: at.yaw }, at.y - 1);
        }
      }
      puppets.send();
    },
    offer(now): Spot | null {
      if (isFlying) return airS > 3 ? goDown : null;
      if (!now.onFoot) return null;
      if (!now.night && Math.abs(now.z - lz) < 5 && now.x > lx - 14 && now.x < lx + 6) return goUp;
      const { x, z } = rex.ball;
      return rex.doing === 'waits' && Math.hypot(now.x - x, now.z - z) < 2.6 ? fling : null;
    },
    leave(): void {
      if (isFlying) land(FUNSTON.field[0], FUNSTON.field[1], clock());
    },
  });
}
