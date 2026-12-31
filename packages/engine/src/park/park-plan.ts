/**
 * Golden Gate Park in numbers: where its great places stand, which way they face, and what they
 * want cleared of the open data. The outlines are the park's own, from OpenStreetMap. Nothing here
 * draws, so the bake and the tests can read it too.
 */

import type { OuterPlace } from '../outer/areas/area.js';
import type { SightSign } from '../ui/map-pins.js';
import { chanceAt } from '../world/sf-furniture.js';

export type Spot2 = readonly [x: number, z: number];
export type Ring = readonly Spot2[];

/** A place with axes of its own. `yawRad` is where its front looks: 0 is south, a quarter east. */
export interface Site {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
}

const site = (x: number, y: number, z: number, yawRad: number): Site =>
  Object.freeze({ x, y, z, yawRad });

// prettier-ignore
export const PARK_EDGE: Ring = Object.freeze([
  [-8033, 1143], [-8007, 1372], [-8010, 1639], [-3467, 1391], [-3325, 1437], [-3064, 1395],
  [-3067, 1370], [-2992, 1364], [-3135, 471], [-4057, 616], [-8066, 850],
]);

/** The middle of the glass house, under its dome. */
export const CONSERVATORY = site(-3611, 76.4, 699, 0.09);
/** The middle fountain. South on its axes is the band shell, and east is the Academy. */
export const CONCOURSE = site(-4251, 72.6, 917, -0.841);
export const BANDSHELL = site(-4342, 73.4, 998, 2.303);
/** The middle of the long front, which the building lies behind. */
export const DE_YOUNG = site(-4333, 75.6, 853, 0.736);
export const ACADEMY = site(-4162, 76.4, 969.5, -2.409);
export const TEA_GARDEN = site(-4458, 75.4, 970, 0);
export const BOATHOUSE = site(-5097, 88.3, 920.5, 0.04);
export const PAVILION = site(-4789, 88.4, 1169, -1.75);
export const CAROUSEL = site(-3418.5, 74.8, 1221, 0);
export const RINK = site(-3944, 73.6, 682, 0.3);
export const DUTCH_MILL = site(-7938, 10.1, 940, 2.2);
export const MURPHY_MILL = site(-7875.4, 8.6, 1544.6, -1.9);
/** The brick house of whoever minded that mill. */
export const COTTAGE = site(-7853, 0, 1526, -0.42);
/** Six columns of a house that the fire of 1906 left standing, by Lloyd Lake. */
export const PORTALS = site(-5570, 60, 902, 0.5);
/** The Rose Garden: twelve beds in rows, between two hedges. */
export const ROSES = site(-4586, 68, 757, 0.42);
/** The way into the Botanical Garden. */
export const GATE = site(-4500, 73, 1096, Math.PI);

export const DE_YOUNG_SIZE = Object.freeze({ half: 72, deep: 76, high: 13 });
/** Where its tower stands on the axes of the building. */
export const TOWER = Object.freeze({ x: 67, z: -60, high: 44, floor: 37.6 });
export const ACADEMY_SIZE = Object.freeze({ half: 77.5, deep: 96, high: 11 });

type Axes = Pick<Site, 'x' | 'z' | 'yawRad'>;

export function outOf(at: Axes, x: number, z: number): Spot2 {
  const [s, c] = [Math.sin(at.yawRad), Math.cos(at.yawRad)];
  return [at.x + x * c + z * s, at.z - x * s + z * c];
}

export function intoSite(at: Site, x: number, z: number): Spot2 {
  const [s, c] = [Math.sin(at.yawRad), Math.cos(at.yawRad)];
  const [dx, dz] = [x - at.x, z - at.z];
  return [dx * c - dz * s, dx * s + dz * c];
}

/** The corners of a rectangle on a place's own axes. */
export const boxAt = (at: Site, x0: number, z0: number, x1: number, z1: number): Ring =>
  Object.freeze([outOf(at, x0, z0), outOf(at, x1, z0), outOf(at, x1, z1), outOf(at, x0, z1)]);

export function holds(ring: Ring, x: number, z: number): boolean {
  let isIn = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [ax, az] = ring[i]!;
    const [bx, bz] = ring[j]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) isIn = !isIn;
  }
  return isIn;
}

/** How far a point is from the nearest side of a ring, inside it or out. */
export function sideOf(ring: Ring, x: number, z: number): number {
  let least = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [ax, az] = ring[i]!;
    const [bx, bz] = ring[j]!;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return least;
}

export const inThePark = (x: number, z: number): boolean =>
  x > -8067 && x < -2991 && z > 470 && z < 1640 && holds(PARK_EDGE, x, z);

// prettier-ignore
export const CONSERVATORY_LAWN: Ring = Object.freeze([
  [-3655, 760], [-3661, 766], [-3663, 774], [-3661, 780], [-3652, 787], [-3595, 781], [-3553, 776],
  [-3548, 772], [-3545, 763], [-3548, 753], [-3556, 747],
]);
// prettier-ignore
export const TEA_GARDEN_EDGE: Ring = Object.freeze([
  [-4402, 931.6], [-4458.6, 1021], [-4514, 1023.7], [-4545.6, 984.6], [-4549.8, 971.4],
  [-4544, 940.5], [-4462.6, 876.5],
]);
// prettier-ignore
export const ROSE_GARDEN: Ring = Object.freeze([
  [-4606, 698], [-4589, 742], [-4550, 811], [-4567, 822], [-4582, 795], [-4596, 797], [-4607, 790],
  [-4607, 770], [-4598, 763], [-4621, 709], [-4615, 700],
]);
// prettier-ignore
export const HIPPIE_HILL: Ring = Object.freeze([
  [-3440, 987], [-3395, 960], [-3357, 998], [-3404, 1035], [-3454, 1049], [-3442, 1028],
]);
// prettier-ignore
export const SHARON_MEADOW: Ring = Object.freeze([
  [-3484, 1064], [-3472, 1122], [-3457, 1155], [-3432, 1163], [-3385, 1135], [-3335, 1045],
  [-3334, 1020], [-3395, 960], [-3436, 982], [-3449, 1043], [-3477, 1049],
]);
// prettier-ignore
export const PADDOCK: Ring = Object.freeze([
  [-7074.8, 1139.3], [-7107.7, 1101.4], [-7127.1, 975.1], [-7078.7, 952.4], [-7067.9, 959.2],
  [-6948.3, 902.6], [-6898.7, 913.5], [-6865.4, 961.7], [-6838.8, 975.3], [-6780.4, 973.2],
  [-6762.3, 1035.5], [-6946.9, 1090.2],
]);
// prettier-ignore
export const POLO_FIELD: Ring = Object.freeze([
  [-6299, 1243], [-6246, 1207], [-6226, 1163], [-6224, 1130], [-6235, 1089], [-6259, 1058],
  [-6293, 1036], [-6331, 1029], [-6379, 1038], [-6661, 1145], [-6711, 1194], [-6723, 1244],
  [-6715, 1285], [-6691, 1320], [-6656, 1344], [-6611, 1352], [-6574, 1346],
]);
// prettier-ignore
export const TULIP_GARDEN: Ring = Object.freeze([
  [-7927, 941], [-7920, 937], [-7902, 950], [-7907, 967], [-7919, 983], [-7939, 977], [-7934, 962],
  [-7937, 953],
]);
// prettier-ignore
export const RINK_EDGE: Ring = Object.freeze([
  [-3962, 699.5], [-3949.6, 705], [-3942, 704], [-3924.3, 650.6], [-3934.4, 652], [-3952, 658],
]);

/** Grass that is kept open: a few trees on it at most. */
// prettier-ignore
export const MEADOWS: readonly Ring[] = Object.freeze([
  CONSERVATORY_LAWN, HIPPIE_HILL, SHARON_MEADOW, ROSE_GARDEN, PADDOCK, POLO_FIELD, TULIP_GARDEN,
  // Peacock Meadow, and the lawns down from Kezar to the first bend of the promenade.
  [[-3410, 850], [-3400, 790], [-3352, 784], [-3346, 846]],
  [[-3182, 946], [-3178, 880], [-3128, 850], [-3076, 862], [-3080, 935]],
  // The lawn over the promenade from the Dahlia Dell, and the one behind the tennis courts.
  [[-3533, 800], [-3515, 722], [-3440, 730], [-3446, 836]],
  // Lindley, Hellman Hollow, Marx, Speedway, and the great one of the Botanical Garden.
  [[-6515, 940], [-6400, 895], [-6190, 905], [-6025, 935], [-6040, 990], [-6260, 985], [-6480, 1000]],
  [[-6197, 1075], [-6120, 1000], [-5900, 1010], [-5700, 985], [-5510, 1040], [-5520, 1120], [-5760, 1105], [-5990, 1180], [-6150, 1165]],
  [[-5900, 850], [-5820, 806], [-5670, 830], [-5656, 900], [-5740, 924], [-5880, 905]],
  [[-7078, 1390], [-6960, 1362], [-6830, 1385], [-6840, 1450], [-7000, 1457]],
  [[-4364, 1280], [-4330, 1240], [-4270, 1245], [-4257, 1300], [-4300, 1327], [-4350, 1322]],
  [[-4627, 1290], [-4590, 1226], [-4535, 1240], [-4532, 1320], [-4580, 1356]],
  // Between the lake's drive and the promenade, and east of the archery range.
  [[-4819, 960], [-4800, 890], [-4720, 900], [-4695, 950], [-4740, 972]],
  [[-5468, 1000], [-5440, 950], [-5340, 950], [-5320, 1000], [-5390, 1016]],
]);
export const GOLF: Ring = Object.freeze([
  [-7820, 1100],
  [-7680, 1025],
  [-7300, 1040],
  [-7287, 1200],
  [-7330, 1327],
  [-7720, 1220],
]);

/** The promenade without cars, from Kezar Drive to Transverse, by its middle. */
// prettier-ignore
export const PROMENADE: Ring = Object.freeze([
  [-3152, 866], [-3192, 881], [-3238, 886], [-3318, 877], [-3434, 858], [-3519, 842], [-3588, 828],
  [-3665, 813], [-3745, 797], [-3772, 791], [-3878, 757], [-4024, 709], [-4055, 702], [-4106, 690],
  [-4170, 702], [-4246, 705], [-4319, 711], [-4366, 722], [-4406, 741], [-4455, 780], [-4522, 838],
  [-4567, 873], [-4595, 890], [-4623, 903], [-4656, 910], [-4692, 903], [-4722, 892], [-4803, 857],
  [-4829, 845], [-4887, 816], [-4927, 802], [-4972, 799], [-5027, 806], [-5091, 821], [-5143, 838],
  [-5257, 894], [-5335, 929],
]);

/** The two bridges to the island of Blue Heron Lake: the ends of their roads, and how wide. */
export const LAKE_BRIDGES = Object.freeze([
  Object.freeze({
    name: 'roman',
    from: [-5043, 1206] as Spot2,
    to: [-5033, 1230] as Spot2,
    wide: 3.4,
  }),
  Object.freeze({
    name: 'rustic',
    from: [-4885.5, 1033] as Spot2,
    to: [-4873.5, 1059] as Spot2,
    wide: 4.6,
  }),
]);

/** Blue Heron Lake, and what stands in it. */
// prettier-ignore
export const LAKE_SHORE: Ring = Object.freeze([
  [-5138, 984.5], [-5137.3, 953.1], [-5119.8, 936.1], [-5084.8, 933.1], [-5051, 918.3], [-5042.7, 924],
  [-5037.6, 963.8], [-5027.3, 975.3], [-4944.1, 989.8], [-4885.1, 1033.1], [-4834, 1053.4],
  [-4800.6, 1054.6], [-4657.8, 1029.8], [-4620.1, 1016.4], [-4610.3, 1031.4], [-4674.1, 1080.9],
  [-4705.9, 1117.8], [-4726.4, 1158.3], [-4742.5, 1252.6], [-4763.5, 1281.1], [-4791.9, 1281.2],
  [-4821.7, 1263.4], [-4897.1, 1270.4], [-4989.4, 1248.9], [-5053.4, 1222.9], [-5091.4, 1226.7],
  [-5109.1, 1263.4], [-5117.9, 1254.8], [-5128.8, 1207.5], [-5119.6, 1106.5], [-5132.7, 1067.8],
  [-5126.2, 1030.5],
]);
// prettier-ignore
export const STRAWBERRY_HILL: Ring = Object.freeze([
  [-4996.1, 1230.4], [-4897.2, 1251.3], [-4844, 1243.9], [-4814.2, 1228.7], [-4781.5, 1188.1],
  [-4798.8, 1087.4], [-4881, 1050.5], [-4963.2, 1040.8], [-5013.4, 1021.5], [-5039.7, 1020.5],
  [-5066.2, 1030.3], [-5091.7, 1089.9], [-5094.5, 1122.5], [-5087.2, 1156.2], [-5060.4, 1196.1],
]);
/** The small islands, by their middles. */
export const ISLETS = Object.freeze([
  Object.freeze({ x: -4754, z: 1085, r: 18 }),
  Object.freeze({ x: -5090, z: 980, r: 21 }),
  Object.freeze({ x: -5110, z: 1200, r: 8 }),
]);
export const LAKE_Y = 87;
/** The falls come down the side of Strawberry Hill to the lake. Their z is downstream. */
export const FALLS: Site = Object.freeze({ x: -4787, y: LAKE_Y, z: 1113.9, yawRad: 1.707 });
/** Where the survey saw the bridges, and made hills of them in the water. */
// prettier-ignore
const NARROWS: readonly Ring[] = Object.freeze([
  [[-4925, 1006], [-4886, 1035], [-4836, 1056], [-4815, 1073], [-4881, 1049], [-4940, 1041]],
  [[-5072, 1199], [-5061, 1199], [-4997, 1233], [-4985, 1247], [-4990, 1247], [-5052, 1220], [-5082, 1223]],
]);

/** The pond of the tea garden, with the arm of it that the drum bridge goes over. */
// prettier-ignore
export const TEA_CHANNEL: Ring = Object.freeze([
  [-4476, 978], [-4469, 972.5], [-4462, 968.5], [-4452, 967.5], [-4446, 971], [-4451, 974], [-4462, 975.5],
  [-4467, 981], [-4470, 987],
]);
const TEA_POND_AND_BRIDGES = Object.freeze([
  [-4495, 966],
  [-4478, 952],
  [-4452, 962],
  [-4444, 972],
  [-4456, 1000],
  [-4470, 1016],
  [-4494, 1010],
]) as Ring;

const grown = (at: Site, half: number, z0: number, z1: number): Ring =>
  boxAt(at, -half, z0, half, z1);

const CONSERVATORY_PLOT = grown(CONSERVATORY, 40, -30, 17);
const DE_YOUNG_PLOT = grown(DE_YOUNG, DE_YOUNG_SIZE.half + 1, -DE_YOUNG_SIZE.deep - 14, 1);
const ACADEMY_PLOT = grown(ACADEMY, ACADEMY_SIZE.half + 1, -ACADEMY_SIZE.deep - 1, 1);
const BANDSHELL_PLOT = grown(BANDSHELL, 29, -11, 13);
export const BOWL: Ring = grown(CONCOURSE, 43, -56, 100);
const DUTCH_PLOT = grown(DUTCH_MILL, 11, -11, 11);
const MURPHY_PLOT = grown(MURPHY_MILL, 12, -12, 12);
const CAROUSEL_PLOT = grown(CAROUSEL, 14, -14, 14);
const BOATHOUSE_PLOT = grown(BOATHOUSE, 16, -7, 7);
const PAVILION_PLOT = grown(PAVILION, 7, -7, 7);

export const LEVELS: readonly {
  readonly within: Ring;
  readonly y: number;
  readonly fadeM: number;
}[] = Object.freeze([
  { within: CONSERVATORY_PLOT, y: CONSERVATORY.y, fadeM: 26 },
  { within: BOWL, y: CONCOURSE.y, fadeM: 20 },
  { within: DE_YOUNG_PLOT, y: DE_YOUNG.y, fadeM: 26 },
  { within: ACADEMY_PLOT, y: ACADEMY.y, fadeM: 26 },
  { within: TEA_GARDEN_EDGE, y: TEA_GARDEN.y, fadeM: 22 },
  { within: CAROUSEL_PLOT, y: CAROUSEL.y, fadeM: 20 },
  { within: RINK_EDGE, y: RINK.y, fadeM: 20 },
  { within: DUTCH_PLOT, y: DUTCH_MILL.y, fadeM: 24 },
  { within: MURPHY_PLOT, y: MURPHY_MILL.y, fadeM: 24 },
  { within: BANDSHELL_PLOT, y: BANDSHELL.y, fadeM: 14 },
  ...NARROWS.map((within) => ({ within, y: LAKE_Y - 0.1, fadeM: 7 })),
]);

const BUILT: readonly Ring[] = Object.freeze([
  CONSERVATORY_PLOT,
  DE_YOUNG_PLOT,
  ACADEMY_PLOT,
  BANDSHELL_PLOT,
  DUTCH_PLOT,
  MURPHY_PLOT,
  CAROUSEL_PLOT,
  BOATHOUSE_PLOT,
  PAVILION_PLOT,
]);

/** Where there is grass or a wood underfoot, as far as an animal minds. */
export const isWild = (x: number, z: number): boolean =>
  inThePark(x, z) &&
  !BUILT.some((ring) => holds(ring, x, z)) &&
  !holds(BOWL, x, z) &&
  !holds(TEA_GARDEN_EDGE, x, z) &&
  (!holds(LAKE_SHORE, x, z) || holds(STRAWBERRY_HILL, x, z)) &&
  sideOf(PROMENADE, x, z) > 9;

const [HILL_TOP_X, HILL_TOP_Z] = [-3404, 1003];

/** The open squares before the two museums, and the pool beside one of them. */
const FORECOURTS: readonly Ring[] = Object.freeze([
  boxAt(ACADEMY, -46, 0, 46, 24),
  boxAt(DE_YOUNG, -44, 0, 8, 20),
]);
const POOL_OF_ENCHANTMENT = boxAt(site(-4266, 794, 0, 0), -12, -12, 12, 12);

/** A great place on the map, and where somebody who comes to see it is put: before its front. */
function sight(name: string, sign: SightSign, at: Axes, sx: number, sz: number): OuterPlace {
  const [x, z] = outOf(at, sx, sz);
  const headingRad = Math.atan2(at.x - x, at.z - z);
  return Object.freeze({
    name,
    x: at.x,
    z: at.z,
    stand: Object.freeze({ x, z, headingRad }),
    sign,
  });
}

/** For the map, which wants no more of the park than this. */
export const PARK_PLACES: readonly OuterPlace[] = Object.freeze([
  sight('Conservatory of Flowers', 'glasshouse', CONSERVATORY, 0, 40),
  sight('Music Concourse', 'bandshell', BANDSHELL, 0, 26),
  sight('de Young Museum', 'twist', DE_YOUNG, -20, 24),
  sight('Academy of Sciences', 'livingRoof', ACADEMY, 0, 40),
  sight('Japanese Tea Garden', 'pagoda', TEA_GARDEN, 36, 5),
  sight('Botanical Garden', 'leaf', GATE, 0, 14),
  sight('Blue Heron Lake', 'pedalo', BOATHOUSE, 0, 14),
  sight('Huntington Falls', 'falls', FALLS, -18.2, 80.3),
  sight('Rose Garden', 'rose', ROSES, 0, 22),
  sight('Hippie Hill', 'drum', { x: HILL_TOP_X, z: HILL_TOP_Z, yawRad: 0 }, 3, 5),
  sight('Carousel', 'carousel', CAROUSEL, 4, 26),
  sight("Skatin' Place", 'skate', RINK, 9, 13),
  sight('Portals of the Past', 'portal', PORTALS, 16, 2),
  sight('Bison Paddock', 'bison', { x: -6908, z: 942, yawRad: Math.PI }, -6, 41),
  sight('Spreckels Lake', 'pedalo', { x: -6640, z: 872, yawRad: -0.98 }, 0, 72),
  sight('Polo Field', 'mallet', { x: -6470, z: 1196, yawRad: 0 }, 0, 40),
  sight('Dutch Windmill', 'windmill', DUTCH_MILL, 4, 22),
  sight('Murphy Windmill', 'windmill', MURPHY_MILL, 4, 22),
]);

/**
 * What `outer/areas/park.ts` hands to the bake.
 * A function, so that the game, which never asks, need not download it.
 */
export const parkOwns = () =>
  Object.freeze({
    // The two kiosks before the glass house, and the ticket booth in the middle of its gate.
    houses: Object.freeze([
      ...BUILT,
      TEA_GARDEN_EDGE,
      boxAt(CONSERVATORY, -16, 17, 18, 32),
      boxAt(COTTAGE, -11, -12, 11, 12),
    ]),
    streets: Object.freeze([
      CONSERVATORY_PLOT,
      boxAt(DE_YOUNG, -DE_YOUNG_SIZE.half, -DE_YOUNG_SIZE.deep, DE_YOUNG_SIZE.half, 0),
      boxAt(ACADEMY, -ACADEMY_SIZE.half, -ACADEMY_SIZE.deep, ACADEMY_SIZE.half, 0),
      boxAt(BANDSHELL, -27, -9, 27, 9),
      TEA_POND_AND_BRIDGES,
      boxAt(CAROUSEL, -13, -13, 13, 13),
      boxAt(DUTCH_MILL, -7, -7, 7, 7),
      boxAt(MURPHY_MILL, -7, -7, 7, 7),
    ]),
    furniture: Object.freeze<Ring[]>([
      ...BUILT,
      BOWL,
      TEA_POND_AND_BRIDGES,
      RINK_EDGE,
      ROSE_GARDEN,
      TULIP_GARDEN,
      boxAt(CONSERVATORY, -26, 17, 26, 100),
      ...FORECOURTS,
      // So that both are seen from the square, over the road.
      boxAt(ACADEMY, -46, 24, 46, 34),
      boxAt(DE_YOUNG, -44, 20, 40, 32),
      boxAt(DE_YOUNG, 8, 0, 72, 20),
      POOL_OF_ENCHANTMENT,
      boxAt(FALLS, -7, -60, 7, 8),
      boxAt(FALLS, -14, -12, 14, 60),
      // The mills need the wind, and are to be seen from the sea.
      boxAt(DUTCH_MILL, -28, -16, 28, 52),
      boxAt(MURPHY_MILL, -26, -16, 26, 46),
      boxAt(GATE, -8, -14, 8, 14),
      boxAt(PORTALS, -9, -7, 9, 16),
      // Before the gate of the tea garden, and round the ends of the bridges.
      [
        [-4438, 956],
        [-4418, 955],
        [-4410, 978],
        [-4426, 984],
      ],
      [
        [-5050, 1198],
        [-5038, 1194],
        [-5026, 1238],
        [-5038, 1242],
      ],
      [
        [-4894, 1024],
        [-4882, 1020],
        [-4866, 1066],
        [-4880, 1070],
      ],
    ]),
    level: LEVELS,
    // Nobody lives in the park: what the survey has left are the nursery and the workshops.
    sheds: Object.freeze([PARK_EDGE]),
    ground: Object.freeze([
      { within: BOWL, kind: 'paving' as const },
      { within: RINK_EDGE, kind: 'paving' as const },
      ...FORECOURTS.map((within) => ({ within, kind: 'paving' as const })),
      { within: TEA_CHANNEL, kind: 'pond' as const },
      { within: CAROUSEL_PLOT, kind: 'paving' as const },
    ]),
    places: PARK_PLACES,
  });

/** Where the drummers sit, near the top of their hill. */
export const DRUMMERS = Object.freeze({ x: HILL_TOP_X, z: HILL_TOP_Z });

const EASE = (t: number): number => t * t * (3 - 2 * t);

function drift(x: number, z: number, scaleM: number, salt: number): number {
  const [i, j] = [Math.floor(x / scaleM), Math.floor(z / scaleM)];
  const [s, t] = [EASE(x / scaleM - i), EASE(z / scaleM - j)];
  const low = chanceAt(i, j, salt) * (1 - s) + chanceAt(i + 1, j, salt) * s;
  const high = chanceAt(i, j + 1, salt) * (1 - s) + chanceAt(i + 1, j + 1, salt) * s;
  return low * (1 - t) + high * t;
}

/** How thickly trees stand somewhere, from 0 to 1, and which: the pale tall ones or the dark. */
export interface Woods {
  readonly share: number;
  readonly isDark: boolean;
}

/**
 * The woods. The park was dunes, and was planted: a dark belt all round against the wind from the
 * sea, groves with light between them within it, and meadows that are kept open.
 */
export function woodsAt(x: number, z: number): Woods | null {
  if (!inThePark(x, z)) return null;
  // Cypress and pine stand against the sea, and gums over the rest.
  const seaward = Math.min(1, Math.max(0, (-5200 - x) / 2200));
  const isDark = drift(x, z, 110, 62) + seaward * 0.32 > 0.6;
  const meadow = MEADOWS.find((ring) => holds(ring, x, z));
  if (meadow !== undefined) return { share: 0.004, isDark };
  const rim = sideOf(PARK_EDGE, x, z);
  if (rim < 46) return { share: 0.62 + 0.25 * drift(x, z, 60, 63), isDark };
  if (holds(GOLF, x, z)) return { share: drift(x, z, 70, 64) > 0.6 ? 0.55 : 0.02, isDark: true };
  const grove = Math.min(1, Math.max(0, (drift(x, z, 62, 61) - 0.4) / 0.14));
  return { share: 0.04 + 0.78 * grove, isDark };
}

/** What a tree of the park is grown to beside one of a street: wider, and very much taller. */
export function grownAt(x: number, z: number, isDark: boolean): Spot2 {
  if (!inThePark(x, z)) return [1, 1];
  const chance = chanceAt(x, z, 65);
  // A stand of trees is of one age.
  const age = drift(x, z, 80, 66);
  return isDark ? [1.05 + 0.35 * chance, 1.25 + 0.75 * age] : [1.15 + 0.45 * chance, 2 + 1.5 * age];
}
