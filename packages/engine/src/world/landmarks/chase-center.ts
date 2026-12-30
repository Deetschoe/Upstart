/**
 * Chase Center: a drum 135 feet high wound round with bands of white metal, each leaning out over
 * the one below and none of them level, like spools that have slipped. Twice they lift like a lid
 * over a wall of glass, at the plaza on Third Street and at the one that looks out on the Bay.
 */
import { LAB_GROUND, SF_LAB_SURFACE } from '../../render/sf-lab-shader.js';
import {
  SINK_M,
  paint,
  rectangle,
  type Corner,
  type Model,
  type Ring,
  type Skin,
} from '../landmark-model.js';
import type { Design } from '../sf-landmarks.js';

const HEIGHT_M = 38.1;
/** How far the wall is from the middle at so many degrees counterclockwise from east. */
const REACH: readonly (readonly [number, number])[] = [
  [-180, 67.5], [-165, 70], [-148, 75.2], [-134, 78.3], [-116, 81.7], [-99, 83], [-82, 82.7],
  [-64, 82], [-52, 84], [-43, 91], [-35, 93], [-25, 91], [-13, 88], [0, 85.4], [13, 82.9],
  [27, 81.3], [36, 85], [44, 88.5], [57, 86.4], [67, 82.2], [79, 77], [93, 71.8], [105, 67.8],
  [117, 65], [130, 63.7], [144, 63.5], [155, 64], [166, 65.5], [180, 67.5],
]; // prettier-ignore

/** The two walls of glass: where the middle is, half as wide as the lowest band leaves, degrees. */
const ATRIUMS = [
  [147, 21],
  [-38, 22],
] as const;

/** Bands from the street up: where each begins and ends, how far off level, and where it is high. */
const BANDS = [
  { fromM: 5.6, toM: 12.6, tiltM: 1.3, highest: 35 },
  { fromM: 11.6, toM: 19.6, tiltM: 2.1, highest: 200 },
  { fromM: 18.8, toM: 27.4, tiltM: 1.9, highest: 80 },
  { fromM: 26.8, toM: 34.6, tiltM: 1.4, highest: 300 },
] as const;

/** The screen over the plaza, in the plan: `missionbay/screen.ts` lights it. */
export const ARENA = Object.freeze({
  x: 2784,
  z: 1220,
  screen: Object.freeze({ along: -72.4, across: -2, wideM: 25, lowM: 7.4, highM: 23.2 }),
});

const cosine = (degrees: number): number => Math.cos((degrees * Math.PI) / 180);

function reachAt(degrees: number): number {
  const at = ((((degrees + 180) % 360) + 360) % 360) - 180;
  const next = REACH.findIndex(([angle]) => angle >= at);
  const [a, from] = REACH[Math.max(0, next - 1)]!;
  const [b, to] = REACH[Math.max(1, next)]!;
  const share = (at - a) / (b - a);
  return from + (to - from) * share * share * (3 - 2 * share);
}

/** One where a wall of glass is, nothing where there is none, and a lid's curve in between. */
function openAt(degrees: number, band: number): number {
  let open = 0;
  for (const [middle, half] of ATRIUMS) {
    const off = Math.abs(((((degrees - middle) % 360) + 540) % 360) - 180);
    const edge = 1 - Math.min(1, Math.max(0, (off - half + band * 3) / 13));
    open = Math.max(open, edge * edge * (3 - 2 * edge));
  }
  return open;
}

function build(model: Model, far: boolean): void {
  const sides = far ? 28 : 84;
  const ring = (out: (degrees: number) => number, up: (degrees: number) => number): Ring =>
    Array.from({ length: sides }, (_, side): Corner => {
      const degrees = (side / sides) * 360;
      const radius = reachAt(degrees) + out(degrees);
      return [radius * cosine(degrees), radius * cosine(degrees - 90), up(degrees)];
    });
  const level = (outM: number, upM: number): Ring =>
    ring(
      () => outM,
      () => upM,
    );
  const white: Skin = { kind: SF_LAB_SURFACE.metal, paint: paint(0xf0f1ee), pitchM: 8 };
  const wood: Skin = { kind: SF_LAB_SURFACE.trim, paint: paint(0x4a3526) };
  const glass: Skin = {
    kind: SF_LAB_SURFACE.glass,
    paint: paint(0x9fc0cf),
    pitchM: 5.2,
    topM: 33,
    dress: LAB_GROUND.lobby,
  };
  model.walls([level(-1.4, -SINK_M), level(-1.4, 33)], glass, true);
  BANDS.forEach(({ fromM, toM, tiltM, highest }, band) => {
    const top = (degrees: number): number => toM + tiltM * cosine(degrees - highest);
    const under = band === 0 ? undefined : BANDS[band - 1];
    const foot = (degrees: number): number =>
      under === undefined ? fromM : fromM + under.tiltM * cosine(degrees - under.highest);
    const low = (degrees: number): number =>
      band === BANDS.length - 1
        ? foot(degrees)
        : foot(degrees) + (top(degrees) - foot(degrees)) * openAt(degrees, band);
    const lean = (degrees: number): number =>
      band === BANDS.length - 1 ? 1.5 : 1.5 - 1.6 * openAt(degrees, band);
    const shell = [ring(() => 0.1, low), ring(lean, top)];
    model.walls(shell, white);
    if (far) return;
    model.walls([ring(() => -1.4, low), shell[0]!], wood);
    model.walls([shell[1]!, ring(() => -1.4, top)], white);
  });
  const roof: Skin = { kind: SF_LAB_SURFACE.roof, paint: paint(0xc9ccca) };
  const dome = (share: number, upM: number): Ring =>
    ring(
      (degrees) => (share - 1) * reachAt(degrees),
      () => upM,
    );
  model.walls([level(-1.4, 33), dome(0.95, 34.6)], roof, true);
  model.walls([dome(0.95, 34.6), dome(0.68, 36.8), dome(0.32, HEIGHT_M)], roof, true);
  model.lid(dome(0.32, HEIGHT_M), roof);

  // The frame of the screen comes down to the street, with doors in its foot.
  const { along, across, wideM, highM } = ARENA.screen;
  const frame = (upM: number): Ring => rectangle(4, wideM / 2 + 0.6, upM, [along + 4.25, across]);
  const dark: Skin = { ...glass, paint: paint(0x3b3f43), topM: highM + 0.6 };
  model.walls([frame(-SINK_M), frame(6.8)], { ...dark, topM: 6.8 });
  model.walls([frame(6.8), frame(highM + 0.6)], { ...dark, kind: SF_LAB_SURFACE.trim });
  model.lid(frame(highM + 0.6), { ...dark, kind: SF_LAB_SURFACE.roof, dress: 0 });
}

export const CHASE_CENTER: Design = {
  name: 'Chase Center',
  x: ARENA.x,
  z: ARENA.z,
  turnDeg: 0,
  heightM: HEIGHT_M,
  oldTopsM: [],
  reachM: 96,
  doorways: [{ at: [ARENA.screen.along + 0.25, ARENA.screen.across], out: [-1, 0], widthM: 24 }],
  footing: [0, 60, 120, 180, 240, 300].map((degrees): [number, number] => [
    70 * cosine(degrees),
    70 * cosine(degrees - 90),
  ]),
  build,
};
