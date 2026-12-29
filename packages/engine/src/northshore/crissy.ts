/**
 * Crissy Field: the lawn where aeroplanes came down once, the hangars beside it, the hut one warms
 * up in, the long beach with its dogs, sails in the wind, and the marsh.
 */

import type { Paint, PlaceBuilder } from '../places/place-builder.js';
import type { Building, Sight, SightHost, Spot, Yard } from '../sights/scene.js';
import { layOut, type Origin } from '../sights/shapes.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Role } from '../wharf/crowd.js';
import { bench, IRON } from '../wharf/decking.js';
import type { Spot2 } from '../wharf/wharf-plan.js';
import type { Blocker } from '../world/blockers.js';
import { hangar, hangarFloor, hangarSolids, inHangar } from './hangars.js';
import { block, board, cypress, gableRoof, litPanel, painted, palm, picnicTable, roadLamp } from './kit.js'; // prettier-ignore
import { driftwood, duneFence, marshSolids, raiseMarsh, walkAt } from './marsh.js';
import { createMovers, dog, kite, type Line, type Mover, sailor } from './movers.js';
import { ART, paintNorth } from './north-art.js';
import { HANGAR_Y, HANGARS, WARMING_HUT, WATER_Y } from './shore-plan.js';
import { type Extra, groundOr, shoreYard } from './shore-yard.js';
import { NORTH_SITES } from './sites-plan.js';

const HERE: Origin = Object.freeze({ x: NORTH_SITES.crissy.x, y: 3.6, z: NORTH_SITES.crissy.z });
type Ground = (x: number, z: number) => number;

/** How high the floors of the three sheds are; the ground under the closed ones is nearly level. */
const FLOORS = [HANGAR_Y, 3.4, 3.65] as const;

// -- The hut ---------------------------------------------------------------------------------------

const HUT_Y = 3.5;
const hut = layOut({ x: WARMING_HUT.x, y: HUT_Y, z: WARMING_HUT.z }, WARMING_HUT.yawRad);
const DOOR = hut.out(0, WARMING_HUT.long / 2 + 1);
const BOARDS: Paint = painted(ART.clap, 0xf3efe2);

function raiseHut(b: PlaceBuilder, night: boolean): void {
  const { long, wide, x, z, yawRad } = WARMING_HUT;
  const high = 4.6;
  const window = [painted(ART.pane, 0xf3efe2), painted(ART.paneLit)] as const;
  b.at(x, HUT_Y, z, yawRad, () => {
    block(b, -1, wide + 0.3, 1.02, long + 0.3, 4, { hex: 0xa9a294 }, { hex: 0xa9a294 });
    block(b, 0, wide, high, long, 3, BOARDS);
    gableRoof(b, high, wide, long, 3.1, 0.35, 5, painted(ART.tin, 0x8d8f8c), BOARDS);
    b.at(0, 0, long / 2, 0, () => {
      b.quad([-3.2, -0.06, 4.4], [3.2, -0.06, 4.4], [2.4, 0.02, 0], [-2.4, 0.02, 0], { hex: 0xb7b0a2 }); // prettier-ignore
      b.panel(0, 0, 0.05, 3.3, 3, painted(ART.barn));
      b.panel(3.4, 0, 0.05, 1, 2.3, painted(ART.door, 0xe6ddc4));
      for (const [at, up] of [
        [-3.2, 0.9],
        [0, 4.5],
      ] as const)
        // prettier-ignore
        litOr(b, at, up, 0.05, 1.05, 1.7, window, night);
      board(b, 0, 3.35, 0.12, 3.8, 0.72, ART.warmingHut, night);
      b.box(0, 4.24, 0.3, 0.5, 0.08, 0.5, IRON);
    });
    for (const s of [1, -1])
      b.at(0, 0, 0, (s * Math.PI) / 2, () => {
        for (let i = 0; i < 7; i += 1)
          litOr(b, (i / 6 - 0.5) * (long - 4), 0.95, wide / 2 + 0.05, 1.1, 1.8, window, night && i % 2 === 0); // prettier-ignore
      });
    for (const [at, on, turn] of [
      [-8.4, 9, 0.1],
      [-8.2, 4, 1.4],
      [8.3, 10, 0.3],
      [8.6, 4.5, 1.7],
      [8, -1, 0],
    ] as const)
      // prettier-ignore
      picnicTable(b, at, on, turn, -0.16);
    // Something to lean a bicycle on, and two of them.
    for (const on of [15.2, 16.4]) b.tin(-5, -0.1, on, 0.04, 0.04, 0.9, IRON, { sides: 4 });
  });
}
const litOr = (
  b: PlaceBuilder,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  both: readonly [Paint, Paint],
  isLit: boolean,
): void => {
  if (isLit) litPanel(b, x, y, z, w, h, both);
  else b.panel(x, y, z, w, h, both[0]);
};

/** A cup of something hot at the door of the hut. */
function cocoa(host: WorldHost): Extra {
  let waitS = 0;
  const cup: Spot = {
    prompt: 'for a hot cocoa',
    run: () => {
      waitS = 5;
      host.mixer.cue('crockery', { strength: 0.6 });
    },
  };
  let isDrunk = true;
  return {
    meshes: [],
    offer: ({ x, z }) => (waitS <= 0 && Math.hypot(x - DOOR[0], z - DOOR[1]) < 2.4 ? cup : null),
    step: ({ deltaS }) => {
      if (waitS === 5) isDrunk = false;
      waitS -= deltaS;
      if (isDrunk || waitS > 3.8) return;
      isDrunk = true;
      host.mixer.cue('drink', { strength: 0.8 });
    },
  };
}

// -- The field and the beach -----------------------------------------------------------------------

/** The path along the shore, from the hut to the marsh. */
const PROMENADE: readonly Spot2[] = Object.freeze([
  [-4500, -3258],
  [-4430, -3150],
  [-4352, -3082],
  [-4290, -3010],
  [-4205, -2925],
  [-4100, -2885],
  [-3900, -2868],
  [-3740, -2876],
  [-3500, -2903],
  [-3300, -2932],
  [-3120, -2970],
]);
const CYPRESSES: readonly Spot2[] = Object.freeze([
  [-4330, -3066],
  [-4318, -3052],
  [-4224, -2905],
  [-4196, -2896],
  [-3990, -2866],
  [-3964, -2872],
  [-3724, -2884],
  [-3700, -2890],
  [-3420, -2925],
  [-3396, -2932],
  [-3250, -2951],
]);
const PALMS: readonly Spot2[] = Object.freeze([
  [-4232, -2948],
  [-4222, -2941],
  [-4212, -2935],
  [-4202, -2929],
]);
const SEATS: readonly Spot2[] = Object.freeze([
  [-4270, -2994],
  [-4050, -2884],
  [-3840, -2880],
  [-3600, -2896],
  [-3350, -2930],
  [-3180, -2962],
]);
const DUNES: readonly (readonly Spot2[])[] = Object.freeze([
  [[-4180, -2928], [-4100, -2894], [-3980, -2880]], // prettier-ignore
  [[-3960, -2880], [-3860, -2884], [-3750, -2890]], // prettier-ignore
  [[-3480, -2913], [-3380, -2928], [-3290, -2942]], // prettier-ignore
]);

const ride = (path: readonly Spot2[], mps?: number): Role =>
  mps === undefined ? { doing: 'stroll', path, yaw: 0 } : { doing: 'stroll', path, yaw: 0, mps };
const at = (x: number, z: number, yaw: number, more: Partial<Role> = {}): Role => ({
  doing: 'watch',
  path: [[x, z]],
  yaw,
  ...more,
});
/** Out over the water. */
const SEAWARD = Math.PI;
const bay = (from: number, to: number, by = 0): Spot2[] =>
  PROMENADE.slice(from, to).map(([x, z]) => [x + by * 0.4, z + by]);
const inShed = (x: number, z: number, yaw: number): Role =>
  at(...inHangar(x, z), HANGARS[0].yawRad + yaw);

const ROLES: readonly Role[] = Object.freeze([
  ride(bay(0, 3)),
  ride(bay(0, 4, 1.2).reverse(), 3.2),
  at(...hut.out(-8.4, 10.2), WARMING_HUT.yawRad + Math.PI),
  at(...hut.out(8.3, 8.8), WARMING_HUT.yawRad),
  at(...hut.out(2.2, 15.4), WARMING_HUT.yawRad + 2.4),
  at(...hut.out(3.4, 16.4), WARMING_HUT.yawRad - 1.2, { isChild: true }),
  // On the floor of the open shed, at the benches and round the boat.
  inShed(-4.9, 10.8, -Math.PI / 2),
  inShed(-4.9, 7.4, -Math.PI / 2),
  inShed(4.9, 9, Math.PI / 2),
  inShed(-4.9, -3.6, -Math.PI / 2),
  inShed(4.9, -1.4, Math.PI / 2),
  inShed(1.9, 3.6, -Math.PI / 2),
  inShed(-1.8, 1.4, Math.PI / 2),
  inShed(1.2, 27.4, 0.4),
  ride([inHangar(-3, 21), inHangar(-3, -14)]),
  // Along the shore.
  ride(bay(4, 7)),
  ride(bay(4, 8, 1.4).reverse(), 3.3),
  ride(bay(6, 9, 0.8), 2.9),
  ride(bay(7, 10, 1.6).reverse()),
  ride(bay(8, 11)),
  ride(bay(8, 11, 1.2), 3.1),
  // On the sand.
  at(-4116, -2966, 2.6),
  at(-3984, -2926, SEAWARD),
  at(-3981, -2925, 2.9),
  at(-3868, -2902, SEAWARD),
  at(-3702, -2925, -2.8),
  at(-3699, -2926, SEAWARD, { isChild: true }),
  at(-3524, -2956, 2.7),
  at(-3392, -2982, SEAWARD),
  ride([[-3860, -2906], [-3740, -2925], [-3610, -2943]]), // prettier-ignore
  ride([[-3440, -2972], [-3330, -2993], [-3230, -3010]]), // prettier-ignore
  // On the lawn, and over the marsh.
  at(-4040, -2806, 1.6),
  at(-3900, -2790, 1.4, { isChild: true }),
  at(-3898, -2787, 1.2),
  ride([[-4180, -2862], [-3950, -2790], [-3720, -2730]]), // prettier-ignore
  at(-3108.6, -2912, -1.2),
  ride([[-3121, -2964], [-3110, -2930], [-3104, -2890], [-3122, -2842]]), // prettier-ignore
]);

function raiseField(b: PlaceBuilder, ground: Ground): void {
  for (const [x, z] of CYPRESSES) cypress(b, x, ground(x, z), z, 8 + Math.abs(Math.sin(x)) * 3.5);
  for (const [x, z] of PALMS) palm(b, x, ground(x, z), z, 9 + Math.abs(Math.sin(x)) * 2);
  for (const [x, z] of SEATS)
    b.at(0, ground(x, z), 0, 0, () => {
      bench(b, x, z, SEAWARD);
    });
  for (const line of DUNES) duneFence(b, line, ground);
  driftwood(b, ground);
  // Towels, a windbreak and a bucket.
  for (const [x, z, hex, turn] of [
    [-3983, -2923, 0x2f8fa0, 0.3],
    [-3866, -2899, 0xd9423a, -0.4],
    [-3700, -2922, 0xf0b53a, 0.2],
    [-3390, -2979, 0x6c5aa8, 0.5],
    [-4038, -2804, 0xd9843a, 1.1],
  ] as const)
    b.at(x, ground(x, z) + 0.06, z, turn, () => {
      b.quad([-1, 0, 0.7], [1, 0, 0.7], [1, 0, -0.7], [-1, 0, -0.7], { hex });
      b.quad([-1, 0.01, 0.15], [1, 0.01, 0.15], [1, 0.01, -0.15], [-1, 0.01, -0.15], { hex: 0xf6f1e4 }); // prettier-ignore
      b.tin(1.5, 0, 0.4, 0.13, 0.17, 0.26, { hex: 0xe4574a }, { sides: 6, top: { hex: 0xd9c49a } });
    });
  // A sock that shows which way the wind goes, as a field for aeroplanes has.
  const [wx, wz] = [-4236, -2872];
  const y = ground(wx, wz);
  b.tin(wx, y, wz, 0.12, 0.07, 7, { hex: 0xf4f2ea }, { sides: 5 });
  b.at(wx, y + 6.7, wz, Math.PI / 2, () => {
    for (let i = 0; i < 4; i += 1) {
      const [r, s] = [0.44 - i * 0.07, 0.44 - (i + 1) * 0.07];
      const paint: Paint = { hex: i % 2 === 0 ? 0xe8602c : 0xf4f2ea };
      for (let k = 0; k < 6; k += 1) {
        const [p, q] = [(k / 6) * 6.2832, ((k + 1) / 6) * 6.2832];
        const [from, to] = [0.1 + i * 0.75, 0.1 + (i + 1) * 0.75];
        const on = (a: number, rad: number, z: number): [number, number, number] => [Math.cos(a) * rad, Math.sin(a) * rad - z * 0.12, z]; // prettier-ignore
        b.quad(on(p, r, from), on(p, s, to), on(q, s, to), on(q, r, from), paint);
        b.quad(on(p, r, from), on(q, r, from), on(q, s, to), on(p, s, to), paint);
      }
    }
  });
  for (const [x, z, yaw] of [
    [-4352, -3034, 1.3],
    [-4342, -2962, 1.3],
    [-4322, -2882, 1.2],
    [-4512, -3256, 0.4],
  ] as const)
    // prettier-ignore
    roadLamp(b, x, z, yaw, ground(x, z));
}

/** Somebody on a board, pulled along by a kite. */
function surfers(): { movers: Mover[]; lines: Line[] } {
  const runs = [
    [[-4090, -3080], [-3640, -3050], 74, 0], // prettier-ignore
    [[-3560, -3090], [-4000, -3120], 88, 31], // prettier-ignore
    [[-3300, -3110], [-3720, -3130], 80, 52], // prettier-ignore
  ] as const;
  const hues = [
    [0xe4574a, 0xf6f1e4],
    [0x2f8fc4, 0xf0c33a],
    [0x2f9f72, 0xf08a3a],
  ] as const;
  const movers: Mover[] = [];
  const lines: Line[] = [];
  runs.forEach(([from, to, lapS, beat], i) => {
    const rider = sailor(from, to, lapS, beat, WATER_Y, true);
    const up: Mover['pose'] = (out, t) => {
      rider.pose(out, t);
      out.x += 15;
      out.z += Math.sin(t * 0.4 + beat) * 4;
      out.y = WATER_Y + 14 + Math.sin(t * 0.7 + beat) * 1.6;
      out.yaw = -Math.PI / 2;
      out.pitch = -0.7;
      out.roll = Math.sin(t * 0.5 + beat) * 0.3;
    };
    movers.push(rider, { farM: 700, build: kite(hues[i] ?? hues[0], 2.2), pose: up });
    lines.push({
      farM: 160,
      paint: { hex: 0xf4f2ea },
      ends: (a, z, t) => {
        rider.pose(a, t);
        a.y += 1.6;
        up(z, t);
      },
    });
  });
  return { movers, lines };
}

/** 0 the hut, 1 the hangars, 2 and 3 the field and its beach, 4 the marsh. */
const partAt = (x: number, z: number): number => {
  if (z < -3180) return 0;
  if (x < -4300) return 1;
  if (x < -3860) return 2;
  return x < -3560 ? 3 : 4;
};

const crissySolids = (ground: Ground): Blocker[] => [
  ...hangarSolids(FLOORS),
  ...marshSolids(),
  hut.solid(-WARMING_HUT.wide / 2, -WARMING_HUT.long / 2, WARMING_HUT.wide / 2, WARMING_HUT.long / 2, 8), // prettier-ignore
  ...[...CYPRESSES, ...PALMS].map(([x, z]) =>
    layOut({ x, y: ground(x, z), z }, 0).solid(-0.4, -0.4, 0.4, 0.4, 5),
  ),
];

function* yard({ host }: SightHost, night: boolean): Building<Yard> {
  const known = (x: number, z: number): number =>
    z < -3180 ? 3.4 : x < -4300 ? 3.6 : z > -2895 ? 3.9 : 2.2;
  const ground: Ground = (x, z) => groundOr(host, x, z, known(x, z), 4);
  // Nobody is out on the water behind a kite after dark.
  const { movers, lines } = night ? { movers: [], lines: [] } : surfers();
  const moving = createMovers(
    host,
    'crissy-movers',
    HERE,
    [
      ...movers,
      ...dog([-3990, -2932], [16, 3], 0xb98a4e, 0.55, 3, ground),
      ...dog([-3700, -2936], [18, 3], 0xe6dcc8, 0.5, 9, ground),
      ...dog([-3400, -2990], [15, 3], 0x3a332e, 0.6, 6, ground),
      ...dog([-3900, -2796], [20, 9], 0x8a5a34, 0.52, 13, ground),
      sailor([-3500, -3500], [-4300, -3620], 260, 40, WATER_Y),
      sailor([-3900, -3750], [-2900, -3560], 300, 150, WATER_Y),
    ],
    lines,
  );
  yield;
  return yield* shoreYard(host, {
    name: 'crissy',
    here: HERE,
    *build(b) {
      for (const [i, plan] of HANGARS.entries()) {
        hangar(b, plan, FLOORS[i] ?? HANGAR_Y, i === 0, night);
        yield;
      }
      raiseHut(b, night);
      yield;
      raiseField(b, ground);
      yield;
      yield* raiseMarsh(b, ground);
    },
    partOf: partAt,
    companies: [
      {
        laid: layOut({ x: 0, y: 0, z: 0 }, 0),
        roles: ROLES,
        pieceOf: ({ path }) => {
          const part = partAt(path[0]?.[0] ?? 0, path[0]?.[1] ?? 0);
          return part < 2 ? 0 : part === 4 ? 2 : 1;
        },
        floorAt: (x, z) => land(x, z) ?? ground(x, z),
      },
    ],
    flags: [],
    pots: [],
    hung: [],
    gulls: [
      { x: 180, y: 14, z: 30, r: 26, mps: 7, turn: 0 },
      { x: -200, y: 18, z: -10, r: 34, mps: 8, turn: 2 },
      { x: 560, y: 12, z: 20, r: 24, mps: 6, turn: 4 },
      { x: -580, y: 16, z: -300, r: 28, mps: 7, turn: 1 },
    ],
    solids: crissySolids(ground),
    extras: [moving, cocoa(host)],
    landAt: land,
    quayY: 3,
    hears: (x, z) => {
      if (hangarFloor(x, z) !== null) return 'worksite';
      if (x > -3640 && z > -2960) return 'ambBirds';
      return x > -4260 && z > -2885 ? 'ambWind' : 'ambWater';
    },
  });
}
const land = (x: number, z: number): number | null => hangarFloor(x, z) ?? walkAt(x, z);

export function crissyField(sight: SightHost): Sight {
  return {
    doors: [],
    paint: () => paintNorth(sight.picture),
    yard: (night) => yard(sight, night),
    isLitByNight: true,
    halls: {},
  };
}
