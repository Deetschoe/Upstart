/**
 * The sea at Ocean Beach. Seven lines of waves come in, one every nine seconds: they rise out of
 * the flat water, stand up over the bar, break, run on as white water, and the last of each goes up
 * the sand and slides back down it.
 *
 * Nothing of it is a simulation. Where every line is follows from the clock and the place along the
 * beach alone, so {@link waveAt} can tell a surfer or somebody wading what the water does there.
 */

import {
  BufferAttribute,
  BufferGeometry,
  type Color,
  DynamicDrawUsage,
  Mesh,
  type Material,
} from 'three';

import { BEACH, FLAT_M, SAND_Y, shoreAt, SURF_TO_Z } from './coast-plan.js';
import { chance, mix, smooth } from './part.js';

export const LINES = 7;
/** From one line to the next, and how long each needs from far out to the water's edge. */
export const EVERY_S = 9;
const COMES_S = EVERY_S * (LINES - 1);
const ROUND_S = EVERY_S * LINES;
const FROM_M = 235;
/** To each side of the player, close together where he is. */
const SIDE = 36;
const STATIONS = SIDE * 2 + 1;
const STEP_M = 5;
const AROUND_FROM_Z = -335;
const AROUND_TO_Z = SURF_TO_Z;

/** Across a wave, from behind its back to in front of its foot: metres from the crest, and height. */
const SWELL = Object.freeze([
  [-17, -0.2], [-8, 0.32], [-3, 0.84], [0, 1], [1.5, 0.82], [2.6, 0.45], [4.4, 0.1], [7, -0.2],
] as const); // prettier-ignore
/** The same when it has fallen over: a heap of white water with a blunt front. */
const BORE = Object.freeze([
  [-15, -0.2], [-7, 0.12], [-3.4, 0.5], [-1.2, 0.95], [0.6, 1], [2, 0.8], [3, 0.35], [3.6, -0.2],
] as const); // prettier-ignore
const ACROSS = SWELL.length;
/** Of the foam: what trails behind a line, or the sheet that runs up the sand. */
const TRAIL = 5;
/** Of the sand that is wet, from the water up. Thickest where the ground ends in small steps, which it hides. */
const WET = Object.freeze([
  [-7, 0], [-1.5, 0.88], [3, 0.8], [10, 0.38], [20, 0],
] as const); // prettier-ignore

/** So near to the edge of the water every line moves in every frame, */
const CLOSE_M = 75;
/** as far as this many stations to each side, some eighty metres. */
const CLOSE = 9;
/** Beyond this many, a quarter of a kilometre along the beach, only every fourth frame. */
const MIDDLE = 20;

/** Linear, as the city paints its own water (`render/sf-shader.ts`). */
const WATER = Object.freeze([0.0497, 0.2423, 0.2961] as const);
/** Where light comes through the top of a wave that is about to break. */
const GLASS = Object.freeze([0.16, 0.5, 0.44] as const);
/** Warm, because half of the light on it is the blue of the sky. */
const FOAM = Object.freeze([1.04, 1, 0.9] as const);

export interface WaveNow {
  /** Metres from the water's edge to the crest, less than nought when it runs up the sand. */
  out: number;
  high: number;
  /** How much of it has broken, `0`–`1`. */
  broken: number;
  /** How far up the sand it is, metres. */
  up: number;
}

/** Where the lines end north of the beach, on walls and rocks instead of sand. */
const ROCKS = Object.freeze([
  [-335, -8332], [-290, -8372], [-262, -8413], [-228, -8397], [-200, -8384], [-180, -8363],
  [-80, -8368], [-60, -8358], [-20, -8364], [20, -8379], [60, -8383], [82, -8376], [104, -8340],
] as const); // prettier-ignore
export function washAt(z: number): number {
  const last = ROCKS.at(-1)!;
  if (z >= last[0]) return shoreAt(z);
  const n = Math.max(
    1,
    ROCKS.findIndex(([at]) => at > z),
  );
  const [[z0, x0], [z1, x1]] = [ROCKS[n - 1]!, ROCKS[n]!];
  return mix(x0, x1, Math.max(0, (z - z0) / (z1 - z0)));
}
/** How much of a beach there is for the water to run up on. */
const sandy = (z: number): number => smooth(BEACH.fromZ - 25, BEACH.fromZ + 30, z);

/** Out here the bottom comes up, and the line falls over. */
const breaksAt = (z: number, line: number): number =>
  92 + 24 * Math.sin(z * 0.0118 + line * 2.1) + 12 * Math.sin(z * 0.037 + line);

// No line is straight, and none comes in square to the beach.
const lateAt = (line: number, z: number): number =>
  2.3 * Math.sin(z * 0.0131 + line * 1.7) + 1.1 * Math.sin(z * 0.043 + line * 4) + z * 0.0012;

/** Seconds since a line came by at `out` metres from its end. Less than nought before it does. */
export function sinceAt(line: number, z: number, out: number, elapsedS: number): number {
  const clock = elapsedS + line * EVERY_S;
  const s = clock - Math.floor(clock / ROUND_S) * ROUND_S - 2.4 - lateAt(line, z);
  return s - COMES_S * (1 - (Math.min(FROM_M, out) / FROM_M) ** (1 / 1.12));
}
/** The same since it fell over. */
export const brokeAt = (line: number, z: number, elapsedS: number): number =>
  sinceAt(line, z, breaksAt(z, line) - 6, elapsedS);

/** One line at a place along the beach. Writes into `now`. */
export function waveAt(line: number, z: number, elapsedS: number, now: WaveNow): WaveNow {
  const clock = elapsedS + line * EVERY_S;
  const round = Math.floor(clock / ROUND_S);
  const late = lateAt(line, z);
  const s = Math.min(ROUND_S, Math.max(0, clock - round * ROUND_S - 2.4 - late));
  const bar = breaksAt(z, line);
  const out = s < COMES_S ? FROM_M * (1 - s / COMES_S) ** 1.12 : 0;
  const strong = 0.74 + 0.34 * chance(line * 7 + round * 3) + 0.16 * Math.sin(z * 0.021 + line * 3);
  const broken = 1 - smooth(bar - 20, bar + 2, out);
  const swell = 0.12 + 1.75 * smooth(FROM_M, bar - 2, out) ** 1.6;
  const bore = 0.2 + 0.85 * smooth(0, bar, out);
  now.out = out;
  now.broken = broken;
  now.high = strong * mix(swell, bore, broken) * smooth(0, 5, s) * (1 - smooth(COMES_S - 1.5, COMES_S + 1.2, s)); // prettier-ignore
  const t = Math.max(0, (s - COMES_S) / EVERY_S);
  // Up quickly, back slowly.
  now.up = t <= 0 ? 0 : (FLAT_M - 5) * (0.62 + 0.4 * strong) * Math.sin(Math.PI * t ** 0.62);
  return now;
}

export interface Surf {
  readonly meshes: readonly Mesh[];
  /** `sky` is what a wet beach shows of it, linear, `level` how bright the light is. */
  step(elapsedS: number, x: number, z: number, sky: Color, level: number): void;
}

export function createSurf(
  paint: Material,
  smoke: Material,
  groundAt: (x: number, z: number) => number,
): Surf {
  const waveCorners = LINES * STATIONS * ACROSS;
  const at = new Float32Array(waveCorners * 3);
  const ink = new Float32Array(waveCorners * 3);
  const foamCorners = LINES * STATIONS * TRAIL + STATIONS * WET.length;
  const foamAt = new Float32Array(foamCorners * 3);
  const foamInk = new Float32Array(foamCorners * 4);
  const up = new Float32Array(foamCorners * 3);
  for (let n = 0; n < foamCorners; n += 1) {
    up[n * 3 + 1] = 1;
    foamInk.set(FOAM, n * 4);
  }

  /** Seen from above: along the beach to the south, and in to the land. */
  const sheet = (first: number, across: number, index: number[]): void => {
    for (let k = 0; k + 1 < STATIONS; k += 1) {
      for (let j = 0; j + 1 < across; j += 1) {
        const a = first + k * across + j;
        const [b, c, d] = [a + 1, a + across + 1, a + across];
        index.push(a, d, c, a, c, b);
      }
    }
  };
  const waveIndex: number[] = [];
  const foamIndex: number[] = [];
  const wetFrom = LINES * STATIONS * TRAIL;
  sheet(wetFrom, WET.length, foamIndex);
  for (let line = 0; line < LINES; line += 1) {
    sheet(line * STATIONS * ACROSS, ACROSS, waveIndex);
    sheet(line * STATIONS * TRAIL, TRAIL, foamIndex);
  }

  const wavePlaces = new BufferAttribute(at, 3).setUsage(DynamicDrawUsage);
  const waveInks = new BufferAttribute(ink, 3).setUsage(DynamicDrawUsage);
  const waves = new BufferGeometry();
  waves.setAttribute('position', wavePlaces);
  waves.setAttribute('color', waveInks);
  waves.setIndex(waveIndex);
  const foamPlaces = new BufferAttribute(foamAt, 3).setUsage(DynamicDrawUsage);
  const foamInks = new BufferAttribute(foamInk, 4).setUsage(DynamicDrawUsage);
  const foam = new BufferGeometry();
  foam.setAttribute('position', foamPlaces);
  foam.setAttribute('normal', new BufferAttribute(up, 3));
  foam.setAttribute('color', foamInks);
  foam.setIndex(foamIndex);

  const wave = new Mesh(waves, paint);
  wave.name = 'coast-waves';
  const white = new Mesh(foam, smoke);
  white.name = 'coast-foam';
  white.renderOrder = 5;
  for (const mesh of [wave, white]) {
    // It is always where the player is.
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = false;
  }

  const zs = new Float32Array(STATIONS);
  const shores = new Float32Array(STATIONS);
  const HEIGHTS = 7;
  const STRIDE_M = 4;
  /** Of the sand at each station, every four metres up from the water. */
  const sand = new Float32Array(STATIONS * HEIGHTS);
  let middle = Number.NaN;
  let turn = 0;

  /** Whether it has moved, and every line has to come along. */
  function moveTo(z: number): boolean {
    const want = Math.round(z / (STEP_M * 2)) * STEP_M * 2;
    if (want === middle) return false;
    middle = want;
    for (let k = 0; k < STATIONS; k += 1) {
      const n = k - SIDE;
      const far = STEP_M * n + 0.42 * n * Math.abs(n);
      const place = Math.min(AROUND_TO_Z, Math.max(AROUND_FROM_Z, middle + far));
      zs[k] = place;
      shores[k] = washAt(place);
      for (let j = 0; j < HEIGHTS; j += 1) {
        sand[k * HEIGHTS + j] = Math.max(SAND_Y - 0.05, groundAt(shores[k]! + j * STRIDE_M, place));
      }
    }
    return true;
  }
  const sandAt = (k: number, inland: number): number => {
    const t = Math.min(HEIGHTS - 1.001, Math.max(0, inland / STRIDE_M));
    const j = Math.floor(t);
    return mix(sand[k * HEIGHTS + j]!, sand[k * HEIGHTS + j + 1]!, t - j);
  };

  const now: WaveNow = { out: 0, high: 0, broken: 0, up: 0 };

  function writeLine(line: number, elapsedS: number, reachK: number): void {
    for (let k = SIDE - reachK; k <= SIDE + reachK; k += 1) {
      const z = zs[k]!;
      const shore = shores[k]!;
      waveAt(line, z, elapsedS, now);
      const { out, up: reach } = now;
      const end = smooth(AROUND_FROM_Z, AROUND_FROM_Z + 50, z);
      const [high, broken] = [now.high * end, now.broken * end];
      const crest = shore - out;
      const first = line * STATIONS;
      // Steeper and steeper until it falls.
      const lean = mix(1.5, 0.75, smooth(0.5, 1.7, high) * (1 - broken));
      // It never falls over all at once: stretches of a line are still green, or already spent.
      const torn = smooth(
        -0.75,
        0.35,
        Math.sin(z * 0.047 + line * 2.3) + 0.6 * Math.sin(z * 0.113 + line * 5),
      );
      const lip = Math.sin(Math.PI * Math.min(1, broken * 1.6));
      for (let j = 0; j < ACROSS; j += 1) {
        const c = (first + k) * ACROSS + j;
        const [sx, sy] = SWELL[j]!;
        const [bx, by] = BORE[j]!;
        const x = mix(sx * (j > 3 ? lean : 1), bx, broken) + (j === 4 ? lip * 1.1 : 0);
        const boils = broken > 0.05 && j > 1 && j < 7 ? (chance(k * 3 + j + Math.floor(elapsedS * 5 + k * 0.7)) - 0.5) * 0.24 * broken : 0; // prettier-ignore
        at[c * 3] = crest + x;
        at[c * 3 + 1] = high < 0.03 ? -0.6 : Math.max(-0.35, mix(sy, by, broken) * high + boils - 0.03); // prettier-ignore
        at[c * 3 + 2] = z;
        // White where it has broken, first along the top, and green light through what stands up.
        const top = j === 3 || j === 4 ? 1 : j === 5 ? 0.86 : j === 6 ? 0.7 : j === 2 ? 0.42 : 0.08;
        const spots = 0.72 + 0.28 * chance(k * 5 + j * 11 + line);
        const whites = Math.min(1, broken * 2.4 * top * mix(0.3, 1, torn)) * spots;
        const thin = j > 2 && j < 6 ? smooth(0.7, 1.7, high) * (1 - broken) : 0;
        const shadow = j < 3 ? 1.05 : 0.86;
        for (let p = 0; p < 3; p += 1) {
          const water = mix(WATER[p]! * shadow, GLASS[p]!, thin * 0.75);
          ink[c * 3 + p] = mix(water, FOAM[p]!, whites);
        }
      }
      writeFoam(line, k, reach, crest, shore, z, broken * mix(0.25, 1, torn));
    }
  }

  function writeFoam(
    line: number,
    k: number,
    reach: number,
    crest: number,
    shore: number,
    z: number,
    broken: number,
  ): void {
    const torn = 0.55 + 0.45 * chance(line * 31 + k * 7);
    // Behind the front it lies in rags, not in a carpet.
    const lacy = torn * (0.35 + 0.65 * smooth(0.25, 0.75, chance(line * 13 + k * 3)));
    for (let j = 0; j < TRAIL; j += 1) {
      const c = (line * STATIONS + k) * TRAIL + j;
      let x = crest + [-24, -13 - torn * 5, -6 - torn * 2, -2.6, 3.4][j]!;
      let y = 0.03;
      let alpha = [0, 0.16 * lacy, 0.4 * lacy, 0.8, 0][j]! * broken;
      if (reach > 0) {
        // A thin sheet of water with a white hem. The line gives way to it over the first metres,
        // or there is a straight cut in the water between who has arrived and who has not.
        const come = smooth(0, 8, reach);
        const front = shore + reach;
        const to = j === 4 ? front : j === 3 ? front - 0.8 - torn : j === 2 ? front - 2.4 - torn * 2 : j === 1 ? shore + reach * 0.3 : shore - 5; // prettier-ignore
        x = mix(x, to, come);
        y = mix(y, sandAt(k, x - shore) + 0.05, come);
        alpha = mix(alpha, [0, 0.32, 0.26 + 0.3 * torn, 0.95, 0.7][j]! * sandy(z), come);
      }
      foamAt[c * 3] = x;
      foamAt[c * 3 + 1] = y;
      foamAt[c * 3 + 2] = z;
      foamInk[c * 4 + 3] = alpha;
    }
  }

  function writeWet(sky: Color, level: number): void {
    const lift = 0.62 / Math.max(0.05, level);
    // At sunset the horizon is on fire, and wet sand is still sand.
    const grey = (sky.r + sky.g + sky.b) / 3;
    const [r, g, b] = [mix(sky.r, grey, 0.5), mix(sky.g, grey, 0.5), mix(sky.b, grey, 0.5)];
    for (let k = 0; k < STATIONS; k += 1) {
      WET.forEach(([inland, alpha], j) => {
        const c = wetFrom + k * WET.length + j;
        foamAt[c * 3] = shores[k]! + inland;
        foamAt[c * 3 + 1] = sandAt(k, inland) + 0.03;
        foamAt[c * 3 + 2] = zs[k]!;
        foamInk[c * 4] = r * lift;
        foamInk[c * 4 + 1] = g * lift;
        foamInk[c * 4 + 2] = b * lift;
        foamInk[c * 4 + 3] = alpha * sandy(zs[k]!);
      });
    }
  }

  return {
    meshes: [wave, white],
    step(elapsedS, x, z, sky, level): void {
      const hasMoved = moveTo(z);
      // From farther off nobody sees that a line moves only in every second frame.
      const isClose = Math.abs(x - washAt(z)) < CLOSE_M;
      turn = (turn + 1) % 4;
      for (let line = 0; line < LINES; line += 1) {
        if (hasMoved || line % 4 === turn) writeLine(line, elapsedS, SIDE);
        else if (line % 2 === turn % 2) writeLine(line, elapsedS, MIDDLE);
        else if (isClose) writeLine(line, elapsedS, CLOSE);
      }
      writeWet(sky, level);
      wavePlaces.needsUpdate = true;
      waveInks.needsUpdate = true;
      foamPlaces.needsUpdate = true;
      foamInks.needsUpdate = true;
    },
  };
}
