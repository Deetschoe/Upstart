/**
 * The brownstone on top of Nob Hill, east of Huntington Park: the one mansion up there whose walls
 * were left standing in 1906. The outline is that of OpenStreetMap, from its middle.
 */
import { SF_LANDMARK_SURFACE } from '../../render/sf-shader.js';
import { SF_DRESS } from '../../render/sf-stone-shader.js';
import {
  SINK_M,
  circle,
  paint,
  type Corner,
  type Model,
  type Ring,
  type Skin,
} from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';
import { plot, quarter } from './gothic.js';
import { DECK, block, shifted } from './stonework.js';

const FLOOR_M = 1.2;
const EAVES_M = 12.4;
const TOP_M = 14.6;

const brown = (topM: number, dress: number, pitchM?: number): Skin => ({
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(0x94735f),
  topM,
  dress,
  ...(pitchM === undefined ? {} : { pitchM }),
});

/** The eastern half of the outline, `along` east and `across` north: both sides of the house are alike. */
const SIDE: readonly (readonly [number, number])[] = Object.freeze([
  [8.2, -25.4], [8.2, -19], [17, -19], [17, -10.4], [25.6, -10.4], [27.7, -8.2], [29.3, -6.2], [29.9, -3.6], [29.4, 0], [27.6, 3], [25.9, 4.1], [17, 4.1], [17, 20.3], [7.4, 20.3], [7.4, 28.4],
]); // prettier-ignore

function outline(by: number): (up: number) => Ring {
  const grown = SIDE.map(([a, c], i): readonly [number, number] => {
    const [before, after] = [SIDE[i - 1] ?? [-a, c], SIDE[i + 1] ?? [-a, c]] as const;
    const out = (from: readonly [number, number], to: readonly [number, number]) => {
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      return [(to[1] - from[1]) / long, (from[0] - to[0]) / long] as const;
    };
    const [m, n] = [
      out([before[0] ?? 0, before[1] ?? 0], [a, c]),
      out([a, c], [after[0] ?? 0, after[1] ?? 0]),
    ];
    const share = by / (1 + m[0] * n[0] + m[1] * n[1]);
    return [a + (m[0] + n[0]) * share, c + (m[1] + n[1]) * share];
  });
  const whole = [...grown, ...[...grown].reverse().map(([a, c]) => [-a, c] as const)];
  return (up) => whole.map(([a, c]): Corner => [a, c, up]);
}

function build(model: Model, far: boolean): void {
  const walls = outline(0);
  model.walls([walls(-SINK_M - 2), walls(EAVES_M)], brown(EAVES_M, SF_DRESS.bays, 3.7));
  const smooth = brown(TOP_M, SF_DRESS.ashlar);
  const cornice = outline(far ? 0 : 0.8);
  block(model, cornice, EAVES_M, EAVES_M + 0.7, smooth, DECK);
  if (far) {
    block(model, walls, EAVES_M, TOP_M, smooth, DECK);
    return;
  }
  model.lid(cornice(EAVES_M), smooth, true);
  const rail = outline(-0.2);
  model.walls([rail(EAVES_M + 0.7), rail(TOP_M)], brown(TOP_M, SF_DRESS.attic, 1.3));
  model.walls([[...rail(EAVES_M + 0.7)].reverse(), [...rail(TOP_M)].reverse()], smooth);

  // The porch to California Street: columns of the same stone, two by two, and steps down.
  const south = quarter(3);
  const porch = plot(south, [25.2, 29.4], [-6.4, 6.4]);
  block(model, porch, -SINK_M - 2, FLOOR_M, smooth);
  block(model, porch, 7.4, 8.8, smooth);
  model.lid(porch(7.4), smooth, true);
  for (const right of [-5.8, -4.6, -1.9, 1.9, 4.6, 5.8]) {
    const [along, across] = south(28.8, right, 0);
    const drum = (radius: number, up: number): Ring =>
      shifted(circle(radius, 8, up), along, across);
    model.walls([drum(0.42, FLOOR_M), drum(0.36, 7.4)], smooth, true);
  }
  for (let step = 1; step <= 12; step += 1) {
    const down = plot(south, [29.4, 29.4 + step * 0.42], [-3.4, 3.4]);
    block(model, down, -SINK_M - 2, FLOOR_M - step * 0.42, smooth);
  }
}

export const PACIFIC_UNION: Design = {
  name: 'Pacific-Union Club',
  x: 683.2,
  z: -1484.6,
  turnDeg: 9,
  heightM: TOP_M,
  oldTopsM: [119.63],
  reachM: 46,
  doorways: [{ at: [21.4, 4.1], out: [0, 1], widthM: 8 }],
  build,
};
