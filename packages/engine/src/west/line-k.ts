import { CAR_M, type Stop } from '../missionbay/bay-plan.js';
import { lineOf, nearestTo, onLine, type Line } from '../missionbay/line.js';
import type { Turn } from '../missionbay/tram-mind.js';
import type { Spot2 } from '../squares/squares-plan.js';

/** The middle of Ocean Avenue from Aptos Avenue in the west to the college, downhill all the way. */
export const OCEAN_LINE: readonly Spot2[] = [
  [-4301.7, 5559.1], [-4296.1, 5572.5], [-4290, 5586.7], [-4284.5, 5600], [-4278.7, 5612.8], [-4273, 5625], [-4268, 5634.9], [-4263.3, 5643.6], [-4258.1, 5652.6], [-4252.6, 5661.6], [-4246.8, 5670.1], [-4240.7, 5678.6], [-4233.9, 5687.5], [-4227.3, 5695.7], [-4220.4, 5703.7], [-4211.7, 5713.4], [-4201.5, 5724.1], [-4192.4, 5733.3], [-4184.1, 5741.7], [-4178.3, 5747.4], [-4171.9, 5753.9], [-4144.5, 5781.4], [-4136.9, 5788.6], [-4128.1, 5796.2], [-4116.6, 5805.1], [-4104.8, 5813.1], [-4094.1, 5819.7], [-4084, 5825.5], [-4072.2, 5831.3], [-4060, 5837], [-4027.2, 5851.7], [-3993.5, 5866.8], [-3978, 5873.6], [-3963.9, 5880.3], [-3947.3, 5888.3], [-3930.2, 5896.8], [-3899.2, 5911.8], [-3841.5, 5939.7], [-3819, 5950.5], [-3804.8, 5957.3], [-3788.6, 5964.4], [-3770, 5972.3], [-3748.9, 5981.3], [-3727.7, 5989.6], [-3710.1, 5995.9], [-3700, 5999.3], [-3673.8, 6006.2], [-3629.3, 6018], [-3601.7, 6025.3], [-3558.8, 6037], [-3520.3, 6047.5], [-3511.4, 6049.8], [-3446.5, 6066.9], [-3434.6, 6070.1], [-3418.5, 6074.4], [-3356, 6091], [-3333.6, 6097.2], [-3287.8, 6109.9], [-3252.3, 6119.7], [-3199.3, 6133.8],
]; // prettier-ignore

/**
 * The K, which runs between two of the stops here instead of downtown: "switched back", as Muni
 * calls it when a streetcar has had enough. Its way goes there on one track and back on the other,
 * and is counted from where its tail stands at the western end.
 */
const OCEAN = lineOf(OCEAN_LINE);
/** Off the middle of the avenue: eastbound to the right of it, westbound to the left. */
export const TRACK_OFF_M = 1.6;

/** The islands: how far along they lie, how long they are, and how far off the middle. */
export interface Island {
  readonly name: string;
  readonly at: number;
  readonly longM: number;
  readonly off: number;
}

export const ISLANDS: readonly Island[] = [
  { name: 'APTOS', at: 52, longM: 16, off: 4.2 },
  { name: 'CERRITOS', at: 203.5, longM: 19, off: 3.8 },
  { name: 'FAIRFIELD', at: 465, longM: 18, off: 4.1 },
  { name: 'JULES', at: 733.5, longM: 47, off: 4.3 },
  { name: 'MIRAMAR', at: 1027, longM: 18, off: 4.2 },
  { name: 'MIRAMAR', at: 1069.5, longM: 15, off: -4 },
  { name: 'JULES', at: 811, longM: 54, off: -4.3 },
  { name: 'FAIRFIELD', at: 500, longM: 16, off: -4.5 },
  { name: 'CERRITOS', at: 244.5, longM: 17, off: -4.1 },
  { name: 'APTOS', at: 89.5, longM: 17, off: -4.1 },
];

const HALF_CAR = CAR_M / 2;
const [WEST_END, EAST_END] = [ISLANDS[0]!.at - HALF_CAR, ISLANDS[5]!.at + HALF_CAR];
/** Where a streetcar changes over: from the right to the left, and at the other end back again. */
export const CROSSINGS = [
  [1038, 1057],
  [80, 62],
] as const;

const at = { x: 0, z: 0, yaw: 0 };
export const byOcean = (s: number, off: number): Spot2 => {
  onLine(OCEAN, s, off, at);
  return [at.x, at.z];
};
/** Which way the avenue runs there, eastward. */
export const oceanYaw = (s: number): number => onLine(OCEAN, s, 0, at).yaw;

/** A track beside the middle, from one place on the avenue to another, either way round. */
export function trackOf(from: number, to: number, off: number): Spot2[] {
  const [low, high] = [Math.min(from, to), Math.max(from, to)];
  const between = OCEAN.at.filter((s) => s > low + 0.5 && s < high - 0.5);
  const all = [low, ...between, high].map((s) => byOcean(s, off));
  return from < to ? all : all.reverse();
}

/** The way over from one track to the other, straight and then straight again. */
export const crossing = ([from, to]: readonly [number, number], off: number): Spot2[] =>
  [0, 0.15, 0.85, 1].map((t, i) => byOcean(from + (to - from) * t, off * [1, 0.85, -0.85, -1][i]!));

export const K_WAY: Line = lineOf([
  ...trackOf(WEST_END, CROSSINGS[0][0] - 1, TRACK_OFF_M),
  ...crossing(CROSSINGS[0], TRACK_OFF_M),
  ...trackOf(CROSSINGS[0][1] + 1, EAST_END, -TRACK_OFF_M),
  ...trackOf(EAST_END - 0.6, CROSSINGS[1][0] + 1, -TRACK_OFF_M),
  ...crossing(CROSSINGS[1], -TRACK_OFF_M),
  ...trackOf(CROSSINGS[1][1] - 1, WEST_END, TRACK_OFF_M),
]);

/** Where its nose is on the way there, or on the way back, when it is so far along the avenue. */
function along(s: number, isBack: boolean): number {
  const turned = K_WAY.points.findIndex(([x, z]) => {
    const [ex, ez] = byOcean(EAST_END, -TRACK_OFF_M);
    return Math.hypot(x - ex, z - ez) < 0.01;
  });
  const leg = isBack ? [turned, K_WAY.points.length - 1] : [0, turned];
  const line = { ...K_WAY, points: K_WAY.points.slice(leg[0], leg[1]! + 1), at: K_WAY.at.slice(leg[0], leg[1]! + 1) }; // prettier-ignore
  let best = 0;
  let bestM = Infinity;
  for (const off of [-TRACK_OFF_M, TRACK_OFF_M]) {
    const near = nearestTo(line, ...byOcean(s, off));
    if (near.awayM >= bestM) continue;
    bestM = near.awayM;
    best = near.s;
  }
  return best;
}

export const K_TURNS: readonly Turn[] = [
  { s: along(EAST_END, false), beforeM: 40.5, afterM: 42 },
  { s: K_WAY.longM, beforeM: 36.5, afterM: 40 },
];

/** Every island in the order of the way. The first of them is the end of it. */
export const K_STOPS: readonly Stop[] = [
  ...ISLANDS.slice(1, 5).map(({ name, at: s }) => ({ name, s: along(s + HALF_CAR, false) })),
  { name: ISLANDS[5]!.name, s: K_TURNS[0]!.s },
  ...ISLANDS.slice(6).map(({ name, at: s }) => ({ name, s: along(s - HALF_CAR, true) })),
  { name: ISLANDS[0]!.name, s: K_TURNS[1]!.s },
];

export const K_PLATFORMS = ISLANDS.map(({ at: s, longM, off }) => ({
  from: byOcean(s - longM / 2, off),
  to: byOcean(s + longM / 2, off),
}));

export const OCEAN_LONG_M = OCEAN.longM;
