/** The Peace Plaza of Japantown: five roofs one over the other, and a drum that wants hitting. */

import { bench, IRON, LAMP, paint, round, WHITE } from '../../park/parts.js';
import type { Paint, PlaceBuilder } from '../../places/place-builder.js';
import type { Building } from '../../sights/scene.js';
import { ball, lathe, strut } from '../../sights/shapes.js';
import { playSound } from '../../sights/sounds.js';
import {
  carpet,
  CONCRETE,
  flagPole,
  pillar,
  slab,
  TIN_RED,
  turned,
  under,
  type Site,
} from '../kit.js';
import type { SquareLife, SquareTools } from '../near-squares.js';
import { isWithin } from '../planted.js';
import type { Spot2 } from '../squares-plan.js';
import { isBy, livesOn, props } from './parts.js';
import { PEACE } from './plan.js';
import { taiko } from './sounds.js'; // prettier-ignore

const PALE = paint(0xe4dfd2);
const SHADE = paint(0x5c5a55);
const COPPER = paint(0x53776a);
const GOLD = paint(0xd9a93c);
const PINK = [paint(0xf2b6c6), paint(0xf7cdd6), paint(0xe99fb6)] as const;
const PAVING = [paint(0xc9c2b2), paint(0xb3ab9b), paint(0x8d8a86)] as const;

/** Over the highest step: how high each roof is, how far it goes out, and the drum above it. */
const ROOFS = [
  [4.4, 7.4, 3.3], [7.7, 6.7, 2.9], [10.8, 6, 2.5], [13.7, 5.3, 2.1], [16.4, 4.6, 1.6],
] as const; // prettier-ignore
const SIDES = 28;

function* pagoda(site: Site): Generator<void, void, void> {
  const { b, ground } = site;
  const [x, z] = PEACE.pagoda;
  const [low, high] = under(ground, x, z, 9.6);
  [9.6, 8.8, 8].forEach((r, i) => {
    const y = high + i * 0.17;
    lathe(b, x, y, z, [[r, low - high - 0.3], [r, 0.17], [0.1, 0.17]], i === 1 ? PALE : CONCRETE, SIDES);
  }); // prettier-ignore
  const y = high + 0.51;
  round(8, 5, (dx, dz) => {
    lathe(b, x + dx, y, z + dz, [[0.42, 0], [0.34, 3.7], [0.5, 4.25]], PALE, 8);
    pillar(site, [x + dx, z + dz], 0.45, 5);
  }); // prettier-ignore
  lathe(
    b,
    x,
    y,
    z,
    [
      [2.7, 0],
      [2.7, 4.3],
    ],
    (_, side) => (side % 7 === 0 ? SHADE : PALE),
    SIDES,
  );
  pillar(site, [x, z], 2.8, 5);
  yield;
  ROOFS.forEach(([up, r, core], i) => {
    // Its under side, its edge, and the copper that runs up to the next.
    lathe(
      b,
      x,
      y + up,
      z,
      [
        [core - 0.8, -0.18],
        [r, 0],
        [r, 0.34],
      ],
      PALE,
      SIDES,
    );
    lathe(
      b,
      x,
      y + up,
      z,
      [
        [r, 0.34],
        [r * 0.72, 0.62],
        [core, 1.12],
      ],
      COPPER,
      SIDES,
    );
    const next = ROOFS[i + 1];
    if (next === undefined) return;
    const tall = next[0] - up;
    lathe(b, x, y + up, z, [[core - 0.35, 1], [core - 0.35, tall]], (_, side) => (side % 2 === 0 ? SHADE : PALE), SIDES); // prettier-ignore
    b.shining(() => {
      lathe(
        b,
        x,
        y + up,
        z,
        [
          [core - 0.5, tall - 0.3],
          [core + 0.3, tall - 0.24],
        ],
        LAMP,
        SIDES,
      );
    });
  });
  yield;
  // Nine rings on the mast, and a flame of gold.
  const mast = y + 17.2;
  lathe(
    b,
    x,
    mast,
    z,
    [
      [1.5, 0],
      [1.1, 0.8],
      [0.3, 1.2],
      [0.16, 11],
    ],
    CONCRETE,
    10,
  );
  for (let i = 0; i < 9; i += 1) {
    const r = 1.05 - i * 0.075;
    lathe(b, x, mast + 1.9 + i * 0.86, z, [[r - 0.2, 0.05], [r, 0], [r, 0.13], [0.15, 0.2]], GOLD, 14);
  } // prettier-ignore
  ball(b, x, mast + 11.2, z, [0.42, 0.62, 0.42], GOLD, 8, 6);
}

function cherry({ b, ground, roll }: Site, x: number, z: number): void {
  const y = ground(x, z);
  const high = 2.1 + roll() * 0.5;
  strut(b, [x, y - 0.2, z], [x + 0.15, y + high, z], 0.24, paint(0x4e3a36));
  for (const [dx, dy, dz, r] of [[0, 0.9, 0, 1.5], [1, 0.4, 0.5, 1.1], [-0.9, 0.5, -0.6, 1.2], [0.2, 0.3, -1.1, 1]] as const) {
    const wears = PINK[Math.floor(roll() * PINK.length)] ?? PINK[0];
    strut(b, [x + 0.1, y + high - 0.3, z], [x + dx, y + high + dy, z + dz], 0.12, paint(0x4e3a36), 3);
    ball(b, x + dx, y + high + dy, z + dz, [r, r * 0.72, r], wears, 7, 5);
  }
} // prettier-ignore

/** A lantern of granite, with a light in it. */
function lantern(site: Site, [x, z]: Spot2): void {
  const { b, ground } = site;
  b.at(x, ground(x, z), z, 0.3, () => {
    lathe(b, 0, 0, 0, [[0.5, -0.2], [0.5, 0.18], [0.2, 0.3], [0.16, 1.15], [0.42, 1.4], [0.42, 1.5]], CONCRETE, 6);
    b.shining(() => {
      lathe(b, 0, 1.5, 0, [[0.26, 0], [0.26, 0.42]], LAMP, 6);
    });
    lathe(b, 0, 1.92, 0, [[0.2, 0], [0.62, 0], [0.55, 0.12], [0.12, 0.42]], CONCRETE, 6);
    ball(b, 0, 2.42, 0, [0.11, 0.15, 0.11], CONCRETE, 6, 4);
  }); // prettier-ignore
  pillar(site, [x, z], 0.4, 2.2);
}

/** The barrel lies on its side on a red stand. Its skin looks at whoever hits it. */
function drum(b: PlaceBuilder): void {
  const [wood, hide, stud]: readonly Paint[] = [
    paint(0x7a3f22),
    paint(0xefe3c8),
    paint(0x2d2620),
  ];
  if (!wood || !hide || !stud) return;
  const sides = 16;
  const rings = [[0.5, -0.62], [0.63, -0.25], [0.63, 0.25], [0.5, 0.62]] as const;
  const y = 1.45;
  const at = (r: number, side: number, out: number): readonly [number, number, number] => {
    const turn = (side / sides) * Math.PI * 2;
    return [Math.sin(turn) * r, y + Math.cos(turn) * r, out];
  };
  for (let i = 0; i < sides; i += 1) {
    rings.slice(0, -1).forEach(([r, out], k) => {
      const [far, on] = rings[k + 1]!;
      b.quad(at(far, i, on), at(far, i + 1, on), at(r, i + 1, out), at(r, i, out), wood);
      b.quad(at(r, i, out), at(r, i + 1, out), at(far, i + 1, on), at(far, i, on), wood);
    });
    b.triangle([0, y, 0.62], at(0.5, i + 1, 0.62), at(0.5, i, 0.62), hide);
    b.triangle([0, y, -0.62], at(0.5, i, -0.62), at(0.5, i + 1, -0.62), hide);
    for (const out of [-0.5, 0.5]) {
      const [sx, sy] = at(0.56, i, out);
      b.box(sx, sy - 0.03, out, 0.05, 0.05, 0.05, stud);
    }
  }
  for (const s of [-1, 1]) {
    strut(b, [s * 0.62, 0, -0.55], [s * 0.42, 1.02, 0.1], 0.13, TIN_RED);
    strut(b, [s * 0.62, 0, 0.55], [s * 0.42, 1.02, -0.1], 0.13, TIN_RED);
    b.box(s * 0.62, 0, 0, 0.16, 0.12, 1.5, TIN_RED);
  }
  b.box(0, 0.3, 0, 1.2, 0.1, 0.12, TIN_RED);
} // prettier-ignore

/** Two sticks, held at the end nearest to whoever swings them. */
function sticks(b: PlaceBuilder): void {
  for (const s of [-1, 1]) {
    strut(b, [s * 0.2, 0, 0.62], [s * 0.1, 0, 0.04], 0.045, paint(0xe2c896));
    ball(b, s * 0.1, 0, 0.04, [0.03, 0.03, 0.03], paint(0xe2c896), 5, 3);
  }
}

const DRUM_YAW = -0.5;
const STRIKE_S = 0.24;
/** So many blows in so many seconds and people stop to listen. */
const ROLL = Object.freeze({ blows: 8, withinS: 5 });

export function* peacePlaza(site: Site, { host }: SquareTools): Building<SquareLife> {
  const { b, ground } = site;
  const [px, pz] = PEACE.pagoda;
  carpet(
    site,
    (x, z) => isWithin(PEACE.plaza, x, z) && ground(x, z) < 52,
    [-957, -741, -911, -667],
    (x, z) => {
      const off = Math.hypot(x - px, z - pz);
      if (off < 11) return PAVING[2];
      return Math.floor(off / 2.6) % 4 === 0 ? PAVING[1] : PAVING[0];
    },
    0.05,
    1.75,
  );
  yield;
  yield* pagoda(site);
  yield;
  for (const [x, z] of PEACE.cherries) {
    cherry(site, x, z);
    pillar(site, [x, z], 0.25, 3);
  }
  yield;
  for (const at of PEACE.lamps) lantern(site, at);
  for (const [x, z, yaw] of PEACE.benches) {
    bench(b, x, ground(x, z), z, yaw);
    slab(site, [x, z], yaw, 1.9, 0.6, 0.8);
  }
  const stripes = Array.from({ length: 7 }, (_, i) => (i % 2 === 0 ? TIN_RED : WHITE));
  const flags = [[paint(0xf0c14b), WHITE, WHITE, paint(0xf0c14b)], [WHITE], stripes] as const;
  PEACE.flags.forEach((at, i) => {
    flagPole(site, at, 10, flags[i] ?? [WHITE]);
  });
  // The sun, on the one in the middle.
  const [sx, sz] = PEACE.flags[1]!;
  const sun = ground(sx, sz) + 10 - 0.2 - 0.85 - 0.52;
  round(10, 0.45, (dx, dy, turn) => {
    const next = turn + Math.PI / 5;
    const rim = [Math.sin(next) * 0.45, Math.cos(next) * 0.45] as const;
    for (const s of [-1, 1]) {
      const [p, q] = s > 0 ? [rim, [dx, dy]] : [[dx, dy], rim];
      const out = sz + 0.02 + s * 0.11;
      b.triangle([sx + 1.55, sun, out], [sx + 1.55 + p[0]!, sun + p[1]!, out], [sx + 1.55 + q[0]!, sun + q[1]!, out], TIN_RED); // prettier-ignore
    }
  });
  const [dx, dz] = PEACE.drum;
  const floor = ground(dx, dz) + 0.05;
  b.at(dx, floor, dz, DRUM_YAW, () => {
    b.box(0, 0, 0, 2.4, 0.16, 2.2, IRON);
    b.at(0, 0.16, 0, 0, () => {
      drum(b);
    });
  });
  slab(site, PEACE.drum, DRUM_YAW, 1.6, 1.5, 2);

  const [hx, hz] = turned(PEACE.drum, DRUM_YAW, 0, 0.75);
  const own = props(host, 'the sticks of the drum in Japantown', [
    { name: 'peace-sticks', at: [hx, floor + 1.62, hz], yaw: DRUM_YAW, build: sticks },
  ]);
  let struckS = 9;
  let side = 0;
  let blows: number[] = [];
  const strike = (): void => {
    struckS = 0;
    side = 1 - side;
    playSound(host.mixer, taiko(), 0.75, side === 0 ? -0.12 : 0.12);
  };
  return livesOn({
    step(now): void {
      const [stick] = own.up();
      struckS += now.deltaS;
      // Drawn back, and down on the skin.
      if (stick !== undefined) {
        const back = Math.max(0, 1 - struckS / STRIKE_S);
        stick.rotation.x = -0.35 - Math.sin(back * Math.PI) * 0.7;
        stick.rotation.z = (side === 0 ? -1 : 1) * back * 0.2;
      }
    },
    offer: (now) =>
      isBy(now, turned(PEACE.drum, DRUM_YAW, 0, 1.4), 1.9)
        ? {
            prompt: 'to strike the drum',
            run: () => {
              strike();
              blows = [...blows.filter((at) => now.elapsedS - at < ROLL.withinS), now.elapsedS];
              if (blows.length < ROLL.blows) return;
              blows = [];
              host.mixer.cue('applause');
            },
          }
        : null,
    leave: own.down,
  });
}
