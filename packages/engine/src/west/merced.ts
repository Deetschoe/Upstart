/**
 * The dock at Lake Merced: boards out over the water, an old man who fishes from the end of them,
 * and rowing boats for whoever wants to go round the reeds.
 */

import { createHelm, follow, lookedAt } from '../park/helm.js';
import { railing, bench, DARK_WOOD, lampPost, paint, WHITE } from '../park/parts.js';
import { createPuppets, type Body } from '../park/puppets.js';
import { createExtra, offerExtras } from '../people/extras.js';
import type { PlaceBuilder, Point } from '../places/place-builder.js';
import { dice } from '../places/sheet.js';
import type { Building, Spot } from '../sights/scene.js';
import { ball, lathe, strut } from '../sights/shapes.js';
import { createMurmur } from '../sights/sounds.js';
import { fence, picnic, pillar, slab, STEEL, WOOD, type Site } from '../squares/kit.js';
import type { SquareLife, SquareTools } from '../squares/near-squares.js';
import { write } from '../missionbay/letters.js';
import { buildVisitor, JOINTS, PARTS } from '../wharf/folk.js';
import { alongLine, lively } from './life.js';
import { createRod, type Catch } from './rod.js';
import { DOCK, ROWED } from './west-plan.js';

const { lakeY, y: DECK, bankX, z: MID, halfM, head } = DOCK;
const BOARDS = [paint(0xa98d68), paint(0x9c805c), paint(0xb39870)] as const;
const REEDS = [paint(0x7f9a48), paint(0x5c8040), paint(0xa39a5a)] as const;
const BOAT_COST = 5;
const PAID = 5;
const HULLS = [0xf3f1ea, 0x3f7f5a, 0xc8472f] as const;
/** Whoever plays, as far as a seat shows him. */
export const HIM = Object.freeze({ skin: 0xc98f62, top: 0x17697a, legs: 0x2a3c66, hair: 0x3b2318, pack: 0xd8452a }); // prettier-ignore
const OLD_MAN = Object.freeze({ skin: 0xd9a981, top: 0x6b6f4a, legs: 0x4a4238, hair: 0xe4e0d8, pack: 0x59603f }); // prettier-ignore

/** Afloat, as the ground tells it: the bed of the lake is level, and its banks are not. */
export const isAfloat = (ground: Site['ground'], x: number, z: number): boolean =>
  ground(x, z) < lakeY + 0.12 &&
  !(x < head.x1 + 0.9 && x > bankX && Math.abs(z - MID) < halfM + 0.9) &&
  !(x < head.x1 + 0.9 && x > head.x0 - 0.9 && z > head.z0 - 0.9 && z < head.z1 + 0.9);

/** A clinker boat facing +z, with its waterline at nought. */
function hull(b: PlaceBuilder, hex: number): void {
  const [skin, dark, inside] = [paint(hex), paint(0x33505e), paint(0xb48a5c)];
  // Half its beam, its keel and its gunwale from the transom to the stem.
  const ribs = [
    [-1.75, 0.46, -0.12, 0.42],
    [-0.9, 0.66, -0.2, 0.36],
    [0.2, 0.7, -0.22, 0.34],
    [1.2, 0.46, -0.18, 0.42],
    [1.95, 0.03, -0.02, 0.58],
  ] as const;
  for (let i = 0; i + 1 < ribs.length; i += 1) {
    const [[z0, w0, k0, g0], [z1, w1, k1, g1]] = [ribs[i]!, ribs[i + 1]!];
    for (const s of [1, -1]) {
      const [n, f, m] = s > 0 ? [z1, z0, 1] : [z0, z1, -1];
      const at = (z: number, share: number, up: number): Point => {
        const isFront = z === z1;
        const [w, k, g] = isFront ? [w1, k1, g1] : [w0, k0, g0];
        return [m * w * share, k + (g - k) * up, z];
      };
      b.quad(at(n, 0.72, 0.4), at(f, 0.72, 0.4), at(f, 1, 1), at(n, 1, 1), skin);
      b.quad(at(n, 0, 0), at(f, 0, 0), at(f, 0.72, 0.4), at(n, 0.72, 0.4), dark);
      b.quad(at(f, 0.94, 1), at(f, 0.68, 0.42), at(n, 0.68, 0.42), at(n, 0.94, 1), inside);
      b.quad(at(f, 0.68, 0.42), at(f, 0, 0.42), at(n, 0, 0.42), at(n, 0.68, 0.42), inside);
      strut(b, at(z0, 0.98, 1), at(z1, 0.98, 1), 0.06, WOOD, 3);
    }
  }
  b.box(0, -0.1, -1.76, 0.9, 0.52, 0.05, skin);
  for (const [z, w] of [[-1.35, 1.0], [-0.05, 1.3], [0.95, 0.96]] as const) b.box(0, 0.2, z, w, 0.05, 0.26, WOOD); // prettier-ignore
}

const LOCK: Point = [0.69, 0.48, -0.42];
/** On the right or the left of the boat: its blade hangs low, so that a swing takes it aft. */
function oar(b: PlaceBuilder, s: number): void {
  strut(b, [s * 0.14, 0.62, -0.4], [s * 2.1, -0.02, -0.46], 0.05, WOOD, 3);
  strut(b, [s * 2.05, 0, -0.46], [s * 2.62, -0.2, -0.48], 0.13, paint(0xf0e6d0), 3);
}

const [UP, BACK] = [-0.55, 0.1] as const;
/** The hull and the oars come before whoever rows. He sits with his back to where he goes. */
const ROWER = 3;
function rowed(hex: number, roll: () => number, isHim: boolean): Body {
  return {
    joints: [
      [0, 0, 0],
      LOCK,
      [-LOCK[0], LOCK[1], LOCK[2]],
      ...JOINTS.map(([x, y]) => [-x, y + UP, BACK] as const),
    ],
    build(b, mark): void {
      hull(b, hex);
      mark();
      oar(b, 1);
      mark();
      oar(b, -1);
      mark();
      b.at(0, UP, BACK, Math.PI, () => {
        buildVisitor(b, roll, { size: 1, hasPhone: false, isSeated: true, ...(isHim ? { wears: HIM } : {}) }, mark); // prettier-ignore
      });
    },
  };
}

/** He sits on a bucket and holds a rod, which is as much a part of him as his hat. */
const ROD_AT: Point = [-0.1, 0.98, 0.42];
const angler = (roll: () => number): Body => ({
  joints: [...JOINTS.map(([x, y]) => [x, y, 0] as const), [0, 1.46, 0], ROD_AT],
  build(b, mark): void {
    buildVisitor(b, roll, { size: 1, hasPhone: false, isSeated: true, wears: OLD_MAN }, mark);
    const straw = paint(0xd9c48a);
    b.tin(0, 1.7, -0.01, 0.31, 0.15, 0.04, straw, { sides: 9, under: paint(0xb39d62) });
    b.tin(0, 1.73, -0.01, 0.145, 0.11, 0.13, straw, { sides: 8 });
    b.tin(0, 1.735, -0.01, 0.15, 0.147, 0.035, paint(0x7a3b2c), { sides: 8, top: null });
    ball(b, 0, 1.53, 0.09, [0.08, 0.1, 0.06], paint(OLD_MAN.hair), 5, 3);
    mark();
    strut(b, [-0.1, 0.88, 0.2], [-0.1, 1.08, 0.64], 0.05, DARK_WOOD, 3);
    strut(b, [-0.1, 1.07, 0.62], [-0.05, 1.75, 1.9], 0.028, paint(0x3a3f45), 3);
    strut(b, [-0.05, 1.74, 1.88], [0, 2.02, 2.75], 0.016, paint(0x3a3f45), 3);
    mark();
  },
});
/** Where the tip of the rod is, seen from him. */
const TIP: Point = [0, 2.02, 2.75];

const float = (from: Point): Body => ({
  joints: [[0, 0, 0]],
  build(b, mark): void {
    ball(b, 0, 0.05, 0, [0.085, 0.085, 0.085], paint(0xd8352a), 6, 4);
    b.tin(0, 0.09, 0, 0.05, 0.02, 0.1, WHITE, { sides: 5 });
    strut(b, [0, 0.15, 0], from, 0.012, paint(0xe8ecec), 3);
    mark();
  },
});

/** What comes out of the lake, its middle at nought and as long as it is wide. */
const CAUGHT: Readonly<Record<Catch, (b: PlaceBuilder) => void>> = Object.freeze({
  trout(b): void {
    const back = paint(0x6f8a5c);
    ball(b, 0, 0.08, 0, [0.055, 0.09, 0.26], back, 6, 5);
    ball(b, 0, 0.05, 0.02, [0.057, 0.055, 0.23], paint(0xe3a99b), 6, 4);
    for (const s of [1, -1]) b.triangle([0, 0.08, -0.22], [0, 0.2, -0.38], [0, -0.02, -0.38], s > 0 ? back : paint(0x5f7a50)); // prettier-ignore
    b.triangle([0, 0.08, -0.22], [0, -0.02, -0.38], [0, 0.2, -0.38], back);
  },
  ball(b): void {
    ball(b, 0, 0.06, 0, [0.06, 0.06, 0.06], WHITE, 7, 5);
  },
  shoe(b): void {
    b.box(0, 0.02, 0, 0.13, 0.05, 0.36, WHITE);
    b.box(0, 0.07, 0.07, 0.12, 0.07, 0.2, paint(0x3d6fb0));
    b.box(0, 0.07, -0.1, 0.12, 0.16, 0.14, paint(0x3d6fb0));
  },
  keys(b): void {
    lathe(b, 0, 0.1, 0, [[0.07, -0.015], [0.09, 0], [0.07, 0.015]], STEEL, 8); // prettier-ignore
    for (const [x, tall] of [[-0.04, 0.16], [0.03, 0.2]] as const) b.box(x, 0.1 - tall, 0, 0.035, tall, 0.012, paint(0xd2aa4a)); // prettier-ignore
  },
});
const CATCHES = Object.freeze(Object.keys(CAUGHT)) as readonly Catch[];
const SAID: Readonly<Record<Exclude<Catch, 'trout'>, string>> = Object.freeze({
  ball: 'A golf ball from Harding Park. He has nine hundred',
  shoe: 'A left shoe. He has the right one',
  keys: 'Somebody’s keys. They go up on the board',
});

/** The first of each lot of puppets, in the order they are made below. */
const [MINE, OTHERS, MAN, LINE, FIRST_CATCH] = [0, 1, 3, 4, 5] as const;

/** Where the map draws the edge of the water, from the south of the cove to its north. */
const EDGE: readonly (readonly [number, number])[] = Object.freeze([
  [-6903, 5944], [-6936, 5919], [-6956, 5918], [-6963, 5908], [-6957, 5891], [-6966, 5868], [-6974, 5846], [-6975, 5829],
] as const); // prettier-ignore

/** Tules, in thick bunches along the bank, open where the dock and the boats are. */
function reeds(b: PlaceBuilder, ground: Site['ground'], roll: () => number): void {
  const edge = alongLine(EDGE, false);
  const on = { x: 0, z: 0, yaw: 0 };
  for (let s = 0; s < edge.long; s += 0.75) {
    edge.at(s, on);
    if ((on.z > 5890 && on.z < 5909.5) || Math.sin(s * 0.21) + Math.sin(s * 0.083) < -0.55)
      continue;
    const [ux, uz] = [Math.cos(on.yaw), -Math.sin(on.yaw)];
    const inward = roll() * 2.6;
    const [x, z] = [on.x + ux * inward, on.z + uz * inward];
    const y = ground(x, z) - 0.1;
    for (let i = 0; i < 9; i += 1) {
      const [dx, dz] = [(roll() - 0.5) * 1.1, (roll() - 0.5) * 1.1];
      const high = 0.9 + roll() * 0.9;
      const top: Point = [x + dx * 1.5, y + high, z + dz * 1.5];
      strut(b, [x + dx, y, z + dz], top, 0.07, REEDS[Math.floor(roll() * 3)]!, 3);
      if (i === 0) strut(b, [top[0], top[1] - 0.05, top[2]], [top[0] + dx * 0.1, top[1] + 0.2, top[2]], 0.09, paint(0x6b4a2c), 3); // prettier-ignore
    }
  }
}

/** A black bird on a post, holding its wings out to dry. */
function cormorant(b: PlaceBuilder, isDrying: boolean): void {
  const black = paint(0x23282c);
  ball(b, 0, 0.3, 0, [0.12, 0.24, 0.14], black, 6, 4);
  strut(b, [0, 0.48, 0.03], [0, 0.72, 0.08], 0.07, black, 3);
  ball(b, 0, 0.75, 0.1, [0.05, 0.05, 0.07], black, 5, 3);
  strut(b, [0, 0.75, 0.15], [0, 0.74, 0.28], 0.03, paint(0xd9a24a), 3);
  if (!isDrying) return;
  for (const s of [1, -1]) {
    b.quad([s * 0.08, 0.2, 0], [s * 0.55, 0.12, -0.05], [s * 0.6, 0.55, -0.02], [s * 0.08, 0.5, 0], black); // prettier-ignore
    b.quad([s * 0.55, 0.12, -0.05], [s * 0.08, 0.2, 0], [s * 0.08, 0.5, 0], [s * 0.6, 0.55, -0.02], black); // prettier-ignore
  }
}

function deck(site: Site): void {
  const { b, ground, solids } = site;
  const long = head.x0 - bankX;
  const count = Math.round(long / 0.5);
  for (let i = 0; i < count; i += 1) {
    const x = bankX + (i + 0.5) * (long / count);
    // The first boards go down with the bank.
    const y = Math.max(DECK, ground(x, MID) + 0.09);
    b.box(x, y - 0.1, MID, (long / count) * 0.93, 0.1, halfM * 2, BOARDS[(i * 7) % 3]!);
  }
  const deep = head.z1 - head.z0;
  for (let i = 0; i < 44; i += 1) b.box((head.x0 + head.x1) / 2, DECK - 0.1, head.z0 + ((i + 0.5) / 44) * deep, head.x1 - head.x0, 0.1, (deep / 44) * 0.93, BOARDS[(i * 5) % 3]!); // prettier-ignore
  const under = (x0: number, z0: number, x1: number, z1: number): void =>
    b.quad([x0, DECK - 0.11, z1], [x1, DECK - 0.11, z1], [x1, DECK - 0.11, z0], [x0, DECK - 0.11, z0], DARK_WOOD); // prettier-ignore
  under(bankX + 8, MID - halfM, head.x0, MID + halfM);
  under(head.x0, head.z0, head.x1, head.z1);
  for (let x = -6945; x < head.x0; x += 4) for (const s of [1, -1]) b.tin(x, DECK - 2, MID + s * halfM, 0.13, 0.12, 2.2, DARK_WOOD, { sides: 6 }); // prettier-ignore
  for (const [x, z, high] of [[head.x1, head.z0, 3], [head.x1, MID, 2.2], [head.x1, head.z1, 3], [head.x0, head.z0, 2.2], [head.x0, head.z1, 2.2]] as const) b.tin(x, DECK - 2, z, 0.15, 0.14, high, DARK_WOOD, { sides: 6 }); // prettier-ignore
  // Rails, open where the boats lie and low where the old man fishes.
  const rail = (points: readonly Point[]): void => {
    railing(b, points, 1, WOOD, 2);
    for (let i = 0; i + 1 < points.length; i += 1) {
      const [p, q] = [points[i]!, points[i + 1]!];
      solids.push({ minX: Math.min(p[0], q[0]) - 0.07, maxX: Math.max(p[0], q[0]) + 0.07, minZ: Math.min(p[2], q[2]) - 0.07, maxZ: Math.max(p[2], q[2]) + 0.07, maxY: DECK + 1 }); // prettier-ignore
    }
  };
  for (const s of [1, -1]) rail([[-6947, DECK, MID + s * halfM], [head.x0, DECK, MID + s * halfM], [head.x0, DECK, s > 0 ? head.z1 : head.z0], [head.x1, DECK, s > 0 ? head.z1 : head.z0]]); // prettier-ignore
  rail([[head.x1, DECK, MID - 1.4], [head.x1, DECK, head.z1 - 5.6]]); // prettier-ignore
  bench(b, head.x0 + 0.5, DECK, 5909.6, Math.PI / 2);
  lampPost(b, head.x0 + 0.35, DECK, head.z0 + 0.5, 3);
  lampPost(b, -6946.6, DECK, MID - halfM - 0.25, 3);
}

/** On the shore: the hut of the boats, tables, and boats that are drawn up. */
function* shore(site: Site): Building<void> {
  const { b, ground } = site;
  const [hx, hz] = DOCK.hut;
  const y = Math.min(ground(hx - 1.6, hz), ground(hx + 1.6, hz)) - 0.1;
  const [green, cream] = [paint(0x2f5d50), paint(0xf0e6cf)];
  b.at(hx, y, hz, 0, () => {
    b.box(0, 0, 0, 3.4, 0.35, 2.6, STEEL);
    b.box(0, 0.35, -0.1, 3.1, 1, 2.2, green);
    for (const x of [-1.5, 1.5]) for (const z of [-1.1, 0.9]) b.box(x, 1.35, z, 0.12, 1.2, 0.12, cream); // prettier-ignore
    b.box(0, 1.35, -1.12, 3.1, 1.2, 0.08, green);
    b.box(0, 1.33, 0.95, 3.2, 0.06, 0.6, WOOD);
    b.quad([-1.9, 2.5, 1.6], [1.9, 2.5, 1.6], [1.9, 2.95, -1.4], [-1.9, 2.95, -1.4], paint(0x8c4a34)); // prettier-ignore
    b.quad([1.9, 2.48, 1.6], [-1.9, 2.48, 1.6], [-1.9, 2.93, -1.4], [1.9, 2.93, -1.4], cream);
    b.box(0, 2.52, 1.5, 3.4, 0.55, 0.08, cream);
    b.at(0, 2.6, 1.56, 0, () => {
      write(b, 'ROW BOATS', 0.36, green);
    });
    // Oars against the side, and life vests on a line.
    for (let i = 0; i < 4; i += 1) strut(b, [1.72, 0.3, -0.8 + i * 0.3], [1.64, 2.5, -0.6 + i * 0.22], 0.06, WOOD, 3); // prettier-ignore
    for (let i = 0; i < 4; i += 1) b.box(-0.95 + i * 0.62, 1.75, -1.02, 0.36, 0.46, 0.1, paint([0xe8762c, 0xe8c23a][i % 2]!)); // prettier-ignore
    b.shining(() => {
      ball(b, 0, 2.36, 0.3, [0.14, 0.14, 0.14], paint(0xffe2a6), 6, 4);
    });
  });
  slab(site, DOCK.hut, 0, 3.4, 2.7, 3);
  // Nobody knows whose they are: whatever the lake gave back hangs here.
  const [kx, kz] = [hx + 4.2, hz + 0.4];
  b.at(kx, ground(kx, kz), kz, 0, () => {
    for (const x of [-0.55, 0.55]) b.box(x, 0, 0, 0.1, 1.9, 0.1, DARK_WOOD);
    b.box(0, 1, 0, 1.2, 0.8, 0.06, paint(0x9a7a55));
    for (let i = 0; i < 13; i += 1) strut(b, [-0.5 + (i % 7) * 0.165, 1.66 - Math.floor(i / 7) * 0.34, 0.05], [-0.49 + (i % 7) * 0.165, 1.5 - Math.floor(i / 7) * 0.34, 0.05], 0.05, i % 3 === 0 ? paint(0xd2aa4a) : STEEL, 3); // prettier-ignore
  });
  pillar(site, [kx, kz], 0.4, 1.9);
  yield;
  for (const [x, z, yaw] of [[-6972, 5921, 0.5], [-6981, 5889, -0.4]] as const) picnic(site, [x, z], yaw); // prettier-ignore
  for (const [x, z] of [[-6962, 5914], [-6959, 5888]] as const) bench(b, x, ground(x, z), z, Math.PI / 2); // prettier-ignore
  for (const [i, [x, z]] of (
    [
      [-6951, 5897],
      [-6952.5, 5894],
    ] as const
  ).entries()) {
    b.at(x, ground(x, z) + 0.32, z, 1.35, () => {
      hull(b, HULLS[(i + 1) % 3]!);
    });
    slab(site, [x, z], 1.35, 1.3, 3.4, 0.7);
  }
  fence(site, [[-6957, 5916], [-6953, 5922], [-6950, 5929]], 0.9, WOOD, 2.2); // prettier-ignore
}

export function* merced(site: Site, { host, bring }: SquareTools): Building<SquareLife> {
  const { b, ground, solids } = site;
  const roll = dice(1868);
  deck(site);
  yield;
  yield* shore(site);
  reeds(b, ground, dice(77));
  yield;
  // Moored, and what sits on the posts.
  for (const [i, z] of [5895.4].entries()) b.at(head.x1 + 1.25, lakeY + 0.03, z, 0.06, () => { hull(b, HULLS[i + 1]!); }); // prettier-ignore
  for (const [i, [x, z]] of (
    [
      [-6926, 5893],
      [-6924.4, 5890.6],
      [-6897, 5921],
    ] as const
  ).entries()) {
    b.tin(x, lakeY - 1, z, 0.13, 0.12, 2.1 + i * 0.25, DARK_WOOD, { sides: 6 });
    b.at(x, lakeY + 1.1 + i * 0.25, z, 1.2 + i, () => {
      cormorant(b, i !== 1);
    });
  }
  const [ax, az] = DOCK.angler;
  const [fx, fz] = DOCK.float;
  const faces = Math.atan2(fx - ax, fz - az);
  // Upside down, for him to sit on; and the one that the fish go in.
  b.tin(ax, DECK, az, 0.17, 0.2, 0.42, paint(0xe8e4d8), { sides: 9 });
  b.tin(ax + 0.1, DECK, az - 0.95, 0.2, 0.17, 0.36, paint(0x2f6fa8), { sides: 9, top: paint(0x35606a) }); // prettier-ignore
  b.box(ax - 0.75, DECK, az + 0.55, 0.5, 0.24, 0.3, paint(0x8c3b2c));
  solids.push({ minX: ax - 0.3, maxX: ax + 0.3, minZ: az - 0.3, maxZ: az + 0.3, maxY: DECK + 1.3 });
  yield;
  const [s, c] = [Math.sin(faces), Math.cos(faces)];
  const tip: Point = [ax + TIP[2] * s + TIP[0] * c - fx, DECK - 0.45 + TIP[1] - lakeY, az + TIP[2] * c - TIP[0] * s - fz]; // prettier-ignore
  const puppets = createPuppets(host, 'merced', [
    ...HULLS.map((hex, i) => rowed(hex, roll, i === 0)),
    angler(roll),
    float(tip),
    ...CATCHES.map((what): Body => ({
      joints: [[0, 0, 0]],
      build(into, mark): void {
        CAUGHT[what](into);
        mark();
      },
    })),
  ]);
  bring(puppets.mesh, 'boats and the old man at Lake Merced');
  yield;
  const man = puppets.all[MAN]!;
  Object.assign(man, { x: ax, y: DECK - 0.33, z: az, yaw: faces });
  const him = createExtra(
    {
      clothes: { skin: OLD_MAN.skin, top: OLD_MAN.top, legs: OLD_MAN.legs, hair: OLD_MAN.hair, shoe: 0x2b2724, isBare: false, isLongHaired: false, hat: 'sun', hasPack: false, accent: 0xd9c48a },
      place: 'angler', isChild: false, isSeated: true, doing: 'sit', size: 1, keepsFigure: true,
    },
    { swing: man.swing.subarray(0, PARTS), out: man.out.subarray(0, PARTS) },
  ); // prettier-ignore
  Object.assign(him, { isShown: true, x: ax, y: man.y, z: az, floor: DECK, yaw: faces });
  puppets.mesh.geometry.addEventListener('dispose', offerExtras([him]));

  const helm = createHelm({
    isClear: (x, z) => isAfloat(ground, x, z),
    topMps: 2.7,
    turnRadps: 0.7,
    gather: 0.5,
    reachM: 2.2,
  });
  const { at } = helm;
  const lap = createMurmur(host.mixer, [['ambWater', 0.35]]);
  const course = alongLine(ROWED, true);
  const rod = createRod(dice(1913));
  let isSeated = false;
  let hasRod = false;
  let moveS = 0;
  let strokes = 0;
  let landed: { what: Catch; at: number; cm: number } | null = null;

  /** One pull at the oars: they go aft in the water and come back over it. */
  function row(i: number, x: number, z: number, yaw: number, phase: number, t: number): void {
    const boat = puppets.all[i]!;
    const [pull, lift] = [Math.cos(phase), Math.max(0, Math.sin(phase))];
    Object.assign(boat, { x, z, yaw, y: lakeY + 0.05 + Math.sin(t * 1.5 + i) * 0.025, tilt: Math.sin(t * 1.1 + i) * 0.02, lean: pull * 0.012 }); // prettier-ignore
    boat.swing[1] = boat.swing[2] = pull * 0.62;
    boat.out[1] = lift * 0.26;
    boat.out[2] = -lift * 0.26;
    // His limbs swing the other way round than the boat's, for he looks aft.
    boat.swing[ROWER + 2] = boat.swing[ROWER + 3] = -1.05 - pull * 0.3;
    boat.swing[ROWER + 1] = -pull * 0.08;
    puppets.pose(i);
  }

  const ashore = (): void => {
    if (!isSeated) return;
    isSeated = false;
    lap.stop();
  };
  const goBack: Spot = {
    prompt: 'to bring it back',
    run: () => {
      ashore();
      host.mixer.cue('stepWood', { strength: 0.8 });
      host.movePlayer({ x: head.x1 - 1.4, z: 5899, headingRad: Math.PI / 2, lookRad: Math.PI / 2 }, DECK); // prettier-ignore
    },
  };
  const take: Spot = {
    prompt: `to row, $${BOAT_COST}`,
    run: () => {
      if (!host.wallet.spend(BOAT_COST)) {
        host.note(`A boat is $${BOAT_COST}`);
        return;
      }
      const [x, z] = DOCK.boat;
      Object.assign(at, { x: x + 1.6, z, yaw: Math.PI / 2, mps: 0.5 });
      isSeated = true;
      host.mixer.cue('splash', { strength: 0.4 });
      lap.start();
      host.movePlayer({ x: at.x, z, headingRad: at.yaw, lookRad: at.yaw }, lakeY);
    },
  };
  const hold: Spot = {
    prompt: 'to hold the rod',
    run: () => {
      hasRod = true;
      rod.cast();
      host.mixer.cue('swing', { strength: 0.5, rate: 1.3 });
      host.mixer.cue('splash', { strength: 0.15, rate: 1.6, delayS: 0.4 });
    },
  };
  const pull: Spot = {
    prompt: 'to pull',
    run: () => {
      const got = rod.pull();
      host.mixer.cue('swing', { strength: 0.5, rate: 1.3 });
      if (got === null) {
        host.note('Nothing yet. He sighs');
        return;
      }
      landed = { ...got, at: 0 };
      host.mixer.cue('splash', { strength: 0.5, rate: 1.2 });
      host.haptics.play('menuConfirm');
      if (got.what !== 'trout') host.note(SAID[got.what]);
      else if (got.isBest) {
        host.wallet.earn(PAID);
        host.mixer.cue('coinsIn', { delayS: 0.5 });
        host.note(`${got.cm} cm! Your longest. He pays $${PAID} for it`);
      } else host.note(`${got.cm} cm. Back it goes`);
    },
  };

  const reach = (x: number, z: number): number => Math.hypot(x - ax, z - az);
  // Where the bank has gone down as far as the boards. The ground cannot be asked for it later on:
  // it asks for this floor.
  let firstX: number = bankX;
  while (firstX < head.x0 && ground(firstX, MID) > DECK) firstX += 0.25;
  const onDeck = (x: number, z: number): boolean =>
    (x > firstX && x <= head.x0 && Math.abs(z - MID) < halfM + 0.1) ||
    (x > head.x0 && x < head.x1 + 0.1 && z > head.z0 - 0.1 && z < head.z1 + 0.1);
  const pose = { x: 0, z: 0, yaw: 0 };
  return lively({
    get inSeat() {
      return isSeated;
    },
    landAt: (x, z, who) => (onDeck(x, z) && who.y > DECK - 1.6 ? DECK : null),
    step(now): void {
      const t = now.elapsedS;
      for (const [k, i] of [OTHERS, OTHERS + 1].entries()) {
        course.at(t * 0.8 + k * course.long * 0.45, pose);
        if (now.night || Math.hypot(pose.x - now.x, pose.z - now.z) > 260) puppets.hide(i);
        else row(i, pose.x, pose.z, pose.yaw, t * 2.1 + k * 2, t);
      }
      // The old man, and the rod in his hands or in those of somebody beside him.
      if (hasRod && (reach(now.x, now.z) > 3.2 || !now.onFoot || isSeated)) {
        hasRod = false;
        rod.stow();
      }
      const bite = hasRod ? rod.step(now.deltaS) : null;
      if (bite === 'bite') {
        host.mixer.cue('splash', { strength: 0.35, rate: 1.7 });
        host.haptics.play('menuConfirm');
      } else if (bite === 'away') host.note('It got away. So did the one before');
      const isDown = rod.state === 'bite';
      man.swing.fill(0);
      man.swing[2] = man.swing[3] = 0.95 + Math.sin(t * 0.9) * 0.03;
      man.out[2] = -0.2;
      man.out[3] = 0.1;
      man.swing[1] = man.swing[6] = Math.sin(t * 0.31) * 0.09;
      man.swing[7] = isDown ? 0.16 + Math.sin(t * 34) * 0.03 : 0;
      puppets.pose(MAN);
      const line = puppets.all[LINE]!;
      Object.assign(line, { x: fx, z: fz, y: lakeY + (isDown ? -0.2 + Math.sin(t * 21) * 0.05 : Math.sin(t * 1.9) * 0.025) }); // prettier-ignore
      puppets.pose(LINE);
      if (landed !== null) {
        landed.at += now.deltaS;
        const u = Math.min(1, landed.at / 0.9);
        const n = FIRST_CATCH + CATCHES.indexOf(landed.what);
        const one = puppets.all[n]!;
        one.x = fx + (ax + 0.55 - fx) * u;
        one.z = fz + (az - 0.3 - fz) * u;
        one.y = lakeY + (DECK - lakeY) * u + 4 * 1.7 * u * (1 - u);
        one.yaw = faces + 1.4 + u * 5;
        // It is not pleased, and then it is still.
        const alive = landed.what === 'trout' ? Math.max(0, 2.6 - landed.at) : 0;
        one.tilt = (u >= 1 && landed.what === 'trout' ? 1.45 : 0) + Math.sin(t * 25) * 0.12 * alive;
        one.size = landed.what === 'trout' ? landed.cm / 60 + 0.25 : 1.3;
        if (landed.at > 4) {
          puppets.hide(n);
          landed = null;
        } else puppets.pose(n);
      }
      if (!isSeated) puppets.hide(MINE);
      else {
        if (helm.step(now.deltaS, lookedAt(now))) host.mixer.cue('stepWood', { strength: 0.7, rate: 0.7 }); // prettier-ignore
        const before = Math.floor(strokes / (Math.PI * 2));
        strokes += now.deltaS * (1.6 + at.mps * 0.55);
        if (Math.floor(strokes / (Math.PI * 2)) > before) host.mixer.cue('wade', { strength: 0.3, rate: 1.1 }); // prettier-ignore
        row(MINE, at.x, at.z, at.yaw, strokes, t);
        follow(now, at, lakeY, 6.4, 2.8);
        moveS -= now.deltaS;
        if (moveS <= 0) {
          moveS = 0.5;
          host.movePlayer({ x: at.x, z: at.z, headingRad: at.yaw }, lakeY);
        }
      }
      puppets.send();
    },
    offer(now): Spot | null {
      if (isSeated) return goBack;
      if (!now.onFoot) return null;
      if (reach(now.x, now.z) < 2.3 && now.y > DECK - 0.6) return hasRod ? pull : hold;
      const [x, z] = DOCK.boat;
      return !now.night && Math.hypot(now.x - x, now.z - z) < 5.2 && now.y > DECK - 0.6
        ? take
        : null;
    },
    leave(): void {
      ashore();
      hasRod = false;
      rod.stow();
    },
  });
}
