/** Blue Heron Lake: the boathouse and its boats, the falls, and the pavilion with the jade roof. */

import { type Paint, type Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, layOut, solid, strut } from '../sights/shapes.js';
import { createMurmur } from '../sights/sounds.js';
import type { Blocker } from '../world/blockers.js';
import { createBoats, hull } from './boats.js';
import type { Post, Trail } from './folk.js';
import { follow, lookedAt } from './helm.js';
import { laidSheet } from './laid.js';
import { BOATHOUSE, FALLS, LAKE_Y, outOf, PAVILION, type Site, type Spot2 } from './park-plan.js';
import {
  parkBuilder,
  DARK_WOOD,
  ease,
  LAMP,
  lampPost,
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
import { shrub } from './plants.js';
import { boulder } from './rocks.js';
import { createSpray, type Jet } from './spray.js';

const RED = paint(0xb8322a);
const JADE = [0x4f9a86, 0x5aa892, 0x478c7a].map(paint);
const BOARD = paint(0xa98d68);
const BOAT_COST = 5;
/** Where the pier ends, on the axes of the boathouse: the lake is to the south of it. */
const PIER = Object.freeze({ x0: 13, x1: 32, z0: 11.5, z1: 17.5 });
const QUAY = Object.freeze({ x0: -24, x1: 13, z0: 11.5, z1: 15 });
const PIER_Y = LAKE_Y + 0.42;

function* boathouse(host: WorldHost): Building<ParkPlace> {
  const at = BOATHOUSE;
  const laid = layOut(at, at.yawRad);
  const roll = dice(55);
  const b = parkBuilder();
  const ground = (x: number, z: number): number => host.groundAt(...laid.out(x, z)) - at.y;
  const base = Math.min(ground(-14, -5), ground(14, -5), ground(-14, 5), ground(14, 5));
  const floor = Math.max(ground(-14, 5), ground(14, 5), ground(0, 5)) + 0.06;
  // A long low house under a deep roof, its counter to the lake.
  const [green, cream] = [paint(0x4d6a55), paint(0xe9e2cd)];
  b.box(0, base - 0.4, 0, 29, floor - base + 0.4, 10.4, PALE_STONE);
  b.box(0, floor, -0.6, 28, 3.1, 8.6, cream);
  b.box(0, floor, -0.6, 28.1, 0.8, 8.7, green);
  for (let i = -6; i <= 6; i += 1) {
    if (Math.abs(i) === 1 || i === 0) continue;
    b.box(i * 2.1, floor + 1, 3.72, 1.6, 1.5, 0.06, paint(0x33505a));
    b.box(i * 2.1, floor + 1.74, 3.76, 1.6, 0.06, 0.04, WHITE);
    b.box(i * 2.1, floor + 1, 3.76, 0.06, 1.5, 0.04, WHITE);
  }
  b.box(0, floor, 3.75, 6, 1.05, 0.5, WOOD);
  b.box(0, floor + 1.05, 3.8, 6.3, 0.07, 0.8, WHITE);
  b.shining(() => {
    b.box(0, floor + 1.15, 3.7, 5.8, 1.35, 0.06, paint(0xf7dfae));
  });
  for (let i = 0; i < 5; i += 1) b.box(-2.3 + i * 1.15, floor + 2.55, 4.05, 1.15, 0.05, 1, i % 2 === 0 ? RED : WHITE); // prettier-ignore
  for (let i = -6; i <= 6; i += 2) b.box(i * 2.3, floor, 4.9, 0.18, 3.1, 0.18, green);
  const [hw, hd, e, r] = [15.6, 6.4, floor + 3.05, floor + 5.4];
  const roof = paint(0x5c5148);
  const ridge = hw - 6;
  b.quad([-hw, e, hd], [hw, e, hd], [ridge, r, -0.4], [-ridge, r, -0.4], roof);
  b.quad([hw, e, -hd], [-hw, e, -hd], [-ridge, r, -0.4], [ridge, r, -0.4], paint(0x51473f));
  b.triangle([hw, e, hd], [hw, e, -hd], [ridge, r, -0.4], roof);
  b.triangle([-hw, e, -hd], [-hw, e, hd], [-ridge, r, -0.4], roof);
  b.quad([hw, e - 0.02, hd], [-hw, e - 0.02, hd], [-hw, e - 0.02, -hd], [hw, e - 0.02, -hd], cream); // prettier-ignore
  yield;
  // Tables outside, under umbrellas.
  const tables: readonly Spot2[] = [
    [-9, 8],
    [-4, 8.4],
    [4, 8.2],
    [9.5, 8],
  ];
  for (const [i, [x, z]] of tables.entries()) {
    const y = ground(x, z);
    b.tin(x, y, z, 0.06, 0.06, 2.4, DARK_WOOD, { sides: 5 });
    b.tin(x, y + 0.7, z, 0.6, 0.6, 0.06, WHITE, { sides: 9 });
    b.tin(x, y + 2.1, z, 1.35, 0.06, 0.5, i % 2 === 0 ? green : cream, { sides: 8, under: cream });
    for (const s of [1, -1]) b.box(x + s * 0.95, y, z, 0.4, 0.45, 0.9, WOOD);
  }
  yield;
  const py = PIER_Y - at.y;
  /** Where a board begins: at the bank, however far back that is, so that no water shows between. */
  const bankOf = (x: number, z0: number): number => {
    let z = z0;
    while (z > z0 - 4 && ground(x, z) < py + 0.02) z -= 0.25;
    return z;
  };
  const decks = [PIER, QUAY].map(({ x0, x1, z0, z1 }) => {
    const wide = Math.round((x1 - x0) / 1.05);
    const starts = Array.from({ length: wide }, (_, i) => bankOf(x0 + ((i + 0.5) / wide) * (x1 - x0), z0)); // prettier-ignore
    return { x0, x1, z1, wide, starts };
  });
  for (const { x0, x1, z1, wide, starts } of decks) {
    // What the boards lie on: it is dark between them, and not the blue of the lake.
    const from = Math.max(...starts);
    b.quad([x0, py - 0.12, z1], [x1, py - 0.12, z1], [x1, py - 0.12, from], [x0, py - 0.12, from], DARK_WOOD); // prettier-ignore
    for (const [i, z0] of starts.entries()) {
      const x = x0 + ((i + 0.5) / wide) * (x1 - x0);
      b.box(x, py - 0.14, (z0 + z1) / 2, ((x1 - x0) / wide) * 0.96, 0.14, z1 - z0, i % 3 === 0 ? BOARD : i % 3 === 1 ? paint(0x9c805c) : paint(0xb39870)); // prettier-ignore
      if (i % 3 === 0) b.tin(x, py - 2, z1 - 0.2, 0.12, 0.12, 2.35, DARK_WOOD, { sides: 6 });
    }
  }
  const rail: Point[] = [
    [QUAY.x0, py, QUAY.z1],
    [PIER.x0, py, QUAY.z1],
  ];
  railing(b, rail, 0.95, WHITE, 2);
  for (const x of [-20, -8, 4, 14, 30]) lampPost(b, x, py, x > 13 ? PIER.z0 + 0.3 : QUAY.z0 + 0.3, 3); // prettier-ignore
  // Those that are not out, side by side with their bows to the pier.
  const hulls = [0xd0342c, 0xf3f1ea, 0x2f78b8, 0xd0342c, 0xe8b23a, 0xf3f1ea];
  for (const [i, hex] of hulls.entries()) b.at(PIER.x0 + 2 + i * 2.6, LAKE_Y - at.y, PIER.z1 + 1.9, Math.PI + (roll() - 0.5) * 0.12, () => { hull(b, hex); }); // prettier-ignore
  yield;
  const body = putUp(host, 'boathouse', b.finish(), at);
  body.mesh.rotation.y = at.yawRad;
  yield;
  const boats = createBoats(host);
  const solids: Blocker[] = [
    laid.solid(-14, -4.9, 14, 3.75, floor + 5),
    laid.solid(-3.1, 3.7, 3.1, 4.1, floor + 1.1),
    laid.fence(QUAY.x0, QUAY.z1, PIER.x0, QUAY.z1, py + 1, 0.14),
    ...tables.map(([x, z]) => laid.solid(x - 0.6, z - 0.6, x + 0.6, z + 0.6, ground(x, z) + 0.8)),
  ];
  const lap = createMurmur(host.mixer, [['ambWater', 0.35]]);
  let glow = 1;
  let moveS = 0;
  let isSeated = false;
  let splashS = 0;
  const [px, pz] = laid.out((PIER.x0 + PIER.x1) / 2, (PIER.z0 + PIER.z1) / 2);
  const ashore = (): void => {
    if (!isSeated) return;
    isSeated = false;
    boats.land();
    lap.stop();
  };
  const bring: Spot = {
    prompt: 'to bring it back',
    run: () => {
      ashore();
      host.mixer.cue('stepWood', { strength: 0.8 });
      host.movePlayer({ x: px, z: pz, headingRad: at.yawRad, lookRad: at.yawRad }, PIER_Y);
    },
  };
  const take: Spot = {
    prompt: `to take out a pedal boat, $${BOAT_COST}`,
    run: () => {
      if (!host.wallet.spend(BOAT_COST)) {
        host.note(`A boat is $${BOAT_COST}`);
        return;
      }
      const [x, z] = laid.out(26, PIER.z1 + 7);
      boats.launch(x, z, at.yawRad);
      isSeated = true;
      host.mixer.cue('splash', { strength: 0.4 });
      lap.start();
      host.movePlayer({ x, z, headingRad: at.yawRad, lookRad: at.yawRad }, LAKE_Y);
    },
  };
  return {
    meshes: [body.mesh, boats.puppets.mesh],
    solids,
    surface: 'pavement',
    get inSeat() {
      return isSeated;
    },
    leave: ashore,
    landAt(x, z, y): number | null {
      const [lx, lz] = laid.into(x, z);
      for (const { x0, x1, z1, wide, starts } of decks) {
        const z0 = starts[Math.floor(((lx - x0) / (x1 - x0)) * wide)];
        if (z0 !== undefined && lz > z0 && lz < z1 && y > PIER_Y - 1.6) return PIER_Y;
      }
      return Math.abs(lx) < 14.5 && lz > 3.5 && lz < 5.2 ? at.y + floor : null;
    },
    step(now): void {
      glow = ease(glow, now.night ? now.boost : 1.15, 2, now.deltaS);
      body.light(glow);
      boats.step(now, lookedAt(now));
      if (!isSeated) return;
      const { x, z, yaw, mps } = boats.at;
      follow(now, boats.at, LAKE_Y, 6.2, 2.9);
      splashS -= now.deltaS * (0.4 + mps);
      if (splashS <= 0) {
        splashS = 2.3;
        host.mixer.cue('wade', { strength: 0.22, rate: 1.1 });
      }
      moveS -= now.deltaS;
      if (moveS > 0) return;
      // The city is fetched round him, so he goes along, if not with every frame.
      moveS = 0.5;
      host.movePlayer({ x, z, headingRad: yaw }, LAKE_Y);
    },
    offer(now): Spot | null {
      if (isSeated) return bring;
      if (!now.onFoot || now.night) return null;
      const [x, z] = laid.into(now.x, now.z);
      return x > PIER.x0 - 1 && x < PIER.x1 && z > PIER.z0 - 1 && z < PIER.z1 + 1 ? take : null;
    },
  };
}

/** Eight sides of white stone, eight red columns, and a roof of jade tiles with its corners up. */
function* pavilion(host: WorldHost): Building<ParkPlace> {
  const at = PAVILION;
  const laid = layOut(at, at.yawRad);
  const b = parkBuilder();
  const [R, up] = [4.7, 0.55];
  const corner = (i: number, r: number, y: number): Point => {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const ring = (r: number, y0: number, r1: number, y1: number, wears: Paint): void => {
    for (let i = 0; i < 8; i += 1) b.quad(corner(i, r, y0), corner(i + 1, r, y0), corner(i + 1, r1, y1), corner(i, r1, y1), wears); // prettier-ignore
  };
  ring(R + 0.2, -2.4, R + 0.2, up, PALE_STONE);
  ring(R + 0.2, up, 0, up, paint(0xcabfa8));
  yield;
  for (let i = 0; i < 8; i += 1) {
    const [x, , z] = corner(i, R - 0.5, 0);
    b.tin(x, up, z, 0.26, 0.22, 0.25, PALE_STONE, { sides: 8 });
    b.tin(x, up + 0.25, z, 0.17, 0.16, 2.95, RED, { sides: 8, top: null });
    const [nx, , nz] = corner(i + 1, R - 0.5, 0);
    for (const y of [2.85, 3.3]) strut(b, [x, up + y, z], [nx, up + y, nz], y > 3 ? 0.3 : 0.12, y > 3 ? JADE[0]! : RED); // prettier-ignore
    for (let k = 1; k < 5; k += 1) {
      const t = k / 5;
      const [mx, mz] = [x + (nx - x) * t, z + (nz - z) * t];
      strut(b, [mx, up + 2.85, mz], [mx, up + 3.2, mz], 0.08, k % 2 === 0 ? LAMP : RED, 3);
    }
    // The balustrade, open to the path at the back and to the water.
    if (i === 3 || i === 7) continue;
    const [p, q] = [corner(i, R, up), corner(i + 1, R, up)];
    strut(b, [p[0], up + 0.95, p[2]], [q[0], up + 0.95, q[2]], 0.18, WHITE);
    for (let k = 0; k < 6; k += 1) {
      const t = (k + 0.5) / 6;
      b.tin(p[0] + (q[0] - p[0]) * t, up, p[2] + (q[2] - p[2]) * t, 0.13, 0.11, 0.95, WHITE, { sides: 5, top: null }); // prettier-ignore
    }
    b.box(p[0], up, p[2], 0.32, 1.25, 0.32, WHITE);
  }
  yield;
  // The roof hangs between its ribs, which end in curls.
  const eave = up + 3.35;
  const profile: readonly Spot2[] = [
    [5.9, 0],
    [4.3, 0.55],
    [2.7, 1.35],
    [1.2, 2.5],
    [0.3, 3.5],
  ];
  for (let k = 0; k + 1 < profile.length; k += 1) {
    const [[r0, y0], [r1, y1]] = [profile[k]!, profile[k + 1]!];
    for (let i = 0; i < 8; i += 1) {
      const [p, q, s, t] = [corner(i, r0, eave + y0 + (k === 0 ? 0.45 : 0)), corner(i + 1, r0, eave + y0 + (k === 0 ? 0.45 : 0)), corner(i + 1, r1, eave + y1), corner(i, r1, eave + y1)]; // prettier-ignore
      const mix = (from: Point, to: Point, u: number, dip: number): Point => [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u - dip, from[2] + (to[2] - from[2]) * u]; // prettier-ignore
      const strips = 6;
      for (let n = 0; n < strips; n += 1) {
        const [u, v] = [n / strips, (n + 1) / strips];
        const dip = (w: number): number => (k === 0 ? 0.45 * (1 - (w * 2 - 1) ** 4) : 0);
        b.quad(mix(p, q, u, dip(u)), mix(p, q, v, dip(v)), mix(t, s, v, 0), mix(t, s, u, 0), JADE[n % 2 === 0 ? 0 : 1]!); // prettier-ignore
        if (k === 0) b.triangle(mix(p, q, v, dip(v)), mix(p, q, u, dip(u)), [0, eave + 0.3, 0], RED); // prettier-ignore
      }
      strut(b, p, t, 0.17, JADE[2]!, 4);
    }
  }
  b.tin(0, eave + 3.4, 0, 0.34, 0.18, 0.5, JADE[2]!, { sides: 8 });
  ball(b, 0, eave + 4.2, 0, [0.3, 0.38, 0.3], JADE[1]!, 8, 5);
  b.tin(0, eave + 4.5, 0, 0.1, 0.01, 0.8, JADE[2]!, { sides: 6 });
  b.shining(() => {
    ball(b, 0, up + 2.7, 0, [0.26, 0.34, 0.26], LAMP, 8, 5);
  });
  b.tin(0, up, 0, 0.3, 0.22, 0.7, PALE_STONE, { sides: 8 });
  b.tin(0, up + 0.7, 0, 0.85, 0.85, 0.1, PALE_STONE, { sides: 10 });
  round(4, 1.55, (x, z) => { b.tin(x, up, z, 0.24, 0.27, 0.45, PALE_STONE, { sides: 8 }); }); // prettier-ignore
  // Reeds and yellow irises at the water.
  const roll = dice(8);
  for (let i = 0; i < 70; i += 1) {
    const a = roll() * Math.PI * 2;
    const r = 5.6 + roll() * 3.4;
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    const y = host.groundAt(...laid.out(x, z)) - at.y;
    if (Math.abs(x) < 2.2 && z < 0) continue;
    strut(b, [x, y, z], [x + (roll() - 0.5) * 0.5, y + 0.9 + roll() * 0.6, z + (roll() - 0.5) * 0.5], 0.09, i % 3 === 0 ? paint(0x7f9a48) : paint(0x5c8040), 3); // prettier-ignore
    if (i % 5 === 0) ball(b, x, y + 1.1, z, [0.11, 0.1, 0.11], paint(0xf0c83a), 5, 3);
  }
  const body = putUp(host, 'pavilion', b.finish(), at);
  body.mesh.rotation.y = at.yawRad;
  let glow = 1;
  const rails = Array.from({ length: 8 }, (_, i) => i)
    .filter((i) => i !== 3 && i !== 7)
    .map((i) => {
      const [p, q] = [corner(i, R, 0), corner(i + 1, R, 0)];
      return laid.fence(p[0], p[2], q[0], q[2], up + 1, 0.2);
    });
  return {
    meshes: [body.mesh],
    solids: [...rails, solid(at, 0, 0, 1.5, 1.5, up + 0.8)],
    surface: 'pavement',
    landAt(x, z, y): number | null {
      const away = Math.hypot(x - at.x, z - at.z);
      if (away > R + 1.2 || y < at.y - 1.3) return null;
      // Two steps up to it, all round.
      return at.y + (away < R ? up : up * 0.5);
    },
    step(now): void {
      glow = ease(glow, now.night ? now.boost : 1.2, 2, now.deltaS);
      body.light(glow);
    },
  };
}

const ROCKS = [0xa49a86, 0x938874, 0xb3a893, 0x867b69, 0xbdb29c].map(paint);
const FALL = [0xf4fafa, 0xd4e8ec, 0xe6f2f4, 0xbfdde4].map(paint);

function* falls(host: WorldHost): Building<ParkPlace> {
  const at = FALLS;
  const laid = layOut(at, at.yawRad);
  const roll = dice(1894);
  const b = parkBuilder();
  const ground = (x: number, z: number): number => host.groundAt(...laid.out(x, z)) - at.y;
  const shade = (): readonly [Paint, Paint] => {
    const i = Math.floor(roll() * ROCKS.length);
    return [ROCKS[i]!, ROCKS[(i + 1) % ROCKS.length]!];
  };
  const rock = (x: number, z: number, r: number, tall = 0.8, lift = 0): void => {
    boulder(b, x, ground(x, z) + r * tall * 0.3 + lift, z, [r, r * tall, r * (0.8 + roll() * 0.4)], shade(), roll); // prettier-ignore
  };
  const jets: Jet[] = [];
  /** One sheet of falling water, in strands. */
  const drop = (z: number, half: number, top: number, foot: number, lean: number): void => {
    const strands = Math.max(5, Math.round(half * 4));
    b.shining(() => {
      for (let i = 0; i < strands; i += 1) {
        const [x0, x1] = [-half + (i / strands) * half * 2, -half + ((i + 1) / strands) * half * 2];
        const out = lean + (roll() - 0.5) * 0.3;
        b.quad([x0 * 1.1, foot, z + out], [x1 * 1.1, foot, z + out], [x1, top, z], [x0, top, z], FALL[Math.floor(roll() * 4)]!); // prettier-ignore
      }
    });
    jets.push({ from: [0, foot + 0.1, z + lean], mps: [0, 1.5, 0.8], lastsS: 0.7, drops: Math.round(6 + half * 5), size: 0.13, loose: half * 1.3 }); // prettier-ignore
  };
  // Pools one under the other, each held up by its own sill of rock.
  const LIP = 5.4;
  const last = -9;
  const treads = [-58, -50, -42, -34, -26, -18];
  const level = (z: number): number => Math.max(ground(-1.4, z), ground(1.4, z), ground(0, z)) + 0.22; // prettier-ignore
  let above: number | null = null;
  for (const z of treads) {
    const next = z + 8;
    const y = z === -18 ? Math.max(LIP, level(z)) : level(z);
    if (above !== null) drop(z, 1.5, above, y, 0.45);
    b.quad([-1.7, y, next], [1.7, y, next], [1.7, y, z], [-1.7, y, z], paint(0x5c9a94));
    b.quad([-0.5, y + 0.02, next], [0.7, y + 0.02, next], [0.4, y + 0.02, z], [-0.3, y + 0.02, z], paint(0xa9ced4)); // prettier-ignore
    for (let s = z; s < next; s += 1.5)
      for (const side of [1, -1]) {
        rock(side * (2.1 + roll() * 0.5), s, 0.8 + roll() * 0.5, 0.9, Math.max(0, y - ground(side * 2.2, s)) * 0.6); // prettier-ignore
        if (roll() < 0.45) rock(side * (3.4 + roll()), s + 0.5, 0.7 + roll() * 0.8);
        if (roll() < 0.3) shrub(b, side * (4.6 + roll()), ground(side * 4.8, s), s, 0.8 + roll() * 0.5, 6, roll); // prettier-ignore
      }
    above = y;
    yield;
  }
  const lip = above ?? LIP;
  // The great one, between two walls of rock.
  drop(last - 1, 1.7, lip, 0.1, 0.9);
  jets.push({ from: [0, 0.2, last + 0.3], mps: [0, 2.6, 1.2], lastsS: 0.9, drops: 40, size: 0.16, loose: 3.4 }); // prettier-ignore
  for (const side of [1, -1])
    for (let i = 0; i < 6; i += 1) {
      const x = side * (2.7 + i * 1.5);
      const tall = lip + 0.9 - i * 0.7;
      const z = last - 1.4 + i * 0.6;
      // Heaped up, each a little back from the one under it.
      let up = -0.4;
      for (let k = 0; up < tall; k += 1) {
        const r = 1.55 - k * 0.12 + roll() * 0.35;
        boulder(b, x + (roll() - 0.5) * 0.7, up + r * 0.5, z + 0.9 - k * 0.42 + roll() * 0.4, [r, r * 0.82, r], shade(), roll); // prettier-ignore
        up += r * 1.05;
      }
      if (i % 2 === 1) shrub(b, x, tall * 0.62, z + 1.4, 0.6, 6, roll);
    }
  yield;
  const pool: Spot2[] = [];
  round(14, 1, (x, z) => pool.push([x * 5.4, last + 5 + z * 4.8]));
  laidSheet(b, pool, () => 0.03, paint(0x3f7a6c));
  for (const [x, z] of pool) if (z < last + 8.2) rock(x * 1.08, z, 0.6 + roll() * 0.5, 0.7);
  for (const [x, z, r] of [[-1.6, last + 3, 0.7], [1.9, last + 4.6, 0.95], [0.2, last + 1.9, 0.55], [2.7, last + 2.2, 0.6]] as const) boulder(b, x, 0.1, z, [r, r * 0.6, r * 0.8], shade(), roll); // prettier-ignore
  const body = putUp(host, 'falls', b.finish(), at);
  body.mesh.rotation.y = at.yawRad;
  yield;
  const spray = createSpray(host, 'park-falls-spray', { ...at }, jets, 120);
  spray.mesh.rotation.y = at.yawRad;
  const rush = createMurmur(host.mixer, [['ambWater', 1]]);
  let glow = 1;
  let isNear = false;
  return {
    meshes: [body.mesh, spray.mesh],
    solids: [
      laid.solid(1.8, last - 3, 11, last + 0.8, 6),
      laid.solid(-11, last - 3, -1.8, last + 0.8, 6),
      laid.solid(-1.9, last - 3, 1.9, last - 0.6, lip),
    ],
    leave(): void {
      rush.stop();
      isNear = false;
    },
    step(now): void {
      glow = ease(glow, now.night ? Math.min(now.boost, 1.5) : 1.25, 2, now.deltaS);
      body.light(glow);
      spray.step(now);
      const [x, z] = laid.into(now.x, now.z);
      const wanted = Math.hypot(x, Math.max(-50 - z, 0, z + 5)) < (isNear ? 30 : 24);
      if (wanted === isNear) return;
      isNear = wanted;
      if (isNear) rush.start();
      else rush.stop();
    },
  };
}

const spot = (at: Site, x: number, z: number, turn: number, doing: Post['doing']): Post => {
  const [wx, wz] = outOf(at, x, z);
  return { x: wx, z: wz, yaw: at.yawRad + turn, doing, when: 'day' };
};
export const LAKE_POSTS: readonly Post[] = Object.freeze([
  spot(BOATHOUSE, -1, 5.6, Math.PI, 'stand'),
  spot(BOATHOUSE, 1.2, 6.4, Math.PI - 0.3, 'stand'),
  spot(BOATHOUSE, 8.6, 8, Math.PI / 2, 'sit'),
  spot(BOATHOUSE, 10.4, 8, -Math.PI / 2, 'sit'),
  spot(BOATHOUSE, -9.9, 8, Math.PI / 2, 'sit'),
  { ...spot(BOATHOUSE, 16, 16.4, 0.2, 'look'), y: PIER_Y },
  { ...spot(BOATHOUSE, -14, 14.2, 0, 'look'), y: PIER_Y },
  { ...spot(PAVILION, 0, 1.55, Math.PI, 'sit'), y: PAVILION.y + 0.55 },
  { ...spot(PAVILION, 1.55, 0, -Math.PI / 2, 'sit'), y: PAVILION.y + 0.55 },
  { ...spot(PAVILION, -2.6, 2.2, 0.3, 'look'), y: PAVILION.y + 0.55 },
]);

/** The path round the lake, a few paces from the water. */
// prettier-ignore
export const LAKE_TRAIL: Trail = Object.freeze({
  line: Object.freeze([
    [-4944, 983], [-4889, 1022], [-4836, 1043], [-4801, 1045], [-4657, 1020], [-4618, 1006],
  ]) as readonly Spot2[],
  isClosed: false,
  halfM: 1.2,
  hasWheels: false,
});

const siteFor = (name: string, at: Site, seenM: number, build: ParkSite['build']): ParkSite =>
  Object.freeze({ name, x: at.x, z: at.z, seenM, build });
export const LAKE_SITES: readonly ParkSite[] = Object.freeze([
  siteFor('boathouse', BOATHOUSE, 260, boathouse),
  siteFor('pavilion', PAVILION, 230, pavilion),
  siteFor('falls', FALLS, 200, falls),
]);
