/**
 * The Marina: a long lawn where kites are flown, a harbour full of masts at either end of it, the
 * houses that look at the bay, and out on the jetty the organ that the waves play.
 */

import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building, Sight, SightHost, Spot, Yard } from '../sights/scene.js';
import { ball, layOut, meshesOf, type Origin, outlined, facingOut, strut } from '../sights/shapes.js'; // prettier-ignore
import { playSound, sound } from '../sights/sounds.js';
import type { Role } from '../wharf/crowd.js';
import { bench, DARK, IRON, lampPost, WHITE } from '../wharf/decking.js';
import { buildMarina, type Harbour } from '../wharf/marina.js';
import type { Spot2 } from '../wharf/wharf-plan.js';
import type { Blocker } from '../world/blockers.js';
import { EAST_HARBOUR, harbourFloor, WEST_HARBOUR } from './harbours.js';
import { raiseRow, rowSolids } from './houses.js';
import { cypress } from './kit.js';
import { createMovers, dog, kite, type Line, type Mover, sailor } from './movers.js';
import { paintNorth } from './north-art.js';
import { ORGAN, WATER_Y } from './shore-plan.js';
import { type Extra, groundOr, shoreYard } from './shore-yard.js';
import { NORTH_SITES } from './sites-plan.js';

const HERE: Origin = Object.freeze({ x: NORTH_SITES.marina.x, y: 3.6, z: NORTH_SITES.marina.z });
type Ground = (x: number, z: number) => number;

// -- The harbours ----------------------------------------------------------------------------------

/** Docks and boats as something of a yard, which both of the places beside a harbour have. */
export function* harbourOf(
  host: WorldHost,
  name: string,
  at: Origin,
  harbour: Harbour,
): Building<Extra> {
  const { docks, boats, step } = yield* buildMarina(host, name, at, harbour);
  const built = docks.finish();
  const floats = meshesOf(host, `${name}-docks`, built, at);
  for (const mesh of floats) mesh.receiveShadow = true;
  return { meshes: [boats, ...floats], step, light: built.light };
}

// -- The organ -------------------------------------------------------------------------------------

/** Where the pipes come up out of the stones, round the court one sits in. */
const PIPES: readonly Spot2[] = Object.freeze(
  [-1.9, -1.35, -0.8, -0.25, 0.3, 0.85, 1.4].map((turn, i): Spot2 => {
    const r = 5.7 + (i % 2) * 0.5;
    return [ORGAN.x + 6 + Math.sin(turn) * r, ORGAN.z + 2 - Math.cos(turn) * r];
  }),
);
/** The steps round the court: how far out each is, how high, and of how many stones. */
const TERRACES = [
  [3.5, 0.38, 13],
  [4.4, 0.76, 16],
  [5.3, 1.12, 19],
] as const;
const [FIRST_TURN, TURNS] = [-2.2, 3.9];
const COURT: Spot2 = [ORGAN.x + 6, ORGAN.z + 2];
/** How far above the court one stands on its steps. */
export function terraceAt(x: number, z: number): number | null {
  const [dx, dz] = [x - COURT[0], COURT[1] - z];
  const on = Math.atan2(dx, dz) - FIRST_TURN;
  if (on < -0.05 || on > TURNS + 0.05) return null;
  const off = Math.hypot(dx, dz);
  return TERRACES.find(([r]) => Math.abs(off - r) <= 0.46)?.[1] ?? null;
}
const HEARD_M = 70;
const EAR_M = 2.1;

/** Water that goes up a pipe and lets the air out of it: a low note with a gulp in the middle. */
const note = (i: number): Float32Array =>
  sound(`north-organ-${String(i)}`, 3.6, () => {
    const hz = [55, 73.4, 82.4, 61.7][i % 4] ?? 55;
    let phase = 0;
    return (t) => {
      const swell = Math.sin(Math.min(1, t / 3.6) * Math.PI) ** 1.6;
      phase += (hz * (1 + 0.05 * Math.sin(t * 2.2 + i))) / 22_050;
      const pipe = Math.sin(phase * 6.283) + Math.sin(phase * 12.57) * 0.45 + Math.sin(phase * 18.85) * 0.2; // prettier-ignore
      const gulp = Math.max(0, Math.sin(t * (9 + i))) ** 6;
      return pipe * swell * (0.3 + gulp * 0.22);
    };
  });

function raiseOrgan(b: PlaceBuilder, y: number): void {
  const [cx, cz] = COURT;
  const stones = [0xb4aea2, 0x9d978c, 0xc9c3b5, 0xa8a196, 0xbdb3a3] as const;
  // Kerbs and lintels of an old graveyard, laid as steps round a small court.
  for (const [r, high, count] of TERRACES)
    for (let i = 0; i < count; i += 1) {
      const turn = FIRST_TURN + (i / (count - 1)) * TURNS;
      const odd = Math.sin(i * 7 + r * 3);
      b.at(cx + Math.sin(turn) * r, y - 0.7, cz - Math.cos(turn) * r, odd * 0.05 - turn, () => {
        b.box(0, 0, 0, (TURNS * r) / count - 0.03, high + 0.7 + odd * 0.03, 0.88, {
          hex: stones[(i * 3 + Math.round(r)) % 5] ?? stones[0],
        });
      });
    }
  b.tin(cx, y - 0.4, cz, 2.9, 2.9, 0.44, { hex: 0xcac3b4 }, { sides: 12 });
  PIPES.forEach(([x, z], i) => {
    const [dx, dz] = [cx - x, cz - z];
    const long = Math.hypot(dx, dz);
    const [ux, uz] = [dx / long, dz / long];
    const top = y + 2 + (i % 3) * 0.28;
    const pipe: Paint = { hex: 0xd9d4c6 };
    b.tin(x, y - 1, z, 0.24, 0.24, top - y + 1, pipe, { sides: 7, top: null });
    ball(b, x, top, z, [0.25, 0.24, 0.25], pipe, 7, 4);
    strut(b, [x, top, z], [x + ux * 0.55, top + 0.05, z + uz * 0.55], 0.42, pipe);
    strut(b, [x + ux * 0.53, top + 0.05, z + uz * 0.53], [x + ux * 0.57, top + 0.05, z + uz * 0.57], 0.32, DARK); // prettier-ignore
  });
}

function organ(host: WorldHost): Extra {
  let nextS = 0;
  let earS = 0;
  let turn = 0;
  const listen: Spot = {
    prompt: 'to put an ear to a pipe',
    run: () => {
      earS = 7;
      nextS = 0;
    },
  };
  return {
    meshes: [],
    offer: (now) =>
      earS <= 0 && PIPES.some(([x, z]) => Math.hypot(x - now.x, z - now.z) < EAR_M) ? listen : null,
    step: (now) => {
      nextS -= now.deltaS;
      earS -= now.deltaS;
      const off = Math.hypot(now.x - ORGAN.x - 6, now.z - ORGAN.z - 2);
      if (nextS > 0 || off > HEARD_M) return;
      nextS = (earS > 0 ? 1.1 : 2.4) + ((turn * 7) % 5) * 0.22;
      turn += 1;
      const near = (1 - off / HEARD_M) ** 2;
      playSound(host.mixer, note((turn * 3) % 4), near * (earS > 0 ? 0.75 : 0.32));
    },
  };
}

// -- The green -------------------------------------------------------------------------------------

/** Somebody with a kite, and how long the string is. */
const FLYERS: readonly (readonly [x: number, z: number, outM: number, upM: number])[] =
  Object.freeze([
    [-1858, -3066, 26, 21],
    [-1812, -3088, 33, 30],
    [-1766, -3078, 24, 18],
    [-1702, -3098, 36, 34],
    [-1650, -3110, 22, 24],
    [-1590, -3122, 30, 27],
  ]);
const KITES = [
  [0xe4574a, 0xf6f1e4],
  [0x2f8fc4, 0xf0c33a],
  [0x7a4fa8, 0xf08a3a],
  [0xf0c33a, 0xd9423a],
  [0x2f9f72, 0xf6f1e4],
  [0xe85fa0, 0x3a5fc4],
] as const;
/** The wind off the ocean, the way the flags go as well. */
const WIND: Spot2 = [0.98, -0.18];
const ARM = 1.25;

function flown(floorAt: Ground): { kites: Mover[]; strings: Line[] } {
  const place = (i: number, out: { x: number; y: number; z: number }, t: number): void => {
    const [x, z, off, up] = FLYERS[i] ?? [0, 0, 0, 0];
    const beat = i * 1.9;
    const aside = Math.sin(t * 0.5 + beat) * off * 0.22;
    out.x = x + WIND[0] * off - WIND[1] * aside;
    out.z = z + WIND[1] * off + WIND[0] * aside;
    out.y = floorAt(x, z) + up + Math.sin(t + beat * 2) * up * 0.09;
  };
  return {
    kites: FLYERS.map((_, i): Mover => ({
      farM: 420,
      build: (b) => {
        kite(KITES[i] ?? KITES[0])(b);
      },
      pose: (out, t) => {
        place(i, out, t);
        // It looks down at whoever has hold of it.
        out.yaw = Math.atan2(-WIND[0], -WIND[1]);
        out.pitch = -0.6;
        out.roll = Math.cos(t * 0.5 + i * 1.9) * 0.55;
      },
    })),
    strings: FLYERS.map(([x, z], i): Line => ({
      farM: 90,
      paint: { hex: 0xf4f2ea },
      ends: (from, to, t) => {
        from.x = x + WIND[0] * 0.35;
        from.z = z + WIND[1] * 0.35;
        from.y = floorAt(x, z) + ARM;
        place(i, to, t);
      },
    })),
  };
}

/** Two who throw a disc to each other. */
const THROWERS: readonly [Spot2, Spot2] = [
  [-1738, -3108],
  [-1716, -3104],
];
const disc = (floorAt: Ground): Mover => ({
  farM: 110,
  build: (b) => {
    b.tin(0, 0, 0, 0.15, 0.13, 0.04, { hex: 0xf08a3a }, { sides: 8, under: { hex: 0xd9702a } });
  },
  pose: (out, t) => {
    const way = (t / 2.6) % 2;
    const [p, q] = way < 1 ? THROWERS : ([THROWERS[1], THROWERS[0]] as const);
    // It is held for a moment before it goes back.
    const on = Math.min(1, (way % 1) * 1.7);
    out.x = p[0] + (q[0] - p[0]) * on;
    out.z = p[1] + (q[1] - p[1]) * on + Math.sin(on * Math.PI) * 1.6;
    out.y = floorAt(out.x, out.z) + 1.15 + Math.sin(on * Math.PI) * 1.5;
    out.yaw = t * 12;
    out.pitch = 0;
    out.roll = Math.sin(on * Math.PI) * 0.25;
  },
});

const PATH: readonly Spot2[] = Object.freeze([
  [-2012, -3080],
  [-1840, -3108],
  [-1668, -3137],
  [-1508, -3163],
]);
const facing = ([x, z]: Spot2, [tx, tz]: Spot2, more: Partial<Role> = {}): Role => ({
  doing: 'watch',
  path: [[x, z]],
  yaw: Math.atan2(tx - x, tz - z),
  ...more,
});
const beside = (path: readonly Spot2[], by: number): Spot2[] => path.map(([x, z]) => [x, z + by]);

/** They go home when it is dark, and take the kites and the disc with them. */
const PLAYERS: readonly Role[] = Object.freeze([
  ...FLYERS.map(([x, z], i) => facing([x, z], [x + 5, z - 1], { isChild: i % 3 === 1 })),
  facing([-1814.6, -3087], [-1780, -3094]),
  facing([-1652.4, -3109], [-1620, -3116]),
  facing(THROWERS[0], THROWERS[1]),
  facing(THROWERS[1], THROWERS[0]),
]);
const ROLES: readonly Role[] = Object.freeze([
  // They run along the water, and others walk there.
  { doing: 'stroll', path: PATH, yaw: 0, mps: 3.1 },
  { doing: 'stroll', path: [...beside(PATH, 2)].reverse(), yaw: 0, mps: 3.4 },
  { doing: 'stroll', path: beside(PATH, 3.2), yaw: 0, mps: 2.8 },
  { doing: 'stroll', path: [[-1690, -3134], [-1540, -3158]], yaw: 0 }, // prettier-ignore
  { doing: 'stroll', path: [[-1900, -3096], [-1760, -3119]], yaw: 0 }, // prettier-ignore
  // On the grass, with something to eat.
  facing([-1786, -3102], [-1784, -3100]),
  facing([-1783, -3099], [-1785, -3101]),
  facing([-1622, -3098], [-1620, -3097]),
  facing([-1618, -3096], [-1620, -3097], { isChild: true }),
  facing([-1688, -3086], [-1680, -3088]),
  // With their dogs.
  facing([-1838, -3092], [-1828, -3090]),
  facing([-1566, -3112], [-1576, -3114]),
  // In front of the houses.
  { doing: 'stroll', path: [[-1966, -2990], [-1866, -3006]], yaw: 0 }, // prettier-ignore
  { doing: 'stroll', path: [[-1640, -3043], [-1764, -3022]], yaw: 0 }, // prettier-ignore
  // Out by the organ, and on the docks.
  facing([-1842.8, -3321.4], [-1843, -3330], { isSeated: false }),
  facing([-1841, -3320.6], [-1846, -3329]),
  { doing: 'stroll', path: [[-1857, -3299], [-1849, -3316]], yaw: 0 }, // prettier-ignore
  { doing: 'stroll', path: [[-2068, -3077], [-2150, -3063]], yaw: 0 }, // prettier-ignore
  { doing: 'stroll', path: [[-1440, -3157], [-1340, -3174.3]], yaw: 0 }, // prettier-ignore
]);

const BENCHES = [0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92] as const;
/** The trees at the end of the harbour, which the wind has had its way with. */
const TREES: readonly Spot2[] = [
  [-2040, -3084],
  [-2046, -3092],
  [-2034, -3094],
  [-1478, -3168],
  [-1470, -3160],
];

function raiseGreen(b: PlaceBuilder, ground: Ground): void {
  const [first, last] = [PATH[0] ?? [0, 0], PATH[3] ?? [0, 0]];
  const along = Math.atan2(last[0] - first[0], last[1] - first[1]);
  for (const t of BENCHES) {
    const [x, z] = [first[0] + (last[0] - first[0]) * t, first[1] + (last[1] - first[1]) * t + 5.5];
    const y = ground(x, z);
    b.at(0, y, 0, 0, () => {
      bench(b, x, z, along + Math.PI / 2);
      lampPost(b, x + 6, z - 1, 0, 4.6);
    });
  }
  for (const [x, z, hex] of [
    [-1784.6, -3100.6, 0xd9423a],
    [-1620, -3097, 0x3a6fb0],
    [-1687, -3087, 0xf0c33a],
  ] as const)
    b.at(x, ground(x, z) + 0.05, z, 0.4, () => {
      b.quad([-1.1, 0, 0.8], [1.1, 0, 0.8], [1.1, 0, -0.8], [-1.1, 0, -0.8], { hex });
      b.quad([-1.1, 0.01, 0.2], [1.1, 0.01, 0.2], [1.1, 0.01, -0.2], [-1.1, 0.01, -0.2], WHITE);
      b.box(0.5, 0, 0.1, 0.42, 0.28, 0.3, { hex: 0xb98a55 });
    });
  // A net, for whoever comes with a ball.
  const [nx, nz] = [-1545, -3128];
  b.at(nx, ground(nx, nz), nz, along + Math.PI / 2, () => {
    for (const s of [-1, 1]) b.tin(s * 4.6, 0, 0, 0.07, 0.06, 2.5, IRON, { sides: 5 });
    for (let i = 0; i <= 4; i += 1) b.box(0, 1.4 + i * 0.25, 0, 9.2, 0.03, 0.02, WHITE);
    for (let i = 0; i <= 18; i += 1) b.box((i / 18 - 0.5) * 9.2, 1.4, 0, 0.02, 1, 0.02, WHITE);
  });
  for (const [x, z] of TREES) cypress(b, x, ground(x, z), z, 7.5 + Math.abs(Math.sin(x)) * 2.5);
}

const greenSolids = (ground: Ground): Blocker[] => [
  ...rowSolids(),
  ...TREES.map(([x, z]) => layOut({ x, y: ground(x, z), z }, 0).solid(-0.4, -0.4, 0.4, 0.4, 5)),
  ...PIPES.map(([x, z]) => outlined(facingOut([[x - 0.3, z - 0.3], [x + 0.3, z - 0.3], [x + 0.3, z + 0.3], [x - 0.3, z + 0.3]]), 5)), // prettier-ignore
];

/** 0 the western harbour, 1 and 2 the houses, 3 the organ, 4 the green. */
const partAt = (x: number, z: number): number => {
  if (z < -3240) return 3;
  if (x < -1862 && z > -3030) return 1;
  if (z > -3074 + (x + 1998) * -0.14) return x < -1720 ? 1 : 2;
  return x < -2020 ? 0 : 4;
};

function* yard({ host }: SightHost, night: boolean): Building<Yard> {
  const known = (x: number, z: number): number =>
    z < -3240 ? 2.65 : z < -3150 ? 3.1 : z > -3060 ? 5.4 : x < -2020 ? 4 : 3.8;
  const ground: Ground = (x, z) => groundOr(host, x, z, known(x, z), 4);
  const west = yield* harbourOf(host, 'marina-west', HERE, WEST_HARBOUR);
  const east = yield* harbourOf(host, 'marina-east', HERE, EAST_HARBOUR);
  const { kites, strings } = flown(ground);
  const movers = createMovers(
    host,
    'marina-movers',
    HERE,
    [
      ...(night ? [] : [...kites, disc(ground)]),
      ...dog([-1824, -3090], [13, 4], 0xb98a4e, 0.5, 2, ground),
      ...dog([-1582, -3115], [15, 5], 0x3a332e, 0.58, 8, ground),
      ...dog([-1690, -3112], [18, 6], 0xe6dcc8, 0.44, 11, ground),
      sailor([-1500, -3420], [-2200, -3560], 210, 20, WATER_Y),
      sailor([-1250, -3600], [-1950, -3390], 260, 120, WATER_Y),
      sailor([-2300, -3700], [-1700, -3480], 230, 60, WATER_Y),
    ],
    night ? [] : strings,
  );
  yield;
  const court = ground(...COURT);
  const land = (x: number, z: number): number | null => {
    const up = terraceAt(x, z);
    return up === null ? harbourFloor(x, z) : court + up;
  };
  return yield* shoreYard(host, {
    name: 'marina',
    here: HERE,
    *build(b) {
      yield* raiseRow(b, ground, night);
      raiseGreen(b, ground);
      raiseOrgan(b, court);
    },
    partOf: partAt,
    companies: [
      {
        laid: layOut({ x: 0, y: 0, z: 0 }, 0),
        roles: night ? ROLES : [...PLAYERS, ...ROLES],
        pieceOf: ({ path }) => {
          const part = partAt(path[0]?.[0] ?? 0, path[0]?.[1] ?? 0);
          return part === 3 ? 1 : 0;
        },
        floorAt: (x, z) => land(x, z) ?? ground(x, z),
      },
    ],
    flags: [],
    pots: [],
    hung: [],
    gulls: [
      { x: -300, y: 16, z: 40, r: 30, mps: 7, turn: 0 },
      { x: 40, y: 22, z: -70, r: 34, mps: 8, turn: 2 },
      { x: -50, y: 9, z: -200, r: 18, mps: 6, turn: 4 },
      { x: 420, y: 18, z: 10, r: 30, mps: 7, turn: 1 },
    ],
    solids: greenSolids(ground),
    extras: [west, east, movers, organ(host)],
    landAt: land,
    quayY: 3,
    hears: (x, z) => {
      if (z < -3240) return 'ambWater';
      if (harbourFloor(x, z) !== null || x < -2030 || x > -1470) return 'ambHarbour';
      return z < -3118 ? 'ambWater' : null;
    },
  });
}

export function marinaGreen(sight: SightHost): Sight {
  return {
    doors: [],
    paint: () => paintNorth(sight.picture),
    yard: (night) => yard(sight, night),
    isLitByNight: true,
    halls: {},
  };
}
