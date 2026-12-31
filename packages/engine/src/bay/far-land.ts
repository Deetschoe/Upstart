/**
 * The Bay Area as one sees it from San Francisco: Marin and Mount Tamalpais, the islands, the two
 * bridges, Oakland, the hills over Berkeley, Mount Diablo, the ridges to the south, and the ocean.
 *
 * Three draws. The first two are everything that is behind the city from wherever one stands: the
 * land, drawn right after the sky, and the fog on it, drawn after the world. Their depth is folded
 * in behind the world's (`./far-shader.ts`), so that whatever is in the world comes in front of
 * them. The last is what stands in the water close by, the islands and the bridges, and the mast on
 * its hill, and takes its place among the houses like any house.
 *
 * Where the game has land of its own the hills in here sink away as one gets near (`./far-shader.ts`).
 */

import { Group, Mesh } from 'three';

import type { MaterialRegistry } from '../render/materials.js';
import { OUTER_BOX } from '../outer/ground.js';
import type { SkyState } from '../render/sky-state.js';
import { isBayBridgeNear, isIslandNear } from '../freeway/over-bay.js';

import { drawBayBridge, drawBridges, drawDowntown, drawFarTowns, drawMast } from './far-places.js';
import { FAR_UNIFORMS } from './far-shader.js';
import { FAR, FarShape, type Point } from './far-shape.js';
import { BAY_DRIFT, DRIFT_WRAP_S } from './fog.js';
import { readRelief } from './relief.js';

/** Before the world and after the sun, which sets behind the hills. */
const RENDER_ORDER = -997;
/**
 * The sheets of fog are seen through, so whatever is behind them has to be painted first, and a
 * chip that would leave out what a house hides cannot. After the world only what is seen of them is
 * painted. Their depth keeps them behind it.
 */
const SHEETS_ORDER = 900;

/** The city the game has, whose own hills are better. Ours stay below them. */
const HOME = Object.freeze({ ...OUTER_BOX, maxX: 3734 });
/** Hunters Point, as far as it is built. North of it there is water that far out. */
const HOME_TOO = Object.freeze({ ...OUTER_BOX, minX: 3000, minZ: 3600 });
const HOME_DROP_M = 26;
/**
 * The low shore right outside it, north and east. The model draws the real one, and this one is so
 * coarse there that single triangles of it lay out on the water.
 */
const SHORE = Object.freeze({ reachM: 650, lowM: 8 });
/**
 * Where Ocean Beach ends. The next hill is a kilometre inland and its slope runs out over the surf,
 * a roof over the head of whoever stands in it: its foot is laid down, the fog behind it stays.
 */
const BEACH_END = Object.freeze({ minX: -10_000, maxX: -7000, minZ: 4100, maxZ: 5350 });
/** What stands in the water within sight of the piers. */
const ISLANDS = Object.freeze([
  { minX: 3950, maxX: 5450, minZ: -6100, maxZ: -3000 }, // Yerba Buena and Treasure Island
  { minX: -700, maxX: 100, minZ: -5700, maxZ: -4950 }, // Alcatraz
]);

/** Of the first, as far as the hill of `../freeway/island.ts` goes. The town beyond it stays. */
const YERBA_BUENA = Object.freeze({ minX: 3950, maxX: 5450, minZ: -4150, maxZ: -3000 });

/** Open water west of Treasure Island, which the coarse hills run its beach out into. */
const OPEN_WATER = Object.freeze({ minX: 2900, maxX: 3950, minZ: -6700, maxZ: -3600 });

const GRASS = 0xa79a5c;
const WOOD = 0x5d7a4c;
const FOREST = 0x4c6b49;
const TOWN = 0xb7aa9a;
const TOWN_TOO = 0xa4a08c;
const SAND = 0xc4b58e;
const PARK = 0x7f9560;

/** What a corner is painted with: dry grass and woods on the hills, roofs on the flats. */
function paintAt(x: number, h: number, z: number): number {
  const noise = Math.sin(x * 0.0031 + z * 0.0043) + Math.sin(x * 0.0083 - z * 0.0057);
  if (h < 3) return SAND;
  const isAlcatraz = x > -800 && x < 200 && z < -4900 && z > -5800;
  if (isAlcatraz) return h > 22 ? PARK : 0xb3a68c;
  const isMarin = x < 1500 && z < -4300;
  if (isMarin) return h > 90 && noise < -0.35 ? FOREST : noise > 0.7 ? WOOD : GRASS;
  // Yerba Buena is a wooded rock and Treasure Island a flat town beside it.
  if (x > 3900 && x < 5500 && z < -3000 && z > -6100)
    return z > -4150 ? (h > 12 ? WOOD : SAND) : TOWN;
  const isPeninsula = x < 8000;
  if (isPeninsula) {
    const isPresidio = x < -3000 && x > -5900 && z < -1700;
    const isGoldenGatePark = x < -3000 && z > -300 && z < 400;
    if (isPresidio || isGoldenGatePark) return WOOD;
    if (h > 190) return noise > 0.3 ? GRASS : PARK;
    return noise > 0 ? TOWN : TOWN_TOO;
  }
  if (h < 130) return noise > 0 ? TOWN : TOWN_TOO;
  return noise < -0.2 ? FOREST : noise < 0.6 ? WOOD : GRASS;
}

const isIn = (
  box: {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
  },
  x: number,
  z: number,
): boolean => x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ;

/** How high a corner of the hills is put. What the game has ground of its own for goes under it. */
function heightAt(x: number, h: number, z: number): number {
  if (isIn(BEACH_END, x, z)) return Math.min(0, h - HOME_DROP_M);
  if (isIn(HOME, x, z) || isIn(HOME_TOO, x, z)) return h - HOME_DROP_M;
  const isBeside =
    x > HOME.minX && x < HOME.maxX + SHORE.reachM && z > HOME.minZ - SHORE.reachM && z < HOME.maxZ;
  return isBeside && h < SHORE.lowM ? Math.min(0, h - SHORE.lowM) : h;
}

/**
 * Where the fog stands up over the ridges: a line on the map, how high, and how much it heaves. The
 * far ones come first, because their tops are torn and what is behind shows through.
 */
const SHEETS: readonly { readonly line: readonly Point[]; topM: number; swellM: number }[] =
  Object.freeze([
    // The one that waits outside, on the ocean.
    {
      line: [
        [-15000, 0, -9000],
        [-13800, 0, -2000],
        [-13600, 0, 6000],
        [-14500, 0, 14000],
      ],
      topM: 330,
      swellM: 110,
    },
    // Before San Bruno Mountain.
    {
      line: [
        [-4200, 0, 9300],
        [-2200, 0, 8700],
        [0, 0, 8500],
        [2300, 0, 8900],
      ],
      topM: 152,
      swellM: 52,
    },
    // On its way in through the Golden Gate, low on the water, and still outside of the bridge.
    {
      line: [
        [-9800, 0, -5400],
        [-7800, 0, -4750],
        [-6900, 0, -4600],
        [-6450, 0, -4600],
      ],
      topM: 60,
      swellM: 30,
    },
    // Over the hills behind the last streets of the Sunset, down to the ocean.
    {
      line: [[-9400, 0, 5900], [-7600, 0, 5600], [-5600, 0, 5650], [-4000, 0, 5800], [-3900, 0, 6700], [-4200, 0, 8400]], // prettier-ignore
      topM: 246,
      swellM: 58,
    },
    // The wave that breaks over them, higher than they are: what one sees of it from Twin Peaks and
    // Mount Sutro, over the last hills.
    {
      line: [[-3700, 0, 5400], [-3300, 0, 5550], [-2900, 0, 5800], [-2750, 0, 6300], [-2850, 0, 7100], [-2600, 0, 7900]], // prettier-ignore
      topM: 330,
      swellM: 50,
    },
    // Behind Bernal Heights, right across to the Bay.
    {
      line: [[-3000, 0, 7300], [-1200, 0, 7000], [600, 0, 6900], [2100, 0, 7000], [3300, 0, 7400]], // prettier-ignore
      topM: 104,
      swellM: 34,
    },
    // And where it comes down past Mount Davidson, behind the last streets of the Excelsior.
    {
      line: [[-2700, 0, 6000], [-1900, 0, 5700], [-1000, 0, 5600], [-250, 0, 5650], [350, 0, 6050]], // prettier-ignore
      topM: 160,
      swellM: 34,
    },
  ]);

const SEA_M = 90_000;
const SEA_SIDES = 24;

export interface FarLand {
  readonly object: Group;
  readonly drawCalls: number;
  readonly triangles: number;
  update(state: SkyState, deltaS: number): void;
  dispose(): void;
}

/** Fills the three shapes. Apart from the scene, so that a test can count. */
export function drawFarLand(): {
  readonly behind: FarShape;
  readonly fog: FarShape;
  readonly near: FarShape;
  /** So much of `near` is always drawn, and the rest where the Bay Bridge has no model. */
  readonly withoutBridge: number;
  /** And so much of it where the island has none either. */
  readonly withIsland: number;
} {
  const behind = new FarShape();
  const fog = new FarShape();
  const near = new FarShape();

  const middle = behind.corner([0, 0, 0], 0xffffff, FAR.sea);
  const rim = Array.from({ length: SEA_SIDES }, (_, n) => {
    const angle = (n / SEA_SIDES) * 2 * Math.PI;
    return behind.corner([Math.cos(angle) * SEA_M, 0, Math.sin(angle) * SEA_M], 0xffffff, FAR.sea);
  });
  rim.forEach((corner, n) => {
    behind.tri(middle, corner, rim[(n + 1) % SEA_SIDES] ?? corner);
  });

  const { corners, triangles, lamps } = readRelief();
  const placed = [new Map<number, number>(), new Map<number, number>()] as const;
  const island: number[] = [];
  for (let t = 0; t < triangles.length; t += 3) {
    const at = [0, 1, 2].map((n) => {
      const i = (triangles[t + n] ?? 0) * 3;
      return [corners[i] ?? 0, corners[i + 1] ?? 0, corners[i + 2] ?? 0] as const;
    });
    const x = at.reduce((sum, p) => sum + p[0], 0) / 3;
    const z = at.reduce((sum, p) => sum + p[2], 0) / 3;
    // All of it under the water, where nothing but a pale patch on the Bay would be left of it.
    if (isIn(OPEN_WATER, x, z) || at.every((p) => heightAt(...p) <= 0)) continue;
    const isIsland = ISLANDS.some((box) => isIn(box, x, z));
    const shape = isIsland ? near : behind;
    const known = placed[isIsland ? 1 : 0];
    const [a, b, c] = at.map((p, n) => {
      const key = triangles[t + n] ?? 0;
      let index = known.get(key);
      if (index === undefined) {
        index = shape.corner(
          [p[0], heightAt(...p), p[2]],
          paintAt(...p),
          FAR.land,
          isIsland ? 1 : 0,
        );
        known.set(key, index);
      }
      return index;
    });
    if (isIn(YERBA_BUENA, x, z)) island.push(a ?? 0, b ?? 0, c ?? 0);
    else shape.tri(a ?? 0, b ?? 0, c ?? 0);
  }
  for (let i = 0; i < lamps.length; i += 3) {
    const tint = i % 5 === 0 ? 0xfff0d0 : i % 4 === 0 ? 0xffb066 : 0xffcf8c;
    behind.lamp(
      [lamps[i] ?? 0, (lamps[i + 1] ?? 0) + 9, lamps[i + 2] ?? 0],
      tint,
      1.3 + (i % 7) * 0.1,
    );
  }
  for (const { line, topM, swellM } of SHEETS) fog.fog(line, topM, swellM, 95);
  drawFarTowns(behind);
  drawDowntown(behind);
  drawBridges(near);
  drawMast(near);
  const withoutBridge = near.triangles * 3;
  for (let n = 0; n < island.length; n += 3) near.tri(island[n] ?? 0, island[n + 1] ?? 0, island[n + 2] ?? 0); // prettier-ignore
  const withIsland = near.triangles * 3;
  drawBayBridge(near);
  return { behind, fog, near, withoutBridge, withIsland };
}

export function createFarLand(options: { readonly materials: MaterialRegistry }): FarLand {
  const { materials } = options;
  const { behind, fog, near, withoutBridge, withIsland } = drawFarLand();
  const object = new Group();
  object.name = 'far-land';

  const back = new Mesh(behind.geometry(true), materials.get('far-land'));
  back.name = 'far-land-behind';
  back.onBeforeRender = (renderer, _scene, camera): void => {
    const target = renderer.getRenderTarget();
    const high = target?.height ?? renderer.domElement.height;
    FAR_UNIFORMS.pixel.value = 2 / ((camera.projectionMatrix.elements[5] ?? 1) * Math.max(high, 1));
  };
  const sheets = new Mesh(fog.geometry(true), materials.get('far-fog'));
  sheets.name = 'far-land-fog';
  const front = new Mesh(near.geometry(false), materials.get('far-land'));
  front.name = 'far-land-bridges';
  front.onBeforeRender = (_renderer, _scene, camera): void => {
    const [, , , , , , , , , , , , x = 0, , z = 0] = camera.matrixWorld.elements;
    const some = isIslandNear(x, z) ? withoutBridge : withIsland;
    front.geometry.setDrawRange(0, isBayBridgeNear(x, z) ? some : Infinity);
  };
  const meshes = [back, sheets, front];
  meshes.forEach((mesh, n) => {
    mesh.renderOrder = mesh === sheets ? SHEETS_ORDER : RENDER_ORDER + n * 0.1;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    object.add(mesh);
  });

  return {
    object,
    drawCalls: meshes.length,
    triangles: behind.triangles + fog.triangles + near.triangles,
    update(state, deltaS): void {
      BAY_DRIFT.value = (BAY_DRIFT.value + deltaS) % DRIFT_WRAP_S;
      FAR_UNIFORMS.night.value = 1 - state.daylight;
    },
    dispose(): void {
      for (const mesh of meshes) mesh.geometry.dispose();
    },
  };
}
