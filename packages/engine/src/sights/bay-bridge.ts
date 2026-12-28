/**
 * The western half of the Bay Bridge, from the foot of Rincon Hill out to the island: four towers
 * and the block of concrete between the two pairs, two decks one over the other, and the cables.
 * The city's model has none of it, and the bay behind the Ferry Building was empty.
 *
 * It is a backdrop. Nobody comes nearer than the shore, and it is one mesh and one draw.
 */

import type { Mesh } from 'three';

import { PlaceBuilder, type Paint } from '../places/place-builder.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from './scene.js';
import { ball, meshOf, strut } from './shapes.js';

/** Its middle, over the water, and which way it runs: x along it, away from the city. */
const AT = Object.freeze({ x: 3180, y: 0, z: -1590 });
const YAW = (44.7 * Math.PI) / 180;
/** Seen from farther than this it is all haze. */
const SEEN_M = 3300;

const SHORE = -760;
const TOWERS = Object.freeze([-410, 180, 720, 1310] as const);
const MIDDLE = 450;
const END = 1660;
const DECK_UP = 62;
const TOWER_UP = 152;
const HALF = 10;

const STEEL: Paint = Object.freeze({ hex: 0xaab5bd });
const DARK: Paint = Object.freeze({ hex: 0x7d8890 });
const STONE: Paint = Object.freeze({ hex: 0xbdb8ab });

/** Level over the water, and down to the hill at the city's end. */
const deckAt = (x: number): number => DECK_UP - Math.max(0, -500 - x) * 0.075;
const legAt = (up: number): number => HALF + 4.2 - (up / TOWER_UP) * 2.2;

function decks(b: PlaceBuilder): void {
  const stops = [SHORE, -500, 100, MIDDLE, 1000, END];
  for (let i = 0; i + 1 < stops.length; i += 1) {
    const [x0, x1] = [stops[i] ?? 0, stops[i + 1] ?? 0];
    const [y0, y1] = [deckAt(x0), deckAt(x1)];
    for (const [low, high] of [
      [-9.2, -7.4],
      [-1.2, 0.8],
    ] as const) {
      const [w, l, h] = [HALF, low, high];
      b.quad([x0, y0 + l, w], [x1, y1 + l, w], [x1, y1 + h, w], [x0, y0 + h, w], STEEL);
      b.quad([x1, y1 + l, -w], [x0, y0 + l, -w], [x0, y0 + h, -w], [x1, y1 + h, -w], STEEL);
      b.quad([x0, y0 + h, w], [x1, y1 + h, w], [x1, y1 + h, -w], [x0, y0 + h, -w], DARK);
      b.quad([x0, y0 + l, -w], [x1, y1 + l, -w], [x1, y1 + l, w], [x0, y0 + l, w], DARK);
    }
  }
  const bays = 56;
  for (let k = 0; k < bays; k += 1) {
    const [x0, x1] = [k, k + 1].map((n) => SHORE + ((END - SHORE) * n) / bays) as [number, number];
    const mid = (x0 + x1) / 2;
    for (const z of [-HALF + 0.4, HALF - 0.4]) {
      strut(b, [x0, deckAt(x0) - 7.4, z], [mid, deckAt(mid) - 1.2, z], 0.9, STEEL);
      strut(b, [mid, deckAt(mid) - 1.2, z], [x1, deckAt(x1) - 7.4, z], 0.9, STEEL);
    }
  }
}

function tower(b: PlaceBuilder, x: number): void {
  b.box(x, -8, 0, 26, 16, 38, STONE);
  for (const side of [-1, 1]) {
    strut(b, [x, 6, side * legAt(6)], [x, TOWER_UP, side * legAt(TOWER_UP)], 5, STEEL);
  }
  const ups = [8, 29, 50, 66, 94, 122, 150];
  for (let k = 0; k + 1 < ups.length; k += 1) {
    const [low, high] = [ups[k] ?? 0, ups[k + 1] ?? 0];
    // Where the road goes through.
    if (low === 50) continue;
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
      strut(b, [x, deckAt(x), z], [x, y, z], 0.45, STEEL);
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
    b.box(SHORE + 6, -8, 0, 24, deckAt(SHORE) + 10, 30, STONE);
  });
  yield;
  turned(() => {
    const [one, two, three, four] = TOWERS;
    cable(b, [SHORE + 8, deckAt(SHORE) + 4], [one, TOWER_UP], 10);
    cable(b, [one, TOWER_UP], [two, TOWER_UP], 74);
    cable(b, [two, TOWER_UP], [MIDDLE, 68], 14);
    cable(b, [MIDDLE, 68], [three, TOWER_UP], 14);
    cable(b, [three, TOWER_UP], [four, TOWER_UP], 74);
    cable(b, [four, TOWER_UP], [END, 66], 12);
  });
  yield;
  const built = b.finish();
  const mesh = meshOf(host, 'sight-bay-bridge', built.body, AT);
  let shown = 0;
  return {
    mesh,
    step(x, z, boost): void {
      mesh.visible = Math.hypot(x - AT.x, z - AT.z) < SEEN_M;
      if (Math.abs(shown - boost) < 0.04) return;
      shown = boost;
      built.light(boost);
    },
  };
}
