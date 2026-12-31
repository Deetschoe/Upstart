/**
 * The western half of the Bay Bridge, from the foot of Rincon Hill out to the island: four towers
 * and the block of concrete between the two pairs, two decks one over the other, and the cables.
 * The city's model has none of it, and the bay behind the Ferry Building was empty.
 *
 * The decks themselves are freeway, seen and driven on like all of it (`../freeway/bay-line.ts`). This
 * is what holds them, one mesh and one draw, and it leaves both of them free from end to end.
 */

import type { Mesh } from 'three';

import { BRIDGE, LOOP, TRUSS, lowerAt, trussAt, upperAt } from '../freeway/bay-line.js';
import { isBayBridgeNear } from '../freeway/over-bay.js';
import { mindUndersides } from '../freeway/underside.js';
import { PlaceBuilder, type Paint } from '../places/place-builder.js';
import { CITY_UNIFORMS } from '../render/city-shader.js';
import type { WorldHost } from '../runtime/world-layer.js';
import type { Building } from './scene.js';
import { ball, meshOf, strut } from './shapes.js';

/** Its middle, over the water, and which way it runs: where the skyway goes on over the bay. */
const { at: AT, yawRad: YAW, lowShoreX: LOW_SHORE } = BRIDGE;

/** The block on the shore that holds the cables, the towers, and the block in the middle. */
const HOLD = -610;
const TOWERS = Object.freeze([-255, 449, 1171, 1875] as const);
const MIDDLE = 810;
const FAR_HOLD = 2229;
/** What carries the decks between the hill and the first block. */
const PIERS = Object.freeze([-735, -693, -651] as const);
const TOWER_UP = 156;
const HALF = 10.1;
/** Along the blocks, half of it. */
const BLOCK_M = 13;

const STEEL: Paint = Object.freeze({ hex: 0xaab5bd });
const STONE: Paint = Object.freeze({ hex: 0xbdb8ab });

const legAt = (up: number): number => HALF + 4.2 - (up / TOWER_UP) * 2.2;

/** Of the steel on either side of the lower deck, which the upper one lies on. */
const WEB_M = 0.7;

function truss(b: PlaceBuilder): void {
  const { bays, asideM } = TRUSS;
  const aside = HALF + asideM;
  const [low, high] = [(x: number): number => lowerAt(x) + 0.3, (x: number): number => upperAt(x) - 1.1]; // prettier-ignore
  for (let k = 0; k <= bays; k += 1) {
    const [x, next] = [trussAt(k), trussAt(k + 1)];
    for (const z of [-aside, aside]) {
      strut(b, [x, low(x), z], [x, high(x), z], WEB_M * 0.7, STEEL);
      if (k === bays) continue;
      const isUp = k % 2 === 0;
      strut(b, [x, isUp ? low(x) : high(x), z], [next, isUp ? high(next) : low(next), z], WEB_M, STEEL); // prettier-ignore
    }
  }
}

/** Beside both decks, with the road between them: a wall on either side of a block. */
function cheeks(b: PlaceBuilder, x: number, from: number, highM: number, longM: number): void {
  for (const side of [-1, 1]) b.box(x, from, side * (HALF + 2.6), longM, highM, 3.8, STONE);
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
  b.box(HOLD, -8, 0, BLOCK_M * 2, lowerAt(HOLD) + 6, HALF * 2 + 9, STONE);
  cheeks(b, HOLD, lowerAt(HOLD) - 2, 17, BLOCK_M * 2);
}

/** Out in the water, between the two pairs of towers. */
function middle(b: PlaceBuilder): void {
  const under = lowerAt(MIDDLE) - 2.2;
  b.box(MIDDLE, -8, 0, 28, under + 8, 32, STONE);
  cheeks(b, MIDDLE, under, 68 - under, 28);
}

/** On the island the ropes end in the rock, and the upper deck goes on to its first bend. */
function island(b: PlaceBuilder): void {
  // No higher than the parapet, so that they leave the lookout its view, but for what holds a rope.
  cheeks(b, FAR_HOLD, 0, upperAt(FAR_HOLD) + 0.9, BLOCK_M * 2);
  for (const z of [-HALF - 1.6, HALF + 1.6]) {
    b.box(FAR_HOLD, upperAt(FAR_HOLD) + 0.9, z, 7, 1.4, 2.6, STONE);
    b.box(FAR_HOLD, upperAt(FAR_HOLD) + 2.3, z, 4, 1.3, 2.2, STONE);
  }
  for (const side of [-1, 1]) {
    const z = side * (HALF + 3.3);
    strut(b, [LOOP.x, 30, z], [LOOP.x, upperAt(LOOP.x) - 2, z], 2.2, STONE);
  }
  b.box(LOOP.x, upperAt(LOOP.x) - 3.1, 0, 2.6, 1.3, HALF * 2 + 8.8, STONE);
}

function tower(b: PlaceBuilder, x: number): void {
  b.box(x, -8, 0, 26, 16, 38, STONE);
  for (const side of [-1, 1]) {
    strut(b, [x, 6, side * legAt(6)], [x, TOWER_UP, side * legAt(TOWER_UP)], 5, STEEL);
  }
  const ups = [8, 27, 46, 72, 99, 126, 154];
  for (let k = 0; k + 1 < ups.length; k += 1) {
    const [low, high] = [ups[k] ?? 0, ups[k + 1] ?? 0];
    // Where the road goes through.
    for (const side of low === 46 ? [] : [-1, 1]) {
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
    truss(b);
  });
  yield;
  turned(() => {
    for (const x of TOWERS) tower(b, x);
    middle(b);
    shore(b);
    island(b);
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
