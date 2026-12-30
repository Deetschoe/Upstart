/**
 * The western half of the Bay Bridge, from the foot of Rincon Hill out to the island: four towers
 * and the block of concrete between the two pairs, two decks one over the other, and the cables.
 * The city's model has none of it, and the bay behind the Ferry Building was empty.
 *
 * It is a backdrop. Nobody comes nearer than the shore, and it is one mesh and one draw.
 */

import type { Mesh } from 'three';

import {
  BRIDGE,
  EASE_M,
  isBayBridgeNear,
  lowerAside,
  lowerAt,
  upperAside,
  upperAt,
} from '../freeway/over-bay.js';
import { PAINT } from '../freeway/paint.js';
import { mindUndersides } from '../freeway/underside.js';
import { PlaceBuilder, type Paint } from '../places/place-builder.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from './scene.js';
import { ball, meshOf, strut } from './shapes.js';

/** Its middle, over the water, and which way it runs: where the skyway goes on over the bay. */
const { at: AT, yawRad: YAW, shoreX: SHORE, lowShoreX: LOW_SHORE, endX: END } = BRIDGE;

/** The block on the shore that holds the cables, the towers, and the block in the middle. */
const HOLD = -610;
const TOWERS = Object.freeze([-255, 449, 1171, 1875] as const);
const MIDDLE = 810;
const FAR_HOLD = 2229;
/** What carries the decks between the hill and the first block. */
const PIERS = Object.freeze([-735, -693, -651] as const);
const TOWER_UP = 156;
const HALF = 10.1;
const RAIL_M = 0.9;

const STEEL: Paint = Object.freeze({ hex: 0xaab5bd });
const DARK: Paint = Object.freeze({ hex: 0x7d8890 });
const ROAD: Paint = Object.freeze({ hex: PAINT.lane });
const LINE: Paint = Object.freeze({ hex: PAINT.line });
const STONE: Paint = Object.freeze({ hex: 0xbdb8ab });

const legAt = (up: number): number => HALF + 4.2 - (up / TOWER_UP) * 2.2;

/** The lines of five lanes, as far as one sees them from the last of the skyway. */
const LINES = Object.freeze({ toM: 330, everyM: 14.6, longM: 3.7, laneM: 3.5, halfM: 0.09 });

/** It climbs away from the skyway, so it lies just under the end of that. */
const LAP_M = 2;

interface Deck {
  readonly from: number;
  readonly topAt: (x: number) => number;
  readonly asideAt: (x: number) => number;
  readonly thick: number;
}
const DECKS: readonly Deck[] = [
  { from: SHORE - LAP_M, topAt: upperAt, asideAt: upperAside, thick: 2 },
  { from: LOW_SHORE - LAP_M, topAt: lowerAt, asideAt: lowerAside, thick: 1.8 },
];

function deck(b: PlaceBuilder, { from, topAt, asideAt, thick }: Deck): void {
  const stops = [from, from + EASE_M, -612, -200, 100, MIDDLE, 1500, END];
  for (let i = 0; i + 1 < stops.length; i += 1) {
    const [x0, x1] = [stops[i] ?? 0, stops[i + 1] ?? 0];
    const [y0, y1] = [topAt(x0), topAt(x1)];
    const [l, h] = [-thick, RAIL_M];
    const [[r0, l0], [r1, l1]] = [x0, x1].map((x) => [HALF + asideAt(x), asideAt(x) - HALF]) as [
      [number, number],
      [number, number],
    ];
    b.quad([x0, y0 + l, r0], [x1, y1 + l, r1], [x1, y1 + h, r1], [x0, y0 + h, r0], STEEL);
    b.quad([x1, y1 + l, l1], [x0, y0 + l, l0], [x0, y0 + h, l0], [x1, y1 + h, l1], STEEL);
    b.quad([x1, y1, r1], [x0, y0, r0], [x0, y0 + h, r0], [x1, y1 + h, r1], STEEL);
    b.quad([x0, y0, l0], [x1, y1, l1], [x1, y1 + h, l1], [x0, y0 + h, l0], STEEL);
    b.quad([x0, y0, r0], [x1, y1, r1], [x1, y1, l1], [x0, y0, l0], ROAD);
    b.quad([x0, y0 + l, l0], [x1, y1 + l, l1], [x1, y1 + l, r1], [x0, y0 + l, r0], DARK);
  }
  const { everyM, laneM, halfM, longM, toM } = LINES;
  const line = (x0: number, x1: number, u: number): void => {
    const [y0, y1] = [topAt(x0) + 0.04, topAt(x1) + 0.04];
    const [z0, z1] = [u + asideAt(x0), u + asideAt(x1)];
    b.quad([x0, y0, z0 + halfM], [x1, y1, z1 + halfM], [x1, y1, z1 - halfM], [x0, y0, z0 - halfM], LINE); // prettier-ignore
  };
  for (let x = from; x < from + toM; x += everyM) {
    for (let lane = -1.5; lane < 2; lane += 1) line(x, x + longM, lane * laneM);
    for (const side of [-1, 1]) line(x, x + everyM, side * 2.5 * laneM);
  }
}

function decks(b: PlaceBuilder): void {
  for (const one of DECKS) deck(b, one);
  const bays = 80;
  for (let k = 0; k < bays; k += 1) {
    const [x0, x1] = [k, k + 1].map((n) => HOLD + ((END - HOLD) * n) / bays) as [number, number];
    const mid = (x0 + x1) / 2;
    for (const z of [-HALF + 0.2, HALF - 0.2]) {
      strut(b, [x0, lowerAt(x0) + 0.4, z], [mid, upperAt(mid) - 1.8, z], 0.9, STEEL);
      strut(b, [mid, upperAt(mid) - 1.8, z], [x1, lowerAt(x1) + 0.4, z], 0.9, STEEL);
    }
  }
}

/** On land the decks stand on frames, and go through the block that the cables are tied to. */
function shore(b: PlaceBuilder): void {
  for (const x of PIERS) {
    for (const side of [-1, 1]) {
      strut(b, [x, -6, side * (HALF + 3.3)], [x, upperAt(x) - 2, side * (HALF + 3.3)], 2.2, STONE);
    }
    for (const topAt of [upperAt, lowerAt]) {
      if (topAt === lowerAt && x < LOW_SHORE) continue;
      b.box(x, topAt(x) - 4.2, 0, 2.6, 2.3, HALF * 2 + 8.8, STONE);
    }
  }
  b.box(HOLD, -8, 0, 26, lowerAt(HOLD) + 6, HALF * 2 + 9, STONE);
  for (const side of [-1, 1]) {
    b.box(HOLD, lowerAt(HOLD) - 2, side * (HALF + 2.6), 26, 17, 3.8, STONE);
  }
}

function tower(b: PlaceBuilder, x: number): void {
  b.box(x, -8, 0, 26, 16, 38, STONE);
  for (const side of [-1, 1]) {
    strut(b, [x, 6, side * legAt(6)], [x, TOWER_UP, side * legAt(TOWER_UP)], 5, STEEL);
  }
  const ups = [8, 28, 48, 66, 95, 124, 154];
  for (let k = 0; k + 1 < ups.length; k += 1) {
    const [low, high] = [ups[k] ?? 0, ups[k + 1] ?? 0];
    // Where the road goes through.
    if (low === 48) continue;
    for (const side of [-1, 1]) {
      strut(b, [x, low, side * legAt(low)], [x, high, -side * legAt(high)], 1.7, STEEL);
    }
    strut(b, [x, high, -legAt(high)], [x, high, legAt(high)], 1.9, STEEL);
  }
}

/** Hung between two points, with a rope down to the deck and a lamp at every one of them. */
function cable(
  b: PlaceBuilder,
  [x0, y0]: readonly [number, number],
  [x1, y1]: readonly [number, number],
  sag: number,
): void {
  const steps = Math.round((x1 - x0) / 42);
  const at = (k: number): readonly [number, number] => {
    const t = k / steps;
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - sag * 4 * t * (1 - t)];
  };
  for (const z of [-HALF - 1.6, HALF + 1.6]) {
    for (let k = 0; k < steps; k += 1) {
      const [[x, y], [nextX, nextY]] = [at(k), at(k + 1)];
      strut(b, [x, y, z], [nextX, nextY, z], 1.4, STEEL);
      if (k === 0) continue;
      strut(b, [x, upperAt(x), z], [x, y, z], 0.45, STEEL);
      b.shining(() => {
        ball(b, x, y + 1.2, z, [1.1, 1.1, 1.1], { hex: 0xfff1d6 }, 4, 3);
      });
    }
  }
}

export interface BayBridge {
  readonly mesh: Mesh;
  /** The city seen from this far off, and how bright a lamp has to be painted now. */
  step(x: number, z: number, boost: number): void;
  dispose(): void;
}

export function* bayBridge(host: WorldHost): Building<BayBridge> {
  const b = new PlaceBuilder();
  const turned = (build: () => void): void => {
    b.at(0, 0, 0, YAW, build);
  };
  turned(() => {
    decks(b);
  });
  yield;
  turned(() => {
    for (const x of TOWERS) tower(b, x);
    b.box(MIDDLE, -8, 0, 28, 74, 32, STONE);
    shore(b);
  });
  yield;
  turned(() => {
    const [one, two, three, four] = TOWERS;
    cable(b, [HOLD, upperAt(HOLD) + 4], [one, TOWER_UP], 10);
    cable(b, [one, TOWER_UP], [two, TOWER_UP], 74);
    cable(b, [two, TOWER_UP], [MIDDLE, 68], 14);
    cable(b, [MIDDLE, 68], [three, TOWER_UP], 14);
    cable(b, [three, TOWER_UP], [four, TOWER_UP], 74);
    cable(b, [four, TOWER_UP], [FAR_HOLD, 66], 12);
  });
  yield;
  const built = b.finish();
  const mesh = meshOf(host, 'sight-bay-bridge', built.body, AT);
  const undersides = mindUndersides(built.body);
  let shown = 0;
  return {
    mesh,
    step(x, z, boost): void {
      mesh.visible = isBayBridgeNear(x, z);
      if (mesh.visible) undersides.night(CITY_UNIFORMS.night.value);
      if (Math.abs(shown - boost) < 0.04) return;
      shown = boost;
      built.light(boost);
    },
    dispose(): void {
      undersides.dispose();
      built.body.dispose();
    },
  };
}
