/** Ocean Beach, Lands End, the Cliff House and the Sutro Baths. */
import {
  BATHS,
  BEACH,
  CLIFF_HOUSE,
  LABYRINTH,
  LANDS_END_VIEWS,
  LANDS_END_WAYS,
  SAND_Y,
  VIEWER,
  VIEW_M,
  shoreAt,
  type Box,
} from '../../coast/coast-plan.js';
import { roadX } from '../../coast/park-road.js';
import { FOOT_Z } from '../ground.js';
import { NOTHING, type Corners, type OuterArea } from './area.js';

const cornersOf = ({ x0, z0, x1, z1 }: Box): Corners =>
  Object.freeze([
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ]);
const outline = (...corners: (readonly [number, number])[]): Corners => Object.freeze(corners);

/** So far to each side of a line, and past its ends. */
function strip([ax, az]: Corners[number], [bx, bz]: Corners[number], wide: number): Corners {
  const long = Math.hypot(bx - ax, bz - az) || 1;
  const [ux, uz] = [((bx - ax) / long) * wide, ((bz - az) / long) * wide];
  return outline([ax - ux - uz, az - uz + ux], [bx + ux - uz, bz + uz + ux], [bx + ux + uz, bz + uz - ux], [ax - ux + uz, az - uz - ux]); // prettier-ignore
}

/** Between two distances from the water, for a stretch of the beach. */
function along(west: number, east: number, from: number, to: number): Corners {
  const stops = Array.from({ length: 61 }, (_, n) => from + ((to - from) * n) / 60);
  return Object.freeze([
    ...stops.map((z) => [shoreAt(z) + west, z] as const),
    ...stops.reverse().map((z) => [shoreAt(z) + east, z] as const),
  ]);
}

/** From above the reach of the sea to the edge of the road, where the dunes are. */
function dunes(from: number, to: number): Corners {
  const stops = Array.from({ length: 41 }, (_, n) => from + ((to - from) * n) / 40);
  return Object.freeze([
    ...stops.map((z) => [shoreAt(z) + 10, z] as const),
    ...stops.reverse().map((z) => [roadX(z) + 12, z] as const),
  ]);
}

/** What somebody at a telescope has before him, and the place he stands on. */
function before(x: number, z: number, headingRad: number): Corners {
  const at = (out: number, aside: number): readonly [number, number] => [
    x + Math.sin(headingRad) * out + Math.cos(headingRad) * aside,
    z + Math.cos(headingRad) * out - Math.sin(headingRad) * aside,
  ];
  const far = 6 + VIEW_M * 0.3;
  return outline(at(-12, -9), at(-12, 9), at(0, 9), at(VIEW_M, far), at(VIEW_M, -far), at(0, -9));
}

const { body, wing, terrace } = CLIFF_HOUSE;
/** From the rocks by the tunnel to the slope under the Cliff House. */
const BOWL = outline(
  [-8412, -290], [-8306, -290], [-8306, -212], [-8272, -206], [-8272, -66], [-8300, -56], [-8390, -56],
); // prettier-ignore

export const COAST: OuterArea = Object.freeze({
  ...NOTHING,
  streets: Object.freeze([
    outline([-8412, -290], [-8306, -290], [-8306, -206], [-8290, -200], [-8290, -72], [-8390, -60]),
    outline([-8390, -34], [-8324, -34], [-8324, 80], [-8390, 90]),
  ]),
  furniture: Object.freeze([
    // Nothing but scrub grows round the ruins, and the view from the path is open.
    BOWL,
    outline([-8274, -200], [-8216, -150], [-8216, -60], [-8240, -28], [-8274, -28]),
    outline([-8390, -34], [-8300, -34], [-8300, 100], [-8390, 90]),
    // The road along the ocean has dunes on both sides of it, and no wood.
    outline(
      [-8130, 1580],
      [-7905, 1580],
      [-7850, 2520],
      [-7800, 2900],
      [-7682, 4142],
      [-7630, 4720],
      [-7850, 4720],
      [-8050, 2520],
    ),
    along(-30, 95, BEACH.fromZ, 1580),
    outline([-7646, -1040], [-7580, -1040], [-7580, -972], [-7646, -972]),
    // No lamps and letter boxes on a trail over the cliffs, and nothing before its two views.
    ...LANDS_END_WAYS.flatMap((way) => way.slice(1).map((to, n) => strip(way[n]!, to, 6))),
    ...LANDS_END_VIEWS.map(({ x, z, headingRad }) => before(x, z, headingRad)),
  ]),
  level: Object.freeze([
    // The survey has the sand end in a step as high as a man. The sea runs up it and back.
    Object.freeze({ within: along(-8, 6, BEACH.fromZ, 5000), y: SAND_Y, fadeM: 40 }),
    Object.freeze({ within: along(-8, 6, 5000, FOOT_Z), y: SAND_Y, fadeM: 12 }),
    // Points of the ground this far outside are still flat, so the outlines are drawn in by as much.
    Object.freeze({
      within: outline([-8400, -262], [-8330, -262], [-8330, -206], [-8306, -196], [-8306, -84], [-8360, -84]),
      y: BATHS.bottomY,
      fadeM: 12,
    }),
    Object.freeze({
      within: outline([-8372, 52], [-8360, 52], [-8360, 64], [-8372, 64]),
      y: CLIFF_HOUSE.terraceY - 1.2,
      fadeM: 9,
    }),
  ]), // prettier-ignore
  ground: Object.freeze([
    Object.freeze({ within: cornersOf(body), kind: 'paving' as const }),
    Object.freeze({ within: cornersOf(wing), kind: 'paving' as const }),
    Object.freeze({ within: cornersOf(terrace), kind: 'paving' as const }),
    Object.freeze({ within: BOWL, kind: 'dirt' as const }),
    Object.freeze({ within: dunes(1600, 4720), kind: 'sand' as const, over: 'all' as const }),
  ]),
  places: Object.freeze([
    Object.freeze({
      name: 'Sutro Baths',
      sign: 'glassHall' as const,
      x: -8322,
      z: -130,
      stand: { x: VIEWER.x + 1.4, z: VIEWER.z + 0.6, headingRad: VIEWER.headingRad },
    }),
    Object.freeze({
      name: 'Cliff House',
      sign: 'cliffHouse' as const,
      x: (body.x0 + body.x1) / 2,
      z: (body.z0 + body.z1) / 2,
      stand: { x: -8312, z: 52, headingRad: -2.2 },
    }),
    Object.freeze({
      name: 'Labyrinth',
      sign: 'labyrinth' as const,
      x: LABYRINTH.x,
      z: LABYRINTH.z,
      stand: { x: LABYRINTH.x + 6, z: LABYRINTH.z + 5.5, headingRad: -2.4 },
    }),
  ]),
});
