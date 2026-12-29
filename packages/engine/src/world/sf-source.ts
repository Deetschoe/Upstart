/**
 * The San Francisco export as it was delivered, made into the city the game draws.
 *
 * `scripts/optimise-sf.mjs` runs this once, offline, and writes the answer to `content/sf/`,
 * which is what a player downloads. The game itself comes here only when those files are missing
 * or were made for another calibration, and pays the 88 MB and three seconds of frozen page that
 * they exist to avoid. Both go through the same few functions, so they cannot disagree about
 * where a street is.
 */
import { Mesh, type BufferGeometry, type Material, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { SLIP_ROAD } from '../traffic/streets.js';
import { bakeSfHeightfield, bakeSfRoads, type SfHeightfield } from './sf-heightfield.js';
import { FAR_SLACK, LAND_FLOOR_M, cutLand, sinkWalls } from './sf-cut.js';
import { mapLand } from './sf-land-map.js';
import { readLandUse, type LandShape } from './sf-land-use.js';
import { settleLand, surveyOf, type Survey } from './sf-land.js';
import { raiseLandmarks } from './sf-landmarks.js';
import { layRoads, turnOver } from './sf-roads.js';
import { clearStations } from './sf-stations.js';
import type { MapPoint, StreetPlan } from './sf-streets.js';
import { paintLayer } from './sf-surface.js';
import { tidyHouses } from './sf-tidy.js';
import { readWays, type Way } from './sf-ways.js';

/** What the fit in `content/georef/` says to do to the model. */
export interface SfPlacement {
  readonly horizontalScale: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly offsetZ: number;
}

export interface SfSource {
  readonly root: Object3D;
  readonly heightfield: SfHeightfield;
  readonly isRoad: (x: number, z: number) => boolean;
  /** Every street that was drawn, or null for a model that has none. */
  readonly plan: StreetPlan | null;
  /** The heights the land was cut from, in model units. What is baked round the model meets them. */
  readonly survey: Survey | null;
}

/** What the mesh of the houses the model lacks is called, see {@link RaiseHouses}. */
export const RIM_HOUSES = 'Buildings_rim';

/**
 * Puts up houses the model lacks, in its own units and on its land. Where the model was cut out of
 * the world most of the houses within a hundred metres of the cut are missing.
 */
export type RaiseHouses = (survey: Survey, placement: SfPlacement) => BufferGeometry;

/**
 * The way up from the airport, which no map has: it leaves the freeway where the model stops. Laid
 * like any back way, so only where there is no street already.
 */
function slipRoad({ offsetX, offsetZ }: SfPlacement): Way {
  return {
    kind: 'service',
    oneWay: false,
    lanes: SLIP_ROAD.lanesEachWay * 2,
    level: 0,
    points: SLIP_ROAD.points.map(({ x, z }) => ({ x: x - offsetX, y: offsetZ - z })),
  };
}

/** Beside the middle of a bridge, metres. Its approaches begin on the bank, which is as near. */
const BRIDGE_REACH_M = 20;

/**
 * The sea, less what a bridge crosses from one shore to another. One that goes out over the Bay
 * ends where the map does, in the water, and nobody can drive on it.
 */
export function openWater(
  ways: readonly Way[],
  isSea: (x: number, y: number) => boolean,
): (x: number, y: number) => boolean {
  const isByLand = ({ x, y }: MapPoint): boolean =>
    [0, 1, 2, 3, 4, 5, 6, 7].some((eighth) => {
      const angle = (eighth * Math.PI) / 4;
      return !isSea(x + Math.cos(angle) * BRIDGE_REACH_M, y + Math.sin(angle) * BRIDGE_REACH_M);
    });
  const bridges = ways.filter(
    ({ kind, level, points }) =>
      kind !== 'path' && level > 0 && isByLand(points[0]!) && isByLand(points.at(-1)!),
  );
  const isUnderBridge = (x: number, y: number): boolean =>
    bridges.some(({ points }) =>
      points.slice(1).some((to, index) => {
        const from = points[index]!;
        const [east, north] = [to.x - from.x, to.y - from.y];
        const along = ((x - from.x) * east + (y - from.y) * north) / (east ** 2 + north ** 2 || 1);
        const share = Math.min(1, Math.max(0, along));
        return Math.hypot(x - from.x - east * share, y - from.y - north * share) < BRIDGE_REACH_M;
      }),
    );
  return (x, y) => isSea(x, y) && !isUnderBridge(x, y);
}

/**
 * Turns the land right way out, swaps the standing bars the model has for streets for ribbons on
 * the ground, and cuts the ground into what it is. See `layRoads` and `cutLand`.
 */
function flattenStreets(
  root: Object3D,
  ways: readonly Way[],
  shapes: readonly LandShape[],
  placement: SfPlacement,
  raise: RaiseHouses | null,
): Pick<SfSource, 'plan' | 'survey'> {
  const { horizontalScale } = placement;
  const bars: Mesh<BufferGeometry>[] = [];
  const buildings: BufferGeometry[] = [];
  const terrain: Mesh<BufferGeometry>[] = [];
  const shores: Mesh<BufferGeometry>[] = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh)) {
      return;
    }
    if (/^ways.*highway/i.test(node.name)) {
      bars.push(node);
    } else if (/building/i.test(node.name)) {
      buildings.push(node.geometry);
    } else if (/topo/i.test(node.name)) {
      terrain.push(node);
    } else if (/natural/i.test(node.name)) {
      shores.push(node);
    }
  });
  // The shoreline of the bay side, drawn as the streets were: a bar ten metres tall that walls
  // off every road down to the water. The rest of the coast never had one.
  for (const shore of shores) {
    shore.geometry.dispose();
    shore.removeFromParent();
  }
  terrain.forEach(({ geometry }) => turnOver(geometry));
  const [ground] = terrain;
  const [roads, paths, ...spare] = bars;
  if (ground === undefined || roads === undefined || paths === undefined) {
    return { plan: null, survey: null };
  }
  clearStations(buildings, ways, horizontalScale);
  tidyHouses(buildings, horizontalScale);
  const land = ground.geometry;
  settleLand(land, buildings, LAND_FLOOR_M);
  const survey = surveyOf(land);
  if (survey === null) {
    throw new Error('The land of the model is not an even grid any more, and cannot be cut.');
  }
  if (raise !== null) {
    const rim = new Mesh(raise(survey, placement));
    rim.name = RIM_HOUSES;
    ground.parent?.add(rim);
    buildings.push(rim.geometry);
  }
  const map = mapLand(survey, shapes, horizontalScale);
  const ribbons = layRoads(ways, land, buildings, horizontalScale, openWater(ways, map.isSea));
  for (const { points, halfM, pavementM } of ribbons.plan.streets) {
    map.bridge(points, halfM + pavementM);
  }
  sinkWalls(buildings, map, horizontalScale);
  ground.geometry = cutLand(land, survey, map, horizontalScale);
  // Beside the true one, as a landmark's is. `sf-chunks.ts` takes it from there.
  ground.userData['far'] = cutLand(land, survey, map, horizontalScale, FAR_SLACK);
  land.dispose();
  for (const bar of bars) {
    bar.geometry.dispose();
  }
  roads.geometry = ribbons.roads;
  paths.geometry = ribbons.paths;
  paths.name = 'Ways:footway';
  for (const bar of spare) {
    bar.removeFromParent();
  }
  return { plan: ribbons.plan, survey };
}

/**
 * Parses, places, relays the streets, paints, and measures the ground. Materials are the caller's.
 *
 * @param ways What is in `content/osm/`, see `sf-ways.ts`.
 * @param landUse The other file there, see `sf-land-use.ts`.
 * @param raise What stands on the model's rim and is not in it. The game does without.
 */
export async function prepareSfSource(
  bytes: ArrayBuffer,
  ways: string,
  landUse: string,
  placement: SfPlacement,
  raise: RaiseHouses | null = null,
): Promise<SfSource> {
  const gltf = await new GLTFLoader().parseAsync(bytes, '');
  const root = gltf.scene;
  root.scale.set(placement.horizontalScale, 1, placement.horizontalScale);
  root.position.set(placement.offsetX, placement.offsetY, placement.offsetZ);
  root.updateMatrixWorld(true);

  const { horizontalScale } = placement;
  const lines = [...readWays(ways, horizontalScale), slipRoad(placement)];
  const shapes = readLandUse(landUse, horizontalScale);
  const { plan, survey } = flattenStreets(root, lines, shapes, placement, raise);
  const spent = new Set<Material>();
  root.traverse((node) => {
    if (node instanceof Mesh) {
      // The export has texture coordinates on one layer and no textures at all.
      node.geometry.deleteAttribute('uv');
      node.geometry.deleteAttribute('uv1');
      paintLayer(node.name, node.geometry, placement.horizontalScale);
      for (const material of [node.material].flat()) {
        spent.add(material);
      }
    }
  });
  for (const material of spent) {
    material.dispose();
  }

  raiseLandmarks(root);
  const heightfield = bakeSfHeightfield(root);
  return { root, heightfield, isRoad: bakeSfRoads(root, heightfield), plan, survey };
}
