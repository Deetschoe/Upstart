/**
 * Who is out and about in Mission Bay, and where. The ways are the map's own footpaths; what
 * people do beside them is made up. Nothing here draws.
 */

import type { Spot2 } from '../park/park-plan.js';
import type { ExtraPlace } from '../people/extras.js';

/** What a way is like, which is what decides who takes it. */
export type Way = 'campus' | 'shore' | 'arena' | 'water';

export type Kind =
  | 'scientist'
  | 'porter'
  | 'pram'
  | 'walker'
  | 'dog'
  | 'jogger'
  | 'scooter'
  | 'fan'
  | 'sitter'
  | 'angler'
  | 'paddler';

export interface Trail {
  readonly way: Way;
  readonly place: ExtraPlace;
  /** Half of what people keep to. */
  readonly halfM: number;
  readonly line: readonly Spot2[];
}

/** The ones each kind goes along, best first. Whoever is not here stays where he is put. */
export const WAYS: Readonly<Partial<Record<Kind, readonly Way[]>>> = Object.freeze({
  scientist: ['campus', 'arena'],
  porter: ['campus'],
  pram: ['shore', 'campus'],
  walker: ['campus', 'shore', 'arena'],
  dog: ['shore'],
  jogger: ['shore', 'arena'],
  scooter: ['campus', 'shore'],
  fan: ['arena'],
  paddler: ['water'],
});

const trail = (way: Way, place: ExtraPlace, halfM: number, line: readonly Spot2[]): Trail => ({ way, place, halfM, line }); // prettier-ignore

// prettier-ignore
export const TRAILS: readonly Trail[] = Object.freeze([
  // Both banks of the creek, China Basin and the Bay.
  trail('shore', 'creek', 1.3, [[1994, 838], [2033, 801], [2091, 747], [2119, 729], [2176, 670], [2215, 642], [2234, 621], [2269, 595], [2302, 583], [2331, 530], [2362, 508], [2385, 466]]),
  trail('shore', 'creek', 1.2, [[2321, 397], [1936, 780]]),
  trail('shore', 'creek', 1.2, [[2343, 389], [2512, 221]]),
  trail('shore', 'creek', 1.5, [[2574, 271], [2612, 271], [2680, 279], [2738, 253], [2776, 250], [2785, 255], [2791, 272], [2789, 332], [2798, 449]]),
  trail('shore', 'creek', 1.4, [[2894, 1036], [2909, 1132], [2912, 1230], [2916, 1302]]),
  trail('shore', 'creek', 1.4, [[2868, 1467], [2889, 1460], [2917, 1388], [2925, 1353], [2963, 1276], [2962, 1229], [2988, 1129], [2952, 1036]]),
  trail('shore', 'lab', 1.6, [[2367, 672], [2375, 783], [2381, 877]]),
  trail('shore', 'lab', 1.6, [[2470, 894], [2512, 892], [2597, 906]]),
  trail('shore', 'lab', 1.5, [[2639, 902], [2739, 894]]),
  trail('arena', 'arena', 2, [[2846, 1149], [2814, 1139], [2777, 1142], [2762, 1147], [2725, 1178], [2709, 1209], [2709, 1228], [2717, 1260], [2727, 1279], [2755, 1299], [2795, 1305]]),
  trail('arena', 'arena', 1.8, [[2649, 1191], [2714, 1200]]),
  trail('arena', 'arena', 1.8, [[2654, 1243], [2668, 1243], [2710, 1241]]),
  trail('campus', 'lab', 1.7, [[2610, 1127], [2141, 1162]]),
  trail('campus', 'lab', 1.6, [[2288, 1251], [2485, 1236]]),
  trail('campus', 'lab', 1.5, [[2331, 1148], [2322, 1036]]),
  trail('campus', 'lab', 1.4, [[2630, 1012], [2764, 1002], [2882, 993]]),
  // There and back, for whoever has a kayak.
  trail('water', 'creek', 5, [[1958, 878], [2060, 780], [2140, 704], [2222, 622], [2290, 548], [2340, 486]]),
]);

export type Doing = 'talk' | 'look' | 'cheer' | 'lunch' | 'throw' | 'sit' | 'fish';

/** Somewhere that somebody is to be found. */
export interface Post {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly doing: Doing;
  readonly by: Kind;
  readonly place: ExtraPlace;
  /** Nobody has lunch on the lawn at night, and the fans come with the dusk. */
  readonly when: 'day' | 'evening' | 'any';
}

/** Some of one kind in a ring, each with his face to the middle. */
const ring = (
  x: number,
  z: number,
  many: number,
  is: Pick<Post, 'doing' | 'by' | 'place' | 'when'>,
  radiusM = 0.62,
  turn = 0.4,
): readonly Post[] =>
  // prettier-ignore
  Array.from({ length: many }, (_, i) => {
    const a = turn + (i / many) * Math.PI * 2;
    return {
      x: x + Math.sin(a) * radiusM,
      z: z + Math.cos(a) * radiusM,
      yaw: a + Math.PI,
      ...is,
    };
  });

const TALK = { doing: 'talk', by: 'scientist', place: 'lab', when: 'day' } as const;
const LUNCH = { doing: 'lunch', by: 'sitter', place: 'lab', when: 'day' } as const;
const FANS = { doing: 'cheer', by: 'fan', place: 'arena', when: 'evening' } as const;
const EAST = Math.PI / 2;

/** In front of the big screen, on both sides of the way in. */
const watching = [
  [2706.4, 1213.2], [2705.2, 1215.1], [2706.8, 1217], [2703.4, 1217.6], [2704.2, 1220.4],
  [2701.6, 1214.6], [2700.8, 1219.2], [2706.2, 1223.6], [2702.4, 1223.2], [2699.6, 1222],
] as const; // prettier-ignore

export const POSTS: readonly Post[] = Object.freeze([
  // Round the pretzels, by day and by night, and in the evening before the screen.
  { x: 2672.2, z: 1244.1, yaw: 0.1, doing: 'look', by: 'walker', place: 'arena', when: 'any' },
  { x: 2674.4, z: 1243.7, yaw: -0.3, doing: 'look', by: 'scientist', place: 'arena', when: 'day' },
  ...watching.map(([x, z]) => ({ x, z, yaw: EAST, ...FANS })),
  ...ring(2676, 1192.5, 4, FANS, 0.8),
  ...ring(2657, 1240, 3, FANS, 0.7),
  { x: 2701.2, z: 1208, yaw: EAST, doing: 'look', by: 'walker', place: 'arena', when: 'day' },
  // On the benches beside the flower beds.
  { x: 2673.8, z: 1200, yaw: 0, doing: 'sit', by: 'sitter', place: 'arena', when: 'any' },
  { x: 2681, z: 1200, yaw: 0, doing: 'sit', by: 'sitter', place: 'arena', when: 'day' },
  { x: 2701.4, z: 1205.1, yaw: -EAST, doing: 'sit', by: 'sitter', place: 'arena', when: 'day' },
  // The lawn of the campus: lunch, and somebody has brought a disc.
  ...ring(2412, 1172, 4, LUNCH, 1.1),
  ...ring(2436, 1196, 3, LUNCH, 1),
  ...ring(2398, 1206, 3, LUNCH, 1, 1.2),
  { x: 2420, z: 1215, yaw: EAST, doing: 'throw', by: 'walker', place: 'lab', when: 'day' },
  { x: 2433, z: 1215, yaw: -EAST, doing: 'throw', by: 'scientist', place: 'lab', when: 'day' },
  ...ring(2465, 1158, 3, TALK),
  ...ring(2446, 1142, 2, TALK, 0.55),
  ...ring(2344, 1146, 3, TALK),
  ...ring(2240, 1160, 2, TALK, 0.55),
  ...ring(2520, 1132, 3, TALK),
  ...ring(2352, 1254, 3, TALK, 0.62, 1),
  ...ring(2446, 1246, 2, TALK, 0.55),
  // Where the companies' own people stand about.
  ...ring(2652, 1019, 3, TALK),
  ...ring(2700, 1012, 2, TALK, 0.55),
  ...ring(2552, 902, 2, TALK, 0.55),
  // At the end of the pier at Agua Vista.
  { x: 2931.5, z: 1423.2, yaw: EAST, doing: 'fish', by: 'angler', place: 'creek', when: 'any' },
  { x: 2931.6, z: 1426, yaw: EAST, doing: 'fish', by: 'angler', place: 'creek', when: 'any' },
  { x: 2924.6, z: 1422.7, yaw: Math.PI, doing: 'fish', by: 'angler', place: 'creek', when: 'day' },
]); // prettier-ignore

/** From before the doors open until the last of them has found his train. */
export const isEvening = (minutes: number): boolean => minutes >= 17 * 60 || minutes < 45;
