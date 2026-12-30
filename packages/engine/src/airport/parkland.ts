/**
 * The two big parks of the city that lie south of where its open data stops: McLaren and Balboa.
 * The town that is laid there by rule leaves them out, and its last streets go round them.
 *
 * The outlines are OpenStreetMap's, in game metres.
 */

import type { Blocker } from '../world/blockers.js';

type Corners = readonly (readonly [x: number, z: number])[];

export interface Parkland {
  readonly name: string;
  readonly outline: Corners;
  readonly box: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number }; // prettier-ignore
  /** How much of it is under trees, from none to all. */
  readonly wooded: number;
}

const parkland = (name: string, wooded: number, outline: Corners): Parkland => {
  const xs = outline.map(([x]) => x);
  const zs = outline.map(([, z]) => z);
  const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }; // prettier-ignore
  return Object.freeze({ name, wooded, outline: Object.freeze(outline), box: Object.freeze(box) });
};

export const MCLAREN = parkland('McLaren Park', 0.62, [
  [-516, 6325], [-435, 6167], [-409, 6158], [-395, 6191], [-53, 6083], [-12, 6215], [75, 6187],
  [120, 6320], [207, 6291], [237, 6389], [336, 6358], [304, 6259], [550, 6177], [736, 6738],
  [904, 6681], [1004, 6703], [913, 6980], [794, 6964], [771, 7000], [501, 7010], [323, 7086],
  [265, 7201], [340, 7327], [305, 7423], [-225, 7247], [-247, 7318], [-389, 7267], [-422, 7403],
  [-255, 7459], [-307, 7596], [-430, 7657], [-725, 7511], [-793, 7489], [-1252, 7348],
  [-1042, 6987], [-690, 7090], [-611, 6813], [-625, 6760], [-545, 6831], [-480, 6848],
  [-405, 6786], [-394, 6607], [-545, 6561], [-446, 6385],
]); // prettier-ignore

export const BALBOA = parkland('Balboa Park', 0.12, [
  [-1980, 5854], [-2257, 5855], [-2357, 6003], [-2405, 6093], [-2429, 6165], [-2435, 6255],
  [-2244, 6255],
]); // prettier-ignore

const PARKS = [MCLAREN, BALBOA] as const;

/** Their outlines the way the map draws the other parks, x and z in turn. */
export const PARKLAND_RINGS = Object.freeze(
  PARKS.map(({ outline }) => ({ outlines: [outline.flat()] })),
);

/** The park a point is in, or `null` outside of both. */
export function parklandAt(x: number, z: number): Parkland | null {
  return (
    PARKS.find(
      ({ box, outline }) =>
        x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ && isWithin(outline, x, z),
    ) ?? null
  );
}

function isWithin(outline: Corners, x: number, z: number): boolean {
  let isIn = false;
  outline.forEach(([bx, bz], n) => {
    const [ax, az] = outline[(n + outline.length - 1) % outline.length]!;
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) isIn = !isIn;
  });
  return isIn;
}

/** The blue tower on the top of McLaren Park, which half the south of the city can see. */
export const WATER_TOWER = Object.freeze({ x: -432, z: 6251, radius: 6.4, highM: 23 });

/** Ball fields: where the batter stands, which way he looks, and how far the grass goes. */
export const DIAMONDS = Object.freeze([
  { x: -2394, z: 6226, turn: 2.4, longM: 92 },
  { x: -2182, z: 6078, turn: -0.8, longM: 70 },
  { x: -1040, z: 7060, turn: 0.8, longM: 80 },
] as const);

/** Greens of the golf course in McLaren Park, with a flag in each. */
export const GREENS: Corners = Object.freeze([
  [-392, 7086], [-250, 7010], [-120, 7060], [30, 7010], [180, 7010], [262, 7060], [120, 7262],
  [-60, 7220], [-180, 7170],
]); // prettier-ignore

/** The road round the top that is closed to cars, a ring of tar for walkers and wheels. */
export const LOOP: Corners = Object.freeze([
  [451, 6818], [430, 6723], [427, 6611], [345, 6519], [296, 6415], [262, 6399], [57, 6361],
  [-133, 6345], [-181, 6299], [-204, 6212], [-246, 6181], [-288, 6186], [-336, 6269], [-361, 6350],
  [-402, 6428], [-395, 6469], [-371, 6495], [-288, 6536], [-243, 6582], [-144, 6652], [-104, 6667],
  [62, 6688], [72, 6702], [65, 6739],
]); // prettier-ignore
export const LOOP_HALF = 3.2;

/** The trail that goes round all of McLaren Park, on earth. */
export const TRAILS: readonly Corners[] = Object.freeze<Corners[]>([
  [
    [662, 6696], [641, 6651], [595, 6638], [573, 6582], [552, 6564], [469, 6548], [432, 6524],
    [392, 6518], [357, 6467], [281, 6492], [249, 6428], [176, 6460], [112, 6458], [0, 6482],
    [-45, 6424], [-111, 6433], [-127, 6384], [-195, 6327], [-205, 6295], [-184, 6273], [-188, 6242],
    [-217, 6191], [-264, 6174], [-293, 6184], [-313, 6220], [-297, 6246], [-322, 6288], [-361, 6287],
  ],
  [
    [-361, 6287], [-368, 6322], [-413, 6374], [-444, 6432], [-435, 6492], [-273, 6629],
    [-232, 6737], [-209, 6726], [-178, 6746], [-150, 6751], [-233, 6810], [-177, 6804], [-256, 6884],
    [-150, 6850], [-94, 6887], [-5, 6924], [49, 6917], [122, 6885], [198, 6901], [239, 6930],
    [260, 6902], [312, 6897], [410, 6860], [455, 6864], [532, 6815], [604, 6826], [660, 6788],
    [667, 6756],
  ],
  [[-361, 6287], [-405, 6272], [-424, 6262]],
]); // prettier-ignore
export const TRAIL_HALF = 1.1;

/** The swimming pool of Balboa Park, a long low hall. */
export const POOL = Object.freeze({ x: -2109, z: 5907, wide: 42, deep: 30, highM: 8 });

function awayFrom(line: Corners, x: number, z: number): number {
  let least = Infinity;
  for (let n = 1; n < line.length; n += 1) {
    const [ax, az] = line[n - 1]!;
    const [bx, bz] = line[n]!;
    const [dx, dz] = [bx - ax, bz - az];
    const along = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    least = Math.min(least, Math.hypot(x - ax - dx * along, z - az - dz * along));
  }
  return least;
}

/** Ground that is mown and watered for a game. */
export const isPlayedOn = (x: number, z: number): boolean =>
  GREENS.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 24) ||
  DIAMONDS.some(({ x: hx, z: hz, turn, longM }) => {
    const [dx, dz] = [x - hx, z - hz];
    return Math.hypot(dx, dz) < longM + 6 && dx * Math.sin(turn) + dz * Math.cos(turn) > -9;
  });

/** Whether nothing may grow at a point, because something is there or goes past. */
export const isBareAt = (x: number, z: number): boolean =>
  isPlayedOn(x, z) ||
  Math.hypot(x - WATER_TOWER.x, z - WATER_TOWER.z) < 14 ||
  (Math.abs(x - POOL.x) < POOL.wide / 2 + 6 && Math.abs(z - POOL.z) < POOL.deep / 2 + 6) ||
  awayFrom(LOOP, x, z) < LOOP_HALF + 2.5 ||
  TRAILS.some((line) => awayFrom(line, x, z) < TRAIL_HALF + 2);

const solidOf = (x: number, z: number, wide: number, deep: number, maxY: number): Blocker => ({
  minX: x - wide / 2,
  maxX: x + wide / 2,
  minZ: z - deep / 2,
  maxZ: z + deep / 2,
  maxY,
});

/** What cannot be walked through in either park, on the ground it is given. */
export function parkSolids(groundAt: (x: number, z: number) => number): readonly Blocker[] {
  const { x, z, radius, highM } = WATER_TOWER;
  return [
    solidOf(x, z, radius * 1.8, radius * 1.8, groundAt(x, z) + highM),
    solidOf(POOL.x, POOL.z, POOL.wide, POOL.deep, groundAt(POOL.x, POOL.z) + POOL.highM),
  ];
}
