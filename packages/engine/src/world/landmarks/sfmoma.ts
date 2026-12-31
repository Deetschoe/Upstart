/**
 * The Museum of Modern Art: the brick steps of 1995 with a striped drum in the middle, sliced off
 * towards the gardens, and behind them the white cliff of 2016, rippled like the fog that comes
 * over the hills. The outlines are those of OpenStreetMap, from a point in between the two.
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
import { DECK, block, shifted } from './stonework.js';

const plain = (hex: number, topM: number, dress = 0, pitchM = 0): Skin => ({
  kind: SF_LANDMARK_SURFACE.plain,
  paint: paint(hex),
  topM,
  dress,
  pitchM,
});

/** The middle of the old building across, and of the drum that stands on it. */
const MIDDLE = 8.7;
const DRUM = Object.freeze({ along: -17, radius: 9.7, topM: 41, lowM: 27 });
const BRICK = 0xad6244;
const PALE_BRICK = 0xb87453;

const plot =
  (from: number, to: number, half: number) =>
  (up: number): Ring => [
    [to, MIDDLE - half, up],
    [to, MIDDLE + half, up],
    [from, MIDDLE + half, up],
    [from, MIDDLE - half, up],
  ];

/** Five steps of brick, each one narrower than the one below. */
const STEPS = [
  [-46.7, 32.6, 0, 11.5],
  [-42.6, 32.6, 11.5, 19],
  [-37.4, 27.2, 19, 25],
  [-31.5, 19.8, 25, 29],
] as const;

function drum(model: Model, far: boolean): void {
  const { along, radius, topM, lowM } = DRUM;
  const sides = far ? 10 : 24;
  /** The slope that the eye in the roof looks out of, to the gardens. */
  const slant = (a: number): number => lowM + ((a + radius) / (2 * radius)) * (topM - lowM);
  const ring = (up: number, r = radius): Ring =>
    shifted(
      // A hair of every band is kept above the cut, as no face may be without any height.
      circle(r, sides, up).map(([a, c, high]): Corner => [
        a,
        c,
        Math.min(high, slant(a) + high / 1000),
      ]),
      along,
      MIDDLE,
    );
  const from = 24;
  const bands = far ? 2 : 12;
  for (let i = 0; i < bands; i += 1) {
    const [low, high] = [i, i + 1].map((n) => from + ((topM - from) * n) / bands) as [
      number,
      number,
    ];
    model.walls([ring(low), ring(high)], plain(i % 2 === 0 ? 0x34333a : 0xe9e5da, topM), true);
  }
  const lip = ring(topM + 1);
  model.lid(lip, plain(0x9db8c2, topM));
  if (far) return;
  // The bars of the skylight.
  for (let k = -3; k <= 3; k += 1) {
    const c = (k / 3.6) * radius;
    const reach = Math.sqrt(radius ** 2 - c ** 2) - 0.1;
    model.bar([along - reach, MIDDLE + c, slant(-reach) + 0.15], [along + reach, MIDDLE + c, slant(reach) + 0.15], 0.32, plain(0x4a4c50, topM)); // prettier-ignore
  }
}

/** Its two long sides from the south to the north, `along` for each `across`. */
const CLIFF = [
  [-67.2, 1.8, 28.4], [-56, 1.9, 29.6], [-44, 2, 31.2], [-32, 2, 32.8], [-20, 2.1, 34.6],
  [-8, 2.2, 37.4], [4, 2.3, 34.4], [16, 2.4, 33.2], [28, 2.5, 33.6], [41.2, 2.5, 35.2],
] as const; // prettier-ignore
const CLIFF_M = 60.5;

/** How far the white wall leans out at a height: folds that run along it and never line up. */
const ripple = (across: number, up: number): number =>
  Math.sin(across * 0.13 + up * 0.09) * 0.75 + Math.sin(across * 0.055 - up * 0.21) * 0.65;

function cliff(model: Model, far: boolean): void {
  const outline = (up: number): Ring => {
    const t = up / CLIFF_M;
    // It draws in from the ends and from the back above the roofs next door.
    const [short, lean] = [t > 0.55 ? (t - 0.55) * 26 : 0, t * 5.5];
    const line = CLIFF.map(([across, front, back]) => {
      const c = across < 0 ? across + short * 1.6 : across - short * 0.7;
      const waves = far || up < 6 ? 0 : 1;
      return {
        front: [front + t * 2.2 - waves * ripple(across + 40, up) * 0.6 + 0.6, c, up] as Corner,
        back: [back - lean + waves * ripple(across, up), c, up] as Corner,
      };
    });
    return [...line.map(({ back }) => back), ...line.map(({ front }) => front).reverse()];
  };
  const white = plain(0xe9e9e4, CLIFF_M);
  model.walls([outline(-SINK_M), outline(6)], {
    kind: SF_LANDMARK_SURFACE.lobby,
    paint: paint(0xe3e6e4),
    topM: 6,
  });
  const levels = far ? [6, 33, CLIFF_M] : Array.from({ length: 13 }, (_, i) => 6 + (i * (CLIFF_M - 6)) / 12); // prettier-ignore
  levels.slice(1).forEach((up, i) => {
    const low = levels[i] ?? 0;
    // Every third course has a slot of windows in it; the rest is blank, for the pictures.
    const isGlazed = !far && (i === 3 || i === 7 || i === 10);
    model.walls([outline(low), outline(up)], isGlazed ? plain(0xe9e9e4, up, SF_DRESS.bands, 4.6) : white); // prettier-ignore
  });
  model.lid(outline(CLIFF_M), DECK);
  const [low, high] = [outline(CLIFF_M), outline(CLIFF_M)].map((ring, i) =>
    ring.map(([a, c]): Corner => [15.5 + (a - 15.5) * 0.62, c * 0.7 - 2, CLIFF_M + i * 3.6]),
  ) as [Ring, Ring];
  model.walls([low, high], plain(0xc9cbc8, CLIFF_M + 3.6));
  model.lid(high, DECK);
}

function build(model: Model, far: boolean): void {
  STEPS.forEach(([front, half, low, high], i) => {
    const brick = plain(i % 2 === 0 ? BRICK : PALE_BRICK, high, i === 0 ? SF_DRESS.ashlar : 0);
    block(model, plot(front, 2.4, half), low === 0 ? -SINK_M : low, high, brick, DECK);
  });
  drum(model, far);
  cliff(model, far);
  if (far) return;
  // The way in: glass between two piers of dark granite, under a slab.
  const glass: Skin = { kind: SF_LANDMARK_SURFACE.lobby, paint: paint(0xd8d4ca), topM: 6.4 };
  block(model, plot(-47.3, -46, 10), -SINK_M, 6.4, glass);
  const slab = plot(-50.4, -46, 12);
  block(model, slab, 6.4, 7.3, plain(0x34333a, 7.3));
  model.lid(slab(6.4), plain(0x5a5a60, 7.3), true);
  for (const s of [-1, 1])
    for (const c of [11.2, 5.4]) {
      const post = (up: number): Ring => shifted(circle(0.5, 10, up), -49.6, MIDDLE + s * c);
      model.walls([post(-SINK_M), post(6.4)], plain(0x34333a, 6.4), true);
    }
  // Slots of light between the bricks on either side of the drum.
  for (const s of [-1, 1])
    for (const [front, half, low, high] of [STEPS[1], STEPS[2]].map((step) => step)) {
      const c = MIDDLE + s * (half * 0.62);
      const [p, q] = s > 0 ? [c + 2.6, c - 2.6] : [c + 2.6, c - 2.6];
      model.plate(
        [
          [front - 0.06, p, low + 2],
          [front - 0.06, q, low + 2],
          [front - 0.06, q, high - 2.2],
          [front - 0.06, p, high - 2.2],
        ],
        plain(0x4d5a62, high),
      );
    }
}

export const SFMOMA: Design = {
  name: 'San Francisco Museum of Modern Art',
  x: 1628,
  z: -782,
  turnDeg: 45,
  heightM: CLIFF_M + 3.6,
  oldTopsM: [40, 56.75],
  reachM: 92,
  doorways: [{ at: [-47.3, MIDDLE], out: [-1, 0], widthM: 9 }],
  build,
};
