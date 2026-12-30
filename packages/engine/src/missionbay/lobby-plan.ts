/** Which houses of Mission Bay have their name over the door, and where that door is. */

/** A place of work, one to live in, one with an ambulance bay, a car park, a brick works. */
export type Front = 'lab' | 'home' | 'care' | 'garage' | 'brick';

export interface Lobby {
  readonly name: string;
  readonly front: Front;
  /** On the wall, and the way that one leaves by it. */
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly hex: number;
  /** The foot of the letters over the ground, for those that are painted on the wall. */
  readonly highM?: number;
}

const [TEAL, NAVY, RUST, INK, GREEN, PLUM] = [0x18626a, 0x1f3d63, 0x9c4524, 0x272c31, 0x2f5a46, 0x57406b] as const; // prettier-ignore

/** What is left of the paint on a wall. */
const CHALK = 0xe9dcc0;

type Row = readonly [string, Front, number, number, number, number, number?];
// prettier-ignore
const ROWS: readonly Row[] = [
  // The campus.
  ['GENENTECH HALL', 'lab', 2341.05, 1255.57, -3.052, RUST],
  ['BYERS HALL', 'lab', 2475.54, 1273.07, 1.645, TEAL],
  ['ROCK HALL', 'lab', 2456.99, 1066.18, 1.636, RUST],
  ['SANDLER NEUROSCIENCES', 'lab', 2369.95, 1043.3, -3.064, PLUM],
  ['MISSION HALL', 'lab', 2517.69, 1311.84, 0.07, NAVY],
  ['HEARST TOWER', 'home', 2607.44, 1077.54, 1.649, INK],
  ['CARDIOVASCULAR RESEARCH', 'lab', 2487.64, 939.26, -3.064, RUST],
  ['CANCER RESEARCH', 'lab', 2599.01, 972.56, 1.645, TEAL],
  ['WEILL NEUROSCIENCES', 'lab', 2490.31, 1167.68, -1.498, NAVY],
  ["CHILDREN'S HOSPITAL", 'care', 2518.73, 1552.66, -1.498, 0xc4483a],
  ['BAYFRONT MEDICAL', 'care', 2727.37, 1523.99, 1.64, TEAL],
  ['PRITZKER PSYCHIATRY', 'lab', 2661.64, 1793.13, 1.607, GREEN],
  ['MEDICAL OFFICES', 'care', 2092.62, 1219.53, 0.782, NAVY],
  ['COMMUNITY CENTER', 'lab', 2323.49, 1184.15, 1.653, RUST],
  ['MISSION BAY SCHOOL', 'home', 2084.75, 996.29, -1.512, 0xd08a1e],
  // Along Third Street, and off it.
  ['UBER', 'lab', 2636.29, 996.47, -1.494, INK],
  ['UBER', 'lab', 2640.5, 1054.38, -1.5, INK],
  ['UBER', 'lab', 2652.53, 1139.02, -1.446, INK],
  ['MB 360', 'lab', 2265.41, 801.2, -3.069, TEAL],
  ['POLICE', 'care', 2612.2, 696.41, -1.498, 0x1d4377],
  ['MADRONE', 'home', 2678.33, 851.87, 0.076, RUST],
  ['RADIANCE', 'home', 2819.24, 787.28, 1.645, NAVY],
  ['STRATA', 'home', 2509.94, 762.44, 0.088, GREEN],
  ['ARDEN', 'home', 2238.76, 739.79, 2.35, GREEN],
  ['VERDE', 'home', 2717.38, 421.38, 1.638, GREEN],
  ['THE CANYON', 'home', 2580.81, 336.47, -1.498, RUST],
  // On the creek.
  ['EDGEWATER', 'home', 1915.4, 713.32, -2.366, NAVY],
  ['ARTERRA', 'home', 2036.42, 567.34, 0.783, GREEN],
  ['MISSION CREEK HOMES', 'home', 2376.16, 562.9, -2.382, RUST],
  ['PARKING', 'garage', 2198.14, 1167.24, -1.5, NAVY],
  ['PARKING', 'garage', 2728.6, 1100.49, 0.074, NAVY],
  // Where ships were built.
  ['AMERICAN INDUSTRIAL CENTER', 'brick', 2708.3, 2072.95, -1.493, 0x57433a, 14.4],
  ['AMERICAN INDUSTRIAL CENTER', 'brick', 2733.86, 2384.6, -1.463, 0x57433a, 14.4],
  ['BETHLEHEM STEEL', 'brick', 2817.18, 1984.53, -3.075, CHALK, 11],
  ['UNION IRON WORKS', 'brick', 2911.14, 1998.36, -3.069, CHALK, 11.2],
  ['BUILDING 113', 'brick', 2910.8, 2039, -3.064, CHALK, 9],
  ['BOAT YARD', 'brick', 2837.85, 1538.4, -1.514, 0x2f5f86, 2.6],
];

export const LOBBIES: readonly Lobby[] = Object.freeze(
  ROWS.map(([name, front, x, z, yaw, hex, highM]) => ({
    name,
    front,
    x,
    z,
    yaw,
    hex,
    ...(highM === undefined ? {} : { highM }),
  })),
);

/** Those that are near enough to one another to be drawn as one. */
export function quarters(all: readonly Lobby[], reachM: number): readonly (readonly Lobby[])[] {
  const groups: Lobby[][] = [];
  for (const one of all) {
    const near = groups.find((group) =>
      group.every((other) => Math.hypot(other.x - one.x, other.z - one.z) < reachM),
    );
    if (near === undefined) groups.push([one]);
    else near.push(one);
  }
  return groups;
}
