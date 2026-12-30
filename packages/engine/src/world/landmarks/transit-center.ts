/**
 * The Salesforce Transit Center: four blocks of buses under a white skin that swings in and out
 * like a curtain, on leaning columns, with a park all over its roof. First Street and Fremont
 * Street go through under it. The outline is that of OpenStreetMap.
 */
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import {
  type Model,
  SINK_M,
  circle,
  paint,
  rectangle,
  type Corner,
  type Ring,
  type Skin,
} from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import { shifted } from './stonework.js';
import { TERMINAL, terminalEdge, terminalStops } from './terminal-plan.js';

const { half, roof: ROOF, ceiling: CEILING, passages, glass, pavilion, domes } = TERMINAL;

const plain = (hex: number): Skin => ({
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(hex),
  topM: ROOF + 0.9,
});
const VEIL: Skin = { ...plain(0xf0f2ef), dress: SF_DRESS.ashlar };
const WHITE = plain(0xe4e7e4);
const SOFFIT = plain(0xcfd3d0);
const LAWN = plain(0x7d9a52);
const PATH = plain(0xcfc6b2);
const PANE: Skin = { kind: SF_LANDMARK_SURFACE.plain, paint: paint(0x9fc3cc) };

/** The solid parts between the streets, each from one end of it to the other. */
const PARTS: readonly (readonly [number, number])[] = [
  [-half + 5, passages[0]![0]],
  [passages[0]![1], passages[1]![0]],
  [passages[1]![1], half - 5],
];

const box = ([from, to]: readonly [number, number], up: number): Ring => [
  [from, glass[1], up],
  [to, glass[1], up],
  [to, glass[0], up],
  [from, glass[0], up],
];

/** All round the building, this far inside of the edge of the roof. */
function outline(stops: readonly number[], inset: number, up: number): Ring {
  const pull = (along: number): number => (along * (half - inset)) / half;
  return [
    ...stops.map((along): Corner => [pull(along), terminalEdge(along)[1] + inset, up]),
    ...[...stops]
      .reverse()
      .map((along): Corner => [pull(along), terminalEdge(along)[0] - inset, up]),
  ];
}

/** The park as it is seen from the towers: lawns with a path all the way round. */
function park(model: Model, stops: readonly number[]): void {
  const bands: readonly (readonly [Skin, number, number])[] = [
    [LAWN, 0, 0.17],
    [PATH, 0.17, 0.27],
    [LAWN, 0.27, 0.73],
    [PATH, 0.73, 0.83],
    [LAWN, 0.83, 1],
  ];
  const at = (along: number, share: number): Corner => {
    const [north, south] = terminalEdge(along);
    return [along, south + (north - south) * share, ROOF];
  };
  for (const [i, from] of stops.slice(0, -1).entries()) {
    const to = stops[i + 1]!;
    for (const [skin, low, high] of bands)
      model.plate([at(from, low), at(to, low), at(to, high), at(from, high)], skin);
  }
}

function build(model: Model, far: boolean): void {
  const stops = terminalStops(far ? 24 : 5);
  const lobby: Skin = {
    kind: SF_LANDMARK_SURFACE.lobby,
    paint: paint(0xdde6e6),
    topM: CEILING,
  };
  for (const part of PARTS) model.walls([box(part, -SINK_M - 1), box(part, CEILING)], lobby);
  // The skin begins over the heads of the people and leans out as it goes up.
  const rings: readonly (readonly [number, number])[] = far
    ? [
        [3.6, CEILING],
        [0, ROOF + 0.9],
      ]
    : [
        [3.8, CEILING],
        [1.7, 9.4],
        [0.5, 13.6],
        [0, ROOF + 0.9],
      ];
  model.walls(
    rings.map(([inset, up]) => outline(stops, inset, up)),
    VEIL,
    true,
  );
  model.lid(outline(stops, far ? 3.6 : 3.8, CEILING), SOFFIT, true);
  park(model, far ? stops : terminalStops(7));
  const { along, halfAlong, halfAcross, high } = pavilion;
  const house = (by: number, up: number): Ring =>
    rectangle(halfAlong + by, halfAcross + by, up, [along, 0]);
  model.walls([house(0, ROOF), house(0, ROOF + high - 0.5)], { ...PANE, topM: ROOF + high }); // prettier-ignore
  model.walls([house(1.2, ROOF + high - 0.5), house(1.2, ROOF + high)], WHITE);
  model.lid(house(1.2, ROOF + high - 0.5), SOFFIT, true);
  model.lid(house(1.2, ROOF + high), WHITE);
  if (far) return;

  const back = (up: number): Ring => [...outline(stops, 0.35, up)].reverse();
  model.walls([back(ROOF), back(ROOF + 0.9)], WHITE, true);
  const rail = outline(stops, 0, ROOF + 0.9);
  const inner = outline(stops, 0.35, ROOF + 0.9);
  rail.forEach((corner, i) => {
    const next = (i + 1) % rail.length;
    model.plate([corner, rail[next]!, inner[next]!, inner[i]!], WHITE);
  });
  // Pairs of columns lean out of one foot to hold the skin.
  for (let at = -half + 12; at < half - 8; at += 13) {
    if (passages.some(([from, to]) => at > from - 1.5 && at < to + 1.5)) continue;
    const [north, south] = terminalEdge(at);
    for (const [foot, edge] of [
      [glass[0] + 0.9, north - 3.4],
      [glass[1] - 0.9, south + 3.4],
    ] as const)
      for (const lean of [-3.2, 3.2])
        model.bar([at, foot, -SINK_M], [at + lean, edge, CEILING + 0.4], 0.62, WHITE, 0.42);
  }
  for (const [at, radius, tall] of domes) {
    const ring = (share: number, up: number): Ring =>
      shifted(circle(radius * share, 16, ROOF + up), at, 0);
    model.walls([ring(1.1, 0), ring(1.1, 0.5)], WHITE, true);
    model.walls([ring(1.1, 0.5), ring(0.78, tall * 0.72), ring(0.34, tall)], PANE, true);
    model.lid(ring(0.34, tall), PANE);
  }
}

/**
 * What of it stands on the ground: no street is blocked by the skin that hangs over it, and
 * whoever walks along the glass is not pushed out from under it.
 */
function standing(model: Model): void {
  for (const part of PARTS) model.lid(box(part, ROOF), WHITE);
}

export const TRANSIT_CENTER: Design = {
  name: 'Salesforce Transit Center',
  x: TERMINAL.x,
  z: TERMINAL.z,
  turnDeg: TERMINAL.turnDeg,
  heightM: ROOF + pavilion.high,
  // Its box is taken away before the streets are laid, see `KNOWN_HOUSES`.
  oldTopsM: [],
  reachM: 222,
  doorways: [
    { at: [63, glass[0]], out: [0, 1], widthM: 40 },
    { at: [-60, glass[1]], out: [0, -1], widthM: 40 },
  ],
  footing: [-half, -160, -100, -50, 0, 50, 100, 160, half].flatMap((along) =>
    [-20, 0, 20].map((across): [number, number] => [along, across]),
  ),
  build,
  standing,
};
