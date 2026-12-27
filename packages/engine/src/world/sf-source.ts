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
import { settleLand } from './sf-land.js';
import { layRoads, turnOver } from './sf-roads.js';
import { clearStations } from './sf-stations.js';
import type { StreetPlan } from './sf-streets.js';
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
}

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

/**
 * Turns the land right way out, and swaps the standing bars the model has for streets for ribbons
 * on the ground. See `layRoads`.
 */
function flattenStreets(
  root: Object3D,
  ways: readonly Way[],
  horizontalScale: number,
): StreetPlan | null {
  const bars: Mesh<BufferGeometry>[] = [];
  const buildings: BufferGeometry[] = [];
  const terrain: BufferGeometry[] = [];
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
      terrain.push(node.geometry);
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
  terrain.forEach(turnOver);
  const [land] = terrain;
  const [roads, paths, ...spare] = bars;
  if (land === undefined || roads === undefined || paths === undefined) {
    return null;
  }
  clearStations(buildings, ways, horizontalScale);
  tidyHouses(buildings, horizontalScale);
  settleLand(land, buildings);
  const ribbons = layRoads(ways, land, buildings, horizontalScale);
  for (const bar of bars) {
    bar.geometry.dispose();
  }
  roads.geometry = ribbons.roads;
  paths.geometry = ribbons.paths;
  paths.name = 'Ways:footway';
  for (const bar of spare) {
    bar.removeFromParent();
  }
  return ribbons.plan;
}

/**
 * Parses, places, relays the streets, paints, and measures the ground. Materials are the caller's.
 *
 * @param ways What is in `content/osm/`, see `sf-ways.ts`.
 */
export async function prepareSfSource(
  bytes: ArrayBuffer,
  ways: string,
  placement: SfPlacement,
): Promise<SfSource> {
  const gltf = await new GLTFLoader().parseAsync(bytes, '');
  const root = gltf.scene;
  root.scale.set(placement.horizontalScale, 1, placement.horizontalScale);
  root.position.set(placement.offsetX, placement.offsetY, placement.offsetZ);
  root.updateMatrixWorld(true);

  const { horizontalScale } = placement;
  const lines = [...readWays(ways, horizontalScale), slipRoad(placement)];
  const plan = flattenStreets(root, lines, horizontalScale);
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

  const heightfield = bakeSfHeightfield(root);
  return { root, heightfield, isRoad: bakeSfRoads(root, heightfield), plan };
}
